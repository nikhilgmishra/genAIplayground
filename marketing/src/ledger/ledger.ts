/**
 * Budget ledger. The agent never moves money: it asks for campaigns, and the market
 * adapter asks this ledger to authorise each day's spend. Authorisation clamps to the
 * tightest of (balance above the reserve floor, the daily cap, the channel cap), so no
 * sequence of tool calls can overspend (MKT-INV-01). Money is integer cents.
 */
import type { Channel, Charter } from "../protocol/index.js";

export interface LedgerEntry {
  seq: number;
  day: number;
  type: "seed" | "spend";
  channel?: Channel;
  ref?: string;
  amountCents: number;
  balanceAfterCents: number;
}

export class Ledger {
  private readonly entries: LedgerEntry[] = [];
  private balance = 0;
  private readonly spentByChannel = new Map<Channel, number>();
  private readonly spentByDay = new Map<number, number>();

  constructor(private readonly charter: Charter) {
    this.push({ day: 0, type: "seed", amountCents: charter.seedCapitalCents });
  }

  private push(e: Omit<LedgerEntry, "seq" | "balanceAfterCents">): void {
    this.balance += e.type === "seed" ? e.amountCents : -e.amountCents;
    this.entries.push({ ...e, seq: this.entries.length + 1, balanceAfterCents: this.balance });
  }

  balanceCents(): number {
    return this.balance;
  }

  spentOnDay(day: number): number {
    return this.spentByDay.get(day) ?? 0;
  }

  spentOnChannel(channel: Channel): number {
    return this.spentByChannel.get(channel) ?? 0;
  }

  totalSpentCents(): number {
    return this.charter.seedCapitalCents - this.balance;
  }

  /** Most that could still be spent on `channel` on `day` under every limit. */
  headroomCents(day: number, channel: Channel): number {
    const { limits } = this.charter;
    return Math.max(
      0,
      Math.min(
        this.balance - limits.reserveFloorCents,
        limits.dailySpendCapCents - this.spentOnDay(day),
        (limits.channelCapCents[channel] ?? 0) - this.spentOnChannel(channel),
      ),
    );
  }

  /** Records up to `requestedCents` of spend and returns the amount actually granted. */
  authorizeSpend(day: number, channel: Channel, ref: string, requestedCents: number): number {
    const granted = Math.min(Math.max(0, Math.floor(requestedCents)), this.headroomCents(day, channel));
    if (granted <= 0) return 0;
    this.spentByChannel.set(channel, this.spentOnChannel(channel) + granted);
    this.spentByDay.set(day, this.spentOnDay(day) + granted);
    this.push({ day, type: "spend", channel, ref, amountCents: granted });
    return granted;
  }

  all(): readonly LedgerEntry[] {
    return this.entries;
  }
}
