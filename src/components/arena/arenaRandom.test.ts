import { describe, expect, it } from "vitest";
import { UNIFIED_COMPONENT_ACTIONS } from "../builder/componentLibrary";
import { ARENA_SCENARIOS } from "./scenarios";
import {
  RANDOM_EXCLUDED_TYPES,
  pickOther,
  randomField,
  randomPart,
  randomPool,
  randomScenario,
} from "./arenaRandom";

const pool = randomPool(UNIFIED_COMPONENT_ACTIONS);

describe("arena Random", () => {
  it("never deals a source, ground or novelty card", () => {
    expect(pool.length).toBeGreaterThan(5);
    for (const action of pool) {
      expect(RANDOM_EXCLUDED_TYPES.has(action.builderType as string)).toBe(false);
    }
  });

  it("never repeats the part type it is told to avoid", () => {
    for (let i = 0; i < 200; i += 1) {
      const part = randomPart(pool, "resistor");
      expect(part?.builderType).not.toBe("resistor");
    }
  });

  it("spreads across part types, not across makes", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 400; i += 1) seen.add(randomPart(pool)?.builderType as string);
    const types = new Set(pool.map((action) => action.builderType));
    expect(seen.size).toBe(types.size);
  });

  it("deals a Battle field of different types", () => {
    const field = randomField(pool, 4);
    expect(field).toHaveLength(4);
    expect(new Set(field.map((action) => action.builderType)).size).toBe(4);
  });

  it("changes the conditions every spin", () => {
    for (let i = 0; i < 100; i += 1) {
      expect(randomScenario(ARENA_SCENARIOS, "bench")?.id).not.toBe("bench");
    }
  });

  it("still answers when there is only one choice", () => {
    expect(pickOther(["only"], "only")).toBe("only");
    expect(pickOther([], null)).toBeNull();
  });
});
