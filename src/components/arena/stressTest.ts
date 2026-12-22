/**
 * The physics of the Arena bench. Each tick we drive every component past its
 * nominal operating point by a global "stress factor" (the load ramp), let heat
 * build with a first-order thermal model, and ask F.U.S.E. — the SAME engine the
 * 3D builder uses — whether the part is stressed, critical, or destroyed.
 *
 * This is what turns the Arena from a cosmetic light-show into a real-time
 * performance test: parts fail for real reasons (over-power, over-current,
 * over-temperature) and in the order their physical ratings dictate.
 */
import { detectFailure } from "./fuse";
import type { ArenaScenario } from "./scenarios";
import { DEFAULT_SCENARIO } from "./scenarios";
import type { ArenaBattleAgent, ArenaTestPhase } from "./types";

/** Default soak temperature for a part shown before any test runs. */
export const AMBIENT_C = DEFAULT_SCENARIO.ambientC;

/** Peak load the default-scenario ramp reaches (× nominal). Scenario-tunable. */
export const STRESS_MAX = DEFAULT_SCENARIO.stressMax;
/** Default ramp duration (ms). Each scenario overrides this. */
export const RAMP_MS = DEFAULT_SCENARIO.rampMs;
/** Thermal time constant (ms): how fast a part approaches its steady temperature.
 *  Deliberately slow so heat (and the shake/glow that track it) visibly builds
 *  over several seconds before a part lets go — you watch it strain, then fail. */
export const THERMAL_TAU_MS = 8500;
/** Test loop period (ms). */
export const TICK_MS = 120;
/** Once the ramp is maxed, hold this long before calling survivors a PASS. */
export const SETTLE_MS = 1600;
/**
 * How far PAST the scenario's rated `stressMax` we keep pushing before we give
 * up and call a part indestructible. Both bench modes ramp until the part fails
 * — past the datasheet peak into "overdrive" — instead of stopping at the rated
 * peak with survivors. Capped here so a genuinely unkillable part still ends.
 */
export const OVERDRIVE_CEILING_MULT = 3;

/** Absolute load multiple the overdrive ramp is allowed to reach. */
export function overdriveCeiling(
  scenario: ArenaScenario = DEFAULT_SCENARIO,
): number {
  return scenario.stressMax * OVERDRIVE_CEILING_MULT;
}

export type StressOutcome = {
  severity: number;
  tempC: number;
  loadPercent: number;
  integrity: number;
  phase: ArenaTestPhase;
  failed: boolean;
  failureName: string | null;
  failureVisual: string | null;
  /**
   * F.U.S.E.'s own narrative of what is happening inside the part.
   *
   * The engine has always returned this and the arena has always thrown it
   * away, which meant a part could die on screen with no explanation of why.
   * It is the whole reason F.U.S.E. is a simulation engine and not a
   * failure-threshold check.
   */
  failureDescription: string | null;
  /** The physics family F.U.S.E. resolved the part to, e.g. "resistive". */
  failureFamily: string | null;
  /** Instantaneous dissipation at this tick, W — used to integrate energy. */
  powerW: number;
};

/**
 * Load factor (× nominal) at a given elapsed time. Climbs to the scenario's
 * rated `stressMax` over `rampMs` (the datasheet ramp), then keeps pushing into
 * "overdrive" at a steeper slope so even robust parts are driven to failure —
 * capped at `overdriveCeiling` so an indestructible part still ends.
 */
export function stressFactorAt(
  elapsedMs: number,
  scenario: ArenaScenario = DEFAULT_SCENARIO,
): number {
  const t = Math.max(0, elapsedMs) / scenario.rampMs;
  const ceiling = overdriveCeiling(scenario);
  if (t <= 1) {
    return 1 + t * (scenario.stressMax - 1);
  }
  // Past the rated peak: overdrive at 2× the rated slope, up to the ceiling.
  const overdrive = (t - 1) * (scenario.stressMax - 1) * 2;
  return Math.min(ceiling, scenario.stressMax + overdrive);
}

/**
 * Inverse of `stressFactorAt`: the point on the ramp that produces `factor`.
 *
 * This is what lets the load dial be a real control instead of a second source
 * of truth. Turning the dial scrubs elapsed time, so the bench keeps one
 * definition of load — if a test is running it simply carries on ramping from
 * wherever the dial was left, and thermal accumulation stays consistent with it.
 */
export function elapsedMsForStressFactor(
  factor: number,
  scenario: ArenaScenario = DEFAULT_SCENARIO,
): number {
  const span = scenario.stressMax - 1;
  if (span <= 0) return 0;
  const ceiling = overdriveCeiling(scenario);
  const clamped = Math.min(Math.max(factor, 1), ceiling);
  if (clamped <= scenario.stressMax) {
    return ((clamped - 1) / span) * scenario.rampMs;
  }
  // Past the rated peak the slope doubles, so invert that leg separately.
  const overdrive = clamped - scenario.stressMax;
  return (1 + overdrive / (span * 2)) * scenario.rampMs;
}

/** Fraction of steady-state heat accumulated so far (0 → 1). */
export function thermalFractionAt(elapsedMs: number): number {
  return 1 - Math.exp(-Math.max(0, elapsedMs) / THERMAL_TAU_MS);
}

function phaseForSeverity(severity: number): ArenaTestPhase {
  if (severity >= 2) return "failed";
  if (severity >= 1.2) return "critical";
  if (severity >= 0.45) return "stressed";
  return "nominal";
}

/** The part's voltage at a load multiple: a junction holds its own voltage. */
export function voltageAt(
  metrics: ArenaBattleAgent["metrics"],
  stressFactor: number,
): number {
  return metrics.clampedVoltage ? metrics.voltage : metrics.voltage * stressFactor;
}

