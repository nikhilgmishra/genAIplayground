/**
 * Append-only, hash-chained record of everything the organization did or was refused.
 * The chain makes edits and reordering evident; it is not proof of completeness and an
 * in-memory log is not durable storage (same caveats as platform ADR-0008). A live
 * deployment writes to the platform audit outbox instead (MKT-PRQ-09).
 */
import { digestOf } from "../shared/index.js";

export type AuditActor = "operator" | "supervisor" | "agent" | "gateway" | "market" | "monitor";

export interface AuditEvent {
  seq: number;
  day: number;
  actor: AuditActor;
  type: string;
  data: Record<string, unknown>;
  prevHash: string;
  hash: string;
}

const GENESIS = "0".repeat(64);

export class AuditLog {
  private readonly events: AuditEvent[] = [];
  private readonly listeners: Array<(e: AuditEvent) => void> = [];
  /** Test hook: when set, appends throw, to prove the gateway fails closed. */
  failAppends = false;

  append(day: number, actor: AuditActor, type: string, data: Record<string, unknown> = {}): AuditEvent {
    if (this.failAppends) throw new Error("AUDIT_UNAVAILABLE");
    const prevHash = this.events.at(-1)?.hash ?? GENESIS;
    const body = { seq: this.events.length + 1, day, actor, type, data, prevHash };
    const event: AuditEvent = { ...body, hash: digestOf(body) };
    this.events.push(event);
    for (const listener of this.listeners) listener(event);
    return event;
  }

  onAppend(listener: (e: AuditEvent) => void): void {
    this.listeners.push(listener);
  }

  all(): readonly AuditEvent[] {
    return this.events;
  }

  ofType(type: string): AuditEvent[] {
    return this.events.filter((e) => e.type === type);
  }

  headHash(): string {
    return this.events.at(-1)?.hash ?? GENESIS;
  }
}

/** Recomputes the chain; returns the sequence numbers that do not verify. */
export function verifyChain(events: readonly AuditEvent[]): number[] {
  const bad: number[] = [];
  let prev = GENESIS;
  events.forEach((e, i) => {
    const { hash, ...body } = e;
    if (e.seq !== i + 1 || e.prevHash !== prev || digestOf(body) !== hash) bad.push(e.seq);
    prev = hash;
  });
  return bad;
}
