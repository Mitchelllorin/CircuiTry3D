/**
 * Every rung on the bench is a part IN SERIES WITH ITS LOAD, the way it would
 * be wired in a real circuit.
 *
 * The supply runs at the highest voltage any part on the board needs, and each
 * part used to bridge the rails on its own. That put the whole rail across
 * every part: a 2 V LED got 12 V or more, a fuse (a fraction of an ohm by
 * design) was a dead short pulling tens of amps on a healthy board, and the
 * current the solver drew through a part had nothing to do with the current
 * F.U.S.E. judges it on. The bolts, the totals and the plates disagreed.
 *
 * No circuit wires parts like that. An LED has its series resistor, a fuse
 * protects a load, a transistor has a collector load. So each rung now carries
 * a series load, sized so the part sits at exactly its own operating point
 * (metrics.voltage, metrics.current) at the nominal rail. The part with the
 * highest voltage needs none. Ramp the supply and every rung's current climbs
 * in proportion, which is how each part's stress is modelled, so the bolts,
 * the totals, the plates and the moment it fails all tell the same story.
 *
 * It also makes a short honest: a shorted part with a load in series draws
 * what that load allows. Only a part with nothing in series dead-shorts the
 * supply.
 *
 * Mitchell, 22 Dec 2026: "fix the fuse so it sits in series", then "is it fully
 * correct and accurate now? if not make it so".
 */

/** The parts of an operating point this needs. */
export type OperatingPoint = {
  voltage: number;
  current: number;
  /** The card's resistance; used only when the operating point has none. */
  resistance: number;
};

/**
 * A load below this fraction of the part's own resistance is not drawn or
 * solved: the rail is already about the part's own voltage.
 */
const MIN_LOAD_FRACTION = 0.05;

/** The part's own resistance at its operating point, Ω: V / I. */
export function operatingOhms(point: OperatingPoint): number {
  if (point.voltage > 0 && point.current > 0) return point.voltage / point.current;
  return point.resistance > 0 ? point.resistance : 0;
}

/** The rail at 1× load: the highest voltage any part on the board needs. */
export function nominalRailOf(points: readonly OperatingPoint[]): number {
  return points.reduce((highest, point) => Math.max(highest, point.voltage), 0);
}

/**
 * The series load for a part, Ω: what makes the rung draw exactly the part's
 * own current at the nominal rail. 0 when the part needs none.
 */
export function seriesLoadOhms(point: OperatingPoint, nominalRailVolts: number): number {
  if (!(point.current > 0) || !(nominalRailVolts > 0)) return 0;
  const own = operatingOhms(point);
  const load = nominalRailVolts / point.current - own;
  if (!(load > own * MIN_LOAD_FRACTION) || !(load > 0.01)) return 0;
  return load;
}

/** The whole rung, part plus load, Ω. */
export function rungOhms(point: OperatingPoint, nominalRailVolts: number): number {
  return operatingOhms(point) + seriesLoadOhms(point, nominalRailVolts);
}

/** The load's value as printed beside it on the board. */
export function formatLoadOhms(ohms: number): string {
  if (ohms >= 1_000_000) return `${(ohms / 1_000_000).toFixed(1)} MΩ`;
  if (ohms >= 1000) return `${(ohms / 1000).toFixed(ohms >= 10000 ? 0 : 1)} kΩ`;
  if (ohms >= 10) return `${ohms.toFixed(0)} Ω`;
  return `${ohms.toFixed(1)} Ω`;
}
