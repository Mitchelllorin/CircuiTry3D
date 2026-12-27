/**
 * Parts that die SHORT instead of open.
 *
 * Until now every failure on the bench was an open circuit: the part broke, its
 * branch went dead, and its neighbours carried on. That is right for a
 * resistor, an LED, a lamp or a fuse. It is wrong for a lot of semiconductors
 * and some capacitors, which very often die the other way: the junction or the
 * dielectric punches through and the part becomes a piece of wire.
 *
 * On this bench every part sits across the same two rails, so a part that goes
 * short is a wire laid straight across the supply. The cell dumps everything it
 * has into that one spot through its own internal resistance, the rail voltage
 * collapses, and every OTHER part on the board starves even though nothing
 * happened to it. A shorted die is not a good conductor for long, though: the
 * surge heats it until it fuses open, the second pop, and the rail comes back.
 *
 *   fail short → surge, rails blaze, neighbours starve → burns clear → open
 *
 * Mitchell, 22 Dec 2026: "yes add short failures".
 *
 * Pure: no three.js, no React. The reducers decide the mode when a part fails;
 * the scene plays it out on screen.
 */

/**
 * How often each family dies short rather than open, 0 → 1.
 *
 * Families missing here always fail open. LEDs are left out on purpose: the
 * bench draws an LED's bond wire parting inside the lens, which is an open.
 *
 *   zener_diode   a zener's classic failure is a dead short
 *   mosfet        gate oxide or avalanche: drain-source short, most of the time
 *   bjt           collector-emitter short is the usual end
 *   diode         a punched-through junction shorts more often than it opens
 *   voltage_regulator  the pass device shorts, input straight to output
 *   capacitor     overvoltage breaks the oxide down to a short, which is what
 *                 then heats the can until it vents; otherwise it dries out open
 */
export const SHORT_CHANCE_BY_FAMILY: Readonly<Record<string, number>> = {
  zener_diode: 0.85,
  mosfet: 0.8,
  bjt: 0.7,
  diode: 0.65,
  voltage_regulator: 0.5,
  capacitor: 0.45,
};

/** A shorted part, as the solver sees it: a fraction of an ohm. */
export const SHORT_OHMS = 0.05;

/** Shortest and longest a short lasts before the part burns clear, ms. */
export const SHORT_HOLD_MIN_MS = 1400;
export const SHORT_HOLD_MAX_MS = 2600;

/** How long the burn-clear pop lasts on screen, ms. */
export const SHORT_CLEAR_POP_MS = 420;

export type FailMode = "open" | "short";

/**
 * A stable number in [0, 1) from a string. Deterministic so a replayed run makes
 * the same call, but different from part to part and run to run because the key
 * carries the part id and the bench time it failed at.
 */
export function unitHash(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Whether a family can fail short at all. */
export function canFailShort(family: string | null | undefined): boolean {
  return (SHORT_CHANCE_BY_FAMILY[family ?? ""] ?? 0) > 0;
}

/**
 * Decide how a part that has just failed dies, and for a short, how long it
 * holds before it burns clear.
 */
export function resolveFailMode(
  family: string | null | undefined,
  key: string,
): { failMode: FailMode; shortHoldMs: number } {
  const chance = SHORT_CHANCE_BY_FAMILY[family ?? ""] ?? 0;
  if (!(chance > 0) || unitHash(`${key}:mode`) >= chance) {
    return { failMode: "open", shortHoldMs: 0 };
  }
  const t = unitHash(`${key}:hold`);
  const shortHoldMs = Math.round(
    SHORT_HOLD_MIN_MS + t * (SHORT_HOLD_MAX_MS - SHORT_HOLD_MIN_MS),
  );
  return { failMode: "short", shortHoldMs };
}

/**
 * Where a shorted part is in its short, given the time since it broke on
 * screen: still a dead short, popping as it burns clear, or open.
 */
export function shortStage(
  failMode: FailMode | undefined,
  shortHoldMs: number | undefined,
  sinceBreakMs: number,
): "none" | "short" | "clearing" | "open" {
  if (failMode !== "short" || !(shortHoldMs && shortHoldMs > 0)) return "none";
  if (sinceBreakMs < 0) return "none";
  if (sinceBreakMs < shortHoldMs) return "short";
  if (sinceBreakMs < shortHoldMs + SHORT_CLEAR_POP_MS) return "clearing";
  return "open";
}

/** The line the bench log adds to a failure that went short. */
export function shortLogNote(failMode: FailMode | undefined): string {
  return failMode === "short"
    ? " Failed SHORT: the rail collapses until it burns clear."
    : "";
}
