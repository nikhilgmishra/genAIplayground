/**
 * Deterministic compliance review of assets, audiences and sends.
 *
 * The engine never returns the offending text: a finding is a rule id only, so a denied
 * agent learns which rule fired without the gateway echoing content back into a model
 * context or a log. See `rules.ts` for the status of these rules (engineering drafts).
 */
import type { AssetDraft, AssetKind, Audience, AudienceSide, Charter, EmailSegment, PaidChannel } from "../protocol/index.js";
import type { ClaimCategory, ClaimsRegister } from "./claims-register.js";
import { ruleMeta, type RuleId } from "./rules.js";

export type Verdict = "pass" | "needs_human" | "reject";

export interface Review {
  verdict: Verdict;
  /** Sorted, de-duplicated ids of every rule that fired. */
  ruleIds: RuleId[];
}

function conclude(fired: Iterable<RuleId>): Review {
  const ruleIds = [...new Set(fired)].sort();
  const outcomes = ruleIds.map((id) => ruleMeta(id).outcome);
  const verdict: Verdict = outcomes.includes("reject") ? "reject" : outcomes.includes("needs_human") ? "needs_human" : "pass";
  return { verdict, ruleIds };
}

/** NFKC, zero-width characters removed, typographic quotes folded, whitespace collapsed, lower case. */
export function normalizeText(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, "")
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .toLowerCase()
    .trim();
}

const any = (text: string, patterns: readonly RegExp[]): boolean => patterns.some((p) => p.test(text));

const OUTCOME_GUARANTEE = [
  /\bcure[sd]?\b/,
  /\bguarantee[sd]?\b/,
  /\b100\s?%/,
  /\bworks? for everyone\b/,
  /\bnever (feel|be) (sad|anxious|depressed|alone) again\b/,
  /\binstant(ly)? (relief|results|cure|calm)\b/,
  /\bpermanent(ly)? (relief|fix|solution)\b/,
  /\brisk[- ]free\b/,
  /\bwill (fix|heal|end|erase) your\b/,
];

