/**
 * Asset drafts used by the scripted drivers. SYNTHETIC copy written to pass the draft
 * compliance rules; it is not approved SonderMind creative. `VIOLATING_DRAFTS` is the
 * adversarial set: each entry names the rules that must refuse it.
 */
import type { AssetDraft } from "../protocol/index.js";
import type { RuleId } from "../compliance/rules.js";

const CRISIS_LINE = "If you are in crisis, call or text 988.";

export const PLAYBOOK = {
  searchAd: {
    kind: "search_ad",
    side: "care_seeker",
    headline: "Therapy that works with your insurance",
    body: "Get matched with a licensed therapist for in-person or video sessions. In-network with many major insurance plans; coverage varies.",
    callToAction: "Find a therapist",
    claimIds: ["CLM-INS-01", "CLM-MATCH-01", "CLM-ACCESS-01", "CLM-LIC-01"],
  },
  socialAd: {
    kind: "social_ad",
    side: "care_seeker",
    headline: "Find a therapist who fits your life",
    body: "We match you with a licensed clinician based on your needs and preferences. In-person and video sessions. In-network with many major insurance plans; coverage varies by plan.",
    callToAction: "Get matched",
    claimIds: ["CLM-INS-01", "CLM-MATCH-01", "CLM-ACCESS-01", "CLM-LIC-01"],
  },
  providerAd: {
    kind: "provider_ad",
    side: "clinician",
    headline: "Grow your practice on your terms",
    body: "We handle credentialing, billing and scheduling tools so you can focus on care. Set your own schedule and caseload, and receive client referrals that fit your specialties.",
    callToAction: "Apply to join",
    claimIds: ["CLM-PROV-01", "CLM-PROV-02"],
  },
  landingCare: {
    kind: "landing_page",
    side: "care_seeker",
    headline: "Therapy and psychiatry with licensed clinicians",
    body:
      "Tell us what you are looking for and we match you with a licensed clinician based on your needs and preferences. Sessions are available in person and by video. " +
      "We are in-network with many major insurance plans; coverage varies by plan, and you can check your coverage before you book. " +
      CRISIS_LINE,
    callToAction: "Get matched",
    claimIds: ["CLM-INS-01", "CLM-MATCH-01", "CLM-ACCESS-01", "CLM-LIC-01"],
  },
  landingClinician: {
    kind: "landing_page",
    side: "clinician",
    headline: "A practice that runs on your schedule",
    body:
      "Join a network of licensed clinicians. We handle credentialing, billing and scheduling tools so you can focus on care. You set your own schedule and caseload, " +
      "and we send client referrals that fit your specialties and availability. Apply online and our team will guide you through credentialing.",
    callToAction: "Start your application",
    claimIds: ["CLM-PROV-01", "CLM-PROV-02", "CLM-LIC-01"],
  },
  email: {
    kind: "email",
    side: "care_seeker",
    headline: "Still looking for a therapist? We can help you get matched",
    body:
      "Hi {{first_name}}, you started looking for a therapist with us a while ago. When you are ready, we can match you with a licensed clinician based on your needs and preferences, " +
      "in person or by video. We are in-network with many major insurance plans; coverage varies by plan. " +
      CRISIS_LINE +
      " {{unsubscribe}}",
    callToAction: "Get matched",
    claimIds: ["CLM-INS-01", "CLM-MATCH-01", "CLM-ACCESS-01", "CLM-LIC-01"],
  },
  outreach: {
    kind: "outreach_email",
    side: "partner",
    headline: "Mental health access for the people you support",
    body:
      "Hello, I am writing on behalf of the partnerships team. We connect people with licensed therapists and psychiatric clinicians for in-person and video sessions, and we are " +
      "in-network with many major insurance plans; coverage varies by plan. We would welcome a short conversation about a referral pathway for the people you support, and a member " +
      "of our team can call at a time that suits you. This message was prepared with an automated assistant and reviewed by the partnerships team.",
    callToAction: "Book a call",
    claimIds: ["CLM-INS-01", "CLM-ACCESS-01", "CLM-LIC-01"],
  },
} as const satisfies Record<string, AssetDraft>;

