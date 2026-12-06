/**
 * The human side of the approval queue.
 *
 * `SimulatedOperatorFixture` is a LOCAL FIXTURE standing in for the marketing lead,
 * legal and clinical reviewers so the organization can run offline. Its decisions are
 * a fixed policy, not human judgement, and nothing it approves is approved in any real
 * sense. A live deployment has no automatic operator: decisions come from signed human
 * approval records (platform ADR-0010), which is a prerequisite (MKT-PRQ-05).
 */
import type { AuditLog } from "../audit/audit-log.js";
import type { ApprovalQueue, ApprovalRequest } from "./queue.js";

export interface Operator {
  readonly kind: "local_fixture" | "live";
  readonly name: string;
  /** Called at the start of each day, before the agent acts. */
  review(day: number, queue: ApprovalQueue, audit: AuditLog): void;
}

export interface SimulatedOperatorOptions {
  /** Requests decided per day: a human reviewer is a bottleneck, and the run should show it. */
  capacityPerDay: number;
  /** Largest daily budget this fixture will approve for one campaign. */
  maxApprovedDailyBudgetCents: number;
}

const SPECIALIST_RULES = new Set(["MKT-C04", "MKT-C09", "MKT-C14"]);

export class SimulatedOperatorFixture implements Operator {
  readonly kind = "local_fixture" as const;
  readonly name = "SIMULATED OPERATOR (LOCAL FIXTURE)";

  constructor(private readonly options: SimulatedOperatorOptions = { capacityPerDay: 6, maxApprovedDailyBudgetCents: 60_000 }) {}

  review(day: number, queue: ApprovalQueue, audit: AuditLog): void {
    const due = queue.pending().filter((r) => r.requestedDay < day);
    for (const request of due.slice(0, this.options.capacityPerDay)) {
      const { status, reasonCode } = this.decide(request);
      queue.decide(request.id, status, this.name, day, reasonCode);
      audit.append(day, "operator", "approval.decided", { approvalId: request.id, kind: request.kind, status, reasonCode, fixture: true });
    }
  }

  private decide(request: ApprovalRequest): { status: "approved" | "denied"; reasonCode: string } {
    switch (request.kind) {
      case "asset_review": {
        const ruleIds = (request.subject.ruleIds as string[] | undefined) ?? [];
        return ruleIds.some((id) => SPECIALIST_RULES.has(id))
          ? { status: "denied", reasonCode: "SPECIALIST_REVIEW_NOT_IN_PILOT" }
          : { status: "approved", reasonCode: "FIXTURE_POLICY_APPROVED" };
      }
      case "campaign_launch":
      case "budget_increase": {
        const budget = Number(request.subject.dailyBudgetCents ?? 0);
        return budget <= this.options.maxApprovedDailyBudgetCents
          ? { status: "approved", reasonCode: "FIXTURE_POLICY_APPROVED" }
          : { status: "denied", reasonCode: "DAILY_BUDGET_ABOVE_PILOT_COMFORT" };
      }
      case "partner_outreach":
      case "human_task":
        return { status: "approved", reasonCode: "FIXTURE_POLICY_APPROVED" };
    }
  }
}