/** Heat in the part at a load multiple, W (see `voltageAt`). */
export function powerAt(
  metrics: ArenaBattleAgent["metrics"],
  stressFactor: number,
): number {
  return metrics.clampedVoltage
    ? metrics.power * stressFactor
    : metrics.power * stressFactor * stressFactor;
}

/**
 * The part's power rating corrected to the room it is in.
 *
 * A datasheet's watts are at 25 °C (a resistor's up to its 70 °C knee) and fall
 * in a straight line to nothing at the part's temperature limit. Without this a
 * resistor in a 90 °C engine bay was allowed its full bench rating, which no
 * resistor datasheet allows.
 */
function deratedProperties(
  agent: ArenaBattleAgent,
  ambientC: number,
): Record<string, unknown> {
  const props = agent.properties;
  const rated = props.powerRating;
  if (typeof rated !== "number" || !Number.isFinite(rated) || rated <= 0) {
    return props;
  }
  let kneeC: number;
  if (agent.family === "resistor") {
    const declared = props.deratingKneeC;
    kneeC = typeof declared === "number" && Number.isFinite(declared) ? declared : 70;
  } else if (agent.family === "zener_diode") {
    kneeC = 25;
  } else {
    return props;
  }
  const limitC = agent.ratings.junctionLimitC;
  if (ambientC <= kneeC || limitC <= kneeC) {
    return props;
  }
  const fraction = Math.max(0.02, Math.min(1, (limitC - ambientC) / (limitC - kneeC)));
  return { ...props, powerRating: rated * fraction };
}

/**
 * Evaluate one component at the current ramp + thermal state.
 *
 * @param agent           the component under test (nominal metrics + ratings)
 * @param stressFactor    current load multiple (from stressFactorAt)
 * @param thermalFraction current heat fraction (from thermalFractionAt)
 */
export function evaluateStress(
  agent: ArenaBattleAgent,
  stressFactor: number,
  thermalFraction: number,
  scenario: ArenaScenario = DEFAULT_SCENARIO,
  /**
   * Ambient to evaluate at, °C, when the run is ramping the temperature itself.
   *
   * The scenario's own ambient is the normal case and stays the default, so
   * battle mode's physics is untouched. A temperature ramp is a different
   * experiment: the load is held at rated and the ROOM gets hotter, which means
   * the soak temperature is an input that moves rather than a constant.
   */
  ambientOverrideC?: number,
): StressOutcome {
  const { metrics, ratings } = agent;
  const ambientC = ambientOverrideC ?? scenario.ambientC;

  // Drive the operating point up the ramp. Current scales linearly; so does
  // voltage, except across a junction (diode, LED, zener), which holds its own
  // voltage. Heat follows: I²R parts with the square of the load, junctions
  // with the current alone.
  const voltage = voltageAt(metrics, stressFactor);
  const current = metrics.current * stressFactor;
  const instantaneousPower = powerAt(metrics, stressFactor);

  // Effective (thermally-scaled) dissipation — what F.U.S.E.'s overpower model
  // compares against the rating, mirroring the builder's buildFailureMetrics.
  const effectivePower = instantaneousPower * thermalFraction;

  // Convection: the scenario scales the part's thermal resistance. Vacuum/still
  // air trap heat (>1, hotter), a cold plate or forced air pulls it away (<1).
  const thermalResistance = ratings.thermalResistanceCPerW * scenario.convectionMul;

  // Real body-temperature rise (no fudge factor) so the °C gauge is believable,
  // referenced to the scenario's ambient soak temperature.
  const thermalRise = instantaneousPower * thermalResistance * thermalFraction;
  const tempC = ambientC + thermalRise;

  const result = detectFailure(
    {
      type: agent.componentType,
      properties: deratedProperties(agent, ambientC),
    },
    {
      powerDissipation: effectivePower,
      currentRms: current,
      operatingVoltage: voltage,
      thermalRise,
      ambientTemperature: ambientC,
      impedance: metrics.resistance,
    },
  );

  // Mechanical stress (vibration) adds wear that scales with how hard the part is
  // being pushed — solder-joint / lead fatigue the engine's electrical model
  // doesn't see. It nudges severity up so vibration-heavy scenarios fail sooner.
  const vibrationSeverity =
    scenario.vibration * Math.max(0, stressFactor - 1) * 0.45;

  const severity = Math.max(0, Math.min(3, result.severity + vibrationSeverity));

  // Headroom used against the binding rating (power or current, whichever is
  // tighter) — drives the "% of rating" gauge.
  const powerPercent =
    ratings.powerRating > 0 ? (effectivePower / ratings.powerRating) * 100 : 0;
  const currentPercent = Number.isFinite(ratings.maxCurrent)
    ? (current / ratings.maxCurrent) * 100
    : 0;
  // A capacitor on the DC bench carries only its leakage current and makes
  // almost no heat: the rating it runs out of is voltage (dielectric
  // breakdown), so that is what its gauge reads.
  const voltagePercent =
    agent.family === "capacitor" && Number.isFinite(ratings.maxVoltage) && ratings.maxVoltage > 0
      ? (voltage / ratings.maxVoltage) * 100
      : 0;
  const loadPercent = Math.max(powerPercent, currentPercent, voltagePercent);

  // Integrity falls to zero at severity 2 (the failure threshold).
  const integrity = Math.max(0, Math.min(100, 100 * (1 - severity / 2)));

  return {
    severity,
    tempC,
    loadPercent,
    integrity,
    phase: phaseForSeverity(severity),
    failed: severity >= 2,
    failureName: result.name,
    failureVisual: result.visual,
    failureDescription: result.description,
    failureFamily: result.family,
    powerW: instantaneousPower,
  };
}
