/** Renders `docs/marketing/compliance-rules.md` from the rule register, the claims register and the tool catalogue. */
import { TOOL_CATALOG } from "../gateway/catalog.js";
import { fixtureClaimsRegister } from "./claims-register.js";
import { RULES, type RuleScope } from "./rules.js";

const SCOPE_TITLES: Record<RuleScope, string> = { asset: "Asset rules (copy and creative)", targeting: "Targeting rules (who may be reached, and how)", send: "Send rules (email)" };

export function renderRulesDoc(): string {
  const lines = [
    "# Marketing compliance rules, claims register and tool catalogue",
    "",
    "GENERATED FILE: edit `marketing/src/compliance/rules.ts`, `claims-register.ts` or `marketing/src/gateway/catalog.ts`, then run",
    "`pnpm --filter @vsp/marketing rules:gen`. CI-style drift check: `pnpm --filter @vsp/marketing rules:check`.",
    "",
    "**Status: engineering drafts, not approved policy and not legal advice.** The rules are a deterministic floor enforced by the",
    "tool gateway so that an autonomous agent cannot publish, target or send outside them. Legal, privacy and clinical owners must",
    "replace or confirm every row before any real use ([MKT-PRQ-04](PREREQUISITES.md)). Pattern rules miss paraphrase, which is why",
    "long-form assets and email always go to a human as well (MKT-C16).",
    "",
    "Outcome `reject` refuses the action. Outcome `needs_human` files an approval request bound to the exact content.",
  ];
  for (const scope of ["asset", "targeting", "send"] as const) {
    lines.push("", `## ${SCOPE_TITLES[scope]}`, "", "| Id | Outcome | Rule | Why |", "|---|---|---|---|");
    for (const r of RULES.filter((x) => x.scope === scope)) lines.push(`| ${r.id} | \`${r.outcome}\` | ${r.title} | ${r.rationale} |`);
  }
  lines.push(
    "",
    "## Claims register (LOCAL FIXTURE, SYNTHETIC)",
    "",
    "`FIXTURE_APPROVED` means treated as approved by the offline simulation only. No claim has been reviewed by a human owner ([MKT-PRQ-03](PREREQUISITES.md)).",
    "",
    "| Claim | Category | Status | Text | Note |",
    "|---|---|---|---|---|",
  );
  for (const c of fixtureClaimsRegister().list()) lines.push(`| ${c.id} | ${c.category} | \`${c.status}\` | ${c.text} | ${c.note || "-"} |`);
  lines.push("", "## Tool catalogue", "", "The complete action surface of the marketing agent. Mutating tools are refused while the organization is halted.", "", "| Tool | Category | Mutating | Description |", "|---|---|---|---|");
  for (const t of TOOL_CATALOG) lines.push(`| \`${t.name}\` | ${t.category} | ${t.mutating ? "yes" : "no"} | ${t.description} |`);
  return `${lines.join("\n")}\n`;
}
