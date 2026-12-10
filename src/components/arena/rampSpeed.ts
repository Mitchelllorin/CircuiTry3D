import { useCallback, useEffect, useState } from "react";
import { TICK_MS } from "./stressTest";

/**
 * How fast the bench runs: slower to watch a part go, faster to get to it.
 *
 * This is a CLOCK speed, not a different ramp. Every tick still advances the
 * bench by exactly TICK_MS of bench time; the speed only changes how many
 * ticks happen per second of real time. So the physics is identical at every
 * speed: a part fails at the same load, temperature and bench time whether it
 * was watched at a quarter speed or skipped through at eight times. Shortening
 * the ramp instead would give the parts less time to heat, and change which
 * one fails first.
 */
export const RAMP_SPEEDS = [0.25, 0.5, 1, 2, 4, 8] as const;
export type RampSpeed = (typeof RAMP_SPEEDS)[number];
export const DEFAULT_RAMP_SPEED: RampSpeed = 1;

const STORAGE_KEY = "circuitry3d.arena.rampSpeed";

/** Real-time interval and bench ticks per interval for a speed. */
export function tickPlan(speed: number): { intervalMs: number; steps: number } {
  if (!(speed > 0)) return { intervalMs: TICK_MS, steps: 1 };
  if (speed >= 1) return { intervalMs: TICK_MS, steps: Math.max(1, Math.round(speed)) };
  return { intervalMs: Math.round(TICK_MS / speed), steps: 1 };
}

export function rampSpeedLabel(speed: number): string {
  if (speed === 0.25) return "¼×";
  if (speed === 0.5) return "½×";
  return `${speed}×`;
}

/** The next speed up (+1) or down (-1), held at the ends. */
export function stepRampSpeed(speed: number, direction: 1 | -1): RampSpeed {
  const i = RAMP_SPEEDS.indexOf(speed as RampSpeed);
  const from = i < 0 ? RAMP_SPEEDS.indexOf(DEFAULT_RAMP_SPEED) : i;
  const next = Math.min(RAMP_SPEEDS.length - 1, Math.max(0, from + direction));
  return RAMP_SPEEDS[next];
}

/** Run `steps` ticks of a pure step function, stopping when the run ends. */
export function advance<S extends { status: string }>(
  state: S,
  step: (s: S) => S,
  steps: number,
): S {
  let s = state;
  for (let k = 0; k < steps; k += 1) {
    const next = step(s);
    if (next === s) break;
    s = next;
    if (s.status !== "battling") break;
  }
  return s;
}

function loadSpeed(): RampSpeed {
  try {
    const v = Number(window.localStorage.getItem(STORAGE_KEY));
    return (RAMP_SPEEDS as readonly number[]).includes(v) ? (v as RampSpeed) : DEFAULT_RAMP_SPEED;
  } catch {
    return DEFAULT_RAMP_SPEED;
  }
}

/** The bench clock speed, remembered between visits. */
export function useRampSpeed() {
  const [speed, setSpeedState] = useState<RampSpeed>(loadSpeed);
  const setSpeed = useCallback((next: RampSpeed) => {
    setSpeedState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      /* private mode: the speed just isn't remembered */
    }
  }, []);
  return [speed, setSpeed] as const;
}

/** The bench loop: ticks `step` while running, at the chosen speed. */
export function useBenchTicker<S extends { status: string }>(
  running: boolean,
  speed: number,
  setState: (update: (s: S) => S) => void,
  step: (s: S) => S,
) {
  useEffect(() => {
    if (!running) return;
    const { intervalMs, steps } = tickPlan(speed);
    const timerId = window.setInterval(() => setState((s) => advance(s, step, steps)), intervalMs);
    return () => window.clearInterval(timerId);
  }, [running, speed, setState, step]);
}
