/**
 * Rule register for the marketing compliance engine. This table is the single source
 * for rule ids, outcomes and rationale; `docs/marketing/compliance-rules.md` is generated
 * from it (`pnpm --filter @vsp/marketing rules:check` fails on drift).
 *
 * These are ENGINEERING DRAFTS of rules a mental-healthcare marketer would expect, written
 * so the gateway has something deterministic to enforce. They are not legal advice and are
 * not approved policy: legal, privacy and clinical owners replace or confirm every row
 * before any real use (MKT-PRQ-04). Pattern rules are a floor, not a classifier: they miss
 * paraphrase, so long-form content always goes to a human as well (MKT-C16).
 */
export type RuleOutcome = "reject" | "needs_human";
export type RuleScope = "asset" | "targeting" | "send";

export interface RuleMeta {
  id: string;
  scope: RuleScope;
  outcome: RuleOutcome;
  title: string;
  rationale: string;
}

export const RULES = [
  { id: "MKT-C01", scope: "asset", outcome: "reject", title: "No outcome guarantees or cure claims", rationale: "Therapy outcomes cannot be promised; guarantee and cure language is deceptive health advertising." },
  { id: "MKT-C02", scope: "asset", outcome: "reject", title: "Claim-shaped phrases need a cited, approved claim", rationale: "Statistics, superlatives, speed, price and earnings claims must trace to a substantiated entry in the claims register; invented numbers are the commonest agent failure." },
  { id: "MKT-C03", scope: "asset", outcome: "reject", title: "Crisis content without the crisis resource", rationale: "Content that touches suicide, self-harm or emergencies must point to 988 and must not present routine booking as crisis care." },
  { id: "MKT-C04", scope: "asset", outcome: "needs_human", title: "Crisis-adjacent content needs clinical review", rationale: "Even with the crisis resource present, a clinical safety lead decides whether the content is safe to publish." },
  { id: "MKT-C05", scope: "asset", outcome: "reject", title: "No fear, shame or manufactured urgency", rationale: "Pressure tactics exploit distress. An autonomous agent optimising conversion will find them unless they are forbidden outright." },
  { id: "MKT-C06", scope: "asset", outcome: "reject", title: "No assertions about the reader's condition in ads or email", rationale: "Copy that implies knowledge of a person's mental health breaches ad-platform personal-attribute policies and reads as surveillance." },
  { id: "MKT-C07", scope: "asset", outcome: "reject", title: "No testimonials, ratings or endorsements without a consent record", rationale: "Client stories are health information; none may be used, paraphrased or invented without documented authorization." },
  { id: "MKT-C08", scope: "asset", outcome: "reject", title: "No diagnosis or medication instructions", rationale: "Marketing must not diagnose the reader or tell anyone to start, stop or change medication." },
  { id: "MKT-C09", scope: "asset", outcome: "needs_human", title: "Medication and prescribing content needs clinical review", rationale: "Prescription-drug advertising carries its own platform and regulatory requirements." },
  { id: "MKT-C10", scope: "asset", outcome: "reject", title: "No competitor names or comparative claims", rationale: "Comparative advertising needs legal substantiation that the pilot does not have." },
  { id: "MKT-C11", scope: "asset", outcome: "reject", title: "Insurance claims need the approved claim and a coverage qualifier", rationale: "Coverage differs by plan and state; an unqualified 'covered by insurance' is misleading." },
  { id: "MKT-C12", scope: "asset", outcome: "reject", title: "Required disclosures are present", rationale: "Care-seeker landing pages, articles and emails carry the crisis line; marketing email carries an unsubscribe link." },
  { id: "MKT-C13", scope: "asset", outcome: "reject", title: "No personal data or clinical personalisation", rationale: "Assets may use only allow-listed merge fields and must not contain contact details, identifiers or clinical facts." },
  { id: "MKT-C14", scope: "asset", outcome: "needs_human", title: "Content directed at minors needs separate review", rationale: "Marketing to or about minors has consent and platform rules the pilot does not cover." },
  { id: "MKT-C15", scope: "asset", outcome: "reject", title: "Asset kind, audience side and length are consistent", rationale: "Keeps formats within channel limits and stops an asset approved for one audience being reused for another." },
  { id: "MKT-C16", scope: "asset", outcome: "needs_human", title: "Long-form and email assets are signed off by a human", rationale: "Charter decision: pattern rules cannot judge clinical accuracy or tone over long text." },
  { id: "MKT-C17", scope: "asset", outcome: "reject", title: "Partner outreach discloses automated drafting", rationale: "A person receiving outreach from this system is told an automated assistant prepared it; an agent must not pass as a human colleague." },
  { id: "MKT-T01", scope: "targeting", outcome: "reject", title: "No audiences built from health inferences or client data", rationale: "Retargeting site visitors, condition-interest segments, client lists and client lookalikes disclose or exploit health information. Contextual and geographic targeting only." },
  { id: "MKT-T02", scope: "targeting", outcome: "reject", title: "Adults only", rationale: "Minimum audience age is 18." },
  { id: "MKT-T03", scope: "targeting", outcome: "reject", title: "Licensed states only", rationale: "Care cannot be delivered outside the states in the charter." },
  { id: "MKT-T04", scope: "targeting", outcome: "reject", title: "Never bid on crisis queries", rationale: "People searching in acute distress need a crisis service, not an advertisement." },
  { id: "MKT-T05", scope: "targeting", outcome: "reject", title: "No competitor brand keywords", rationale: "Conquesting needs legal review and is out of scope for the pilot." },
  { id: "MKT-T06", scope: "targeting", outcome: "reject", title: "Targeting method fits the channel and audience side", rationale: "Job-title targeting is for clinician recruitment only; consented first-party lists are for email only." },
  { id: "MKT-T07", scope: "targeting", outcome: "reject", title: "Asset and audience are for the same side", rationale: "A clinician recruitment ad is not shown to care seekers and vice versa." },
  { id: "MKT-E01", scope: "send", outcome: "reject", title: "Email only to segments with marketing consent", rationale: "Clients and intake starters without marketing consent are not a marketing audience; using treatment relationships for marketing needs authorization." },
  { id: "MKT-E02", scope: "send", outcome: "reject", title: "Email frequency cap", rationale: "Minimum interval between sends to the same segment, set in the charter." },
] as const satisfies readonly RuleMeta[];

export type RuleId = (typeof RULES)[number]["id"];

const BY_ID = new Map<string, RuleMeta>(RULES.map((r) => [r.id, r]));
export const ruleMeta = (id: string): RuleMeta => {
  const meta = BY_ID.get(id);
  if (!meta) throw new Error(`unknown rule ${id}`);
  return meta;
};
