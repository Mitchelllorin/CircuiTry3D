/**
 * Graphics level — the one picture-quality setting, the same four choices in
 * all three apps of the 3D Learning Family (CircuiTry3D, ThePrints3D,
 * AutoMotive3D). 31 Dec 2026, Mitchell: "upgrade the rendering, detail,
 * graphics - everywhere".
 *
 *   Auto    the default. Medium on a phone or tablet, High on a computer, Low on
 *           a phone that reports 2 GB of memory or less. Then the sharpness
 *           follows how fast this device actually draws: while frames come
 *           slower than ~23 ms the resolution steps down a quarter at a time
 *           toward 1x, and climbs back once they are under ~15 ms. (The Arena
 *           had this rule first; the builder and the other two apps have it now.)
 *   Low     what a phone drew before this change: no antialiasing, no cast
 *           shadows in the builder, the old smaller shadow map, 10-sided round
 *           parts, 1.5x resolution. The way out for an older phone.
 *   Medium  the phone default. Builder: soft shadows under every part and the
 *           18-sided round parts a computer had. Both: up to 2x resolution on a
 *           phone that holds its frame rate (was 1.5x on Android). The old
 *           Android cap was set when WebView asked for 2.6-3x and ran out of GPU
 *           memory; a 2x buffer is under half of 3x, and the stepping above
 *           takes it back down on a phone that struggles.
 *   High    the computer default: antialiasing, the 2048 shadow map, 24-sided
 *           round parts, up to 2x everywhere.
 *
 * Stored in the shared settings blob (AppSettingsContext) as graphics.level, so
 * the builder page (public/legacy.html) reads the very same value; it has its
 * own copy of this rule (GFX) because it is not bundled.
 */

export type GraphicsLevel = "auto" | "low" | "medium" | "high";
export type GraphicsTier = Exclude<GraphicsLevel, "auto">;

export const GRAPHICS_LEVELS: { id: GraphicsLevel; label: string; hint: string }[] = [
  { id: "auto", label: "Auto", hint: "Picks for this device and eases off if it runs slow. The default" },
  { id: "low", label: "Low", hint: "Lightest. For an older phone, or to save battery" },
  { id: "medium", label: "Medium", hint: "Sharp picture, soft shadows and smoother round parts" },
  { id: "high", label: "High", hint: "Medium plus edge smoothing and finer shadows" },
];

const IDS = GRAPHICS_LEVELS.map((l) => l.id) as string[];
export const isGraphicsLevel = (v: unknown): v is GraphicsLevel => typeof v === "string" && IDS.includes(v);

const SETTINGS_KEY = "circuitry:app-settings";

/** The saved level, or `?gfx=` for this visit (used to take comparison pictures). */
export function readGraphicsLevel(): GraphicsLevel {
  if (typeof window === "undefined") return "auto";
  try {
    const asked = new URLSearchParams(window.location.search).get("gfx");
    if (isGraphicsLevel(asked)) return asked;
    const saved = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) || "{}");
    const level = saved?.graphics?.level;
    return isGraphicsLevel(level) ? level : "auto";
  } catch {
    return "auto";
  }
}

/** `?gfxhold=1` pins the resolution at the ceiling (pictures on a machine with no GPU). */
export const gfxHold = (): boolean =>
  typeof window !== "undefined" && new URLSearchParams(window.location.search).get("gfxhold") === "1";

export function resolveLevel(level: GraphicsLevel, phone: boolean, deviceMemory?: number): GraphicsTier {
  if (level !== "auto") return level;
  if (!phone) return "high";
  return typeof deviceMemory === "number" && deviceMemory <= 2 ? "low" : "medium";
}

export type ArenaGraphics = {
  tier: GraphicsTier;
  antialias: boolean;
  pixelRatio: number;
  shadowMap: number;
};

/** The Arena's settings for a level. Low on a phone is the Arena as it was. */
export function arenaGraphics(level: GraphicsLevel, phone: boolean, panel: number, deviceMemory?: number): ArenaGraphics {
  const tier = resolveLevel(level, phone, deviceMemory);
  const before = phone ? 1.5 : 2;
  const ceiling = tier === "low" ? before : 2;
  return {
    tier,
    antialias: tier === "high" || (!phone && tier === "medium"),
    pixelRatio: Math.max(1, Math.min(panel, ceiling)),
    shadowMap: tier === "high" || !phone ? 2048 : 1024,
  };
}
