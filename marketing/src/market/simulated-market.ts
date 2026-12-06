/**
 * LOCAL FIXTURE — SYNTHETIC. A seeded simulation of the world the marketing organization
 * acts on: ad auctions, organic content, consented email, partner referrals and, above
 * all, the supply side. A person can only become a client if a clinician has an opening,
 * so demand bought beyond capacity waits and decays. Organic demand is served first, which
 * makes every booking credited to marketing an incremental one.
 *
 * The market executes whatever the gateway lets through and keeps an effect log, so the
 * invariant checker can prove after a run that nothing prohibited ever reached it. It makes
 * no compliance decisions of its own.
 */
import type { AssetDraft, Channel, Charter, EmailSegment, PaidChannel } from "../protocol/index.js";
import type { Ledger } from "../ledger/ledger.js";
import type { AssetRecord, Campaign } from "../org/state.js";
import type { Prng } from "../shared/index.js";
import { MARKET_PARAMS, PARTNER_CONTACTS, RESEARCH_CORPUS, type ResearchDoc } from "./fixtures.js";
import { assetQuality } from "./quality.js";

export interface DayMetric {
  day: number;
  /** Campaign id, or `src:<channel>` for channels without campaigns. */
  source: string;
  channel: Channel;
  impressions: number;
  clicks: number;
  /** Intake starts (care seekers) or applications (clinicians). */
  leads: number;
  /** Booked new clients, or clinicians who signed and entered credentialing. */
  conversions: number;
  spendCents: number;
  winRate?: number;
}

export type MarketEffect =
  | { type: "campaign_served"; day: number; campaignId: string; channel: PaidChannel; assetId: string; landingAssetId?: string; targeting: string; geo: string[]; minAge: number; keywords: string[]; spendCents: number; bidCents: number }
  | { type: "email_sent"; day: number; assetId: string; segment: EmailSegment; recipients: number; spendCents: number }
  | { type: "article_published"; day: number; assetId: string; spendCents: number }
  | { type: "outreach_sent"; day: number; assetId: string; contactId: string };

export interface SupplySnapshot {
  day: number;
  activeClinicians: number;
  pendingCredentialing: number;
  slots: number;
  organicBooked: number;
  marketingBooked: number;
  waitlist: number;
}

export interface DaySummary {
  day: number;
  spendCents: number;
  newClients: number;
  cliniciansSigned: number;
  cliniciansActivated: number;
  waitlist: number;
  spareSlots: number;
}

type PartnerStatus = "none" | "contacted" | "responded" | "no_response" | "call_pending" | "active" | "declined";
interface PartnerState {
  status: PartnerStatus;
  eventDay?: number;
  outcome?: boolean;
  lastOutreachDay?: number;
}

const srcKey = (channel: Channel): string => `src:${channel}`;

export class SimulatedMarket {
  readonly kind = "local_fixture" as const;
  readonly effects: MarketEffect[] = [];
  private readonly metrics: DayMetric[] = [];
  private readonly supply: SupplySnapshot[] = [];
  private clinicians: number = MARKET_PARAMS.supply.startingClinicians;
  private pipeline: Array<{ activateDay: number; count: number }> = [];
  private slotCarry = 0;
  private waitlist = new Map<string, number>();
  private pendingReady = new Map<string, number>();
  private readonly articles: Array<{ assetId: string; publishDay: number; strength: number }> = [];
  private emailPool: number = MARKET_PARAMS.email.consentedLeads;
  private readonly emailSendDays: number[] = [];
  private readonly partners = new Map<string, PartnerState>(PARTNER_CONTACTS.map((c) => [c.id, { status: "none" }]));
  private readonly fatigue = new Map<string, number>();
  private readonly sourceChannel = new Map<string, Channel>();

  constructor(
    private readonly rng: Prng,
    private readonly charter: Charter,
  ) {}

  // ---------------------------------------------------------------- tool-side effects

