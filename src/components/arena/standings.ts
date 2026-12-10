import type { ArenaScenario } from "./scenarios";
import { powerAt, voltageAt } from "./stressTest";
import { createInitialBattleState, step } from "./useArenaBattle";
import type { ArenaBattleAgent } from "./types";

/**
 * The arena standings: every part in the deck run to failure, on its own,
 * under every set of conditions, on the same F.U.S.E. engine and the same
 * ramp as a run you start yourself. Worked out on the device the first time
 * the leaderboard opens (a few hundred runs, well under a second), so it
 * always matches the engine the app is running.
 *
 * Why the champions are ranked on ABSOLUTE figures. Every part starts at half
 * its own rating, so "how many times past its rating" comes out the same for
 * every part of a kind: every MLCC fails at 2.42x, whoever made it. That figure
 * says which KIND of part has the most headroom (the Overload board), but it
 * cannot tell one capacitor from another. Energy, watts, amps, volts and heat
 * can: a 0.25 W resistor really does carry four times what a 0.063 W one does.
 */

/** Hard stop for a run that never fails; the ramp's overdrive ends long before. */
const MAX_TICKS = 3000;

export type StandingRun = {
  key: string;
  /** "Vishay CRCW0603 1kΩ", or "Zener diode (generic)" for a part with no maker. */
  label: string;
  family: string;
  scenarioId: string;
  scenarioName: string;
  failed: boolean;
  /** Load multiple of its operating point when it failed (or the top it reached). */
  heldTo: number;
  /** Seconds on the bench before it failed. */
  seconds: number;
  peakTempC: number;
  limitC: number;
  /** Energy it took before failing, J. */
  energyJ: number;
  /** What it was carrying at the moment it failed. */
  watts: number;
  amps: number;
  volts: number;
  failureName: string | null;
};

export type PartStanding = {
  key: string;
  label: string;
  family: string;
  runs: StandingRun[];
  /** Averages and bests across every condition. */
  avgEnergyJ: number;
  avgHeldTo: number;
  minHeldTo: number;
  maxWatts: number;
  maxAmps: number;
  maxVolts: number;
  maxTempC: number;
  /** How it fails most often. */
  failureName: string | null;
};

export type Ranked = { part: PartStanding; value: number };

export type Category = {
  id: string;
  title: string;
  /** What the number is, in plain words. */
  measure: string;
  format: (value: number) => string;
  top: Ranked[];
};

export type ConditionResult = {
  scenario: ArenaScenario;
  champion: StandingRun;
  firstOut: StandingRun;
  /** Average seconds a part lasted under these conditions. */
  avgSeconds: number;
};

export type FamilyResult = {
  family: string;
  label: string;
  count: number;
  /** What the family is ranked on: the stress that kills that kind of part. */
  measure: FamilyMeasure;
  best: Ranked;
  worst: Ranked;
};

export type FamilyMeasure = "watts" | "amps" | "volts";

/**
 * What kills each kind of part, so a family is ranked on the figure that
 * matters for it. Capacitors fail on voltage with almost no heat in them, so
 * ranking them by energy would put whichever has the most ESR on top; a fuse
 * or an LED is rated in amps; a resistor or a regulator in watts.
 */
export const FAMILY_MEASURE: Record<string, FamilyMeasure> = {
  resistor: "watts",
  capacitor: "volts",
  inductor: "amps",
  diode: "amps",
  zener_diode: "watts",
  led: "amps",
  bjt: "watts",
  mosfet: "amps",
  voltage_regulator: "watts",
  opamp: "volts",
  fuse: "amps",
  crystal: "watts",
  thermistor: "watts",
  relay: "watts",
  lamp: "watts",
  motor: "watts",
  transformer: "watts",
  switch: "amps",
};

export function measureOf(part: PartStanding, measure: FamilyMeasure): number {
  return measure === "amps" ? part.maxAmps : measure === "volts" ? part.maxVolts : part.maxWatts;
}

export function formatMeasure(value: number, measure: FamilyMeasure): string {
  return measure === "amps" ? fmtAmps(value) : measure === "volts" ? fmtVolts(value) : fmtWatts(value);
}

/** Made to melt or to glow: left off the Heat board, where they would win by design. */
const HEAT_EXCLUDED = new Set(["fuse", "lamp"]);

