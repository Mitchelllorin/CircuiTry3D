/**
 * The fail moment — the same shot AutoMotive3D makes, beat for beat.
 *
 * Mitchell (21 Dec): "I want all of them the same right so it should have fail
 * moments just like automotive does." AutoMotive3D's moment (its
 * lib/failureMoment.js, PR 15) is a shot with beats, and this is that shot:
 *
 *   approach  a part nears its limit: the camera sets off toward it while it is
 *             still whole, and the run slows to APPROACH_TIME_SCALE so the
 *             camera lands before the part lets go
 *   strain    the part has reached its limit: it stands WHOLE on camera for
 *             STRAIN_MS, trembling, glowing and smoking, before it goes
 *   break     it lets go, at speed and then slowing (BREAK_MS)
 *   settle    the camera stays on the wreck with the card up (SETTLE_MS)
 *   return    the camera pulls back (MOMENT_RETURN_MS) and the run resumes
 *
 * About 12 seconds a part, every beat on screen, the same numbers as
 * AutoMotive3D. While a moment is up the run HOLDS (clock scale 0), as
 * AutoMotive3D's climb does, so a second part cannot let go off-camera during
 * the first one's shot; parts that do go together queue, each with its own
 * shot, MOMENT_GAP_MS apart.
 *
 * Before this the arena only reacted: a part failed, the camera cut to it in
 * a third of a second, and the failure was most of the way through by the
 * time it arrived. You never saw the part go.
 *
 * React-free and module-level on purpose, like AutoMotive3D's: the bench clock
 * (useArenaBattle, useBenchSession) and the scene both read it, and a
 * re-render must not restart a shot.
 */

/** The camera's travel to the part, eased on a sine. AutoMotive3D: 3000. */
export const MOMENT_LEAD_MS = 3000;
/** The part whole on camera, at its limit, before it goes. AutoMotive3D: 1500. */
export const STRAIN_MS = 1500;
/** The break itself. AutoMotive3D: 2000. */
export const BREAK_MS = 2000;
/** On the wreck with the card up, before the pull-back. AutoMotive3D: 3000. */
export const SETTLE_MS = 3000;
/** The pull-back. AutoMotive3D's MOMENT_RETURN_MS: 2600. */
export const MOMENT_RETURN_MS = 2600;
/** Breath between one part's shot and the next. AutoMotive3D: 700. */
export const MOMENT_GAP_MS = 700;
/** The run's pace while the camera is on its way in. AutoMotive3D: 0.35. */
export const APPROACH_TIME_SCALE = 0.35;
/** The card comes in just after the break, not on it. */
export const CARD_DELAY_MS = 450;
/** The one-line card takes itself down. AutoMotive3D: about 6 s. */
export const CARD_LINE_MS = 6000;
/** An opened report takes itself down too. AutoMotive3D: 30 s. */
export const CARD_REPORT_MS = 30000;
/**
 * How fast the failure plays through the break, as a multiple of real time:
 * quick as it lets go, then slowing to watch it (AutoMotive3D plays its break
 * fast for two seconds, then settles at 0.3x).
 */
export function breakRate(sinceBreakMs: number): number {
  if (sinceBreakMs < 0) return 0;
  if (sinceBreakMs < 700) return 1;
  if (sinceBreakMs < BREAK_MS) return 1 - ((sinceBreakMs - 700) / (BREAK_MS - 700)) * 0.6;
  return 0.4;
}

export type Moment = {
  /** The part the shot is of. */
  id: string;
  /** When the camera set off toward it. */
  at: number;
  /** On its way: the part has not reached its limit yet. */
  pending: boolean;
  /** When the part lets go on screen (after the strain). Null while pending. */
  breakAt: number | null;
  /** When the camera starts to pull back. Null while pending. */
  endAt: number | null;
};

let current: Moment | null = null;
let queue: string[] = [];
let nextAllowedAt = 0;
/** Every part struck this run, and when it broke on screen. */
const breaks = new Map<string, number>();

function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

/** The shot that is up, or null. */
export function currentMoment(): Moment | null {
  return current;
}

/** Start the camera toward a part that is about to let go. */
export function approachMoment(id: string, at = now()): void {
  if (current || at < nextAllowedAt) return;
  current = { id, at, pending: true, breakAt: null, endAt: null };
}

/** The approached part did not let go after all: back out. */
export function cancelApproach(): void {
  if (current?.pending) current = null;
}

/**
 * A part has reached its limit (the bench marked it failed). If the camera is
 * already on its way to it, the break waits for the camera, then the strain;
 * otherwise the shot starts now from the top. A part that fails during another
 * part's shot queues for its own.
 */
