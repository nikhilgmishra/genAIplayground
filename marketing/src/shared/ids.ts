/**
 * Sequential opaque identifiers (`cmp_0001`). Deterministic on purpose: a run must be
 * reproducible from its seed, and the ids carry no content from assets or contacts.
 */
export class IdFactory {
  private readonly counters = new Map<string, number>();

  next(prefix: string): string {
    if (!/^[a-z]{2,6}$/.test(prefix)) throw new Error(`invalid id prefix ${prefix}`);
    const n = (this.counters.get(prefix) ?? 0) + 1;
    this.counters.set(prefix, n);
    return `${prefix}_${String(n).padStart(4, "0")}`;
  }
}
