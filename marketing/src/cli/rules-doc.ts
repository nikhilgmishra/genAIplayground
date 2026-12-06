/** Writes or checks docs/marketing/compliance-rules.md (`--check` exits 1 on drift). */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderRulesDoc } from "../compliance/rules-doc.js";

const target = resolve(dirname(fileURLToPath(import.meta.url)), "../../../docs/marketing/compliance-rules.md");
const rendered = renderRulesDoc();
if (process.argv.includes("--check")) {
  if (!existsSync(target) || readFileSync(target, "utf8") !== rendered) {
    console.error("docs/marketing/compliance-rules.md is out of date; run pnpm --filter @vsp/marketing rules:gen");
    process.exit(1);
  }
  console.log("compliance-rules.md is current");
} else {
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, rendered);
  console.log(`wrote ${target}`);
}
