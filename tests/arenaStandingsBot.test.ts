/**
 * The nightly arena standings: battles on the app's own battle step, added up
 * night over night.
 */
import { createRequire } from "module";
import { readFileSync } from "fs";
import { beforeAll, describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
let core: typeof import("../scripts/arena-standings-core");
let data: typeof import("../src/components/arena/standingsData");

beforeAll(async () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g = globalThis as any;
  const mod = require("../public/js/component-failure-engine.js");
  g.window = { ...(g.window ?? {}), FailureEngine: mod?.detectFailure ? mod : g.FailureEngine };
  core = await import("../scripts/arena-standings-core");
  data = await import("../src/components/arena/standingsData");
});

describe("arena battles", () => {
  it("deals six parts of different types and places every one", () => {
    const rng = core.mulberry32(7);
    for (let i = 0; i < 20; i += 1) {
      const battle = core.runBattle(rng)!;
      expect(battle).toBeTruthy();
      expect(battle.placings).toHaveLength(6);
      expect(new Set(battle.placings.map((p) => p.key)).size).toBe(6);
      expect(battle.firstOutKey).toBeTruthy();
      // The first part out is never the winner.
      expect(battle.firstOutKey).not.toBe(battle.placings[0].key);
    }
  });

  it("gives the same battles for the same seed", () => {
    const a = core.runNight({ seed: 42, battles: 15 }).battles;
    const b = core.runNight({ seed: 42, battles: 15 }).battles;
    const shape = (r: typeof a) => r.map((x) => `${x.scenarioId}:${x.placings.map((p) => p.key).join(",")}`);
    expect(shape(a)).toEqual(shape(b));
  });
});

describe("standings add up night over night", () => {
  it("counts runs, wins and places", () => {
    const night1 = core.nightInto(null, { seed: 1, battles: 30, modelRev: "t", at: new Date("2026-12-10T09:00:00Z") });
    expect(night1.nights).toBe(1);
    expect(night1.totals.battles).toBe(30);
    expect(night1.totals.runs).toBe(night1.totals.battles + night1.totals.soloRuns);
    const parts = Object.values(night1.parts);
    expect(parts.reduce((n, p) => n + p.wins, 0)).toBe(30);
    expect(parts.reduce((n, p) => n + p.battles, 0)).toBe(30 * 6);
    expect(Object.values(night1.conditions).reduce((n, c) => n + c.battles, 0)).toBe(30);

    const night2 = core.nightInto(night1, { seed: 2, battles: 20, modelRev: "t", at: new Date("2026-12-11T09:00:00Z") });
    expect(night2.nights).toBe(2);
    expect(night2.totals.battles).toBe(50);
    expect(night2.totals.soloRuns).toBe(night1.totals.soloRuns * 2);
    // The previous night's object is not changed.
    expect(night1.totals.battles).toBe(30);
  });

  it("starts over on a new epoch", () => {
    const old = { ...data.emptyStandings("x"), epoch: data.STANDINGS_EPOCH - 1, nights: 9 };
    old.totals.battles = 999;
    const next = data.mergeNight(old, { battles: [], soloRuns: 0, modelRev: "y", at: new Date() });
    expect(next.nights).toBe(1);
    expect(next.totals.battles).toBe(0);
  });

  it("ships a copy the app can read", () => {
    const shipped = JSON.parse(readFileSync("public/arena-standings.json", "utf8"));
    expect(data.isStandingsData(shipped)).toBe(true);
    expect(shipped.totals.runs).toBeGreaterThan(0);
    const boards = data.battleBoards(shipped);
    expect(boards.winRate.length).toBeGreaterThan(0);
    expect(boards.conditionChampions.length).toBe(6);
  });
});
