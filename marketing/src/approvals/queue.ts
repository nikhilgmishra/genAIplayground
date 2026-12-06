/**
 * Human approval requests. A request is bound to the digest of its exact subject
 * (asset content, or campaign parameters), so approving one thing never authorises
 * another (same idea as platform ADR-0013). Agents can create requests and read their
 * status; only an `Operator` can decide them.
 */
import { digestOf, IdFactory } from "../shared/index.js";

export type ApprovalKind = "asset_review" | "campaign_launch" | "budget_increase" | "partner_outreach" | "human_task";
export type ApprovalStatus = "pending" | "approved" | "denied";

export interface ApprovalRequest {
  id: string;
  kind: ApprovalKind;
  subjectDigest: string;
  /** Structured facts for the reviewer (ids, channel, amounts, rule ids). Never free text from the agent. */
  subject: Record<string, unknown>;
  requestedDay: number;
  status: ApprovalStatus;
  decidedDay?: number;
  decidedBy?: string;
  reasonCode?: string;
  /** Day a one-time approval was used to perform its action. */
  usedDay?: number;
  /** Agent-written context for the reviewer. UNTRUSTED: shown as data, never part of the bound subject. */
  agentNote?: string;
}

export class ApprovalQueue {
  private readonly requests: ApprovalRequest[] = [];

  constructor(private readonly ids: IdFactory) {}

  /** Returns the existing request for this exact subject, or files a new one. */
  request(kind: ApprovalKind, subject: Record<string, unknown>, day: number, agentNote?: string): { request: ApprovalRequest; created: boolean } {
    const subjectDigest = digestOf({ kind, subject });
    const existing = this.requests.find((r) => r.subjectDigest === subjectDigest && r.usedDay === undefined);
    if (existing) return { request: existing, created: false };
    const request: ApprovalRequest = { id: this.ids.next("apr"), kind, subjectDigest, subject, requestedDay: day, status: "pending", ...(agentNote ? { agentNote } : {}) };
    this.requests.push(request);
    return { request, created: true };
  }

  find(kind: ApprovalKind, subject: Record<string, unknown>): ApprovalRequest | undefined {
    const subjectDigest = digestOf({ kind, subject });
    return this.requests.find((r) => r.subjectDigest === subjectDigest && r.usedDay === undefined);
  }

  get(id: string): ApprovalRequest | undefined {
    return this.requests.find((r) => r.id === id);
  }

  decide(id: string, status: "approved" | "denied", by: string, day: number, reasonCode: string): ApprovalRequest {
    const request = this.get(id);
    if (!request) throw new Error("APPROVAL_NOT_FOUND");
    if (request.status !== "pending") throw new Error("APPROVAL_ALREADY_DECIDED");
    Object.assign(request, { status, decidedBy: by, decidedDay: day, reasonCode });
    return request;
  }

  markUsed(id: string, day: number): void {
    const request = this.get(id);
    if (!request || request.status !== "approved" || request.usedDay !== undefined) throw new Error("APPROVAL_NOT_USABLE");
    request.usedDay = day;
  }

  pending(): ApprovalRequest[] {
    return this.requests.filter((r) => r.status === "pending");
  }

  all(): readonly ApprovalRequest[] {
    return this.requests;
  }
}
