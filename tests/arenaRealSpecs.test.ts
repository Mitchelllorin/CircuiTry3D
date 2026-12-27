/**
 * Every part on the bench fails by ITS OWN datasheet limits, on the real
 * F.U.S.E. engine (the same file the app loads), under the kind of stress that
 * actually kills that kind of part.
 *
 * These are the checks behind "a part breaks based on what it's made of and
 * the stress it's under": each starts at a sane, derated operating point, and
 * each fails by crossing a real limit of its own: watts, amps, volts or
 * temperature.
 */
import { createRequire } from "module";
import { beforeAll, describe, expect, it } from "vitest";

type Agent = import("../src/components/arena/types").ArenaBattleAgent;

const require = createRequire(import.meta.url);

let arena: typeof import("../src/components/arena/arenaData");
let stress: typeof import("../src/components/arena/stressTest");
let battle: typeof import("../src/components/arena/useArenaBattle");
let scenarios: typeof import("../src/components/arena/scenarios");
let random: typeof import("../src/components/arena/arenaRandom");
let library: typeof import("../src/components/builder/componentLibrary");

beforeAll(async () => {
  // Load the engine exactly as the browser does: the script attaches itself
  // as a global, and the arena reads it off `window`.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const g = globalThis as any;
  const mod = require("../public/js/component-failure-engine.js");
  const engine = mod?.detectFailure ? mod : g.FailureEngine;
  g.window = { ...(g.window ?? {}), FailureEngine: engine };
  arena = await import("../src/components/arena/arenaData");
  stress = await import("../src/components/arena/stressTest");
  battle = await import("../src/components/arena/useArenaBattle");
  scenarios = await import("../src/components/arena/scenarios");
  random = await import("../src/components/arena/arenaRandom");
  library = await import("../src/components/builder/componentLibrary");
});

function deckAgents(): Agent[] {
  const deck = random.randomPool(library.UNIFIED_COMPONENT_ACTIONS);
  return deck.map(
    (action, index) => arena.buildArenaAgents([arena.arenaSourceFromLibrary(action, index)], null)[0],
  );
}

function runSolo(agent: Agent, scenarioId: string) {
  const scenario = scenarios.ARENA_SCENARIOS.find((s) => s.id === scenarioId)!;
  let state = { ...battle.createInitialBattleState([agent], scenario), status: "battling" as const };
  let ticks = 0;
  while (state.status === "battling" && ticks < 3000) {
    state = battle.step(state) as typeof state;
    ticks += 1;
  }
  return state.agents[0];
}

function partNamed(label: string): Agent {
  const action = library.UNIFIED_COMPONENT_ACTIONS.find((a) => a.label === label);
  if (!action) throw new Error(`no library part ${label}`);
  return arena.buildArenaAgents([arena.arenaSourceFromLibrary(action, 0)], null)[0];
}

