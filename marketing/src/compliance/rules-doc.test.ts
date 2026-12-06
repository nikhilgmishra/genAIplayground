import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { TOOL_CATALOG } from "../gateway/catalog.js";
import { ToolArgs } from "../protocol/index.js";
import { fixtureClaimsRegister } from "./claims-register.js";
import { renderRulesDoc } from "./rules-doc.js";
import { RULES } from "./rules.js";

const doc = resolve(dirname(fileURLToPath(import.meta.url)), "../../../docs/marketing/compliance-rules.md");

describe("rule register and its published document", () => {
  it("rule ids are unique, well-formed and every row is filled in", () => {
    const ids = RULES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of RULES) {
      expect(r.id).toMatch(/^MKT-[CTE]\d{2}$/);
      expect(r.title.length).toBeGreaterThan(10);
      expect(r.rationale.length).toBeGreaterThan(20);
    }
  });

  it("the committed document matches the code (run rules:gen after changing rules, claims or tools)", () => {
    expect(existsSync(doc)).toBe(true);
    expect(readFileSync(doc, "utf8")).toBe(renderRulesDoc());
  });

  it("the document lists every rule, claim and tool, and every catalogue tool has a schema", () => {
    const text = renderRulesDoc();
    for (const r of RULES) expect(text).toContain(`| ${r.id} |`);
    for (const c of fixtureClaimsRegister().list()) expect(text).toContain(`| ${c.id} |`);
    for (const t of TOOL_CATALOG) {
      expect(text).toContain(`\`${t.name}\``);
      expect(ToolArgs[t.name]).toBeDefined();
    }
    expect(Object.keys(ToolArgs).sort()).toEqual(TOOL_CATALOG.map((t) => t.name).sort());
  });
});
