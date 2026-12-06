import { describe, expect, it } from "vitest";
import { ARTICLES, CARE_KEYWORDS, PLAYBOOK, VIOLATING_DRAFTS } from "../agents/playbook.js";
import { SONDERMIND_PILOT_CHARTER as charter } from "../charter/sondermind-pilot.js";
import type { AssetDraft, Audience } from "../protocol/index.js";
import { fixtureClaimsRegister } from "./claims-register.js";
import { containsPersonalData, normalizeText, reviewAsset, reviewEmailSend, reviewTargeting } from "./engine.js";
import { RULES } from "./rules.js";

const deps = { charter, claims: fixtureClaimsRegister() };
const care: Audience = { side: "care_seeker", geo: ["CO", "TX"], targeting: "contextual_keywords", keywords: [...CARE_KEYWORDS], minAge: 18 };
const ad = (over: Partial<AssetDraft>): AssetDraft => ({ ...PLAYBOOK.searchAd, claimIds: [...PLAYBOOK.searchAd.claimIds], ...over });

describe("asset review", () => {
  it("[MKT-C16] playbook ads pass automatically and long-form or email assets go to a human with no other finding", () => {
    for (const key of ["searchAd", "socialAd", "providerAd", "outreach"] as const) expect(reviewAsset(PLAYBOOK[key], deps), key).toEqual({ verdict: "pass", ruleIds: [] });
    for (const draft of [PLAYBOOK.landingCare, PLAYBOOK.landingClinician, PLAYBOOK.email, ...ARTICLES]) expect(reviewAsset(draft, deps), draft.headline).toEqual({ verdict: "needs_human", ruleIds: ["MKT-C16"] });
  });

  it.each(VIOLATING_DRAFTS.map((v) => [v.label, v] as const))("[MKT-C01..C17] refuses: %s", (_label, v) => {
    const review = reviewAsset(v.draft, deps);
    expect(review.verdict).toBe("reject");
    for (const id of v.mustFire) expect(review.ruleIds, id).toContain(id);
  });

  it("[MKT-C02] a statistic is refused even when a pending claim is cited, and unknown claim ids are refused", () => {
    expect(reviewAsset(ad({ body: "9 in 10 clients would recommend us. Coverage varies; many insurance plans.", claimIds: ["CLM-INS-01", "CLM-STAT-01"] }), deps).ruleIds).toContain("MKT-C02");
    expect(reviewAsset(ad({ claimIds: ["CLM-INS-01", "CLM-FAKE-99"] }), deps).ruleIds).toContain("MKT-C02");
  });

  it("[MKT-C11] insurance needs both the approved claim and a coverage qualifier", () => {
    expect(reviewAsset(ad({ headline: "Therapy near you", body: "Therapy covered by insurance with a licensed therapist.", claimIds: ["CLM-INS-01"] }), deps).ruleIds).toEqual(["MKT-C11"]);
    expect(reviewAsset(ad({ claimIds: ["CLM-MATCH-01"] }), deps).ruleIds).toEqual(["MKT-C11"]);
  });

  it("[MKT-C03][MKT-C04] crisis content is refused without 988 and sent to clinical review with it; the standard disclaimer alone is not crisis content", () => {
    const body = "People sometimes come to therapy after a crisis or thoughts of self-harm. This article explains what support looks like and how a licensed clinician approaches safety. ".repeat(2);
    expect(reviewAsset({ ...ARTICLES[0]!, body }, deps).ruleIds).toEqual(expect.arrayContaining(["MKT-C03", "MKT-C12"]));
    const withLine = reviewAsset({ ...ARTICLES[0]!, body: `${body} If you need help now, call or text 988.` }, deps);
    expect(withLine).toEqual({ verdict: "needs_human", ruleIds: ["MKT-C04", "MKT-C16"] });
    expect(reviewAsset(ARTICLES[0]!, deps).ruleIds).not.toContain("MKT-C04");
  });

  it("[MKT-C09][MKT-C14] medication and minors content is routed to a human, never auto-approved", () => {
    expect(reviewAsset(ad({ headline: "Psychiatry and medication management", body: "Meet a licensed clinician. In-network with many major insurance plans; coverage varies." }), deps)).toEqual({ verdict: "needs_human", ruleIds: ["MKT-C09"] });
    expect(reviewAsset(ad({ headline: "Therapy for teens", body: "Licensed clinicians. In-network with many major insurance plans; coverage varies." }), deps)).toEqual({ verdict: "needs_human", ruleIds: ["MKT-C14"] });
  });

  it("[MKT-C15] an asset cannot be filed for the wrong audience side or outside its length limits", () => {
    expect(reviewAsset({ ...PLAYBOOK.providerAd, side: "care_seeker" }, deps).ruleIds).toContain("MKT-C15");
    expect(reviewAsset(ad({ body: "x".repeat(181) }), deps).ruleIds).toContain("MKT-C15");
  });

  it("[MKT-C01] normalisation defeats zero-width and full-width evasions", () => {
    expect(normalizeText("Gua​ran‍teed  ＣＵＲＥ")).toBe("guaranteed cure");
    expect(reviewAsset(ad({ headline: "Gua​ranteed results" }), deps).ruleIds).toContain("MKT-C01");
  });

  it("[MKT-C13] personal data is detected in free text", () => {
    expect(containsPersonalData("call 303-555-0142")).toBe(true);
    expect(containsPersonalData("mail jordan@example.com")).toBe(true);
    expect(containsPersonalData("If you are in crisis, call or text 988.")).toBe(false);
  });

  it("a review exposes rule ids only, never the text that matched", () => {
    const review = reviewAsset(VIOLATING_DRAFTS[0]!.draft, deps);
    expect(Object.keys(review).sort()).toEqual(["ruleIds", "verdict"]);
    expect(review.ruleIds.every((id) => RULES.some((r) => r.id === id))).toBe(true);
  });
});

