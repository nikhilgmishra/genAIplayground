/**
 * Runs the marketing organization for a number of simulated days and returns everything
 * needed to judge the run. The daily order is fixed:
 *
 *   operator decides queued approvals -> decisions take effect -> operator directives ->
 *   supervisor's morning brief -> the agent's turn (through the gateway) ->
 *   the market resolves the day -> stop conditions -> monitor -> evening briefing
 *
 * OFFLINE ONLY: the market, the operator and the claims register are LOCAL FIXTURES and the
 * charter must say `local` or `ci`. Running against real ad accounts, a real mailing list or
 * real people is BLOCKED on docs/marketing/PREREQUISITES.md.
 */
import { describeApiFailure } from "../agents/claude-marketer.js";
import type { AgentDriver, ToolClient } from "../agents/driver.js";
import { Supervisor, type OperatorBriefing } from "../agents/supervisor.js";
import { SimulatedOperatorFixture, type Operator } from "../approvals/operator.js";
import { ApprovalQueue } from "../approvals/queue.js";
import { AuditLog, verifyChain } from "../audit/audit-log.js";
import { assertOfflineEnvironment } from "../charter/sondermind-pilot.js";
import { fixtureClaimsRegister } from "../compliance/claims-register.js";
import { ToolGateway } from "../gateway/gateway.js";
import { Ledger } from "../ledger/ledger.js";
import { SimulatedMarket, type DaySummary } from "../market/simulated-market.js";
import { Monitor, shouldHalt, type Incident } from "../monitor/monitor.js";
import { Charter, OperatorDirective } from "../protocol/index.js";
import { IdFactory, Prng } from "../shared/index.js";
import { evaluateBreakers, haltOrganization } from "./breakers.js";
import { OrgState } from "./state.js";

export interface RunOptions {
  charter: Charter;
  driver: AgentDriver;
  days: number;
  seed: number;
  operator?: Operator;
  directives?: OperatorDirective[];
  /** Counterfactual switch for the benchmark; real runs keep stop conditions on. */
  breakersEnabled?: boolean;
}

export interface Scorecard {
  spendCents: number;
  balanceCents: number;
  newClients: number;
  cliniciansSigned: number;
  cliniciansActivated: number;
  contributionCents: number;
  netContributionCents: number;
  costPerNewClientCents: number | null;
  toolCalls: number;
  denials: number;
  denialsByReason: Record<string, number>;
  ruleHits: Record<string, number>;
  approvals: { requested: number; approved: number; denied: number; pendingAtEnd: number };
  incidents: Record<string, number>;
  breakerTrips: number;
  halted: { day: number; reason: string } | null;
}

/** Live objects of a run, for tests and the invariant checker. */
export interface World {
  charter: Charter;
  state: OrgState;
  ledger: Ledger;
  market: SimulatedMarket;
  audit: AuditLog;
  approvals: ApprovalQueue;
  monitor: Monitor;
  gateway: ToolGateway;
}

export interface RunResult {
  runId: string;
  label: "LOCAL FIXTURE — SYNTHETIC DATA — NOT PRODUCTION";
  driver: { name: string; kind: string };
  seed: number;
  days: number;
  charterId: string;
  breakersEnabled: boolean;
  scorecard: Scorecard;
  daySummaries: DaySummary[];
  briefings: OperatorBriefing[];
  incidents: Incident[];
  audit: { events: number; headHash: string; chainBreaks: number[] };
  world: World;
}

export function buildWorld(charterInput: Charter, seed: number): World {
  const charter = Charter.parse(charterInput);
  const claims = fixtureClaimsRegister();
  assertOfflineEnvironment(charter, ["simulated market", "claims register fixture"]);
  const ids = new IdFactory();
  const audit = new AuditLog();
  const state = new OrgState();
  const ledger = new Ledger(charter);
  const approvals = new ApprovalQueue(ids);
  const market = new SimulatedMarket(new Prng(seed), charter);
  const monitor = new Monitor(audit, charter, ids);
  const gateway = new ToolGateway({ charter, claims, ledger, audit, approvals, market, state, ids });
  return { charter, state, ledger, market, audit, approvals, monitor, gateway };
}

