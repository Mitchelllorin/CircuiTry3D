/**
 * The quick loop: Random puts six random parts on the bench and runs them.
 * That loop is only quick if every random six actually FINISHES, and in a
 * time worth watching. Deals a few hundred fields across every scenario and
 * runs each to the end on the engine's own tick.
 */
import { describe, expect, it } from "vitest";
import { UNIFIED_COMPONENT_ACTIONS } from "../builder/componentLibrary";
import { arenaSourceFromLibrary, buildArenaAgents, ARENA_ROSTER_MAX } from "./arenaData";
import { randomField, randomPool } from "./arenaRandom";
import { ARENA_SCENARIOS } from "./scenarios";
import { TICK_MS } from "./stressTest";
import { createInitialBattleState, step } from "./useArenaBattle";

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

describe("Random six", () => {
  const deck = randomPool(UNIFIED_COMPONENT_ACTIONS);

  it("deals six parts of six different types", () => {
    const field = randomField(deck, ARENA_ROSTER_MAX, seeded(7));
    expect(field).toHaveLength(6);
    expect(new Set(field.map((a) => a.builderType)).size).toBe(6);
  });

  it("every random six finishes, in under a minute of bench time", () => {
    const rng = seeded(42);
    const times: number[] = [];
    for (let i = 0; i < 300; i += 1) {
      const scenario = ARENA_SCENARIOS[i % ARENA_SCENARIOS.length];
      const field = randomField(deck, ARENA_ROSTER_MAX, rng);
      const agents = buildArenaAgents(
        field.map((action, index) => arenaSourceFromLibrary(action, index)),
        null,
      );
      let state = { ...createInitialBattleState(agents, scenario), status: "battling" as const };
      let ticks = 0;
      while (state.status === "battling" && ticks < 2000) {
        state = step(state) as typeof state;
        ticks += 1;
      }
      expect(state.status, `${scenario.name}: ${field.map((a) => a.builderType).join(", ")}`).toBe(
        "complete",
      );
      times.push(ticks * TICK_MS);
    }
    times.sort((a, b) => a - b);
    const p = (q: number) => Math.round(times[Math.floor(q * (times.length - 1))] / 100) / 10;
    console.log(`random six run length: median ${p(0.5)}s, 90% ${p(0.9)}s, longest ${p(1)}s`);
    expect(times[times.length - 1]).toBeLessThan(60_000);
  });
});
