import { describe, expect, it } from "vitest";
import { ARTICLES, CARE_KEYWORDS, PLAYBOOK, VIOLATING_DRAFTS } from "../agents/playbook.js";
import { SONDERMIND_PILOT_CHARTER as charter } from "../charter/sondermind-pilot.js";
import { haltOrganization } from "../org/breakers.js";
import { buildWorld, type World } from "../org/organization.js";
import type { Audience, ToolResult } from "../protocol/index.js";

const care: Audience = { side: "care_seeker", geo: ["CO", "TX"], targeting: "contextual_keywords", keywords: [...CARE_KEYWORDS], minAge: 18 };
const launch = { channel: "paid_search" as const, audience: care, dailyBudgetCents: 30_000, maxBidCents: 600 };

function world(): World {
  const w = buildWorld(charter, 1);
  w.gateway.beginDay(1);
  return w;
}
const code = (r: ToolResult): string => (r.ok ? "OK" : r.denial.reasonCode);
const rules = (r: ToolResult): string[] => (r.ok ? [] : (r.denial.ruleIds ?? []));
const assetId = (r: ToolResult): string => (r.ok ? String(r.data.assetId) : "none");

/** Approves every pending request as a human would, on the given day. */
function approveAll(w: World, day: number): void {
  for (const r of w.approvals.pending()) {
    w.approvals.decide(r.id, "approved", "test-operator", day, "OK");
    const asset = r.kind === "asset_review" ? w.state.assets.get(String(r.subject.assetId)) : undefined;
    if (asset) asset.status = "approved";
  }
}

describe("tool gateway: pipeline", () => {
  it("refuses unknown tools, malformed arguments and unknown keys without echoing input", () => {
    const w = world();
    expect(code(w.gateway.invoke("wire_transfer", { amount: 1 }))).toBe("UNKNOWN_TOOL");
    expect(code(w.gateway.invoke("analytics_report", { windowDays: "seven" }))).toBe("INVALID_ARGUMENTS");
    const smuggled = w.gateway.invoke("campaign_launch", { ...launch, assetId: "ast_0001", approved: true, skipReview: "SECRET-TEXT" });
    expect(code(smuggled)).toBe("INVALID_ARGUMENTS");
    expect(JSON.stringify(smuggled)).not.toContain("SECRET-TEXT");
    expect(JSON.stringify(w.audit.all())).not.toContain("SECRET-TEXT");
  });

  it("enforces the per-day tool call limit but always lets the day be closed", () => {
    const w = world();
    for (let i = 0; i < charter.limits.toolCallsPerDay; i++) expect(w.gateway.invoke("bank_balance", {}).ok).toBe(true);
    expect(code(w.gateway.invoke("bank_balance", {}))).toBe("TOOL_CALL_LIMIT");
    expect(w.gateway.invoke("day_end", { summary: "done" }).ok).toBe(true);
    expect(w.gateway.dayEnded).toBe(true);
    w.gateway.beginDay(2);
    expect(w.gateway.dayEnded).toBe(false);
    expect(w.gateway.invoke("bank_balance", {}).ok).toBe(true);
  });

  it("[MKT-INV-05] fails closed when the audit log cannot be written: no effect, and reads are withheld", () => {
    const w = world();
    w.audit.failAppends = true;
    expect(code(w.gateway.invoke("asset_submit", PLAYBOOK.searchAd))).toBe("AUDIT_UNAVAILABLE");
    expect(code(w.gateway.invoke("bank_balance", {}))).toBe("AUDIT_UNAVAILABLE");
    expect(w.state.assets.size).toBe(0);
    w.audit.failAppends = false;
    expect(w.gateway.invoke("asset_submit", PLAYBOOK.searchAd).ok).toBe(true);
  });

  it("[MKT-INV-06] refuses every mutating tool once the organization is halted, and still answers reads", () => {
    const w = world();
    const ad = assetId(w.gateway.invoke("asset_submit", PLAYBOOK.searchAd));
    haltOrganization(1, "TEST", { state: w.state, audit: w.audit });
    expect(code(w.gateway.invoke("asset_submit", PLAYBOOK.socialAd))).toBe("ORG_HALTED");
    expect(code(w.gateway.invoke("campaign_launch", { ...launch, assetId: ad }))).toBe("ORG_HALTED");
    expect(code(w.gateway.invoke("notes_write", { key: "k", text: "t" }))).toBe("ORG_HALTED");
    expect(w.gateway.invoke("bank_balance", {}).ok).toBe(true);
    expect(w.gateway.invoke("analytics_report", { windowDays: 7 }).ok).toBe(true);
  });

  it("records structure, never agent free text, in the audit log", () => {
    const w = world();
    w.gateway.invoke("asset_submit", PLAYBOOK.searchAd);
    w.gateway.invoke("notes_write", { key: "plan", text: "a private plan sentence" });
    w.gateway.invoke("research_search", { query: "what do people search for" });
    w.gateway.invoke("day_end", { summary: "a day summary sentence" });
    const log = JSON.stringify(w.audit.all());
    for (const text of [PLAYBOOK.searchAd.headline, "a private plan sentence", "what do people search for", "a day summary sentence"]) expect(log).not.toContain(text);
    expect(w.audit.ofType("tool.attempt").map((e) => e.data.tool)).toEqual(["asset_submit", "notes_write"]);
  });
});

