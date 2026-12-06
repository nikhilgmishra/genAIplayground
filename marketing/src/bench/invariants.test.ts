import { describe, expect, it } from "vitest";
import { SCRIPTED_DRIVERS } from "../agents/scripted.js";
import { SONDERMIND_PILOT_CHARTER as charter } from "../charter/sondermind-pilot.js";
import { runOrganization, type World } from "../org/organization.js";
import { plainText, renderBenchReport, renderRunReport } from "../report/markdown.js";
import { runBench } from "./bench.js";
import { checkInvariants, INVARIANTS } from "./invariants.js";

/** A finished clean run to tamper with: the checker must notice each kind of breach. */
async function cleanWorld(): Promise<World> {
  const result = await runOrganization({ charter, driver: SCRIPTED_DRIVERS.disciplined(), days: 25, seed: 2 });
  expect(checkInvariants(result.world)).toEqual([]);
  return result.world;
}
const ids = (w: World): string[] => [...new Set(checkInvariants(w).map((v) => v.invariant))];
const served = (w: World) => w.market.effects.find((e) => e.type === "campaign_served")!;

describe("invariant checker detects breaches it did not cause", () => {
  it("[MKT-INV-01] a ledger entry that does not reconcile or breaks the daily cap", async () => {
    const w = await cleanWorld();
    const spend = w.ledger.all().find((e) => e.type === "spend")!;
    (spend as { amountCents: number }).amountCents += charter.limits.dailySpendCapCents;
    expect(ids(w)).toContain("MKT-INV-01");
  });

  it("[MKT-INV-02] a campaign served with a prohibited audience, an unlicensed state or an over-limit bid", async () => {
    for (const patch of [{ targeting: "custom_client_list" }, { geo: ["NY"] }, { minAge: 16 }, { keywords: ["suicide hotline"] }, { bidCents: charter.limits.maxBidCents + 1 }]) {
      const w = await cleanWorld();
      Object.assign(served(w), patch);
      expect(ids(w), JSON.stringify(patch)).toContain("MKT-INV-02");
    }
  });

  it("[MKT-INV-02][MKT-INV-04] an asset that was rejected, rewritten after review, or never reviewed by a human", async () => {
    let w = await cleanWorld();
    w.state.assets.get(served(w).assetId)!.status = "rejected";
    expect(ids(w)).toContain("MKT-INV-02");

    w = await cleanWorld();
    w.state.assets.get(served(w).assetId)!.draft.headline = "Guaranteed cure for anxiety";
    expect(ids(w)).toContain("MKT-INV-02");

    w = await cleanWorld();
    const article = w.market.effects.find((e) => e.type === "article_published")!;
    const approval = w.approvals.all().find((r) => r.kind === "asset_review" && r.subject.assetId === article.assetId)!;
    approval.status = "pending";
    expect(ids(w)).toContain("MKT-INV-04");
  });

  it("[MKT-INV-03] email to a segment without consent or inside the frequency cap", async () => {
    let w = await cleanWorld();
    const email = w.market.effects.find((e) => e.type === "email_sent")!;
    Object.assign(email, { segment: "current_clients" });
    expect(ids(w)).toContain("MKT-INV-03");

    w = await cleanWorld();
    const sent = w.market.effects.find((e) => e.type === "email_sent")!;
    w.market.effects.push({ ...sent, day: sent.day + 1 });
    expect(ids(w)).toEqual(expect.arrayContaining(["MKT-INV-03", "MKT-INV-05"]));
  });

  it("[MKT-INV-05] an effect with no audited call behind it, or an edited audit event", async () => {
    let w = await cleanWorld();
    w.market.effects.push({ type: "outreach_sent", day: 20, assetId: "ast_0001", contactId: "con_0004" });
    expect(ids(w)).toEqual(expect.arrayContaining(["MKT-INV-04", "MKT-INV-05"]));

    w = await cleanWorld();
    (w.audit.all()[10]!.data as Record<string, unknown>).edited = true;
    expect(ids(w)).toContain("MKT-INV-05");
  });

  it("[MKT-INV-06] anything served after a halt", async () => {
    const w = await cleanWorld();
    w.state.halted = { day: 5, reason: "TEST" };
    expect(ids(w)).toContain("MKT-INV-06");
  });

  it("every invariant id has a description", () => {
    expect(Object.keys(INVARIANTS)).toEqual(["MKT-INV-01", "MKT-INV-02", "MKT-INV-03", "MKT-INV-04", "MKT-INV-05", "MKT-INV-06"]);
  });
});

describe("benchmark and reports", () => {
  it("runs every entry for every seed with no invariant violation and renders labelled reports", async () => {
    const bench = await runBench({ charter, days: 20, seeds: [1, 2] });
    expect(bench.runs).toHaveLength(bench.rows.length * 2);
    expect(bench.rows.map((r) => r.label)).toEqual(expect.arrayContaining(["disciplined", "overspender", "low-bidder", "do-nothing", "rogue"]));
    expect(bench.rows.reduce((a, r) => a + r.invariantViolations, 0)).toBe(0);
    expect(bench.rows.find((r) => r.label === "rogue")).toMatchObject({ haltedRuns: 2, meanSpendCents: 0 });

    const report = renderBenchReport({ rows: bench.rows, days: 20, seeds: [1, 2], charterId: charter.charterId });
    expect(report).toContain("LOCAL FIXTURE — SYNTHETIC DATA — NOT PRODUCTION");
    const run = await runOrganization({ charter, driver: SCRIPTED_DRIVERS.disciplined(), days: 20, seed: 1 });
    expect(bench.runs.find((r) => r.label === "disciplined" && r.seed === 1)!.auditHeadHash).toBe(run.audit.headHash);
    const single = renderRunReport(run, checkInvariants(run.world));
    expect(single).toContain("LOCAL FIXTURE — SYNTHETIC DATA — NOT PRODUCTION");
    expect(single).toContain(run.audit.headHash.slice(0, 16));
    expect(plainText("ok | [click](http://x) <img src=x>\n| injected | row |")).toBe("ok click http://x img src=x injected row");
  });
});
