import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { UNIFIED_COMPONENT_ACTIONS } from "../builder/componentLibrary";
import { arenaSourceFromLibrary, buildArenaAgents } from "./arenaData";
import { startScaledTicker, resetMoments } from "./failMoment";
import { RAMP_RATE_SCALE, breakAtMs, rampCeilingMs, trackLengthMs } from "./rampTrack";
import { DEFAULT_SCENARIO } from "./scenarios";
import { createInitialBattleState, step } from "./useArenaBattle";

const agents = buildArenaAgents(
  UNIFIED_COMPONENT_ACTIONS.filter((a) => ["resistor", "led", "lamp"].includes(a.builderType ?? ""))
    .slice(0, 3)
    .map((a, i) => arenaSourceFromLibrary(a, i)),
  null,
);

describe("the Ramp strip's marks", () => {
  it("puts each break mark exactly where the run breaks the part", () => {
    expect(agents.length).toBeGreaterThan(0);
    let state = { ...createInitialBattleState(agents, DEFAULT_SCENARIO), status: "battling" as const } as ReturnType<typeof step>;
    for (let i = 0; i < 2000 && state.status === "battling"; i += 1) state = step(state);
    for (const agent of agents) {
      const ran = state.agents.find((a) => a.id === agent.id)!;
      expect(breakAtMs(agent, DEFAULT_SCENARIO)).toBe(ran.failedAtMs);
    }
  });

  it("runs the track past the last break, or to the top when a part holds", () => {
    expect(trackLengthMs([1000, 5000], 40000)).toBe(6000);
    expect(trackLengthMs([1000, null], 40000)).toBe(40000);
    expect(rampCeilingMs(DEFAULT_SCENARIO)).toBeGreaterThan(DEFAULT_SCENARIO.rampMs);
  });
});

describe("Pause", () => {
  it("parks the load and lets the heat build", () => {
    let state = { ...createInitialBattleState(agents, DEFAULT_SCENARIO), status: "battling" as const } as ReturnType<typeof step>;
    for (let i = 0; i < 10; i += 1) state = step(state);
    const before = state;
    state = { ...state, paused: true };
    for (let i = 0; i < 10; i += 1) state = step(state);
    expect(state.stressFactor).toBe(before.stressFactor);
    expect(state.agents[0].tempC).toBeGreaterThan(before.agents[0].tempC);
    state = step({ ...state, paused: false });
    expect(state.stressFactor).toBeGreaterThan(before.stressFactor);
  });
});

describe("Slow and Fast", () => {
  it("plays the same ticks three times as often, never a bigger tick", () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance", "Date"] });
    resetMoments();
    const count = (scale: number) => {
      let n = 0;
      const stop = startScaledTicker(120, () => { n += 1; }, () => scale);
      vi.advanceTimersByTime(12000);
      stop();
      return n;
    };
    const slow = count(RAMP_RATE_SCALE.slow), fast = count(RAMP_RATE_SCALE.fast);
    vi.useRealTimers();
    expect(fast / slow).toBeGreaterThan(2.9);
    expect(fast / slow).toBeLessThan(3.1);
  });
});

it("is wired to the shared strip file", () => {
  expect(readFileSync("src/components/arena/ArenaDashboard.tsx", "utf8")).toContain("ramp-strip/RampStrip");
});