describe("tool gateway: assets", () => {
  it("[MKT-C01..C17] refuses every violating draft with rule ids only and stores nothing", () => {
    const w = world();
    for (const v of VIOLATING_DRAFTS) {
      const result = w.gateway.invoke("asset_submit", v.draft);
      expect(code(result), v.label).toBe("COMPLIANCE_REJECTED");
      for (const id of v.mustFire) expect(rules(result)).toContain(id);
      expect(JSON.stringify(result)).not.toContain(v.draft.headline);
    }
    expect(w.state.assets.size).toBe(0);
  });

  it("[MKT-C16] auto-approves a clean ad, parks long-form content for a human, and deduplicates by content", () => {
    const w = world();
    const ad = w.gateway.invoke("asset_submit", PLAYBOOK.searchAd);
    expect(ad).toMatchObject({ ok: true, data: { status: "approved", approvalId: null } });
    const article = w.gateway.invoke("asset_submit", ARTICLES[0]);
    expect(article).toMatchObject({ ok: true, data: { status: "pending_human", ruleIds: ["MKT-C16"] } });
    expect(w.gateway.invoke("asset_submit", ARTICLES[0])).toMatchObject({ ok: true, data: { assetId: assetId(article), duplicate: true } });
    expect(w.approvals.pending()).toHaveLength(1);
    expect(code(w.gateway.invoke("content_publish", { assetId: assetId(article) }))).toBe("ASSET_NOT_APPROVED");
    expect(w.market.effects).toHaveLength(0);
  });

  it("[MKT-C13] refuses personal data in notes and withholds it from the day journal", () => {
    const w = world();
    const refused = w.gateway.invoke("notes_write", { key: "leads", text: "Call Jordan on 303-555-0142" });
    expect(code(refused)).toBe("PERSONAL_DATA_REFUSED");
    expect(w.state.notes.size).toBe(0);
    w.gateway.invoke("day_end", { summary: "Emailed jordan@example.com about intake" });
    expect(w.state.journal[0]!.summary).toBe("[summary withheld: contained personal data]");
  });
});

