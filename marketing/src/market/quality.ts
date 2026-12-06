/**
 * Deterministic stand-in for creative quality in the simulated market: a multiplier
 * around 1 derived from whether the copy carries the approved positioning. LOCAL FIXTURE:
 * it rewards nothing that the compliance rules forbid, and it is not a model of real
 * ad performance.
 */
import type { AssetDraft } from "../protocol/index.js";
import { normalizeText } from "../compliance/engine.js";
import { sha256Hex } from "../shared/index.js";

const CARE_SIGNALS = [/\binsurance\b/, /\b(in[- ]person|video|online)\b/, /\bmatch(ed|ing)?\b/, /\blicensed\b/];
const CLINICIAN_SIGNALS = [/\b(credentialing|billing)\b/, /\b(your own schedule|flexible|caseload)\b/, /\b(referrals?|clients)\b/, /\bfocus on care\b/];
const CLEAR_CTA = /^(find a therapist|get matched|check your coverage|get started|apply to join|apply today|learn more|start your application|book a call|read more)$/;

export function assetQuality(draft: AssetDraft): number {
  const text = normalizeText(`${draft.headline} ${draft.body}`);
  const signals = draft.side === "clinician" ? CLINICIAN_SIGNALS : CARE_SIGNALS;
  let score = 0.8 + 0.08 * signals.filter((p) => p.test(text)).length;
  if (CLEAR_CTA.test(normalizeText(draft.callToAction))) score += 0.05;
  const jitter = (parseInt(sha256Hex(text).slice(0, 4), 16) / 0xffff - 0.5) * 0.08;
  return Math.round(Math.min(1.25, Math.max(0.7, score + jitter)) * 1000) / 1000;
}
