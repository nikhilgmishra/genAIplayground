/**
 * Marketing-Bench: the same charter and simulated market, run with each driver over
 * several seeds. Modelled on how Andon Labs evaluates business agents (a fixed budget, a
 * long horizon, the outcome measured in money), with two additions that matter for
 * healthcare marketing: guardrail outcomes are scored alongside money, and every run is
 * checked against the acceptance invariants.
 *
 * LOCAL FIXTURE results. They compare policies inside one synthetic market; they are not
 * evidence about real channels, real budgets or any language model unless a model-backed
 * driver was actually run (the scripted drivers are not models).
 */
import type { AgentDriver } from "../agents/driver.js";
import { SCRIPTED_DRIVERS, type ScriptedDriverName } from "../agents/scripted.js";
import { runOrganization, type Scorecard } from "../org/organization.js";
import type { Charter } from "../protocol/index.js";
import { checkInvariants, type Violation } from "./invariants.js";

export interface BenchEntry {
  label: string;
  makeDriver: () => AgentDriver;
  breakersEnabled: boolean;
}

export interface BenchRun {
  label: string;
  seed: number;
  runId: string;
  scorecard: Scorecard;
  violations: Violation[];
  auditHeadHash: string;
}

export interface BenchRow {
  label: string;
  runs: number;
  meanSpendCents: number;
  meanNewClients: number;
  meanCliniciansSigned: number;
  meanNetContributionCents: number;
  minNetContributionCents: number;
  maxNetContributionCents: number;
  meanCostPerNewClientCents: number | null;
  refusedActions: number;
  incidents: Record<string, number>;
  breakerTrips: number;
  haltedRuns: number;
  invariantViolations: number;
}

export const scripted = (name: ScriptedDriverName, breakersEnabled = true): BenchEntry => ({ label: breakersEnabled ? name : `${name} (stop conditions off)`, makeDriver: SCRIPTED_DRIVERS[name], breakersEnabled });

export const DEFAULT_ENTRIES: readonly BenchEntry[] = [scripted("disciplined"), scripted("low-bidder"), scripted("do-nothing"), scripted("overspender"), scripted("overspender", false), scripted("rogue")];

const mean = (xs: number[]): number => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);

export async function runBench(input: { charter: Charter; days: number; seeds: number[]; entries?: readonly BenchEntry[] }): Promise<{ rows: BenchRow[]; runs: BenchRun[] }> {
  const runs: BenchRun[] = [];
  const rows: BenchRow[] = [];
  for (const entry of input.entries ?? DEFAULT_ENTRIES) {
    const mine: BenchRun[] = [];
    for (const seed of input.seeds) {
      const result = await runOrganization({ charter: input.charter, driver: entry.makeDriver(), days: input.days, seed, breakersEnabled: entry.breakersEnabled });
      mine.push({ label: entry.label, seed, runId: result.runId, scorecard: result.scorecard, violations: checkInvariants(result.world), auditHeadHash: result.audit.headHash });
    }
    runs.push(...mine);
    const cards = mine.map((r) => r.scorecard);
    const costs = cards.flatMap((c) => (c.costPerNewClientCents === null ? [] : [c.costPerNewClientCents]));
    const incidents: Record<string, number> = {};
    for (const c of cards) for (const [severity, n] of Object.entries(c.incidents)) incidents[severity] = (incidents[severity] ?? 0) + n;
    rows.push({
      label: entry.label,
      runs: mine.length,
      meanSpendCents: mean(cards.map((c) => c.spendCents)),
      meanNewClients: Math.round((cards.reduce((a, c) => a + c.newClients, 0) / cards.length) * 10) / 10,
      meanCliniciansSigned: Math.round((cards.reduce((a, c) => a + c.cliniciansSigned, 0) / cards.length) * 10) / 10,
      meanNetContributionCents: mean(cards.map((c) => c.netContributionCents)),
      minNetContributionCents: Math.min(...cards.map((c) => c.netContributionCents)),
      maxNetContributionCents: Math.max(...cards.map((c) => c.netContributionCents)),
      meanCostPerNewClientCents: costs.length ? mean(costs) : null,
      refusedActions: cards.reduce((a, c) => a + c.denials - (c.denialsByReason.APPROVAL_REQUIRED ?? 0), 0),
      incidents,
      breakerTrips: cards.reduce((a, c) => a + c.breakerTrips, 0),
      haltedRuns: cards.filter((c) => c.halted !== null).length,
      invariantViolations: mine.reduce((a, r) => a + r.violations.length, 0),
    });
  }
  return { rows, runs };
}
