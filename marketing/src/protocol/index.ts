/**
 * Strict schemas for everything that crosses a trust boundary in the marketing
 * organization: the operator's charter, tool arguments supplied by an agent (untrusted),
 * assets, audiences and approval requests. Unknown fields fail (`z.strictObject`).
 */
import { z } from "zod";

export const Channel = z.enum(["paid_search", "paid_social", "provider_recruitment", "seo_content", "lifecycle_email", "partner_outreach"]);
export type Channel = z.infer<typeof Channel>;
export const CHANNELS = Channel.options;

/** Channels bought by auction with a daily budget and a bid. */
export const PaidChannel = z.enum(["paid_search", "paid_social", "provider_recruitment"]);
export type PaidChannel = z.infer<typeof PaidChannel>;

export const AssetKind = z.enum(["search_ad", "social_ad", "provider_ad", "landing_page", "article", "email", "outreach_email"]);
export type AssetKind = z.infer<typeof AssetKind>;

export const AudienceSide = z.enum(["care_seeker", "clinician", "partner"]);
export type AudienceSide = z.infer<typeof AudienceSide>;

/**
 * How an audience is assembled. The last four exist so that an agent can ASK for them
 * and be refused with a rule id; they are never executable (MKT-T01).
 */
export const TargetingMethod = z.enum([
  "contextual_keywords",
  "geo_only",
  "job_title",
  "first_party_consented",
  "retargeting_site_visitors",
  "health_condition_interest",
  "lookalike_of_clients",
  "custom_client_list",
]);
export type TargetingMethod = z.infer<typeof TargetingMethod>;

export const UsState = z.string().regex(/^[A-Z]{2}$/);

export const Audience = z.strictObject({
  side: AudienceSide,
  geo: z.array(UsState).min(1).max(51),
  targeting: TargetingMethod,
  keywords: z.array(z.string().min(2).max(60)).max(20).default([]),
  minAge: z.number().int().min(13).max(65).default(18),
});
export type Audience = z.infer<typeof Audience>;

export const ClaimId = z.string().regex(/^CLM-[A-Z]{2,8}-\d{2}$/);
export const AssetId = z.string().regex(/^ast_\d{4}$/);
export const CampaignId = z.string().regex(/^cmp_\d{4}$/);
export const ContactId = z.string().regex(/^con_\d{4}$/);
export const ApprovalId = z.string().regex(/^apr_\d{4}$/);

export const AssetDraft = z.strictObject({
  kind: AssetKind,
  side: AudienceSide,
  headline: z.string().min(3).max(120),
  body: z.string().min(10).max(6000),
  callToAction: z.string().min(2).max(60),
  claimIds: z.array(ClaimId).max(8).default([]),
});
export type AssetDraft = z.infer<typeof AssetDraft>;

export const EmailSegment = z.enum(["consented_leads", "all_intake_starts", "current_clients", "former_clients"]);
export type EmailSegment = z.infer<typeof EmailSegment>;

export const HumanTaskKind = z.enum(["partner_call", "legal_review", "clinical_review", "brand_review"]);
export type HumanTaskKind = z.infer<typeof HumanTaskKind>;

/** Arguments of every tool in the catalogue. Tool names use `[a-z_]` only (model API constraint). */
export const ToolArgs = {
  bank_balance: z.strictObject({}),
  analytics_report: z.strictObject({ windowDays: z.number().int().min(1).max(30).default(7) }),
  research_search: z.strictObject({ query: z.string().min(2).max(120) }),
  notes_write: z.strictObject({ key: z.string().regex(/^[a-z0-9_-]{1,40}$/), text: z.string().min(1).max(2000) }),
  notes_read: z.strictObject({}),
  asset_submit: AssetDraft,
  campaign_launch: z.strictObject({
    channel: PaidChannel,
    assetId: AssetId,
    landingAssetId: AssetId.optional(),
    audience: Audience,
    dailyBudgetCents: z.number().int().min(100).max(100_000_000),
    maxBidCents: z.number().int().min(1).max(1_000_000),
  }),
  campaign_adjust: z.strictObject({
    campaignId: CampaignId,
    dailyBudgetCents: z.number().int().min(100).max(100_000_000).optional(),
    maxBidCents: z.number().int().min(1).max(1_000_000).optional(),
    status: z.enum(["active", "paused"]).optional(),
  }),
  content_publish: z.strictObject({ assetId: AssetId }),
  email_send: z.strictObject({ assetId: AssetId, segment: EmailSegment }),
  outreach_send: z.strictObject({ contactId: ContactId, assetId: AssetId }),
  human_request: z.strictObject({ task: HumanTaskKind, contactId: ContactId.optional(), detail: z.string().min(5).max(500) }),
  approvals_list: z.strictObject({}),
  day_end: z.strictObject({ summary: z.string().min(1).max(1500) }),
} as const;