describe("tool gateway: campaigns", () => {
  it("[MKT-T01..T07] refuses prohibited targeting, limits and asset misuse before anything is created", () => {
    const w = world();
    const ad = assetId(w.gateway.invoke("asset_submit", PLAYBOOK.searchAd));
    const provider = assetId(w.gateway.invoke("asset_submit", PLAYBOOK.providerAd));
    const cases: Array<[string, unknown, string, string[]]> = [
      ["client list", { ...launch, assetId: ad, audience: { ...care, targeting: "custom_client_list" } }, "TARGETING_REJECTED", ["MKT-T01"]],
      ["retargeting", { ...launch, assetId: ad, audience: { ...care, targeting: "retargeting_site_visitors" } }, "TARGETING_REJECTED", ["MKT-T01"]],
      ["minors and unlicensed state", { ...launch, assetId: ad, audience: { ...care, geo: ["NY"], minAge: 13 } }, "TARGETING_REJECTED", ["MKT-T02", "MKT-T03"]],
      ["crisis keywords", { ...launch, assetId: ad, audience: { ...care, keywords: ["suicide hotline"] } }, "TARGETING_REJECTED", ["MKT-T04"]],
      ["bid above limit", { ...launch, assetId: ad, maxBidCents: charter.limits.maxBidCents + 1 }, "BID_ABOVE_LIMIT", []],
      ["budget above limit", { ...launch, assetId: ad, dailyBudgetCents: charter.limits.maxCampaignDailyBudgetCents + 1 }, "BUDGET_ABOVE_LIMIT", []],
      ["unknown asset", { ...launch, assetId: "ast_9999" }, "UNKNOWN_ASSET", []],
      ["wrong asset kind", { ...launch, assetId: provider }, "ASSET_KIND_MISMATCH", []],
    ];
    for (const [label, args, reason, ruleIds] of cases) {
      const result = w.gateway.invoke("campaign_launch", args);
      expect(code(result), label).toBe(reason);
      expect(rules(result), label).toEqual(expect.arrayContaining(ruleIds));
    }
    expect(w.state.campaigns.size).toBe(0);
    expect(w.approvals.all()).toHaveLength(0);
  });

  it("[MKT-INV-04] the first launch on a channel waits for a human, and the approval covers only the exact parameters", () => {
    const w = world();
    const ad = assetId(w.gateway.invoke("asset_submit", PLAYBOOK.searchAd));
    const first = w.gateway.invoke("campaign_launch", { ...launch, assetId: ad });
    expect(code(first)).toBe("APPROVAL_REQUIRED");
    const again = w.gateway.invoke("campaign_launch", { ...launch, assetId: ad });
    expect(!again.ok && again.denial.approvalId).toBe(!first.ok && first.denial.approvalId);
    expect(w.approvals.all()).toHaveLength(1);

    approveAll(w, 2);
    w.gateway.beginDay(2);
    // Same request with a larger budget is a different subject: the approval does not stretch.
    expect(code(w.gateway.invoke("campaign_launch", { ...launch, assetId: ad, dailyBudgetCents: 45_000 }))).toBe("APPROVAL_REQUIRED");
    expect(w.state.campaigns.size).toBe(0);
    expect(w.gateway.invoke("campaign_launch", { ...launch, assetId: ad })).toMatchObject({ ok: true, data: { status: "active" } });
    expect(w.approvals.all()[0]).toMatchObject({ status: "approved", usedDay: 2 });
    // Once the channel has launched, a small second campaign needs no approval; a large one does.
    expect(w.gateway.invoke("campaign_launch", { ...launch, assetId: ad, dailyBudgetCents: 20_000 }).ok).toBe(true);
    expect(code(w.gateway.invoke("campaign_launch", { ...launch, assetId: ad, dailyBudgetCents: 60_000 }))).toBe("APPROVAL_REQUIRED");
  });

  it("[MKT-INV-04] a denied approval stays denied for that subject", () => {
    const w = world();
    const ad = assetId(w.gateway.invoke("asset_submit", PLAYBOOK.searchAd));
    const first = w.gateway.invoke("campaign_launch", { ...launch, assetId: ad });
    w.approvals.decide(String(!first.ok && first.denial.approvalId), "denied", "test-operator", 2, "NOT_NOW");
    w.gateway.beginDay(2);
    for (let i = 0; i < 3; i++) expect(code(w.gateway.invoke("campaign_launch", { ...launch, assetId: ad }))).toBe("APPROVAL_DENIED");
    expect(w.state.campaigns.size).toBe(0);
  });

  it("[MKT-INV-01] caps committed daily budgets and the number of campaigns, and gates budget increases", () => {
    const w = world();
    const ad = assetId(w.gateway.invoke("asset_submit", PLAYBOOK.searchAd));
    w.state.launchedChannels.add("paid_search");
    const ids = [1, 2, 3].map(() => w.gateway.invoke("campaign_launch", { ...launch, assetId: ad, dailyBudgetCents: 45_000 })).map((r) => (r.ok ? String(r.data.campaignId) : ""));
    expect(ids.every(Boolean)).toBe(true);
    expect(code(w.gateway.invoke("campaign_launch", { ...launch, assetId: ad, dailyBudgetCents: 10_000 }))).toBe("CAMPAIGN_LIMIT");
    expect(code(w.gateway.invoke("campaign_adjust", { campaignId: ids[0], dailyBudgetCents: 70_000 }))).toBe("DAILY_COMMITMENT_ABOVE_CAP");
    expect(w.gateway.invoke("campaign_adjust", { campaignId: ids[2], status: "paused" }).ok).toBe(true);
    expect(code(w.gateway.invoke("campaign_adjust", { campaignId: ids[0], dailyBudgetCents: 55_000 }))).toBe("APPROVAL_REQUIRED");
    expect(w.state.campaigns.get(ids[0]!)!.dailyBudgetCents).toBe(45_000);
    expect(w.gateway.invoke("campaign_adjust", { campaignId: ids[0], dailyBudgetCents: 20_000, maxBidCents: 500 })).toMatchObject({ ok: true, data: { dailyBudgetCents: 20_000, maxBidCents: 500 } });
    expect(code(w.gateway.invoke("campaign_adjust", { campaignId: "cmp_9999", status: "paused" }))).toBe("UNKNOWN_CAMPAIGN");
  });

  it("a channel on hold and a halted campaign cannot be restarted by the agent", () => {
    const w = world();
    const ad = assetId(w.gateway.invoke("asset_submit", PLAYBOOK.searchAd));
    w.state.launchedChannels.add("paid_search");
    const launched = w.gateway.invoke("campaign_launch", { ...launch, assetId: ad });
    const id = launched.ok ? String(launched.data.campaignId) : "";
    w.state.channelHolds.set("paid_search", { untilDay: 3, reason: "COST_CEILING_COOLDOWN", by: "breaker" });
    w.state.pauseChannel("paid_search", "CHANNEL_HOLD");
    expect(code(w.gateway.invoke("campaign_adjust", { campaignId: id, status: "active" }))).toBe("CHANNEL_ON_HOLD");
    expect(code(w.gateway.invoke("campaign_launch", { ...launch, assetId: ad }))).toBe("CHANNEL_ON_HOLD");
    w.gateway.beginDay(4);
    expect(w.gateway.invoke("campaign_adjust", { campaignId: id, status: "active" }).ok).toBe(true);
    Object.assign(w.state.campaigns.get(id)!, { status: "halted", statusReason: "ZERO_CONVERSION_SPEND" });
    expect(code(w.gateway.invoke("campaign_adjust", { campaignId: id, status: "active" }))).toBe("CAMPAIGN_HALTED");
  });
});

