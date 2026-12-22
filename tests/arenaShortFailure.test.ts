import { describe, expect, it } from "vitest";
import { solveArenaCircuit } from "../src/components/arena/arenaCircuitSolve";
import {
  SHORT_CHANCE_BY_FAMILY,
  SHORT_CLEAR_POP_MS,
  SHORT_HOLD_MAX_MS,
  SHORT_HOLD_MIN_MS,
  canFailShort,
  resolveFailMode,
  shortStage,
} from "../src/components/arena/shortFailure";

const geometry = {
  halfX: 6.0,
  halfZ: 2.8,
  batteryHalf: 0.9,
  seats: [
    { x: -2.7, halfZ: 0.5 },
    { x: 0, halfZ: 0.5 },
    { x: 2.7, halfZ: 0.5 },
  ],
};

const SOURCE_OHMS = 0.5; // the bench cell's, as in ArenaScene

describe("arena short failures: the circuit", () => {
  const solve = (middle: { open: boolean; short?: boolean }) =>
    solveArenaCircuit({
      geometry,
      branches: [
        { id: "a", ohms: 100, open: false },
        { id: "b", ohms: 200, ...middle },
        { id: "c", ohms: 400, open: false },
      ],
      railVolts: 12,
      sourceOhms: SOURCE_OHMS,
      switchClosed: true,
    });

  it("a shorted part pulls a surge through itself", () => {
    const healthy = solve({ open: false });
    const shorted = solve({ open: true, short: true });
    expect(shorted.status).toBe("solved");
    // 12 V into 0.5 Ω of cell plus a fraction of an ohm: amps, not milliamps.
    expect(shorted.branchAmps[1]).toBeGreaterThan(15);
    expect(shorted.totalAmps).toBeGreaterThan(healthy.totalAmps * 50);
  });

  it("starves every other part while the short holds", () => {
    const healthy = solve({ open: false });
    const shorted = solve({ open: true, short: true });
    // The rail collapses, so the neighbours carry a small fraction of before.
    expect(shorted.terminalVolts).toBeLessThan(1.5);
    expect(shorted.branchAmps[0]).toBeLessThan(healthy.branchAmps[0] * 0.15);
    expect(shorted.branchAmps[2]).toBeLessThan(healthy.branchAmps[2] * 0.15);
  });

  it("gives the neighbours their current back once it burns clear", () => {
    const healthy = solve({ open: false });
    const clear = solve({ open: true });
    expect(clear.branchAmps[1]).toBe(0);
    expect(clear.branchAmps[0]).toBeCloseTo(healthy.branchAmps[0], 3);
    expect(clear.terminalVolts).toBeGreaterThan(11.9);
  });
});

describe("arena supply current limit", () => {
  const branches = (short: boolean) => [
    { id: "a", ohms: 100, open: false },
    { id: "b", ohms: 200, open: short, short },
    { id: "c", ohms: 400, open: false },
  ];
  const run = (short: boolean, currentLimitAmps?: number) =>
    solveArenaCircuit({
      geometry,
      branches: branches(short),
      railVolts: 12,
      sourceOhms: SOURCE_OHMS,
      switchClosed: true,
      currentLimitAmps,
    });

  it("leaves a healthy board alone", () => {
    const free = run(false);
    const limited = run(false, free.totalAmps * 1.5);
    expect(limited.limited).toBe(false);
    expect(limited.totalAmps).toBeCloseTo(free.totalAmps, 6);
  });

  it("holds a short to the limit by turning its voltage down", () => {
    const healthy = run(false);
    const limit = healthy.totalAmps * 1.5;
    const shorted = run(true, limit);
    expect(shorted.limited).toBe(true);
    expect(shorted.totalAmps).toBeCloseTo(limit, 6);
    // Nearly all of the limited current goes into the short...
    expect(shorted.branchAmps[1]).toBeGreaterThan(limit * 0.99);
    // ...and the rails are down to millivolts, so the others get nothing.
    expect(shorted.terminalVolts).toBeLessThan(0.05);
    expect(shorted.branchAmps[0]).toBeLessThan(healthy.branchAmps[0] * 0.01);
    // KCL still holds after the scaling.
    const sum = shorted.branchAmps.reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(shorted.totalAmps, 9);
  });
});

describe("arena short failures: which parts and when", () => {
  it("resistors, LEDs, lamps and fuses always fail open", () => {
    for (const family of ["resistor", "led", "lamp", "fuse", "generic"]) {
      expect(canFailShort(family)).toBe(false);
      for (let i = 0; i < 50; i += 1) {
        expect(resolveFailMode(family, `p${i}:${i * 120}`).failMode).toBe("open");
      }
    }
  });

  it("semiconductors and capacitors fail short at roughly their real rate", () => {
    for (const [family, chance] of Object.entries(SHORT_CHANCE_BY_FAMILY)) {
      let shorts = 0;
      const runs = 2000;
      for (let i = 0; i < runs; i += 1) {
        if (resolveFailMode(family, `part-${i}:${i * 120}`).failMode === "short") shorts += 1;
      }
      expect(shorts / runs).toBeGreaterThan(chance - 0.06);
      expect(shorts / runs).toBeLessThan(chance + 0.06);
    }
  });

  it("is the same call for the same part at the same moment", () => {
    const a = resolveFailMode("mosfet", "q1:4800");
    const b = resolveFailMode("mosfet", "q1:4800");
    expect(a).toEqual(b);
  });

  it("holds a short for a varied, bounded time", () => {
    const holds = new Set<number>();
    for (let i = 0; i < 300; i += 1) {
      const mode = resolveFailMode("zener_diode", `z${i}:${i}`);
      if (mode.failMode !== "short") continue;
      expect(mode.shortHoldMs).toBeGreaterThanOrEqual(SHORT_HOLD_MIN_MS);
      expect(mode.shortHoldMs).toBeLessThanOrEqual(SHORT_HOLD_MAX_MS);
      holds.add(mode.shortHoldMs);
    }
    expect(holds.size).toBeGreaterThan(20);
  });

  it("plays short, then the burn-clear pop, then open", () => {
    expect(shortStage("open", 0, 500)).toBe("none");
    expect(shortStage("short", 2000, -10)).toBe("none");
    expect(shortStage("short", 2000, 0)).toBe("short");
    expect(shortStage("short", 2000, 1999)).toBe("short");
    expect(shortStage("short", 2000, 2000)).toBe("clearing");
    expect(shortStage("short", 2000, 2000 + SHORT_CLEAR_POP_MS)).toBe("open");
  });
});