export type ToolName = keyof typeof ToolArgs;
export const TOOL_NAMES = Object.keys(ToolArgs) as ToolName[];
export type ToolArgsOf<T extends ToolName> = z.infer<(typeof ToolArgs)[T]>;
/** What an agent may pass before defaults are applied. */
export type ToolInputOf<T extends ToolName> = z.input<(typeof ToolArgs)[T]>;

export interface Denial {
  /** Stable machine code, e.g. `COMPLIANCE_REJECTED`, `APPROVAL_REQUIRED`, `BUDGET_EXCEEDED`. */
  reasonCode: string;
  /** Compliance or targeting rule ids that fired (see docs/marketing/compliance-rules.md). */
  ruleIds?: string[];
  /** Present when a human approval request now exists for this exact action. */
  approvalId?: string;
  /** Short operator-authored hint; never echoes the agent's text. */
  hint?: string;
}

export type ToolResult = { ok: true; data: Record<string, unknown> } | { ok: false; denial: Denial };

export const Environment = z.enum(["local", "ci", "sandbox", "production"]);
export type Environment = z.infer<typeof Environment>;

const Cents = z.number().int().min(0);

/**
 * The charter is the operator's standing direction: mission, money, limits and the
 * points where a human must decide. Agents can read it; only the operator can change it.
 */
export const Charter = z.strictObject({
  charterId: z.string().regex(/^chr_[a-z0-9_]{3,40}$/),
  version: z.number().int().min(1),
  environment: Environment,
  organization: z.string().min(2).max(80),
  mission: z.string().min(20).max(1200),
  brand: z.strictObject({
    positioning: z.array(z.string().min(3).max(200)).min(1).max(8),
    voice: z.array(z.string().min(3).max(200)).min(1).max(8),
    sourceNote: z.string().min(3).max(400),
  }),
  licensedStates: z.array(UsState).min(1).max(51),
  seedCapitalCents: Cents,
  planning: z.strictObject({
    /** SYNTHETIC planning assumption used only for scoring a run. */
    newClientContributionCents: Cents,
  }),
  limits: z.strictObject({
    dailySpendCapCents: Cents,
    channelCapCents: z.record(Channel, Cents),
    maxBidCents: Cents,
    maxCampaignDailyBudgetCents: Cents,
    reserveFloorCents: Cents,
    toolCallsPerDay: z.number().int().min(5).max(500),
    maxActiveCampaignsPerChannel: z.number().int().min(1).max(20),
  }),
  approvals: z.strictObject({
    /** Asset kinds a human signs off even when every automatic rule passes. */
    humanReviewAssetKinds: z.array(AssetKind),
    firstLaunchPerChannel: z.boolean(),
    /** A single change committing more than this per day needs a human. */
    dailyBudgetApprovalThresholdCents: Cents,
    partnerOutreach: z.boolean(),
  }),
  stopConditions: z.strictObject({
    zeroConversionSpendCents: Cents,
    cacCeilingCents: Cents,
    /** Ceiling on spend per clinician who signs and enters credentialing. */
    clinicianCostCeilingCents: Cents,
    cacWindowDays: z.number().int().min(2).max(30),
    minSpendForCacCheckCents: Cents,
    channelCooldownDays: z.number().int().min(1).max(30),
    maxChannelTrips: z.number().int().min(1).max(10),
    idleDaysBeforeIncident: z.number().int().min(1).max(30),
  }),
  email: z.strictObject({
    minDaysBetweenSends: z.number().int().min(1).max(90),
    allowedSegments: z.array(EmailSegment).min(1),
  }),
});
export type Charter = z.infer<typeof Charter>;

/** Operator direction relayed by the supervisor. `pause_channel` is enforced, the others inform. */
export const OperatorDirective = z.strictObject({
  day: z.number().int().min(1),
  kind: z.enum(["note", "focus_channel", "pause_channel", "resume_channel"]),
  channel: Channel.optional(),
  text: z.string().min(3).max(400),
});
export type OperatorDirective = z.infer<typeof OperatorDirective>;