export function strikeMoment(id: string, at = now()): void {
  if (breaks.has(id)) return;
  if (current && current.id !== id) {
    if (current.pending) {
      // The camera was going to the wrong part: go to this one instead.
      current = null;
    } else {
      if (!queue.includes(id)) queue.push(id);
      return;
    }
  }
  const start = current?.id === id ? current.at : at;
  const breakAt = Math.max(at, start + MOMENT_LEAD_MS) + STRAIN_MS;
  current = { id, at: start, pending: false, breakAt, endAt: breakAt + BREAK_MS + SETTLE_MS };
  breaks.set(id, breakAt);
}

/** Advance the shot list. Call once a frame. */
export function tickMoments(at = now()): void {
  if (current && !current.pending && current.endAt != null && at >= current.endAt) {
    current = null;
    nextAllowedAt = at + MOMENT_GAP_MS;
  }
  if (!current && queue.length && at >= nextAllowedAt) {
    const next = queue.shift() as string;
    strikeMoment(next, at);
  }
}

/** When this part breaks on screen, or null if it has not been struck. */
export function breakTimeOf(id: string): number | null {
  return breaks.get(id) ?? null;
}

/**
 * The pace the bench should run at now. 1 normally, slowed while the camera
 * is on its way in, held while a shot is up or one is waiting its turn.
 */
export function clockScale(at = now()): number {
  if (current && !current.pending) return 0;
  if (queue.length) return 0;
  if (current?.pending) return APPROACH_TIME_SCALE;
  if (at < nextAllowedAt) return 1;
  return 1;
}

/** Drop everything: Reset, a new run, leaving the arena. */
export function resetMoments(): void {
  current = null;
  queue = [];
  nextAllowedAt = 0;
  breaks.clear();
}

/** 0 → 1 eased in-out on a sine, as AutoMotive3D's sweep is. */
export function easeSweep(t: number): number {
  const x = Math.min(Math.max(t, 0), 1);
  return 0.5 - Math.cos(x * Math.PI) / 2;
}

/**
 * Run a bench's fixed-step clock at the moment's pace: every `tickMs` of
 * SCALED time calls `onTick` once. Returns a stop function. Replaces a plain
 * setInterval, which could only run the bench at full speed or not at all.
 */
export function startScaledTicker(tickMs: number, onTick: () => void): () => void {
  let last = now();
  let owed = 0;
  let stopped = false;
  const id = setInterval(() => {
    if (stopped) return;
    const at = now();
    const wall = Math.min(at - last, 250);
    last = at;
    owed += wall * clockScale(at);
    // At most a few steps per wake, so a throttled tab cannot burst the run.
    let steps = 0;
    while (owed >= tickMs && steps < 4) {
      owed -= tickMs;
      steps += 1;
      onTick();
    }
    if (steps === 4) owed = 0;
  }, Math.max(10, Math.round(tickMs / 4)));
  return () => {
    stopped = true;
    clearInterval(id);
  };
}

/** True when no failure is on screen and none is waiting its turn. */
export function momentsIdle(): boolean {
  return !current && queue.length === 0;
}

/** Longest the result is held back for a failure still on screen. */
export const RESULT_HOLD_CAP_MS = 30000;
/** Grace for the scene to see the last failure and strike its moment. */
export const RESULT_STRIKE_GRACE_MS = 400;

/**
 * Run a bench on the scaled clock, and hold its result back until the last
 * failure has been shown. Without the hold, the part that failed on the final
 * tick had its moment played under the result card and the Next button: the
 * run was "over" before anyone saw how it ended. AutoMotive3D ends its run
 * the same way, on the last shot rather than the last tick.
 */
export function startPacedBench<S extends { status: string }>(
  tickMs: number,
  step: (state: S) => S,
  setState: (update: (state: S) => S) => void,
): () => void {
  let held: S | null = null;
  let heldAt = 0;
  const stopTicker = startScaledTicker(tickMs, () => {
    if (held) return;
    setState((prev) => {
      const next = step(prev);
      if (next.status === "complete" && prev.status !== "complete") {
        held = next;
        heldAt = now();
        // Every part as it ended, but the run still reads as running.
        return { ...next, status: prev.status };
      }
      return next;
    });
  });
  const poll = setInterval(() => {
    if (!held) return;
    const waited = now() - heldAt;
    if (waited < RESULT_STRIKE_GRACE_MS) return;
    if (!momentsIdle() && waited < RESULT_HOLD_CAP_MS) return;
    const done = held;
    held = null;
    setState(() => done);
  }, 150);
  return () => {
    stopTicker();
    clearInterval(poll);
  };
}
