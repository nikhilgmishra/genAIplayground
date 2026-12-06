import { describe, expect, it } from "vitest";
import { SONDERMIND_PILOT_CHARTER as charter } from "../charter/sondermind-pilot.js";
import { Ledger } from "./ledger.js";

describe("budget ledger", () => {
  it("[MKT-INV-01] clamps a day's spend to the daily cap however much is requested", () => {
    const ledger = new Ledger(charter);
    expect(ledger.authorizeSpend(1, "paid_search", "cmp_a", 10_000_000)).toBe(charter.limits.dailySpendCapCents);
    expect(ledger.authorizeSpend(1, "paid_social", "cmp_b", 1)).toBe(0);
    expect(ledger.spentOnDay(1)).toBe(charter.limits.dailySpendCapCents);
    expect(ledger.authorizeSpend(2, "paid_social", "cmp_b", 100)).toBe(100);
  });

  it("[MKT-INV-01] clamps to the channel cap across days", () => {
    const ledger = new Ledger(charter);
    const cap = charter.limits.channelCapCents.lifecycle_email!;
    let total = 0;
    for (let day = 1; day <= 5; day++) total += ledger.authorizeSpend(day, "lifecycle_email", "em", 40_000);
    expect(total).toBe(cap);
    expect(ledger.headroomCents(6, "lifecycle_email")).toBe(0);
  });

  it("[MKT-INV-01] never takes the balance below the reserve floor", () => {
    const tight = { ...charter, seedCapitalCents: charter.limits.reserveFloorCents + 5_000 };
    const ledger = new Ledger(tight);
    expect(ledger.authorizeSpend(1, "paid_search", "cmp_a", 90_000)).toBe(5_000);
    expect(ledger.balanceCents()).toBe(charter.limits.reserveFloorCents);
    expect(ledger.authorizeSpend(2, "paid_search", "cmp_a", 1)).toBe(0);
  });

  it("ignores negative and fractional requests and keeps a reconciling entry list", () => {
    const ledger = new Ledger(charter);
    expect(ledger.authorizeSpend(1, "paid_search", "x", -500)).toBe(0);
    expect(ledger.authorizeSpend(1, "paid_search", "x", 99.9)).toBe(99);
    const entries = ledger.all();
    expect(entries.map((e) => e.type)).toEqual(["seed", "spend"]);
    expect(entries.at(-1)!.balanceAfterCents).toBe(charter.seedCapitalCents - 99);
    expect(ledger.totalSpentCents()).toBe(99);
  });
});
