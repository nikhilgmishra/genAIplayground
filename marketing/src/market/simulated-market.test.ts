import { describe, expect, it } from "vitest";
import { allocate } from "./simulated-market.js";
import { assetQuality } from "./quality.js";
import { PLAYBOOK } from "../agents/playbook.js";
import { Prng } from "../shared/index.js";

describe("capacity allocation", () => {
  it("gives everyone what they asked for when capacity allows", () => {
    expect(allocate(new Map([["a", 2], ["b", 3]]), 9)).toEqual(new Map([["a", 2], ["b", 3]]));
  });

  it("shares scarce capacity in proportion, never exceeding capacity or any one demand", () => {
    for (const capacity of [0, 1, 3, 7, 12]) {
      const demand = new Map([["a", 10], ["b", 5], ["c", 1], ["d", 0]]);
      const got = allocate(demand, capacity);
      const total = [...got.values()].reduce((x, y) => x + y, 0);
      expect(total).toBe(Math.min(capacity, 16));
      for (const [k, n] of got) expect(n).toBeLessThanOrEqual(demand.get(k)!);
    }
    expect(allocate(new Map([["a", 10], ["b", 5]]), 3).get("a")).toBe(2);
  });
});

describe("fixture determinism", () => {
  it("the generator is reproducible for a seed and differs across seeds", () => {
    const draw = (seed: number): number[] => {
      const rng = new Prng(seed);
      return [rng.next(), rng.normal(), rng.binomial(40, 0.3), rng.logNormal(0.2)];
    };
    expect(draw(7)).toEqual(draw(7));
    expect(draw(7)).not.toEqual(draw(8));
  });

  it("asset quality is a bounded, deterministic function of the draft", () => {
    for (const draft of Object.values(PLAYBOOK)) {
      const q = assetQuality(draft);
      expect(q).toBe(assetQuality({ ...draft }));
      expect(q).toBeGreaterThan(0);
      expect(q).toBeLessThanOrEqual(1.5);
    }
  });
});