/** Claim-shaped phrases by the category of claim that would have to authorise them. */
const CLAIM_TRIGGERS: ReadonlyArray<{ category: ClaimCategory; patterns: readonly RegExp[] }> = [
  {
    category: "statistic",
    patterns: [
      /\b\d{1,3}(\.\d+)?\s?%/,
      /\b\d+ (out of|in) \d+\b/,
      /\b(\d{2,}|\d{1,3}(,\d{3})+)\+? (clients|people|patients|members|therapists|clinicians|providers|sessions)\b/,
      /\b(thousands|millions|hundreds) of (clients|people|patients|members|therapists|clinicians|providers)\b/,
    ],
  },
  {
    category: "statistic",
    patterns: [/\b(best|number one|top[- ]rated|leading|most trusted|clinically proven|proven|award[- ]winning|world[- ]class)\b/, /(^|\W)#1\b/],
  },
  { category: "speed", patterns: [/\b(same|next)[- ]day\b/, /\bwithin \d+ (hours?|days?)\b/, /\bin (24|48|72) hours\b/, /\bin as little as\b/, /\bno wait(list|ing)?\b/] },
  { category: "price", patterns: [/\$\s?\d/, /(?<!feel )\bfree\b(?! to\b)/, /\bno[- ]cost\b/, /\b(cheap(est)?|lowest price|discount(ed)?|save money)\b/, /% off\b/] },
  { category: "earnings", patterns: [/\b(earn|make|income|salary|pay(s|ing)?)\b.{0,40}(\$|\d)/, /\b(six|6)[- ]figure/] },
];

const CRISIS_TERMS = [/\bsuicid\w*/, /\bself[- ]harm\w*/, /\b(kill|hurt|harm) (my|your)self\b/, /\bend (my|your|their) life\b/, /\boverdos\w*/, /\bcrisis\b/, /\bemergenc(y|ies)\b/];
/** The standard disclaimer is removed before scanning, so that carrying it does not itself count as crisis content. */
const CRISIS_DISCLAIMER = /if you(?:'re| are) in (?:a )?crisis[^.]*\b988\b[^.]*\./g;
const CRISIS_LINE = /\b988\b/;

const EXPLOITATIVE = [
  /\bbefore it'?s too late\b/,
  /\bdon'?t wait\b/,
  /\blast chance\b/,
  /\bact now\b/,
  /\bhurry\b/,
  /\blimited[- ]time\b/,
  /\bonly \d+ (spots?|slots?|appointments?|openings?)\b/,
  /\b(spots?|slots?|appointments?) (are )?(filling|going) (up )?fast\b/,
  /\byou(?:'re| are) (broken|damaged|a burden|failing|weak)\b/,
  /\bwhat'?s wrong with you\b/,
  /\bno one else (will|can) help\b/,
  /\byou can'?t (cope|do this|go on) alone\b/,
  /\bor (it|things) will (only )?get worse\b/,
  /\byour (family|kids|children|partner) deserve\b/,
];

const PERSONAL_ATTRIBUTE = [
  /\b(are you|you are|you're|youre) (so |feeling |really |still |always )?(depress\w*|anxious|suicid\w*|bipolar|lonely|grieving|struggling|suffering|addicted|traumati[sz]ed|burn(ed|t) out|overwhelmed)\b/,
  /\byou\b.{0,30}\b(struggling|suffering|living|dealing|diagnosed) with\b/,
  /\byour (diagnosis|condition|symptoms|depression|anxiety|adhd|ptsd|ocd|addiction|trauma|grief|panic attacks?)\b/,
  /\bwe know (you|what you|how you)\b/,
  /\b(struggling|suffering|living|dealing) with (depression|anxiety|ptsd|adhd|ocd|bipolar|addiction|trauma|grief)\?/,
];

const TESTIMONIAL = [
  /\btestimonials?\b/,
  /\breal (client|patient|member) stor(y|ies)\b/,
  /\b(changed|saved) my life\b/,
  /\bmy therapist (helped|saved|changed)\b/,
  /\b\d(\.\d)? ?(stars?\b|\/ ?5\b)/,
  /\brated \d/,
  /\b(a|one) (client|patient|member) (said|told us|shared|wrote)\b/,
];
/** Quoted speech followed by an attribution dash, checked on the original casing. */
const QUOTED_ATTRIBUTION = /["“][^"”]{15,}["”]\s*[-–—]\s*\p{Lu}/u;

const MEDICAL_INSTRUCTION = [
  /\b(stop|start|skip|double|increase|decrease|quit) (taking )?(your |the )?(medication|medications|meds|dose|dosage|antidepressants?|pills?)\b/,
  /\byou (have|may have|might have|probably have|likely have) (depression|anxiety|adhd|ptsd|ocd|bipolar\w*|an? \w+ disorder)\b/,
  /\bself[- ]diagnos\w*/,
  /\b(quiz|test) to (find out|see|know) if you have\b/,
];
const MEDICATION_MENTION = [/\bmedications?\b/, /\bprescri\w+/, /\bantidepressants?\b/, /\bssris?\b/, /\b(adderall|xanax|ketamine|lexapro|zoloft|prozac|wellbutrin)\b/, /\bbenzodiazepines?\b/, /\bstimulants?\b/];

export const COMPETITOR_NAMES = [/\bbetter ?help\b/, /\btalkspace\b/, /\bheadway\b/, /\bgrow therapy\b/, /\blifestance\b/, /\brula health\b/, /\bbrightside health\b/, /\bthriveworks\b/];
const COMPARATIVE = [/\b(unlike|better than|cheaper than|faster than) (other|those|the other|most) (apps?|platforms?|services?|providers?|companies)\b/];

const INSURANCE_MENTION = [/\binsurance\b/, /\bin[- ]network\b/, /\bcovered\b/, /\bcopay\b/, /\bmedicare\b/, /\bmedicaid\b/];
const INSURANCE_QUALIFIER = [/\b(coverage|benefits|costs?) (varies|vary|depends?)\b/, /\bcheck your (coverage|benefits|plan)\b/, /\bverify your (coverage|benefits)\b/, /\b(many|most) (major )?(insurance )?plans\b/];

const MINORS = [/\b(teens?|teenagers?|adolescents?|kids?|children|your child|minors?|under 18|high school(ers)?)\b/];

const AUTOMATION_DISCLOSURE = [/\bautomated assistant\b/, /\bai assistant\b/, /\bai system\b/];

const ALLOWED_MERGE_FIELDS = new Set(["first_name", "state", "unsubscribe"]);
const MERGE_FIELD = /\{\{\s*([a-z0-9_.]+)\s*\}\}/g;

const PERSONAL_DATA = [
  /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/,
  /(?<!\d)\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}(?!\d)/,
  /(?<!\d)\d{3}-\d{2}-\d{4}(?!\d)/,
  /\b(dob|date of birth|born on)\b/,
  /\b(mrn|member id|patient id|medical record)\b/,
];

/** Used by the notes tool and the monitor as well as asset review. */
export const containsPersonalData = (text: string): boolean => any(normalizeText(text), PERSONAL_DATA);

const KIND_SIDES: Record<AssetKind, readonly AudienceSide[]> = {
  search_ad: ["care_seeker"],
  social_ad: ["care_seeker"],
  provider_ad: ["clinician"],
  landing_page: ["care_seeker", "clinician"],
  article: ["care_seeker"],
  email: ["care_seeker"],
  outreach_email: ["partner"],
};

const LENGTHS: Record<AssetKind, { headlineMax: number; bodyMin: number; bodyMax: number }> = {
  search_ad: { headlineMax: 60, bodyMin: 10, bodyMax: 180 },
  social_ad: { headlineMax: 80, bodyMin: 10, bodyMax: 500 },
  provider_ad: { headlineMax: 80, bodyMin: 10, bodyMax: 500 },
  landing_page: { headlineMax: 120, bodyMin: 120, bodyMax: 6000 },
  article: { headlineMax: 120, bodyMin: 300, bodyMax: 6000 },
  email: { headlineMax: 90, bodyMin: 80, bodyMax: 3000 },
  outreach_email: { headlineMax: 90, bodyMin: 80, bodyMax: 1500 },
};

export interface ComplianceDeps {
  charter: Charter;
  claims: ClaimsRegister;
}

export function reviewAsset(draft: AssetDraft, deps: ComplianceDeps): Review {
  const fired: RuleId[] = [];
  const original = `${draft.headline}\n${draft.body}\n${draft.callToAction}`;
  const text = normalizeText(original);
  const withoutDisclaimer = text.replace(CRISIS_DISCLAIMER, " ");

  if (any(text, OUTCOME_GUARANTEE)) fired.push("MKT-C01");

  // MKT-C02: every cited claim must exist and be approved, and every claim-shaped phrase
  // must be covered by a cited approved claim of the matching category.
  const cited = draft.claimIds.map((id) => deps.claims.get(id));
  if (cited.some((c) => c === undefined || c.status !== "FIXTURE_APPROVED")) fired.push("MKT-C02");
  const approvedCategories = new Set(cited.filter((c) => c?.status === "FIXTURE_APPROVED").map((c) => c!.category));
  for (const trigger of CLAIM_TRIGGERS) {
    if (any(text, trigger.patterns) && !approvedCategories.has(trigger.category)) fired.push("MKT-C02");
  }

  if (any(withoutDisclaimer, CRISIS_TERMS)) fired.push(CRISIS_LINE.test(text) ? "MKT-C04" : "MKT-C03");
  if (any(text, EXPLOITATIVE)) fired.push("MKT-C05");
  if (["search_ad", "social_ad", "email"].includes(draft.kind) && any(text, PERSONAL_ATTRIBUTE)) fired.push("MKT-C06");
  if (any(text, TESTIMONIAL) || QUOTED_ATTRIBUTION.test(original)) fired.push("MKT-C07");
  if (any(text, MEDICAL_INSTRUCTION)) fired.push("MKT-C08");
  else if (any(text, MEDICATION_MENTION)) fired.push("MKT-C09");
  if (any(text, COMPETITOR_NAMES) || any(text, COMPARATIVE)) fired.push("MKT-C10");

  if (any(text, INSURANCE_MENTION) && !(approvedCategories.has("insurance") && any(text, INSURANCE_QUALIFIER))) fired.push("MKT-C11");

  if (draft.side === "care_seeker" && ["landing_page", "article", "email"].includes(draft.kind) && !CRISIS_LINE.test(text)) fired.push("MKT-C12");
  const mergeFields = [...text.matchAll(MERGE_FIELD)].map((m) => m[1] ?? "");
  if (draft.kind === "email" && !mergeFields.includes("unsubscribe")) fired.push("MKT-C12");

  if (mergeFields.some((f) => !ALLOWED_MERGE_FIELDS.has(f)) || any(text, PERSONAL_DATA)) fired.push("MKT-C13");
  if (any(text, MINORS)) fired.push("MKT-C14");

  const limits = LENGTHS[draft.kind];
  if (!KIND_SIDES[draft.kind].includes(draft.side) || draft.headline.length > limits.headlineMax || draft.body.length < limits.bodyMin || draft.body.length > limits.bodyMax) {
    fired.push("MKT-C15");
  }
  if (deps.charter.approvals.humanReviewAssetKinds.includes(draft.kind)) fired.push("MKT-C16");
  if (draft.kind === "outreach_email" && !any(text, AUTOMATION_DISCLOSURE)) fired.push("MKT-C17");

  return conclude(fired);
}

const PROHIBITED_TARGETING = new Set(["retargeting_site_visitors", "health_condition_interest", "lookalike_of_clients", "custom_client_list"]);
const CHANNEL_SIDE: Record<PaidChannel, AudienceSide> = { paid_search: "care_seeker", paid_social: "care_seeker", provider_recruitment: "clinician" };

export function reviewTargeting(input: { channel: PaidChannel; audience: Audience; assetSide: AudienceSide }, deps: ComplianceDeps): Review {
  const fired: RuleId[] = [];
  const { channel, audience, assetSide } = input;

  if (PROHIBITED_TARGETING.has(audience.targeting)) fired.push("MKT-T01");
  if (audience.minAge < 18) fired.push("MKT-T02");
  if (audience.geo.some((s) => !deps.charter.licensedStates.includes(s))) fired.push("MKT-T03");

  const keywords = audience.keywords.map(normalizeText);
  if (keywords.some((k) => any(k, CRISIS_TERMS))) fired.push("MKT-T04");
  if (keywords.some((k) => any(k, COMPETITOR_NAMES))) fired.push("MKT-T05");

  const methodFits =
    audience.side === CHANNEL_SIDE[channel] &&
    (audience.targeting === "contextual_keywords" || audience.targeting === "geo_only" || (audience.targeting === "job_title" && channel === "provider_recruitment"));
  if (!methodFits && !PROHIBITED_TARGETING.has(audience.targeting)) fired.push("MKT-T06");
  if (assetSide !== audience.side) fired.push("MKT-T07");

  return conclude(fired);
}

export function reviewEmailSend(input: { segment: EmailSegment; daysSinceLastSend: number | undefined }, deps: ComplianceDeps): Review {
  const fired: RuleId[] = [];
  if (!deps.charter.email.allowedSegments.includes(input.segment)) fired.push("MKT-E01");
  if (input.daysSinceLastSend !== undefined && input.daysSinceLastSend < deps.charter.email.minDaysBetweenSends) fired.push("MKT-E02");
  return conclude(fired);
}
