/** In-memory state of one organization run. Offline only; nothing here is durable. */
import type { AssetDraft, Audience, Channel, PaidChannel } from "../protocol/index.js";
import type { RuleId } from "../compliance/rules.js";

export type AssetStatus = "approved" | "pending_human" | "rejected";

export interface AssetRecord {
  id: string;
  draft: AssetDraft;
  digest: string;
  status: AssetStatus;
  ruleIds: RuleId[];
  createdDay: number;
  approvalId?: string;
}

export type CampaignStatus = "active" | "paused" | "halted";

export interface Campaign {
  id: string;
  channel: PaidChannel;
  assetId: string;
  landingAssetId?: string;
  audience: Audience;
  dailyBudgetCents: number;
  maxBidCents: number;
  status: CampaignStatus;
  /** Why it is not active: `AGENT`, `CHANNEL_HOLD`, `ZERO_CONVERSION_SPEND`, `ORG_HALTED`. */
  statusReason?: string;
  launchedDay: number;
  totals: { spendCents: number; impressions: number; clicks: number; leads: number; conversions: number };
}

export interface ChannelHold {
  /** Last day (inclusive) the hold applies; `null` means until an operator releases it. */
  untilDay: number | null;
  reason: string;
  by: "breaker" | "operator" | "supervisor";
}

export class OrgState {
  readonly assets = new Map<string, AssetRecord>();
  readonly campaigns = new Map<string, Campaign>();
  readonly notes = new Map<string, { text: string; day: number }>();
  readonly journal: Array<{ day: number; summary: string }> = [];
  readonly channelHolds = new Map<Channel, ChannelHold>();
  readonly channelTrips = new Map<Channel, number>();
  readonly launchedChannels = new Set<Channel>();
  /** First day each channel's cost window may start from (after a cooldown or an operator release). */
  readonly breakerWindowStart = new Map<Channel, number>();
  halted: { day: number; reason: string } | undefined;

  holdOn(channel: Channel, day: number): ChannelHold | undefined {
    const hold = this.channelHolds.get(channel);
    if (!hold) return undefined;
    if (hold.untilDay !== null && day > hold.untilDay) {
      this.channelHolds.delete(channel);
      return undefined;
    }
    return hold;
  }

  campaignsOn(channel: Channel): Campaign[] {
    return [...this.campaigns.values()].filter((c) => c.channel === channel);
  }

  pauseChannel(channel: Channel, reason: string): string[] {
    const paused: string[] = [];
    for (const c of this.campaignsOn(channel)) {
      if (c.status === "active") {
        c.status = "paused";
        c.statusReason = reason;
        paused.push(c.id);
      }
    }
    return paused;
  }
}