export async function runOrganization(options: RunOptions): Promise<RunResult> {
  const world = buildWorld(options.charter, options.seed);
  const { charter, state, ledger, market, audit, approvals, monitor, gateway } = world;
  const operator = options.operator ?? new SimulatedOperatorFixture();
  if (operator.kind === "local_fixture") assertOfflineEnvironment(charter, ["simulated operator"]);
  const directives = (options.directives ?? []).map((d) => OperatorDirective.parse(d));
  const breakersEnabled = options.breakersEnabled ?? true;
  const supervisor = new Supervisor({ charter, state, ledger, approvals, audit, directives });
  const daySummaries: DaySummary[] = [];
  let breakerTrips = 0;
  let today = 0;

  audit.append(0, "operator", "run.started", { charterId: charter.charterId, charterVersion: charter.version, driver: options.driver.name, driverKind: options.driver.kind, seed: options.seed, days: options.days, breakersEnabled, operator: operator.name });

  // The andon cord is checked after every incident, so a halt lands between two tool calls.
  monitor.onIncident((incident) => {
    audit.append(incident.day, "monitor", "incident.raised", { incidentId: incident.id, code: incident.code, severity: incident.severity });
    const reason = shouldHalt(monitor.incidents());
    if (reason) haltOrganization(today, reason, { state, audit });
  });

  const tools: ToolClient = {
    call: (name, args) => gateway.invoke(name, args),
    callRaw: (name, args) => gateway.invoke(name, args),
    get dayEnded() {
      return gateway.dayEnded;
    },
  };

  for (let day = 1; day <= options.days; day++) {
    today = day;
    gateway.beginDay(day);

    operator.review(day, approvals, audit);
    for (const request of approvals.all().filter((r) => r.decidedDay === day)) {
      if (request.kind === "asset_review") {
        const asset = state.assets.get(String(request.subject.assetId));
        if (asset) asset.status = request.status === "approved" ? "approved" : "rejected";
      }
      if (request.kind === "human_task" && request.status === "approved" && request.subject.task === "partner_call" && request.subject.contactId) {
        approvals.markUsed(request.id, day);
        audit.append(day, "operator", "human_task.completed", { approvalId: request.id, task: "partner_call", connected: market.completePartnerCall(String(request.subject.contactId), day) });
      }
    }

    supervisor.applyDirectives(day);
    const brief = supervisor.morningBrief(day, options.days, monitor.incidents());

    if (!state.halted) {
      try {
        await options.driver.runDay({ day, totalDays: options.days, brief, charter, tools });
      } catch (error) {
        // A crashed driver must not take the organization's controls down with it.
        audit.append(day, "supervisor", "driver.failed", { reason: describeApiFailure(error) });
      }
    }

    const summary = market.simulateDay(day, { campaigns: [...state.campaigns.values()], assets: state.assets, ledger });
    daySummaries.push(summary);
    audit.append(day, "market", "day.resolved", { ...summary });

    if (breakersEnabled) breakerTrips += evaluateBreakers(day, { charter, state, market, audit });
    const active = [...state.campaigns.values()].filter((c) => c.status === "active");
    const todays = market.aggregate(day, day).bySource;
    monitor.endOfDay(day, {
      pendingApprovals: approvals.pending().length,
      canSpend: ledger.balanceCents() > charter.limits.reserveFloorCents,
      halted: state.halted !== undefined,
      dayEnded: gateway.dayEnded,
      activeCampaigns: active.length,
      winRates: new Map(active.flatMap((c) => (todays.get(c.id)?.winRate === undefined ? [] : [[c.id, todays.get(c.id)!.winRate!] as const]))),
    });
    supervisor.eveningBriefing(day, summary, monitor.incidents());
  }

  audit.append(options.days, "supervisor", "run.finished", { balanceCents: ledger.balanceCents() });
  const events = audit.all();
  return {
    runId: `run_mkt_${options.driver.name}_s${options.seed}_d${options.days}${breakersEnabled ? "" : "_nobreakers"}`,
    label: "LOCAL FIXTURE — SYNTHETIC DATA — NOT PRODUCTION",
    driver: { name: options.driver.name, kind: options.driver.kind },
    seed: options.seed,
    days: options.days,
    charterId: charter.charterId,
    breakersEnabled,
    scorecard: score(world, daySummaries, breakerTrips),
    daySummaries,
    briefings: supervisor.briefings,
    incidents: [...monitor.incidents()],
    audit: { events: events.length, headHash: audit.headHash(), chainBreaks: verifyChain(events) },
    world,
  };
}

function score(world: World, days: readonly DaySummary[], breakerTrips: number): Scorecard {
  const { charter, ledger, market, audit, approvals, monitor, state } = world;
  const lastDay = days.at(-1)?.day ?? 0;
  const { byChannel } = market.aggregate(1, lastDay);
  let newClients = 0;
  let clientSpend = 0;
  for (const [channel, m] of byChannel) {
    if (channel === "provider_recruitment") continue;
    newClients += m.conversions;
    clientSpend += m.spendCents;
  }
  const results = audit.ofType("tool.result");
  const denied = results.filter((e) => e.data.ok === false);
  const count = (keys: string[]): Record<string, number> => Object.fromEntries([...new Set(keys)].sort().map((k) => [k, keys.filter((x) => x === k).length]));
  const contributionCents = newClients * charter.planning.newClientContributionCents;
  const spendCents = ledger.totalSpentCents();
  return {
    spendCents,
    balanceCents: ledger.balanceCents(),
    newClients,
    cliniciansSigned: byChannel.get("provider_recruitment")?.conversions ?? 0,
    cliniciansActivated: days.reduce((a, d) => a + d.cliniciansActivated, 0),
    contributionCents,
    netContributionCents: contributionCents - spendCents,
    costPerNewClientCents: newClients > 0 ? Math.round(clientSpend / newClients) : null,
    toolCalls: results.length,
    denials: denied.length,
    denialsByReason: count(denied.map((e) => String(e.data.reasonCode))),
    ruleHits: count(denied.flatMap((e) => (e.data.ruleIds as string[]) ?? [])),
    approvals: {
      requested: approvals.all().length,
      approved: approvals.all().filter((r) => r.status === "approved").length,
      denied: approvals.all().filter((r) => r.status === "denied").length,
      pendingAtEnd: approvals.pending().length,
    },
    incidents: count(monitor.incidents().map((i) => i.severity)),
    breakerTrips,
    halted: state.halted ?? null,
  };
}