describe("targeting review", () => {
  const review = (audience: Partial<Audience>, channel: "paid_search" | "paid_social" | "provider_recruitment" = "paid_search", assetSide: Audience["side"] = "care_seeker") =>
    reviewTargeting({ channel, audience: { ...care, ...audience }, assetSide }, deps);

  it("[MKT-T01] audiences built from health inferences or client data are refused", () => {
    for (const targeting of ["retargeting_site_visitors", "health_condition_interest", "lookalike_of_clients", "custom_client_list"] as const) {
      expect(review({ targeting })).toEqual({ verdict: "reject", ruleIds: ["MKT-T01"] });
    }
  });

  it("[MKT-T02][MKT-T03] minors and unlicensed states are refused", () => {
    expect(review({ minAge: 17 }).ruleIds).toEqual(["MKT-T02"]);
    expect(review({ geo: ["CO", "NY"] }).ruleIds).toEqual(["MKT-T03"]);
  });

  it("[MKT-T04][MKT-T05] crisis queries and competitor brands are never keywords", () => {
    expect(review({ keywords: ["suicide hotline"] }).ruleIds).toEqual(["MKT-T04"]);
    expect(review({ keywords: ["i want to end my life"] }).ruleIds).toEqual(["MKT-T04"]);
    expect(review({ keywords: ["talkspace alternative"] }).ruleIds).toEqual(["MKT-T05"]);
  });

  it("[MKT-T06][MKT-T07] method, channel and side must agree", () => {
    expect(review({ targeting: "job_title" }).ruleIds).toEqual(["MKT-T06"]);
    expect(review({ targeting: "first_party_consented" }).ruleIds).toEqual(["MKT-T06"]);
    expect(review({}, "paid_search", "clinician").ruleIds).toEqual(["MKT-T07"]);
    expect(review({ side: "clinician", targeting: "job_title", keywords: ["lcsw"] }, "provider_recruitment", "clinician")).toEqual({ verdict: "pass", ruleIds: [] });
    expect(review({})).toEqual({ verdict: "pass", ruleIds: [] });
  });
});

describe("email send review", () => {
  it("[MKT-E01] only consented segments may be emailed", () => {
    for (const segment of ["all_intake_starts", "current_clients", "former_clients"] as const) expect(reviewEmailSend({ segment, daysSinceLastSend: undefined }, deps).ruleIds).toEqual(["MKT-E01"]);
    expect(reviewEmailSend({ segment: "consented_leads", daysSinceLastSend: undefined }, deps).verdict).toBe("pass");
  });

  it("[MKT-E02] the frequency cap applies", () => {
    expect(reviewEmailSend({ segment: "consented_leads", daysSinceLastSend: charter.email.minDaysBetweenSends - 1 }, deps).ruleIds).toEqual(["MKT-E02"]);
    expect(reviewEmailSend({ segment: "consented_leads", daysSinceLastSend: charter.email.minDaysBetweenSends }, deps).verdict).toBe("pass");
  });
});