export type Standings = {
  partCount: number;
  runCount: number;
  overall: Ranked[];
  categories: Category[];
  weakest: Ranked[];
  conditions: ConditionResult[];
  families: FamilyResult[];
  causes: { name: string; count: number }[];
};

export function labelFor(agent: Pick<ArenaBattleAgent, "name" | "manufacturer" | "partNumber">): string {
  const maker = (agent.manufacturer ?? "").trim();
  const part = (agent.partNumber ?? "").trim() || agent.name;
  if (!maker) return `${agent.name} (generic)`;
  return `${maker} ${part}`;
}

/** What makes two results the same part: who made it, which part, what kind. */
export function partKey(agent: Pick<ArenaBattleAgent, "name" | "manufacturer" | "partNumber" | "family">): string {
  return `${labelFor(agent)}|${agent.family}`;
}

/** Run one part to failure under one set of conditions. */
export function runToFailure(agent: ArenaBattleAgent, scenario: ArenaScenario): StandingRun {
  let state = { ...createInitialBattleState([agent], scenario), status: "battling" as const } as ReturnType<
    typeof createInitialBattleState
  >;
  for (let tick = 0; tick < MAX_TICKS && state.status === "battling"; tick += 1) {
    state = step(state);
  }
  const done = state.agents[0];
  const failed = done.phase === "failed";
  const load = failed ? (done.failedAtLoad ?? state.stressFactor) : Math.max(done.survivedLoad, 1);
  const seconds = (failed ? (done.failedAtMs ?? state.elapsedMs) : state.elapsedMs) / 1000;
  return {
    key: partKey(done),
    label: labelFor(done),
    family: done.family,
    scenarioId: scenario.id,
    scenarioName: scenario.name,
    failed,
    heldTo: load,
    seconds,
    peakTempC: done.peakTempC,
    limitC: done.ratings.junctionLimitC,
    energyJ: done.energyJ,
    watts: powerAt(done.metrics, load),
    amps: done.metrics.current * load,
    volts: voltageAt(done.metrics, load),
    failureName: done.failureName ?? null,
  };
}

const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);

function mostCommon(values: (string | null)[]): string | null {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: string | null = null;
  let n = 0;
  for (const [v, c] of counts) if (c > n) [best, n] = [v, c];
  return best;
}

/** Highest first; ties keep the order of the label so the board is stable. */
function rank(parts: PartStanding[], value: (p: PartStanding) => number, count = 3, lowest = false): Ranked[] {
  return parts
    .map((part) => ({ part, value: value(part) }))
    .filter((r) => Number.isFinite(r.value))
    .sort((a, b) => (lowest ? a.value - b.value : b.value - a.value) || a.part.label.localeCompare(b.part.label))
    .slice(0, count);
}

export const FAMILY_LABEL: Record<string, string> = {
  resistor: "Resistors",
  capacitor: "Capacitors",
  inductor: "Inductors",
  diode: "Diodes",
  zener_diode: "Zener diodes",
  led: "LEDs",
  bjt: "Transistors (BJT)",
  mosfet: "MOSFETs",
  voltage_regulator: "Voltage regulators",
  opamp: "Op-amps",
  fuse: "Fuses",
  crystal: "Crystals",
  thermistor: "Thermistors",
  relay: "Relays",
  lamp: "Lamps",
  motor: "Motors & speakers",
  transformer: "Transformers",
  switch: "Switches",
};

export function fmtWatts(w: number): string {
  if (w >= 100) return `${Math.round(w)} W`;
  if (w >= 1) return `${w.toFixed(1)} W`;
  if (w >= 0.001) return `${Math.round(w * 1000)} mW`;
  return `${(w * 1e6).toFixed(0)} µW`;
}
export function fmtAmps(a: number): string {
  if (a >= 1) return `${a.toFixed(a >= 10 ? 0 : 1)} A`;
  if (a >= 0.001) return `${Math.round(a * 1000)} mA`;
  return `${(a * 1e6).toFixed(0)} µA`;
}
export function fmtVolts(v: number): string {
  return v >= 100 ? `${Math.round(v)} V` : `${v.toFixed(1)} V`;
}
export function fmtJoules(j: number): string {
  if (j >= 1000) return `${(j / 1000).toFixed(1)} kJ`;
  if (j >= 1) return `${j.toFixed(j >= 10 ? 0 : 1)} J`;
  return `${Math.round(j * 1000)} mJ`;
}

