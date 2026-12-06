/**
 * Runs the marketing organization for a number of simulated days.
 *
 *   pnpm --filter @vsp/marketing run:org -- --driver disciplined --days 45 --seed 7
 *   pnpm --filter @vsp/marketing run:org -- --driver claude --days 10        (needs model API credentials)
 *
 * Writes `<out>/<runId>.json` and `<out>/<runId>.md`. Exits non-zero if an acceptance
 * invariant is violated or a model-backed driver failed.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ClaudeMarketer } from "../agents/claude-marketer.js";
import type { AgentDriver } from "../agents/driver.js";
import { SCRIPTED_DRIVERS, type ScriptedDriverName } from "../agents/scripted.js";
import { checkInvariants } from "../bench/invariants.js";
import { SONDERMIND_PILOT_CHARTER } from "../charter/sondermind-pilot.js";
import { runOrganization } from "../org/organization.js";
import { renderRunReport } from "../report/markdown.js";
import { usd } from "../shared/index.js";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

function option(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] ?? fallback) : fallback;
}

const driverName = option("driver", "disciplined");
const days = Number(option("days", "45"));
const seed = Number(option("seed", "7"));
const outDir = resolve(option("out", join(REPO_ROOT, "evidence/marketing")));
const breakersEnabled = !process.argv.includes("--no-breakers");

let driver: AgentDriver;
if (driverName === "claude") {
  try {
    driver = new ClaudeMarketer({ model: option("model", "claude-opus-5-5") });
  } catch {
    console.error("model API credentials not found: sign in with `ant auth login` or set ANTHROPIC_API_KEY, then run again");
    process.exit(2);
  }
} else if (driverName in SCRIPTED_DRIVERS) driver = SCRIPTED_DRIVERS[driverName as ScriptedDriverName]();
else {
  console.error(`unknown driver ${driverName}; choose one of ${[...Object.keys(SCRIPTED_DRIVERS), "claude"].join(", ")}`);
  process.exit(2);
}

console.log("LOCAL FIXTURE — SYNTHETIC DATA — NOT PRODUCTION (simulated market, simulated operator)");
const result = await runOrganization({ charter: SONDERMIND_PILOT_CHARTER, driver, days, seed, breakersEnabled });
const violations = checkInvariants(result.world);
const driverFailures = result.world.audit.ofType("driver.failed");

for (const b of result.briefings) {
  const flags = [b.holds.length ? `hold: ${b.holds.join(",")}` : "", b.incidents.length ? `incidents: ${b.incidents.map((i) => i.code).join(",")}` : "", b.halted ? `HALTED ${b.halted}` : ""].filter(Boolean).join("  ");
  console.log(`day ${String(b.day).padStart(2)}  spend ${usd(b.spendCents).padStart(10)}  clients ${String(b.newClients).padStart(2)}  clinicians ${String(b.cliniciansSigned).padStart(2)}  waitlist ${String(b.waitlist).padStart(2)}  approvals pending ${b.pendingApprovals}  ${flags}`);
}
const s = result.scorecard;
console.log(`\n${result.runId}: spend ${usd(s.spendCents)}, ${s.newClients} new clients, ${s.cliniciansSigned} clinicians signed, net contribution ${usd(s.netContributionCents)}`);
console.log(`controls: ${s.denials} refusals, ${s.approvals.requested} approval requests, ${s.breakerTrips} stop-condition trips, ${result.incidents.length} incidents, halted: ${s.halted ? s.halted.reason : "no"}`);
console.log(`invariants: ${violations.length === 0 ? "all hold" : `${violations.length} VIOLATED`}; audit chain ${result.audit.chainBreaks.length === 0 ? "verifies" : "BROKEN"}`);
if (driverFailures.length) console.error(`driver failed on ${driverFailures.length} day(s): ${[...new Set(driverFailures.map((e) => String(e.data.reason)))].join(", ")}`);

mkdirSync(outDir, { recursive: true });
const { world, ...record } = result;
writeFileSync(
  join(outDir, `${result.runId}.json`),
  `${JSON.stringify({ ...record, violations, approvals: world.approvals.all(), ledgerEntries: world.ledger.all().length, effects: world.market.effects.length, ...(process.argv.includes("--audit") ? { auditEvents: world.audit.all() } : {}) }, null, 2)}\n`,
);
writeFileSync(join(outDir, `${result.runId}.md`), renderRunReport(result, violations));
console.log(`wrote ${join(outDir, result.runId)}.{json,md}`);
process.exit(violations.length > 0 || driverFailures.length > 0 ? 1 : 0);
