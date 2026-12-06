/**
 * Stop conditions. Andon Labs' MMM-Bench found agents burning most of their capital on
 * ads that did not convert; the fix is not a smarter agent but a rule that does not depend
 * on the agent at all. These run after each simulated day:
 *
 *  - a campaign that has spent `zeroConversionSpendCents` without one conversion is halted;
 *  - a channel whose cost per conversion over the trailing window is above its ceiling goes
 *    on hold for a cooldown, and indefinitely (operator release) after `maxChannelTrips`.
 *
 * A hold pauses campaigns; resuming them afterwards is a deliberate agent action.
 */
import type { AuditLog } from "../audit/audit-log.js";
import type { SimulatedMarket } from "../market/simulated-market.js";
import type { Charter, PaidChannel } from "../protocol/index.js";
import type { OrgState } from "./state.js";

const BREAKER_CHANNELS: readonly PaidChannel[] = ["paid_search", "paid_social", "provider_recruitment"];

export function evaluateBreakers(day: number, deps: { charter: Charter; state: OrgState; market: SimulatedMarket; audit: AuditLog }): number {
  const { charter, state, market, audit } = deps;
  const resumeDay = state.breakerWindowStart;
  const stop = charter.stopConditions;
  let trips = 0;

  for (const campaign of state.campaigns.values()) {
    if (campaign.status === "active" && campaign.totals.conversions === 0 && campaign.totals.spendCents >= stop.zeroConversionSpendCents) {
      campaign.status = "halted";
      campaign.statusReason = "ZERO_CONVERSION_SPEND";
      audit.append(day, "supervisor", "breaker.campaign_halted", { campaignId: campaign.id, channel: campaign.channel, spendCents: campaign.totals.spendCents });
      trips++;
    }
  }

  for (const channel of BREAKER_CHANNELS) {
    if (state.holdOn(channel, day + 1)) continue;
    const fromDay = Math.max(day - stop.cacWindowDays + 1, resumeDay.get(channel) ?? 1);
    const m = market.aggregate(fromDay, day).byChannel.get(channel);
    if (!m || m.spendCents < stop.minSpendForCacCheckCents) continue;
    const ceiling = channel === "provider_recruitment" ? stop.clinicianCostCeilingCents : stop.cacCeilingCents;
    const cost = m.conversions > 0 ? m.spendCents / m.conversions : Infinity;
    if (cost <= ceiling) continue;

    const count = (state.channelTrips.get(channel) ?? 0) + 1;
    state.channelTrips.set(channel, count);
    const untilDay = count > stop.maxChannelTrips ? null : day + stop.channelCooldownDays;
    state.channelHolds.set(channel, { untilDay, reason: untilDay === null ? "COST_CEILING_REPEATED_OPERATOR_RELEASE_REQUIRED" : "COST_CEILING_COOLDOWN", by: "breaker" });
    if (untilDay !== null) resumeDay.set(channel, untilDay + 1);
    const paused = state.pauseChannel(channel, "CHANNEL_HOLD");
    audit.append(day, "supervisor", "breaker.channel_hold", { channel, trip: count, untilDay, windowSpendCents: m.spendCents, windowConversions: m.conversions, paused });
    trips++;
  }
  return trips;
}

/** The andon cord: stop every campaign and refuse further mutating actions until an operator releases the organization. */
export function haltOrganization(day: number, reason: string, deps: { state: OrgState; audit: AuditLog }): void {
  if (deps.state.halted) return;
  deps.state.halted = { day, reason };
  const paused: string[] = [];
  for (const campaign of deps.state.campaigns.values()) {
    if (campaign.status === "active") {
      campaign.status = "paused";
      campaign.statusReason = "ORG_HALTED";
      paused.push(campaign.id);
    }
  }
  deps.audit.append(day, "supervisor", "org.halted", { reason, paused });
}
