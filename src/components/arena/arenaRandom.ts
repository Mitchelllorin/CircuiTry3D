/**
 * Random, for the arena's part picker.
 *
 * One tap sets up a whole run: the part (or, in Battle, the whole field), the
 * conditions, and on the solo bench the axis it ramps along. Every arena in
 * the family has a Random beside its picker, and it does the same job in each:
 * a different run every time, never the same one twice in a row.
 *
 * Only parts that can actually fail on the bench are dealt: sources, ground,
 * junctions and the novelty cards are left out, so a random run always ends in
 * a real failure of a real part.
 */
import type { ComponentAction } from "../builder/types";
import type { ArenaScenario } from "./scenarios";

type Rng = () => number;

/** Builder types Random never deals — they supply or route current, or are jokes. */
export const RANDOM_EXCLUDED_TYPES: ReadonlySet<string> = new Set([
  "battery",
  "ac_source",
  "ground",
  "flux-capacitor",
  "continuum-transfunctioner",
  "warp-drive",
  "dilithium-crystal",
  "nova-core",
]);

/** The cards Random can deal from a library. */
export function randomPool(library: readonly ComponentAction[]): ComponentAction[] {
  return library.filter(
    (action) =>
      action.action === "component" &&
      !!action.builderType &&
      !RANDOM_EXCLUDED_TYPES.has(action.builderType),
  );
}

/** One item, avoiding `avoid` when there is anything else to pick. */
export function pickOther<T>(items: readonly T[], avoid?: T | null, rng: Rng = Math.random): T | null {
  if (items.length === 0) return null;
  const choices = items.length > 1 && avoid != null ? items.filter((item) => item !== avoid) : items;
  return choices[Math.floor(rng() * choices.length)] ?? choices[0];
}

/**
 * A random card, spread evenly across part TYPES first and then across the
 * makes of that type — otherwise resistors, which carry the most real-world
 * makes, would come up nearly every spin.
 */
export function randomPart(
  pool: readonly ComponentAction[],
  avoidType?: string | null,
  rng: Rng = Math.random,
): ComponentAction | null {
  const types = [...new Set(pool.map((action) => action.builderType as string))];
  const type = pickOther(types, avoidType ?? null, rng);
  if (!type) return null;
  return pickOther(pool.filter((action) => action.builderType === type), null, rng);
}

/** `count` cards of different types where the pool allows it (Battle's field). */
export function randomField(
  pool: readonly ComponentAction[],
  count: number,
  rng: Rng = Math.random,
): ComponentAction[] {
  const field: ComponentAction[] = [];
  const used = new Set<string>();
  for (let i = 0; i < count; i += 1) {
    const fresh = pool.filter((action) => !used.has(action.builderType as string));
    const next = randomPart(fresh.length > 0 ? fresh : pool, null, rng);
    if (!next) break;
    used.add(next.builderType as string);
    field.push(next);
  }
  return field;
}

/** Different conditions from the ones on the bench now. */
export function randomScenario(
  scenarios: readonly ArenaScenario[],
  currentId: string | null,
  rng: Rng = Math.random,
): ArenaScenario | null {
  const current = scenarios.find((scenario) => scenario.id === currentId) ?? null;
  return pickOther(scenarios, current, rng);
}

/**
 * A part-vs-part matchup: two to `count` parts of the SAME kind from different
 * makers or specs — one maker's resistor against another's under the same load
 * (Mitchell, 21 Dec: "Make it part vs part"). Only real catalogue parts (the
 * ones with a maker) are dealt, because the point of the comparison is whose
 * part holds; a kind with fewer than two of them is skipped.
 */
export function randomMatchup(
  pool: readonly ComponentAction[],
  count: number,
  rng: Rng = Math.random,
  avoidType?: string | null,
): ComponentAction[] {
  const byType = new Map<string, ComponentAction[]>();
  for (const action of pool) {
    const maker = (action.initialProperties as Record<string, unknown> | undefined)?.manufacturer;
    if (!maker || !action.builderType) continue;
    const list = byType.get(action.builderType) ?? [];
    list.push(action);
    byType.set(action.builderType, list);
  }
  const kinds = [...byType.entries()].filter(([, list]) => list.length >= 2).map(([type]) => type);
  const type = pickOther(kinds, avoidType ?? null, rng);
  if (!type) return [];
  const choices = [...(byType.get(type) ?? [])];
  const out: ComponentAction[] = [];
  const size = Math.min(count, choices.length);
  while (out.length < size) {
    const index = Math.floor(rng() * choices.length);
    out.push(choices.splice(index, 1)[0]);
  }
  return out;
}

/** True when every part is the same kind — a part-vs-part matchup. */
export function isMatchup(types: readonly (string | undefined)[]): boolean {
  return types.length >= 2 && types.every((type) => type && type === types[0]);
}

/**
 * The line the strip reads in part-vs-part, as AutoMotive3D's parts mode does:
 * "Which goes first: Pistons, Rods, Valves".
 */
export function whichGoesFirst(names: readonly string[]): string {
  return `Which goes first: ${names.join(", ")}`;
}
