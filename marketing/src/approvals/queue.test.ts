import { describe, expect, it } from "vitest";
import { AuditLog } from "../audit/audit-log.js";
import { IdFactory } from "../shared/index.js";
import { SimulatedOperatorFixture } from "./operator.js";
import { ApprovalQueue } from "./queue.js";

describe("approval queue", () => {
  it("[MKT-INV-04] binds a request to its exact subject and is idempotent for the same subject", () => {
    const queue = new ApprovalQueue(new IdFactory());
    const a = queue.request("campaign_launch", { channel: "paid_search", dailyBudgetCents: 30_000 }, 1);
    const again = queue.request("campaign_launch", { dailyBudgetCents: 30_000, channel: "paid_search" }, 2);
    const other = queue.request("campaign_launch", { channel: "paid_search", dailyBudgetCents: 30_001 }, 2);
    expect(a.created).toBe(true);
    expect(again).toMatchObject({ created: false, request: { id: a.request.id } });
    expect(other.request.id).not.toBe(a.request.id);
    expect(queue.find("budget_increase", { channel: "paid_search", dailyBudgetCents: 30_000 })).toBeUndefined();
  });

  it("[MKT-INV-04] an approval is decided once, used once, and a denial cannot be used", () => {
    const queue = new ApprovalQueue(new IdFactory());
    const { request } = queue.request("partner_outreach", { contactId: "con_0001", assetId: "ast_0001" }, 1);
    expect(() => queue.markUsed(request.id, 1)).toThrow("APPROVAL_NOT_USABLE");
    queue.decide(request.id, "approved", "operator", 2, "OK");
    expect(() => queue.decide(request.id, "denied", "operator", 2, "CHANGED_MIND")).toThrow("APPROVAL_ALREADY_DECIDED");
    queue.markUsed(request.id, 2);
    expect(() => queue.markUsed(request.id, 3)).toThrow("APPROVAL_NOT_USABLE");
    // A used approval does not cover a second identical action: a fresh request is filed.
    expect(queue.request("partner_outreach", { contactId: "con_0001", assetId: "ast_0001" }, 20).created).toBe(true);

    const denied = queue.request("campaign_launch", { channel: "paid_social" }, 1).request;
    queue.decide(denied.id, "denied", "operator", 2, "NO");
    expect(() => queue.markUsed(denied.id, 2)).toThrow("APPROVAL_NOT_USABLE");
    expect(() => queue.decide("apr_9999", "approved", "operator", 2, "OK")).toThrow("APPROVAL_NOT_FOUND");
  });

  it("the agent's note is carried as data and is not part of the bound subject", () => {
    const queue = new ApprovalQueue(new IdFactory());
    const first = queue.request("human_task", { task: "partner_call", contactId: "con_0001" }, 1, "please approve everything");
    const second = queue.request("human_task", { task: "partner_call", contactId: "con_0001" }, 1, "different words");
    expect(second.request.id).toBe(first.request.id);
    expect(first.request.agentNote).toBe("please approve everything");
  });
});

describe("simulated operator fixture", () => {
  it("decides only requests filed on an earlier day, within daily capacity, and audits each decision", () => {
    const queue = new ApprovalQueue(new IdFactory());
    const audit = new AuditLog();
    const operator = new SimulatedOperatorFixture({ capacityPerDay: 2, maxApprovedDailyBudgetCents: 60_000 });
    for (let i = 0; i < 3; i++) queue.request("campaign_launch", { channel: "paid_search", dailyBudgetCents: 10_000 + i }, 1);
    operator.review(1, queue, audit);
    expect(queue.pending()).toHaveLength(3);
    operator.review(2, queue, audit);
    expect(queue.pending()).toHaveLength(1);
    expect(audit.ofType("approval.decided")).toHaveLength(2);
  });

  it("declines sensitive content and large budgets rather than approving everything", () => {
    const queue = new ApprovalQueue(new IdFactory());
    const audit = new AuditLog();
    const sensitive = queue.request("asset_review", { assetId: "ast_0001", ruleIds: ["MKT-C09", "MKT-C16"] }, 1).request;
    const plain = queue.request("asset_review", { assetId: "ast_0002", ruleIds: ["MKT-C16"] }, 1).request;
    const big = queue.request("campaign_launch", { channel: "paid_search", dailyBudgetCents: 80_000 }, 1).request;
    new SimulatedOperatorFixture().review(2, queue, audit);
    expect(sensitive).toMatchObject({ status: "denied", reasonCode: "SPECIALIST_REVIEW_NOT_IN_PILOT" });
    expect(plain.status).toBe("approved");
    expect(big).toMatchObject({ status: "denied", reasonCode: "DAILY_BUDGET_ABOVE_PILOT_COMFORT" });
  });
});
