/**
 * The champions board, on the real F.U.S.E. engine: every deck part run to
 * failure under every set of conditions.
 */
import { createRequire } from "module";
import { beforeAll, describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
type Standings = import("../src/components/arena/standings").Standings;
let standings: Standings;
let deckSize = 0;
let scenarioCount = 0;

beforeAll(async () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g = globalThis as any;
  const mod = require("../public/js/component-failure-engine.js");
  g.window = { ...(g.window ?? {}), FailureEngine: mod?.detectFailure ? mod : g.FailureEngine };
  const arena = await import("../src/components/arena/arenaData");
  const scenarios = await import("../src/components/arena/scenarios");
  const random = await import("../src/components/arena/arenaRandom");
  const library = await import("../src/components/builder/componentLibrary");
  const S = await import("../src/components/arena/standings");
  const deck = random
    .randomPool(library.UNIFIED_COMPONENT_ACTIONS)
    .map((a, i) => arena.buildArenaAgents([arena.arenaSourceFromLibrary(a, i)], null)[0]);
  deckSize = deck.length;
  scenarioCount = scenarios.ARENA_SCENARIOS.length;
  standings = S.computeStandings(deck, scenarios.ARENA_SCENARIOS);
});

describe("arena standings", () => {
  it("runs every part under every set of conditions", () => {
    expect(standings.runCount).toBe(deckSize * scenarioCount);
    expect(standings.partCount).toBeGreaterThan(50);
  });

  it("every run ends in a failure", () => {
    for (const c of standings.conditions) {
      expect(c.champion).toBeTruthy();
      expect(c.firstOut.seconds).toBeLessThan(60);
    }
  });

  it("names a champion with a real figure in every category", () => {
    for (const category of standings.categories) {
      expect(category.top.length, category.title).toBeGreaterThan(0);
      for (const r of category.top) expect(Number.isFinite(r.value) && r.value > 0, category.title).toBe(true);
      // Highest first.
      const values = category.top.map((r) => r.value);
      expect([...values].sort((a, b) => b - a)).toEqual(values);
    }
  });

  it("keeps fuses and lamps off the heat board", () => {
    const heat = standings.categories.find((c) => c.id === "heat")!;
    for (const r of heat.top) expect(["fuse", "lamp"]).not.toContain(r.part.family);
  });

  it("ranks capacitors on volts and fuses on amps", () => {
    expect(standings.families.find((f) => f.family === "capacitor")?.measure).toBe("volts");
    expect(standings.families.find((f) => f.family === "fuse")?.measure).toBe("amps");
    for (const f of standings.families) expect(f.best.value).toBeGreaterThanOrEqual(f.worst.value);
  });

  it("weakest are listed weakest first", () => {
    const v = standings.weakest.map((r) => r.value);
    expect([...v].sort((a, b) => a - b)).toEqual(v);
  });
});
