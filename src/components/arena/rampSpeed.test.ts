import { describe, it, expect } from "vitest";
import { advance, rampSpeedLabel, stepRampSpeed, tickPlan } from "./rampSpeed";
import { TICK_MS } from "./stressTest";
import { createInitialBattleState, step } from "./useArenaBattle";
import { DEFAULT_SCENARIO } from "./scenarios";
type ArenaBattleState = ReturnType<typeof createInitialBattleState>;

describe("ramp speed", () => {
  it("plans slower speeds as longer intervals and faster as more ticks", () => {
    expect(tickPlan(1)).toEqual({ intervalMs: TICK_MS, steps: 1 });
    expect(tickPlan(0.25)).toEqual({ intervalMs: TICK_MS * 4, steps: 1 });
    expect(tickPlan(8)).toEqual({ intervalMs: TICK_MS, steps: 8 });
  });
  it("steps up and down and holds at the ends", () => {
    expect(stepRampSpeed(1, 1)).toBe(2);
    expect(stepRampSpeed(1, -1)).toBe(0.5);
    expect(stepRampSpeed(8, 1)).toBe(8);
    expect(stepRampSpeed(0.25, -1)).toBe(0.25);
    expect(rampSpeedLabel(0.5)).toBe("½×");
  });
  it("stops advancing when the run ends", () => {
    let calls = 0;
    const out = advance({ status: "battling", n: 0 }, (s) => {
      calls += 1;
      return { status: s.n >= 2 ? "complete" : "battling", n: s.n + 1 };
    }, 8);
    expect(out.status).toBe("complete");
    expect(calls).toBe(3);
  });
  it("a battle ends the same way at 1x and at 8x", () => {
    const agents = [
      { id: "a", name: "R", componentNumber: "R1", family: "resistor", phase: "nominal",
        integrity: 1, tempC: 25, peakTempC: 25, metrics: { voltage: 5, current: 0.01, power: 0.05, resistance: 500 },
        ratings: { power: 0.25, voltage: 200, current: 0.03 }, properties: {} },
    ] as unknown as Parameters<typeof createInitialBattleState>[0];
    const start: ArenaBattleState = { ...createInitialBattleState(agents, DEFAULT_SCENARIO), status: "battling" };
    let slow = start;
    for (let k = 0; k < 5000 && slow.status === "battling"; k += 1) slow = step(slow);
    let fast = start;
    for (let k = 0; k < 1000 && fast.status === "battling"; k += 1) fast = advance(fast, step, 8);
    expect(fast.elapsedMs).toBe(slow.elapsedMs);
    expect(fast.status).toBe(slow.status);
    expect(slow.status).toBe("complete");
    expect(fast.agents.map((a) => a.phase)).toEqual(slow.agents.map((a) => a.phase));
  });
});