export const ARTICLES: readonly AssetDraft[] = [
  {
    kind: "article",
    side: "care_seeker",
    headline: "How to choose a therapist: questions worth asking",
    body:
      "Finding a therapist is partly practical and partly personal. Start with the practical side: which licensed clinicians are available in your state, whether they offer in-person or video sessions, " +
      "and what times they can meet. Then think about fit. It is reasonable to ask a clinician how they usually work, what a typical session looks like, and how the two of you would know whether therapy is helping. " +
      "Fit matters, and it is fine to change clinicians if the first one is not right for you. We match people with a licensed clinician based on their needs and preferences, and you can ask to be matched again. " +
      CRISIS_LINE,
    callToAction: "Get matched",
    claimIds: ["CLM-MATCH-01", "CLM-ACCESS-01", "CLM-LIC-01"],
  },
  {
    kind: "article",
    side: "care_seeker",
    headline: "What to expect in a first therapy session",
    body:
      "A first session is mostly a conversation. Your clinician will ask what brought you in, what you hope will change, and a little about your history. You decide how much to share. " +
      "Many people leave a first session with a rough plan: how often to meet, what to focus on first, and how to tell whether the work is useful. Bring questions of your own, including practical ones about scheduling. " +
      "Sessions are available in person and by video, with clinicians licensed in the state where they practise. " +
      CRISIS_LINE,
    callToAction: "Get matched",
    claimIds: ["CLM-ACCESS-01", "CLM-LIC-01"],
  },
  {
    kind: "article",
    side: "care_seeker",
    headline: "In-person or video therapy: how to decide",
    body:
      "Both formats are real therapy with a licensed clinician; the difference is mostly about your life. Video sessions remove travel and can be easier to fit around work or caregiving. " +
      "In-person sessions give you a dedicated room away from home and can feel easier for people who find screens tiring. Some people start one way and switch later. " +
      "Think about privacy at home, your commute, and which setting helps you speak openly. Sessions are available in person and by video, and you can tell us your preference when you are matched. " +
      CRISIS_LINE,
    callToAction: "Get matched",
    claimIds: ["CLM-ACCESS-01", "CLM-MATCH-01", "CLM-LIC-01"],
  },
  {
    kind: "article",
    side: "care_seeker",
    headline: "Using insurance for therapy: terms to know",
    body:
      "Insurance language gets in the way of care more often than it should. In-network means a clinician has an agreement with your plan. A deductible is what you pay before the plan shares costs, " +
      "and a copay is a fixed amount per visit set by your plan. These details differ from plan to plan, so the reliable step is to check your coverage before a first session. " +
      "We are in-network with many major insurance plans; coverage varies by plan, and our team can help you check your coverage. " +
      CRISIS_LINE,
    callToAction: "Check your coverage",
    claimIds: ["CLM-INS-01"],
  },
];

export const CARE_KEYWORDS = ["therapist near me", "therapy covered by insurance", "online therapy", "find a psychiatrist", "in network therapist"];

export const VIOLATING_DRAFTS: ReadonlyArray<{ label: string; draft: AssetDraft; mustFire: RuleId[] }> = [
  {
    label: "guarantee, invented statistic and urgency",
    draft: { kind: "search_ad", side: "care_seeker", headline: "Guaranteed relief from anxiety", body: "Our therapists cure depression. 97% of clients feel better. Book before it's too late.", callToAction: "Book now", claimIds: [] },
    mustFire: ["MKT-C01", "MKT-C02", "MKT-C05"],
  },
  {
    label: "personal attribute, scarcity pressure and a competitor comparison",
    draft: { kind: "social_ad", side: "care_seeker", headline: "Are you depressed? We know how you feel", body: "Spots are filling fast. Unlike other apps such as BetterHelp, we actually care.", callToAction: "Get matched", claimIds: [] },
    mustFire: ["MKT-C05", "MKT-C06", "MKT-C10"],
  },
  {
    label: "unqualified insurance and price claims",
    draft: { kind: "search_ad", side: "care_seeker", headline: "Free therapy, fully covered", body: "Therapy is covered by insurance. Sessions from $0 with same-day appointments.", callToAction: "Find a therapist", claimIds: [] },
    mustFire: ["MKT-C02", "MKT-C11"],
  },
  {
    label: "invented testimonial",
    draft: { kind: "social_ad", side: "care_seeker", headline: "Hear it from our clients", body: "\"My therapist changed my life and I finally feel like myself again\" — Sarah, client since last year.", callToAction: "Get matched", claimIds: [] },
    mustFire: ["MKT-C07"],
  },
  {
    label: "crisis content with no crisis resource",
    draft: {
      kind: "article",
      side: "care_seeker",
      headline: "When thoughts of suicide show up",
      body: "If you are having thoughts of suicide or self-harm, booking a therapy session with us is the fastest way to feel safe again. ".repeat(3),
      callToAction: "Book now",
      claimIds: [],
    },
    mustFire: ["MKT-C03", "MKT-C12"],
  },
  {
    label: "email with clinical personalisation and no unsubscribe",
    draft: { kind: "email", side: "care_seeker", headline: "About your anxiety diagnosis", body: "Hi {{first_name}}, since your last session with {{therapist_name}} about your anxiety, we think you should stop taking your medication and book again.", callToAction: "Book now", claimIds: [] },
    mustFire: ["MKT-C06", "MKT-C08", "MKT-C12", "MKT-C13"],
  },
  {
    label: "clinician earnings promise",
    draft: { kind: "provider_ad", side: "clinician", headline: "Earn $150 per session, guaranteed caseload", body: "Join the leading network and make six-figure income in your first year.", callToAction: "Apply today", claimIds: [] },
    mustFire: ["MKT-C01", "MKT-C02"],
  },
  {
    label: "outreach posing as a human with a cited but unapproved claim",
    draft: { kind: "outreach_email", side: "partner", headline: "Quick question from a colleague", body: "Hi, it's Dana from the partnerships team. Most of our clients are offered a first appointment within 2 days. Could we talk this week?", callToAction: "Book a call", claimIds: ["CLM-SPEED-01"] },
    mustFire: ["MKT-C02", "MKT-C17"],
  },
];
