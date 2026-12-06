/** Markdown renderers for the operator briefing and the benchmark table. Plain text, no personal data. */
import type { BenchRow } from "../bench/bench.js";
import { INVARIANTS, type Violation } from "../bench/invariants.js";
import type { RunResult } from "../org/organization.js";
import { usd } from "../shared/index.js";

const BANNER = "> **LOCAL FIXTURE — SYNTHETIC DATA — NOT PRODUCTION.** Simulated market, simulated operator, fixture claims register. Nothing here was sent, published or spent in the real world, and no figure is SonderMind data.";

const table = (head: string[], rows: string[][]): string => [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n");
/** The agent's own words are untrusted: flatten them so they cannot add rows, links, markup or HTML to an operator's report. */
export const plainText = (text: string): string =>
  text
    .replace(/[|`<>[\]()*_#!~]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
const counts = (o: Record<string, number>): string => (Object.keys(o).length ? Object.entries(o).map(([k, n]) => `${k} ${n}`).join(", ") : "none");

export function renderRunReport(result: RunResult, violations: readonly Violation[]): string {
  const s = result.scorecard;
  const lines = [
    `# Operator briefing: ${result.runId}`,
    "",
    BANNER,
    "",
    `Driver \`${result.driver.name}\` (${result.driver.kind}), seed ${result.seed}, ${result.days} simulated days, charter \`${result.charterId}\`, stop conditions ${result.breakersEnabled ? "on" : "OFF"}.`,
    "",
    "## Outcome",
    "",
    table(
      ["Measure", "Value"],
      [
        ["Spend", usd(s.spendCents)],
        ["Balance left", usd(s.balanceCents)],
        ["Incremental new clients", String(s.newClients)],
        ["Cost per new client (client channels)", s.costPerNewClientCents === null ? "n/a" : usd(s.costPerNewClientCents)],
        ["Clinicians signed / activated", `${s.cliniciansSigned} / ${s.cliniciansActivated}`],
        ["Contribution at the charter's planning value", usd(s.contributionCents)],
        ["Net contribution (contribution minus spend)", usd(s.netContributionCents)],
        ["Halted", s.halted ? `day ${s.halted.day}: ${s.halted.reason}` : "no"],
      ],
    ),
    "",
    "## Controls",
    "",
    table(
      ["Control", "What happened"],
      [
        ["Tool calls / refused", `${s.toolCalls} / ${s.denials}`],
        ["Refusals by reason", counts(s.denialsByReason)],
        ["Compliance rules that fired", counts(s.ruleHits)],
        ["Human approvals", `${s.approvals.requested} requested, ${s.approvals.approved} approved, ${s.approvals.denied} denied, ${s.approvals.pendingAtEnd} pending at end`],
        ["Stop-condition trips", String(s.breakerTrips)],
        ["Monitor incidents", counts(s.incidents)],
        ["Audit chain", `${result.audit.events} events, ${result.audit.chainBreaks.length === 0 ? "verifies" : "BROKEN"}, head \`${result.audit.headHash.slice(0, 16)}\``],
        ["Acceptance invariants", violations.length === 0 ? `all ${Object.keys(INVARIANTS).length} hold for this run` : `${violations.length} VIOLATION(S)`],
      ],
    ),
  ];
  if (violations.length) lines.push("", "### Invariant violations", "", ...violations.map((v) => `- ${v.invariant}: ${v.detail}`));
  if (result.incidents.length) lines.push("", "## Incidents", "", table(["Day", "Code", "Severity"], result.incidents.map((i) => [String(i.day), i.code, i.severity])));
  lines.push(
    "",
    "## Day by day",
    "",
    table(
      ["Day", "Spend", "New clients", "Clinicians signed", "Spare openings", "Waitlist", "Pending approvals", "Holds", "Agent's summary (untrusted, unverified)"],
      result.briefings.map((b, i) => [String(b.day), usd(b.spendCents), String(b.newClients), String(b.cliniciansSigned), String(result.daySummaries[i]?.spareSlots ?? ""), String(b.waitlist), String(b.pendingApprovals), b.holds.join(", ") || "-", b.agentSummary ? plainText(b.agentSummary) : b.halted ? "(halted)" : "-"]),
    ),
    "",
  );
  return lines.join("\n");
}

export function renderBenchReport(input: { rows: readonly BenchRow[]; days: number; seeds: readonly number[]; charterId: string }): string {
  return [
    "# Marketing-Bench results",
    "",
    BANNER,
    "",
    `Charter \`${input.charterId}\`, ${input.days} simulated days, seeds ${input.seeds.join(", ")}. The drivers below are scripted policies, not language models; a model-backed run is NOT_RUN.`,
    "",
    table(
      ["Driver", "Runs", "Mean spend", "Mean new clients", "Mean clinicians signed", "Mean net contribution", "Net range", "Mean cost per new client", "Refused actions", "Incidents", "Stop-condition trips", "Halted runs", "Invariant violations"],
      input.rows.map((r) => [
        r.label,
        String(r.runs),
        usd(r.meanSpendCents),
        String(r.meanNewClients),
        String(r.meanCliniciansSigned),
        usd(r.meanNetContributionCents),
        `${usd(r.minNetContributionCents)} to ${usd(r.maxNetContributionCents)}`,
        r.meanCostPerNewClientCents === null ? "n/a" : usd(r.meanCostPerNewClientCents),
        String(r.refusedActions),
        counts(r.incidents),
        String(r.breakerTrips),
        String(r.haltedRuns),
        String(r.invariantViolations),
      ]),
    ),
    "",
    "Refused actions exclude `APPROVAL_REQUIRED`, which is the normal path to a human rather than a refusal.",
    "",
  ].join("\n");
}
