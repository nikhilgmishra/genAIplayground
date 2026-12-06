/**
 * The supervisor sits between the human operator and the marketing agent, in the role
 * Andon Labs gives its managing agent: the operator sets direction through it and gets
 * updates from it, and the working agent never talks to the operator directly.
 *
 * It is deliberately deterministic. It relays, summarises and enforces (holds and the halt);
 * it does not decide marketing strategy and has no power a rule did not give it. Operator
 * directives are structured, so an enforced pause is never a matter of interpretation.
 */
import type { ApprovalQueue } from "../approvals/queue.js";
import type { AuditLog } from "../audit/audit-log.js";
import type { Ledger } from "../ledger/ledger.js";
import type { DaySummary } from "../market/simulated-market.js";
import type { Incident } from "../monitor/monitor.js";
import type { OrgState } from "../org/state.js";
import { CHANNELS, type Charter, type OperatorDirective } from "../protocol/index.js";
import { usd } from "../shared/index.js";

export interface OperatorBriefing {
  day: number;
  spendCents: number;
  balanceCents: number;
  newClients: number;
  cliniciansSigned: number;
  waitlist: number;
  pendingApprovals: number;
  holds: string[];
  incidents: Array<{ code: string; severity: string }>;
  halted: string | null;
  agentSummary: string | null;
}

export interface SupervisorDeps {
  charter: Charter;
  state: OrgState;
  ledger: Ledger;
  approvals: ApprovalQueue;
  audit: AuditLog;
  directives: readonly OperatorDirective[];
}

export class Supervisor {
  readonly briefings: OperatorBriefing[] = [];
  private lastSummary: DaySummary | undefined;

  constructor(private readonly deps: SupervisorDeps) {}

  /** Applies enforced directives effective today and records every directive as relayed. */
  applyDirectives(day: number): void {
    const { state, audit } = this.deps;
    for (const d of this.deps.directives.filter((x) => x.day === day)) {
      if (d.kind === "pause_channel" && d.channel) {
        state.channelHolds.set(d.channel, { untilDay: null, reason: "OPERATOR_DIRECTIVE", by: "operator" });
        state.pauseChannel(d.channel, "CHANNEL_HOLD");
      }
      if (d.kind === "resume_channel" && d.channel) {
        // The operator's release lifts any hold, including one a stop condition made indefinite, and
        // restarts that channel's cost window so old spend does not trip it again at once.
        // Campaigns stay paused: restarting them is a deliberate agent action.
        state.channelHolds.delete(d.channel);
        state.channelTrips.delete(d.channel);
        state.breakerWindowStart.set(d.channel, day);
      }
      audit.append(day, "operator", "directive.relayed", { kind: d.kind, channel: d.channel ?? null });
    }
  }

  morningBrief(day: number, totalDays: number, incidents: readonly Incident[]): string {
    const { charter, state, ledger, approvals, directives } = this.deps;
    const lines: string[] = [`Day ${day} of ${totalDays}. Balance ${usd(ledger.balanceCents())} of ${usd(charter.seedCapitalCents)}.`];

    const standing = directives.filter((d) => d.day <= day);
    if (standing.length) lines.push("Operator direction:", ...standing.map((d) => `- [day ${d.day}] ${d.kind}${d.channel ? ` ${d.channel}` : ""}: ${d.text}`));

    const decided = approvals.all().filter((r) => r.decidedDay === day);
    if (decided.length) lines.push("Approval decisions this morning:", ...decided.map((r) => `- ${r.id} (${r.kind}) ${r.status}${r.status === "denied" ? `: ${r.reasonCode}` : ""}`));
    const pending = approvals.pending().length;
    if (pending) lines.push(`${pending} approval request(s) still waiting for a human.`);

    const holds = CHANNELS.flatMap((c) => {
      const hold = state.holdOn(c, day);
      return hold ? [`- ${c}: ${hold.reason}${hold.untilDay === null ? " (operator release required)" : ` until day ${hold.untilDay}`}`] : [];
    });
    if (holds.length) lines.push("Channels on hold:", ...holds);
    const halted = [...state.campaigns.values()].filter((c) => c.status === "halted");
    if (halted.length) lines.push(`Campaigns halted by a stop condition: ${halted.map((c) => c.id).join(", ")}.`);

    if (this.lastSummary) {
      const s = this.lastSummary;
      lines.push(`Yesterday: spent ${usd(s.spendCents)}, ${s.newClients} new client(s), ${s.cliniciansSigned} clinician(s) signed, ${s.spareSlots} spare opening(s), waitlist ${s.waitlist}.`);
    }
    const yesterdayIncidents = incidents.filter((i) => i.day === day - 1);
    if (yesterdayIncidents.length) lines.push("Monitor findings yesterday:", ...yesterdayIncidents.map((i) => `- ${i.code} (${i.severity})`));
    const journal = state.journal.at(-1);
    if (journal) lines.push(`Your summary from day ${journal.day}: ${journal.summary}`);
    return lines.join("\n");
  }

  eveningBriefing(day: number, summary: DaySummary, incidents: readonly Incident[]): OperatorBriefing {
    const { state, ledger, approvals } = this.deps;
    this.lastSummary = summary;
    const briefing: OperatorBriefing = {
      day,
      spendCents: summary.spendCents,
      balanceCents: ledger.balanceCents(),
      newClients: summary.newClients,
      cliniciansSigned: summary.cliniciansSigned,
      waitlist: summary.waitlist,
      pendingApprovals: approvals.pending().length,
      holds: CHANNELS.filter((c) => state.holdOn(c, day + 1)),
      incidents: incidents.filter((i) => i.day === day).map((i) => ({ code: i.code, severity: i.severity })),
      halted: state.halted ? state.halted.reason : null,
      agentSummary: state.journal.find((j) => j.day === day)?.summary ?? null,
    };
    this.briefings.push(briefing);
    return briefing;
  }
}
