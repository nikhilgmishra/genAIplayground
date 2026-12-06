import { createHash } from "node:crypto";

/**
 * Deterministic JSON (sorted keys, no whitespace) for digests and the audit hash
 * chain. Same contract as `platform/src/shared/canonical.ts`; duplicated because the
 * two packages share no build.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(normalize(value));
}

function normalize(value: unknown): unknown {
  if (value === null) return null;
  if (value === undefined) throw new TypeError("undefined has no canonical JSON form");
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError("non-finite number has no canonical JSON form");
    return value;
  }
  if (typeof value === "string" || typeof value === "boolean") return value;
  if (Array.isArray(value)) return value.map(normalize);
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      const v = (value as Record<string, unknown>)[key];
      if (v === undefined) continue;
      out[key] = normalize(v);
    }
    return out;
  }
  throw new TypeError(`unsupported type ${typeof value}`);
}

export const sha256Hex = (input: string): string => createHash("sha256").update(input).digest("hex");

export const digestOf = (value: unknown): string => sha256Hex(canonicalJson(value));
