/**
 * What the family Ramp strip needs to know about a run: where each part breaks,
 * and how long the track is.
 *
 * The track is measured in ramp TIME, not load. The load climbs in two slopes
 * and a soak does not climb at all, but time moves evenly on every axis, so the
 * handle travels at a steady pace whatever is being ramped.
 */
import type { ArenaScenario } from "./scenarios";
import {
  TICK_MS,
  elapsedMsForStressFactor,
  evaluateStress,
  overdriveCeiling,
  stressFactorAt,
  thermalFractionAt,
} from "./stressTest";
import type { ArenaBattleAgent } from "./types";
import { ambientAt, type BenchStressor } from "./useBenchSession";

/** Fast is three times Slow, as in every app with the strip. Slow is the pace the bench always had. */
export const RAMP_RATE_SCALE = { slow: 1, fast: 3 } as const;

/** How far up the ramp the bench can go before it calls a part unbreakable. */
export function rampCeilingMs(scenario: ArenaScenario, stressor: BenchStressor = "current"): number {
  return stressor === "time"
    ? scenario.rampMs
    : elapsedMsForStressFactor(overdriveCeiling(scenario), scenario);
}

/**
 * When an unbroken climb breaks this part, or null if it holds to the top.
 * Walks the run's own physics a tick at a time, so the mark on the track is
 * where the run really ends and never an estimate.
 */
export function breakAtMs(
  agent: ArenaBattleAgent,
  scenario: ArenaScenario,
  stressor: BenchStressor = "current",
): number | null {
  const ceiling = rampCeilingMs(scenario, stressor);
  for (let ms = TICK_MS; ms <= ceiling + TICK_MS; ms += TICK_MS) {
    const factor = stressor === "time" ? 1 : stressFactorAt(ms, scenario);
    const out = evaluateStress(
      agent,
      stressor === "temperature" ? 1 : factor,
      thermalFractionAt(ms),
      scenario,
      stressor === "temperature" ? ambientAt(factor, scenario) : undefined,
    );
    if (out.phase === "failed") return ms;
  }
  return null;
}

/**
 * The track runs a little past where the last part breaks, so the marks are
 * spread out where a thumb can use them. If anything holds, it runs to the top.
 */
export function trackLengthMs(breaks: (number | null)[], ceilingMs: number): number {
  if (breaks.length === 0 || breaks.some((ms) => ms == null)) return ceilingMs;
  return Math.min(ceilingMs, Math.max(...(breaks as number[])) * 1.2);
}
