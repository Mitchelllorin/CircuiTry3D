import { describe, expect, it } from "vitest";
import { solveArenaCircuit } from "../src/components/arena/arenaCircuitSolve";
import {
  nominalRailOf,
  operatingOhms,
  rungOhms,
  seriesLoadOhms,
} from "../src/components/arena/seriesLoad";

// A mixed board, at each part's own operating point (V, I) as arenaData sets it.
const parts = [
  { id: "motor", voltage: 12, current: 0.5, resistance: 8 },
  { id: "led", voltage: 2, current: 0.01, resistance: 12 },
  { id: "fuse", voltage: 0.01, current: 0.5, resistance: 0.02 },
  { id: "resistor", voltage: 5, current: 0.05, resistance: 100 },
];

const geometry = {
  halfX: 6.0,
  halfZ: 2.8,
  batteryHalf: 0.9,
  seats: [
    { x: -3.6, halfZ: 0.5 },
    { x: -1.2, halfZ: 0.5 },
    { x: 1.2, halfZ: 0.5 },
    { x: 3.6, halfZ: 0.5 },
  ],
};
const SOURCE_OHMS = 0.5;

/** Solve the board at `load`, handing the solver the EMF that droops to the rail. */
function solveAt(load: number, overrides: Record<string, { short?: boolean; open?: boolean }> = {}) {
  const nominalRail = nominalRailOf(parts);
  const railVolts = nominalRail * load;
  const bank = 1 / parts.reduce((g, p) => g + 1 / rungOhms(p, nominalRail), 0);
  const emf = (railVolts * (bank + SOURCE_OHMS)) / bank;
  return solveArenaCircuit({
    geometry,
    branches: parts.map((p) => ({
      id: p.id,
      ohms: operatingOhms(p),
      open: overrides[p.id]?.open ?? false,
      short: overrides[p.id]?.short ?? false,
      seriesOhms: seriesLoadOhms(p, nominalRail),
    })),
    railVolts: emf,
    sourceOhms: SOURCE_OHMS,
    switchClosed: true,
  });
}

describe("every rung is a part in series with its load", () => {
  it("runs every part at exactly its own current", () => {
    const result = solveAt(1);
    parts.forEach((part, index) => {
      expect(result.branchAmps[index]).toBeCloseTo(part.current, 6);
    });
    expect(result.terminalVolts).toBeCloseTo(12, 6);
  });

  it("scales every part's current with the load, as its stress is modelled", () => {
    const result = solveAt(2.5);
    parts.forEach((part, index) => {
      expect(result.branchAmps[index]).toBeCloseTo(part.current * 2.5, 6);
    });
  });

  it("puts the fuse in series with a load instead of across the supply", () => {
    const load = seriesLoadOhms(parts[2], 12);
    expect(load).toBeCloseTo(24 - 0.02, 6);
    // Healthy board: about 1 A in total, nowhere near tens of amps.
    expect(solveAt(1).totalAmps).toBeCloseTo(1.06, 6);
  });

  it("gives the highest-voltage part no load", () => {
    expect(seriesLoadOhms(parts[0], 12)).toBe(0);
  });

  it("lets a shorted part draw only what its load allows", () => {
    const shorted = solveAt(1, { led: { short: true, open: true } });
    // 12 V across the LED's ~1 kΩ load, not a dead short.
    expect(shorted.branchAmps[1]).toBeCloseTo(12 / (1200 - 200 + 0.05), 3);
    expect(shorted.terminalVolts).toBeGreaterThan(11.9);
  });

  it("dead-shorts the supply only when the part has nothing in series", () => {
    const shorted = solveAt(1, { motor: { short: true, open: true } });
    expect(shorted.branchAmps[0]).toBeGreaterThan(20);
    expect(shorted.terminalVolts).toBeLessThan(2);
  });
});

describe("AC parts on the DC bench", () => {
  it("leaks an electrolytic at 0.01·C·V µA, at least 3 µA, and a ceramic at nanoamps", async () => {
    const { capacitorLeakageAmps } = await import("../src/components/arena/arenaData");
    expect(capacitorLeakageAmps(470e-6, 12.5, false)).toBeCloseTo(58.75e-6, 12);
    expect(capacitorLeakageAmps(1e-6, 10, false)).toBeCloseTo(3e-6, 12);
    expect(capacitorLeakageAmps(0.1e-6, 25, true)).toBeLessThan(1e-8);
  });
});