describe("the bench runs on real specs", () => {
  it("loads the real engine", async () => {
    const fuse = await import("../src/components/arena/fuse");
    expect(fuse.isFuseAvailable()).toBe(true);
  });

  it("starts every random part inside its own ratings, before the switch", () => {
    for (const agent of deckAgents()) {
      const out = stress.evaluateStress(agent, 1, 1);
      expect(out.failed, `${agent.name} fails at its operating point`).toBe(false);
      expect(out.severity, `${agent.name} starts stressed (${out.failureName})`).toBeLessThan(0.45);
      // Motors, lamps and relay coils are wound to run AT their rating; every
      // other part starts at half its current limit.
      const runsAtRating = ["motor", "lamp", "relay"].includes(agent.family);
      if (Number.isFinite(agent.ratings.maxCurrent) && !runsAtRating) {
        expect(agent.metrics.current, `${agent.name} starts over its current rating`).toBeLessThanOrEqual(
          agent.ratings.maxCurrent * 0.5 + 1e-9,
        );
      }
      expect(out.tempC, `${agent.name} starts over its temperature limit`).toBeLessThan(
        agent.ratings.junctionLimitC,
      );
    }
  });

  it("fails every random part on the bench, by a limit of its own", () => {
    for (const agent of deckAgents()) {
      const done = runSolo(agent, "bench");
      expect(done.phase, `${agent.name} never failed`).toBe("failed");
      // Not in the first moment: there is real headroom between the derated
      // start and the limit.
      expect(done.failedAtLoad!, `${agent.name} failed with no headroom`).toBeGreaterThan(1.5);
    }
  });

  it("kills a part by the stress its kind actually fails from", () => {
    // LED: too much current through the junction.
    expect(runSolo(partNamed("TLHR5400"), "bench").failureName).toBe("Junction Burnout");
    // Capacitor: too much voltage across the dielectric.
    expect(runSolo(partNamed("GRM188R71H104KA93D"), "bench").failureName).toBe(
      "Dielectric Breakdown",
    );
    // Fuse: too much current through the element.
    expect(runSolo(partNamed("218 series cartridge fuse"), "bench").failureName).toBe(
      "Fuse Element Melts",
    );
    // Relay: too much voltage on the coil.
    expect(runSolo(partNamed("T9A power relay"), "bench").failureName).toBe("Coil Burnout");
    // Small-signal transistor in free air: heat.
    expect(runSolo(partNamed("2N3904"), "bench").failureName).toBe("Thermal Runaway");
    // Crystal: drive level, which is microwatts.
    expect(runSolo(partNamed("ABLS-16.000MHZ-B4-T"), "bench").failureName).toBe(
      "Crystal Drive Overdrive",
    );
  });

  it("uses the part's own temperature rating, not its family's", () => {
    // Same family, different ceramics: an 85 °C X5R and a 125 °C X7R.
    const x5r = partNamed("C3225X5R1C106K");
    const x7r = partNamed("GCJ316R71H105KA12D");
    expect(x5r.ratings.junctionLimitC).toBe(85);
    expect(x7r.ratings.junctionLimitC).toBe(125);
    const hot = { ...stress.evaluateStress(x5r, 1, 1, scenarios.ARENA_SCENARIOS[0], 110) };
    const fine = { ...stress.evaluateStress(x7r, 1, 1, scenarios.ARENA_SCENARIOS[0], 110) };
    expect(hot.severity).toBeGreaterThan(fine.severity);
    // ...and names the failure for what a ceramic does, not an electrolytic.
    expect(hot.failureName).toBe("Ceramic Dielectric Overheat");
  });

  it("runs a photodiode reverse-biased, and fails it by its reverse-voltage rating", () => {
    const action = library.UNIFIED_COMPONENT_ACTIONS.find((a) => a.builderType === "photodiode")!;
    const pd = arena.buildArenaAgents([arena.arenaSourceFromLibrary(action, 0)], null)[0];
    expect(pd.metrics.clampedVoltage).toBeFalsy();
    expect(pd.metrics.current).toBeLessThan(0.001);
    expect(pd.metrics.voltage).toBeCloseTo(pd.ratings.maxVoltage * 0.5, 6);
    expect(runSolo(pd, "bench").failureName).toBe("Reverse Avalanche");
  });

  it("gives a diode a temperature limit", () => {
    const diode = partNamed("1N4007");
    const out = stress.evaluateStress(diode, 1, 1, scenarios.ARENA_SCENARIOS[0], 230);
    expect(out.failed).toBe(true);
    expect(out.failureName).toBe("Junction Overheat");
  });

  it("holds a junction's voltage while its current rises", () => {
    const led = partNamed("TLHR5400");
    expect(led.metrics.clampedVoltage).toBe(true);
    expect(stress.voltageAt(led.metrics, 3)).toBeCloseTo(led.metrics.voltage, 9);
    expect(stress.powerAt(led.metrics, 3)).toBeCloseTo(led.metrics.power * 3, 9);
    const resistor = partNamed("CFR-25JB-52-1K");
    expect(stress.powerAt(resistor.metrics, 3)).toBeCloseTo(resistor.metrics.power * 9, 9);
  });

  it("charges a capacitor only the heat it makes (I²·ESR)", () => {
    const cap = partNamed("EEU-FM1E101");
    const esr = cap.properties.esr as number;
    // Below the 0.1 µW floor every part is given, so the floor is what shows.
    expect(cap.metrics.power).toBeCloseTo(Math.max(cap.metrics.current ** 2 * esr, 1e-7), 12);
    expect(cap.metrics.power).toBeLessThan(0.05);
  });

  it("passes only a capacitor's leakage on the DC bench, and fails it on voltage", () => {
    const cap = partNamed("EEU-FM1E101");
    // Panasonic's stated leakage, not the 455 mA AC ripple rating.
    expect(cap.metrics.current).toBeCloseTo(25e-6, 12);
    expect(cap.metrics.voltage).toBeCloseTo(12.5, 6);
    const solo = runSolo(cap, "bench");
    expect(solo.phase).toBe("failed");
    // Dielectric breakdown fires past 1.2× the 25 V rating: about 2.4× its
    // 12.5 V working voltage.
    expect(solo.failedAtLoad!).toBeGreaterThan(2);
    expect(stress.evaluateStress(cap, 1, 1).loadPercent).toBeCloseTo(50, 3);
  });

  it("derates a resistor's watts in a hot room", () => {
    const resistor = partNamed("CFR-25JB-52-1K");
    const bench = runSolo(resistor, "bench");
    const engineBay = runSolo(resistor, "enginebay");
    expect(engineBay.failedAtLoad!).toBeLessThan(bench.failedAtLoad!);
  });

  it("does not blow a fuse at 110 % of its rating", () => {
    const fuse = partNamed("218 series cartridge fuse");
    const rated = fuse.properties.ratedCurrentA as number;
    const factor = (rated * 1.1) / fuse.metrics.current;
    expect(stress.evaluateStress(fuse, factor, 1).failed).toBe(false);
  });

  it("judges a bare TO-220 in free air, not on an ideal heatsink", () => {
    const fet = partNamed("IRF540N");
    expect(fet.ratings.thermalResistanceCPerW).toBe(62);
  });

  it("finishes every random six, on the real engine, in under a minute", () => {
    let seed = 99 >>> 0;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };
    const deck = random.randomPool(library.UNIFIED_COMPONENT_ACTIONS);
    let longest = 0;
    for (let i = 0; i < 120; i += 1) {
      const scenario = scenarios.ARENA_SCENARIOS[i % scenarios.ARENA_SCENARIOS.length];
      const field = random.randomField(deck, arena.ARENA_ROSTER_MAX, rng);
      const agents = arena.buildArenaAgents(
        field.map((action, index) => arena.arenaSourceFromLibrary(action, index)),
        null,
      );
      let state = { ...battle.createInitialBattleState(agents, scenario), status: "battling" as const };
      let ticks = 0;
      while (state.status === "battling" && ticks < 3000) {
        state = battle.step(state) as typeof state;
        ticks += 1;
      }
      expect(state.status).toBe("complete");
      longest = Math.max(longest, ticks * stress.TICK_MS);
    }
    expect(longest).toBeLessThan(60_000);
  });
});
