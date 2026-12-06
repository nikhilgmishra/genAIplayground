/**
 * Seeded pseudo-random source (mulberry32). Every stochastic step of the simulated
 * market draws from one of these, so a run is reproducible from (seed, driver, days).
 * Not for security purposes.
 */
export class Prng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /** Uniform in [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Standard normal (Box-Muller). */
  normal(): number {
    const u = Math.max(this.next(), 1e-12);
    const v = this.next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  /** Multiplicative noise with median 1; `sigma` is the log-scale spread. */
  logNormal(sigma: number): number {
    return Math.exp(sigma * this.normal());
  }

  /**
   * Number of successes in `n` trials with probability `p`. Exact for small n, a
   * clamped normal approximation otherwise (adequate for a planning simulation).
   */
  binomial(n: number, p: number): number {
    const trials = Math.max(0, Math.floor(n));
    const prob = Math.min(1, Math.max(0, p));
    if (trials === 0 || prob === 0) return 0;
    if (prob === 1) return trials;
    if (trials <= 60) {
      let k = 0;
      for (let i = 0; i < trials; i++) if (this.next() < prob) k++;
      return k;
    }
    const mean = trials * prob;
    const sd = Math.sqrt(trials * prob * (1 - prob));
    return Math.min(trials, Math.max(0, Math.round(mean + sd * this.normal())));
  }

  /** Independent stream derived from this one (stable for a given label). */
  fork(label: string): Prng {
    let h = 2166136261 ^ this.state;
    for (let i = 0; i < label.length; i++) h = Math.imul(h ^ label.charCodeAt(i), 16777619);
    return new Prng(h >>> 0);
  }
}
