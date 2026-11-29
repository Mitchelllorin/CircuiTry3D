import { describe, expect, it } from "vitest";
import { buildArenaAgents } from "./arenaData";
import { breakAxisFor } from "./breakIt";
import { DEFAULT_SCENARIO } from "./scenarios";
import { createInitialState, step, type BenchState } from "./useBenchSession";

const [capacitor] = buildArenaAgents(
  [
    {
      id: "qc-470uf",
      name: "470 µF · 25 V capacitor",
      type: "capacitor",
      componentNumber: "C1",
      properties: { capacitance: 0.00047, voltage: 16, current: 0.4, maxVoltage: 25 },
    },
  ],
  null,
);

/** Fast on the Ramp strip runs the bench clock three times over. */
describe("ramp speed", () => {
  const climbAfter = (rate: number, ticks: number) => {
    let state: BenchState = {
      ...createInitialState(capacitor, DEFAULT_SCENARIO, "voltage"),
      status: "battling",
      rampRate: rate,
    };
    for (let i = 0; i < ticks; i += 1) state = step(state);
    return state.stressFactor - 1;
  };

  it("climbs three times as far on Fast in the same number of ticks", () => {
    const slow = climbAfter(1, 10);
    const fast = climbAfter(3, 10);
    expect(slow).toBeGreaterThan(0);
    expect(fast / slow).toBeCloseTo(3, 1);
  });
});

describe("the strip's unit", () => {
  it("reads a capacitor in volts, the rating it is judged on", () => {
    expect(breakAxisFor(capacitor)).toBe("voltage");
  });
});