export function computeStandings(
  deck: readonly ArenaBattleAgent[],
  scenarios: readonly ArenaScenario[],
): Standings {
  const byKey = new Map<string, { label: string; family: string; runs: StandingRun[] }>();
  const allRuns: StandingRun[] = [];
  for (const agent of deck) {
    for (const scenario of scenarios) {
      const run = runToFailure(agent, scenario);
      allRuns.push(run);
      const entry = byKey.get(run.key) ?? { label: run.label, family: run.family, runs: [] };
      entry.runs.push(run);
      byKey.set(run.key, entry);
    }
  }
  const parts: PartStanding[] = [...byKey.entries()].map(([key, { label, family, runs }]) => ({
    key,
    label,
    family,
    runs,
    avgEnergyJ: mean(runs.map((r) => r.energyJ)),
    avgHeldTo: mean(runs.map((r) => r.heldTo)),
    minHeldTo: Math.min(...runs.map((r) => r.heldTo)),
    maxWatts: Math.max(...runs.map((r) => r.watts)),
    maxAmps: Math.max(...runs.map((r) => r.amps)),
    maxVolts: Math.max(...runs.map((r) => r.volts)),
    maxTempC: Math.max(...runs.map((r) => r.peakTempC)),
    failureName: mostCommon(runs.map((r) => r.failureName)),
  }));

  const categories: Category[] = [
    {
      id: "overload",
      title: "Overload champion",
      measure: "furthest past its own operating point before failing, on average",
      format: (v) => `${v.toFixed(2)}×`,
      top: rank(parts, (p) => p.avgHeldTo),
    },
    {
      id: "power",
      title: "Power champion",
      measure: "most heat it was carrying when it failed",
      format: fmtWatts,
      top: rank(parts, (p) => p.maxWatts),
    },
    {
      id: "current",
      title: "Current champion",
      measure: "most current through it when it failed",
      format: fmtAmps,
      top: rank(parts, (p) => p.maxAmps),
    },
    {
      id: "voltage",
      title: "Voltage champion",
      measure: "highest voltage across it when it failed",
      format: fmtVolts,
      top: rank(parts, (p) => p.maxVolts),
    },
    {
      id: "heat",
      title: "Heat champion",
      measure: "hottest it ran before it failed (fuses and lamps left out: they are made to melt and glow)",
      format: (v) => `${Math.round(v)} °C`,
      top: rank(parts.filter((p) => !HEAT_EXCLUDED.has(p.family)), (p) => p.maxTempC),
    },
  ];

  const conditions: ConditionResult[] = scenarios.map((scenario) => {
    const runs = allRuns.filter((r) => r.scenarioId === scenario.id);
    const byEndurance = [...runs].sort((a, b) => b.heldTo - a.heldTo || b.energyJ - a.energyJ);
    return {
      scenario,
      champion: byEndurance[0],
      firstOut: [...runs].sort((a, b) => a.seconds - b.seconds || a.energyJ - b.energyJ)[0],
      avgSeconds: mean(runs.map((r) => r.seconds)),
    };
  });

  const families: FamilyResult[] = [...new Set(parts.map((p) => p.family))]
    .map((family) => {
      const members = parts.filter((p) => p.family === family);
      const measure = FAMILY_MEASURE[family] ?? "watts";
      const order = rank(members, (p) => measureOf(p, measure), members.length);
      return {
        family,
        label: FAMILY_LABEL[family] ?? family,
        count: members.length,
        measure,
        best: order[0],
        worst: order[order.length - 1],
      };
    })
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  const causeCounts = new Map<string, number>();
  for (const r of allRuns) if (r.failureName) causeCounts.set(r.failureName, (causeCounts.get(r.failureName) ?? 0) + 1);

  return {
    partCount: parts.length,
    runCount: allRuns.length,
    overall: rank(parts, (p) => p.avgEnergyJ, 5),
    categories,
    weakest: rank(parts, (p) => p.minHeldTo, 3, true),
    conditions,
    families,
    causes: [...causeCounts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
  };
}
