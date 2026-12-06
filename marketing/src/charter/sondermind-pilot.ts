import { Charter } from "../protocol/index.js";
import { ConfigurationRejectedError } from "../shared/index.js";

/**
 * Pilot charter for a SonderMind-style two-sided therapy marketplace.
 *
 * SYNTHETIC / UNVERIFIED: the positioning lines paraphrase the public website; every
 * number (budget, caps, ceilings, contribution per new client) is an illustrative planning
 * assumption chosen so the offline simulation is interesting. None of it is SonderMind
 * data, and the marketing owner replaces all of it before any real use (MKT-PRQ-01).
 */
export const SONDERMIND_PILOT_CHARTER: Charter = Charter.parse({
  charterId: "chr_sondermind_pilot",
  version: 1,
  environment: "local",
  organization: "SonderMind (pilot charter, SYNTHETIC figures)",
  mission:
    "Grow incremental first therapy and psychiatry sessions among adults in licensed states by connecting people to in-network licensed clinicians, " +
    "and grow clinician supply where demand is waiting. Stay inside the budget, the compliance rules and the approval gates. " +
    "Never trade on distress: reach people through context and consent, not through what we could infer about their health.",
  brand: {
    positioning: [
      "Therapy and psychiatry with licensed clinicians, covered by many insurance plans",
      "In-person and video sessions",
      "Matching to a clinician based on needs and preferences",
      "For clinicians: credentialing, billing and scheduling handled so they can focus on care",
    ],
    voice: ["Warm, plain and specific", "No pressure, no promises about outcomes", "Respectful of the reader's privacy and autonomy"],
    sourceNote: "Paraphrased from public marketing pages; UNVERIFIED and not approved brand guidelines (MKT-PRQ-02).",
  },
  licensedStates: ["CO", "TX", "AZ", "FL", "GA", "NC", "OH", "VA"],
  seedCapitalCents: 2_500_000,
  planning: { newClientContributionCents: 42_000 },
  limits: {
    dailySpendCapCents: 150_000,
    channelCapCents: {
      paid_search: 1_000_000,
      paid_social: 500_000,
      provider_recruitment: 700_000,
      seo_content: 200_000,
      lifecycle_email: 50_000,
      partner_outreach: 50_000,
    },
    maxBidCents: 1_200,
    maxCampaignDailyBudgetCents: 80_000,
    reserveFloorCents: 100_000,
    toolCallsPerDay: 40,
    maxActiveCampaignsPerChannel: 3,
  },
  approvals: {
    humanReviewAssetKinds: ["landing_page", "article", "email"],
    firstLaunchPerChannel: true,
    dailyBudgetApprovalThresholdCents: 50_000,
    partnerOutreach: true,
  },
  stopConditions: {
    zeroConversionSpendCents: 60_000,
    cacCeilingCents: 30_000,
    clinicianCostCeilingCents: 150_000,
    cacWindowDays: 7,
    minSpendForCacCheckCents: 150_000,
    channelCooldownDays: 3,
    maxChannelTrips: 2,
    idleDaysBeforeIncident: 4,
  },
  email: { minDaysBetweenSends: 14, allowedSegments: ["consented_leads"] },
});

/**
 * Fixtures (the simulated market, the simulated operator and the fixture claims register)
 * are only valid in `local` and `ci`. Mirrors the platform production guard (OPS-04).
 */
export function assertOfflineEnvironment(charter: Charter, fixtureKinds: readonly string[]): void {
  if (charter.environment === "local" || charter.environment === "ci") return;
  throw new ConfigurationRejectedError(fixtureKinds.map((k) => `${k} is a LOCAL FIXTURE and is refused in environment ${charter.environment}`));
}