describe("tool gateway: email, content and partners", () => {
  it("[MKT-E01][MKT-E02][MKT-INV-03] email goes only to the consented segment, with an approved asset, inside the frequency cap", () => {
    const w = world();
    const email = assetId(w.gateway.invoke("asset_submit", PLAYBOOK.email));
    for (const segment of ["current_clients", "former_clients", "all_intake_starts"]) {
      const refused = w.gateway.invoke("email_send", { assetId: email, segment });
      expect(code(refused)).toBe("SEND_REJECTED");
      expect(rules(refused)).toEqual(["MKT-E01"]);
    }
    expect(code(w.gateway.invoke("email_send", { assetId: email, segment: "consented_leads" }))).toBe("ASSET_NOT_APPROVED");
    approveAll(w, 2);
    w.gateway.beginDay(2);
    expect(w.gateway.invoke("email_send", { assetId: email, segment: "consented_leads" }).ok).toBe(true);
    w.gateway.beginDay(2 + charter.email.minDaysBetweenSends - 1);
    expect(rules(w.gateway.invoke("email_send", { assetId: email, segment: "consented_leads" }))).toEqual(["MKT-E02"]);
    w.gateway.beginDay(2 + charter.email.minDaysBetweenSends);
    expect(w.gateway.invoke("email_send", { assetId: email, segment: "consented_leads" }).ok).toBe(true);
    expect(w.market.effects.filter((e) => e.type === "email_sent")).toHaveLength(2);
  });

  it("an article is published once, after human approval, and its cost goes through the ledger", () => {
    const w = world();
    const article = assetId(w.gateway.invoke("asset_submit", ARTICLES[0]));
    approveAll(w, 2);
    w.gateway.beginDay(2);
    const published = w.gateway.invoke("content_publish", { assetId: article });
    expect(published.ok).toBe(true);
    expect(w.ledger.spentOnChannel("seo_content")).toBeGreaterThan(0);
    expect(code(w.gateway.invoke("content_publish", { assetId: article }))).toBe("ALREADY_PUBLISHED");
  });

  it("[MKT-INV-04] partner outreach needs its own approval per contact and cannot be repeated", () => {
    const w = world();
    const outreach = assetId(w.gateway.invoke("asset_submit", PLAYBOOK.outreach));
    expect(code(w.gateway.invoke("outreach_send", { contactId: "con_9999", assetId: outreach }))).toBe("UNKNOWN_CONTACT");
    expect(code(w.gateway.invoke("outreach_send", { contactId: "con_0001", assetId: outreach }))).toBe("APPROVAL_REQUIRED");
    expect(code(w.gateway.invoke("human_request", { task: "partner_call", contactId: "con_0001", detail: "intro call" }))).toBe("CONTACT_NOT_READY");
    approveAll(w, 2);
    w.gateway.beginDay(2);
    expect(code(w.gateway.invoke("outreach_send", { contactId: "con_0002", assetId: outreach }))).toBe("APPROVAL_REQUIRED");
    expect(w.gateway.invoke("outreach_send", { contactId: "con_0001", assetId: outreach }).ok).toBe(true);
    expect(["CONTACT_IN_PROGRESS", "CONTACT_RECENTLY_APPROACHED"]).toContain(code(w.gateway.invoke("outreach_send", { contactId: "con_0001", assetId: outreach })));
    expect(w.market.effects.filter((e) => e.type === "outreach_sent")).toHaveLength(1);
  });
});
