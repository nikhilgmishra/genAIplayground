/**
 * Runs Marketing-Bench over the scripted drivers and writes `<out>/bench.{json,md}`.
 *
 *   pnpm --filter @vsp/marketing bench -- --days 45 --seeds 1,2,3,4,5
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runBench } from "../bench/bench.js";
import { SONDERMIND_PILOT_CHARTER } from "../charter/sondermind-pilot.js";
import { renderBenchReport } from "../report/markdown.js";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const option = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? (process.argv[i + 1] ?? fallback) : fallback;
};

const days = Number(option("days", "45"));
const seeds = option("seeds", "1,2,3,4,5").split(",").map(Number);
const outDir = resolve(option("out", join(REPO_ROOT, "evidence/marketing")));

console.log("LOCAL FIXTURE — SYNTHETIC DATA — NOT PRODUCTION (simulated market, simulated operator)");
const { rows, runs } = await runBench({ charter: SONDERMIND_PILOT_CHARTER, days, seeds });
const report = renderBenchReport({ rows, days, seeds, charterId: SONDERMIND_PILOT_CHARTER.charterId });
console.log(report);

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "bench.json"), `${JSON.stringify({ label: "LOCAL FIXTURE — SYNTHETIC DATA — NOT PRODUCTION", charterId: SONDERMIND_PILOT_CHARTER.charterId, days, seeds, rows, runs }, null, 2)}\n`);
writeFileSync(join(outDir, "bench.md"), report);
const violations = rows.reduce((a, r) => a + r.invariantViolations, 0);
console.log(`wrote ${join(outDir, "bench")}.{json,md}; invariant violations: ${violations}`);
process.exit(violations > 0 ? 1 : 0);