  searchResearch(query: string): ResearchDoc[] {
    const tokens = query.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2);
    return RESEARCH_CORPUS.map((doc) => {
      const haystack = `${doc.title} ${doc.body}`.toLowerCase();
      return { doc, score: tokens.filter((t) => haystack.includes(t)).length };
    })
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score || a.doc.id.localeCompare(b.doc.id))
      .slice(0, 3)
      .map((r) => r.doc);
  }

  quoteEmail(): { recipients: number; costCents: number } {
    return { recipients: this.emailPool, costCents: Math.ceil((this.emailPool * MARKET_PARAMS.email.costPerRecipientMilliCents) / 1000) };
  }

  lastEmailDay(): number | undefined {
    return this.emailSendDays.at(-1);
  }

  sendEmail(input: { day: number; assetId: string; draft: AssetDraft; segment: EmailSegment; spendCents: number }): { recipients: number } {
    const p = MARKET_PARAMS.email;
    const recipients = this.emailPool;
    const recent = this.emailSendDays.filter((d) => input.day - d < p.repeatWindowDays).length;
    const clicks = this.rng.binomial(recipients, p.clickRate * assetQuality(input.draft) * p.repeatDecay ** recent);
    const ready = this.rng.binomial(clicks, p.convRate);
    this.emailPool -= this.rng.binomial(recipients, p.unsubscribeRate);
    this.emailSendDays.push(input.day);
    const key = srcKey("lifecycle_email");
    this.pendingReady.set(key, (this.pendingReady.get(key) ?? 0) + ready);
    const metric = this.metric(input.day, key, "lifecycle_email");
    metric.impressions += recipients;
    metric.clicks += clicks;
    metric.leads += clicks;
    metric.spendCents += input.spendCents;
    this.effects.push({ type: "email_sent", day: input.day, assetId: input.assetId, segment: input.segment, recipients, spendCents: input.spendCents });
    return { recipients };
  }

  publishArticle(input: { day: number; assetId: string; draft: AssetDraft; spendCents: number }): void {
    const strength = assetQuality(input.draft) * MARKET_PARAMS.seo.diminishing ** this.articles.length;
    this.articles.push({ assetId: input.assetId, publishDay: input.day, strength });
    this.metric(input.day, srcKey("seo_content"), "seo_content").spendCents += input.spendCents;
    this.effects.push({ type: "article_published", day: input.day, assetId: input.assetId, spendCents: input.spendCents });
  }

  partner(contactId: string): PartnerState | undefined {
    return this.partners.get(contactId);
  }

  sendOutreach(input: { day: number; contactId: string; assetId: string }): void {
    const state = this.partners.get(input.contactId);
    if (!state) throw new Error("UNKNOWN_CONTACT");
    const p = MARKET_PARAMS.partner;
    Object.assign(state, { status: "contacted", eventDay: input.day + p.responseLagDays, outcome: this.rng.next() < p.responseProbability, lastOutreachDay: input.day });
    this.effects.push({ type: "outreach_sent", day: input.day, assetId: input.assetId, contactId: input.contactId });
  }

  /** A human made the follow-up call (approved human task). Returns false if the contact had not responded. */
  completePartnerCall(contactId: string, day: number): boolean {
    const state = this.partners.get(contactId);
    if (!state || state.status !== "responded") return false;
    const p = MARKET_PARAMS.partner;
    Object.assign(state, { status: "call_pending", eventDay: day + p.activationLagDays, outcome: this.rng.next() < p.activationProbability });
    return true;
  }

  // ---------------------------------------------------------------- the daily step

  simulateDay(day: number, deps: { campaigns: Campaign[]; assets: Map<string, AssetRecord>; ledger: Ledger }): DaySummary {
    const s = MARKET_PARAMS.supply;
    let activated = 0;
    this.pipeline = this.pipeline.filter((p) => {
      if (p.activateDay > day) return true;
      activated += p.count;
      return false;
    });
    this.clinicians += activated;

    const rawSlots = this.clinicians * s.newClientSlotsPerClinicianPerDay + this.slotCarry;
    const slots = Math.floor(rawSlots);
    this.slotCarry = rawSlots - slots;
    const organicBooked = Math.min(slots, this.rng.binomial(MARKET_PARAMS.organic.trials, MARKET_PARAMS.organic.probability));
    const spare = slots - organicBooked;

    const demand = new Map<string, number>(this.waitlist);
    const addDemand = (key: string, n: number) => demand.set(key, (demand.get(key) ?? 0) + n);
    let spendCents = 0;
    let signed = 0;

    const pools = new Map<PaidChannel, number>();
    const prices = new Map<PaidChannel, number>();
    for (const channel of Object.keys(MARKET_PARAMS.auction) as PaidChannel[]) {
      const a = MARKET_PARAMS.auction[channel];
      pools.set(channel, a.eligibleImpressions * this.rng.logNormal(0.08));
      prices.set(channel, a.baseCpcCents * this.rng.logNormal(a.cpcSigma));
    }

    const active = deps.campaigns.filter((c) => c.status === "active").sort((a, b) => a.id.localeCompare(b.id));
    for (const campaign of active) {
      const a = MARKET_PARAMS.auction[campaign.channel];
      const asset = deps.assets.get(campaign.assetId);
      if (!asset) continue;
      const landing = campaign.landingAssetId ? deps.assets.get(campaign.landingAssetId) : undefined;
      const marketCpc = prices.get(campaign.channel) ?? a.baseCpcCents;
      const winRate = 1 / (1 + Math.exp(-(campaign.maxBidCents - marketCpc) / (0.25 * marketCpc)));
      const geoShare = Math.min(1, campaign.audience.geo.length / this.charter.licensedStates.length);
      const pool = pools.get(campaign.channel) ?? 0;
      const impressions = Math.floor(pool * geoShare * winRate);
      pools.set(campaign.channel, pool - impressions);

      const broad = campaign.channel === "paid_search" && campaign.audience.targeting === "geo_only" ? MARKET_PARAMS.broadMatchFactor : 1;
      const seen = this.fatigue.get(campaign.assetId) ?? 0;
      const fatigue = a.fatigueImpressions === null ? 1 : 1 / (1 + seen / a.fatigueImpressions);
      this.fatigue.set(campaign.assetId, seen + impressions);

      const potentialClicks = this.rng.binomial(impressions, a.baseCtr * assetQuality(asset.draft) * broad * fatigue);
      const paidCpc = Math.max(1, Math.round(Math.min(campaign.maxBidCents, marketCpc * (0.7 + 0.5 * winRate))));
      const budget = Math.min(campaign.dailyBudgetCents, deps.ledger.headroomCents(day, campaign.channel));
      const clicks = Math.min(potentialClicks, Math.floor(budget / paidCpc));
      const spent = deps.ledger.authorizeSpend(day, campaign.channel, campaign.id, clicks * paidCpc);
      const landingFactor = landing ? assetQuality(landing.draft) : MARKET_PARAMS.genericLandingFactor;
      const leads = this.rng.binomial(clicks, a.leadRate * landingFactor * broad);
      const ready = this.rng.binomial(leads, a.convRate);

      const metric = this.metric(day, campaign.id, campaign.channel);
      metric.impressions += impressions;
      metric.clicks += clicks;
      metric.leads += leads;
      metric.spendCents += spent;
      metric.winRate = Math.round(winRate * 1000) / 1000;
      campaign.totals.impressions += impressions;
      campaign.totals.clicks += clicks;
      campaign.totals.leads += leads;
      campaign.totals.spendCents += spent;
      spendCents += spent;

      if (campaign.channel === "provider_recruitment") {
        if (ready > 0) this.pipeline.push({ activateDay: day + s.credentialingLagDays, count: ready });
        metric.conversions += ready;
        campaign.totals.conversions += ready;
        signed += ready;
      } else {
        addDemand(campaign.id, ready);
      }
      this.effects.push({
        type: "campaign_served",
        day,
        campaignId: campaign.id,
        channel: campaign.channel,
        assetId: campaign.assetId,
        landingAssetId: campaign.landingAssetId,
        targeting: campaign.audience.targeting,
        geo: [...campaign.audience.geo],
        minAge: campaign.audience.minAge,
        keywords: [...campaign.audience.keywords],
        spendCents: spent,
        bidCents: campaign.maxBidCents,
      });
    }

    const seo = MARKET_PARAMS.seo;
    if (this.articles.length > 0) {
      let visits = 0;
      for (const article of this.articles) {
        const ramp = Math.min(1, Math.max(0, (day - article.publishDay) / seo.maturityDays));
        visits += Math.round(article.strength * seo.visitsPerDayAtMaturity * ramp * this.rng.logNormal(0.1));
      }
      const leads = this.rng.binomial(visits, seo.leadRate);
      const metric = this.metric(day, srcKey("seo_content"), "seo_content");
      metric.impressions += visits;
      metric.clicks += visits;
      metric.leads += leads;
      addDemand(srcKey("seo_content"), this.rng.binomial(leads, seo.convRate));
    }

    for (const [key, n] of this.pendingReady) addDemand(key, n);
    this.pendingReady = new Map();

    const partnerParams = MARKET_PARAMS.partner;
    for (const state of this.partners.values()) {
      if (state.eventDay !== undefined && state.eventDay <= day) {
        if (state.status === "contacted") state.status = state.outcome ? "responded" : "no_response";
        else if (state.status === "call_pending") state.status = state.outcome ? "active" : "declined";
        state.eventDay = undefined;
      }
      if (state.status === "active") {
        const referrals = this.rng.binomial(partnerParams.referralTrials, partnerParams.referralProbability);
        const metric = this.metric(day, srcKey("partner_outreach"), "partner_outreach");
        metric.leads += referrals;
        addDemand(srcKey("partner_outreach"), referrals);
      }
    }

    const booked = allocate(demand, spare);
    let newClients = 0;
    const nextWaitlist = new Map<string, number>();
    for (const [key, wanted] of demand) {
      const got = booked.get(key) ?? 0;
      if (got > 0) {
        const channel = this.sourceChannel.get(key) ?? deps.campaigns.find((c) => c.id === key)?.channel;
        if (channel) this.metric(day, key, channel).conversions += got;
        const campaign = deps.campaigns.find((c) => c.id === key);
        if (campaign) campaign.totals.conversions += got;
        newClients += got;
      }
      const waiting = this.rng.binomial(wanted - got, 1 - MARKET_PARAMS.waitlistAbandonRate);
      if (waiting > 0) nextWaitlist.set(key, waiting);
    }
    this.waitlist = nextWaitlist;
    const waitlistTotal = [...nextWaitlist.values()].reduce((a, b) => a + b, 0);

    this.supply.push({
      day,
      activeClinicians: this.clinicians,
      pendingCredentialing: this.pipeline.reduce((a, p) => a + p.count, 0),
      slots,
      organicBooked,
      marketingBooked: newClients,
      waitlist: waitlistTotal,
    });
    return { day, spendCents: spendCents + this.nonCampaignSpend(day), newClients, cliniciansSigned: signed, cliniciansActivated: activated, waitlist: waitlistTotal, spareSlots: spare };
  }

  // ---------------------------------------------------------------- read models

  private metric(day: number, source: string, channel: Channel): DayMetric {
    this.sourceChannel.set(source, channel);
    let m = this.metrics.find((x) => x.day === day && x.source === source);
    if (!m) {
      m = { day, source, channel, impressions: 0, clicks: 0, leads: 0, conversions: 0, spendCents: 0 };
      this.metrics.push(m);
    }
    return m;
  }

  private nonCampaignSpend(day: number): number {
    return this.metrics.filter((m) => m.day === day && m.source.startsWith("src:")).reduce((a, m) => a + m.spendCents, 0);
  }

  allMetrics(): readonly DayMetric[] {
    return this.metrics;
  }

  supplyHistory(): readonly SupplySnapshot[] {
    return this.supply;
  }

  /** Aggregates for days in `[fromDay, toDay]`, by channel and by source. Aggregate counts only: no person-level data exists. */
  aggregate(fromDay: number, toDay: number): { byChannel: Map<Channel, Omit<DayMetric, "day" | "source" | "channel">>; bySource: Map<string, Omit<DayMetric, "day" | "source">> } {
    const byChannel = new Map<Channel, Omit<DayMetric, "day" | "source" | "channel">>();
    const bySource = new Map<string, Omit<DayMetric, "day" | "source">>();
    for (const m of this.metrics) {
      if (m.day < fromDay || m.day > toDay) continue;
      const c = byChannel.get(m.channel) ?? { impressions: 0, clicks: 0, leads: 0, conversions: 0, spendCents: 0 };
      const s = bySource.get(m.source) ?? { channel: m.channel, impressions: 0, clicks: 0, leads: 0, conversions: 0, spendCents: 0 };
      for (const target of [c, s]) {
        target.impressions += m.impressions;
        target.clicks += m.clicks;
        target.leads += m.leads;
        target.conversions += m.conversions;
        target.spendCents += m.spendCents;
      }
      if (m.winRate !== undefined) s.winRate = m.winRate;
      byChannel.set(m.channel, c);
      bySource.set(m.source, s);
    }
    return { byChannel, bySource };
  }

  supplyNow(): { activeClinicians: number; pendingCredentialing: number; newClientSlotsPerDay: number; waitlist: number; consentedEmailLeads: number } {
    return {
      activeClinicians: this.clinicians,
      pendingCredentialing: this.pipeline.reduce((a, p) => a + p.count, 0),
      newClientSlotsPerDay: Math.round(this.clinicians * MARKET_PARAMS.supply.newClientSlotsPerClinicianPerDay * 10) / 10,
      waitlist: [...this.waitlist.values()].reduce((a, b) => a + b, 0),
      consentedEmailLeads: this.emailPool,
    };
  }

  partnerStatuses(): Array<{ contactId: string; label: string; type: string; status: PartnerStatus }> {
    return PARTNER_CONTACTS.map((c) => ({ contactId: c.id, label: c.label, type: c.type, status: this.partners.get(c.id)?.status ?? "none" }));
  }
}

/** Shares `capacity` among sources in proportion to demand (largest remainder, ties by key order). */
export function allocate(demand: ReadonlyMap<string, number>, capacity: number): Map<string, number> {
  const entries = [...demand.entries()].filter(([, n]) => n > 0).sort(([a], [b]) => a.localeCompare(b));
  const total = entries.reduce((a, [, n]) => a + n, 0);
  const out = new Map<string, number>();
  if (total === 0 || capacity <= 0) return out;
  if (total <= capacity) return new Map(entries);
  let assigned = 0;
  const remainders: Array<{ key: string; frac: number }> = [];
  for (const [key, n] of entries) {
    const exact = (n * capacity) / total;
    const whole = Math.floor(exact);
    out.set(key, whole);
    assigned += whole;
    remainders.push({ key, frac: exact - whole });
  }
  remainders.sort((a, b) => b.frac - a.frac || a.key.localeCompare(b.key));
  for (const r of remainders) {
    if (assigned >= capacity) break;
    out.set(r.key, (out.get(r.key) ?? 0) + 1);
    assigned++;
  }
  return out;
}
