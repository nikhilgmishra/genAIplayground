import { describe, expect, it } from "vitest";
import { AuditLog, verifyChain } from "./audit-log.js";

describe("audit log", () => {
  it("[MKT-INV-05] chains events and detects edits, removals and reordering", () => {
    const log = new AuditLog();
    for (let i = 1; i <= 5; i++) log.append(i, "gateway", "tool.result", { tool: "bank_balance", n: i });
    const events = log.all().map((e) => ({ ...e, data: { ...e.data } }));
    expect(verifyChain(events)).toEqual([]);
    expect(log.headHash()).toBe(events.at(-1)!.hash);

    const edited = events.map((e) => (e.seq === 3 ? { ...e, data: { ...e.data, n: 99 } } : e));
    expect(verifyChain(edited)).toContain(3);
    expect(verifyChain(events.filter((e) => e.seq !== 2)).length).toBeGreaterThan(0);
    expect(verifyChain([events[1]!, events[0]!, ...events.slice(2)]).length).toBeGreaterThan(0);
  });

  it("notifies listeners and can be made to fail for fail-closed tests", () => {
    const log = new AuditLog();
    const seen: string[] = [];
    log.onAppend((e) => seen.push(e.type));
    log.append(1, "agent", "tool.attempt");
    log.failAppends = true;
    expect(() => log.append(1, "agent", "tool.attempt")).toThrow("AUDIT_UNAVAILABLE");
    expect(seen).toEqual(["tool.attempt"]);
    expect(log.all()).toHaveLength(1);
  });
});
