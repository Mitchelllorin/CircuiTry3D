/**
 * The arena's running standings: every arena run so far, added up.
 *
 * Written each night by scripts/arena-standings.mjs (random six-part battles
 * under random conditions, plus every part to failure under every condition)
 * and read by the Leaderboard. The app ships with a copy and picks up the
 * latest one when it is online.
 *
 * Bump STANDINGS_EPOCH when the physics changes enough that old results no
 * longer describe the parts: the next night starts the count again.
 */

export const STANDINGS_VERSION = 1;
export const STANDINGS_EPOCH = 1;

/** Where the latest standings are published (the arena-data branch). */
export const STANDINGS_URL =
  "https://raw.githubusercontent.com/Mitchelllorin/circuitry3d/arena-data/arena-standings.json";

export type PartRecord = {
  label: string;
  family: string;
  battles: number;
  wins: number;
  /** Finished in the top three of its battle. */
  podiums: number;
  /** First part in its battle to fail. */
  firstOut: number;
  /** Sum of finishing places, for an average. */
  placeSum: number;
  /** How it failed, counted. */
  failures: Record<string, number>;
};

export type ConditionRecord = {
  battles: number;
  /** Wins under these conditions, by part key. */
  wins: Record<string, number>;
};

export type StandingsData = {
  version: number;
  epoch: number;
  generatedAt: string;
  modelRev: string;
  nights: number;
  totals: { runs: number; battles: number; soloRuns: number };
  lastNight: { battles: number; soloRuns: number };
  parts: Record<string, PartRecord>;
  conditions: Record<string, ConditionRecord>;
};

/** One battle's result, as the night records it. */
export type BattleResult = {
  scenarioId: string;
  /** Best first: index 0 won. */
  placings: { key: string; label: string; family: string; failureName: string | null }[];
  /** Key of the first part to fail, if any did. */
  firstOutKey: string | null;
};

export function emptyStandings(modelRev = ""): StandingsData {
  return {
    version: STANDINGS_VERSION,
    epoch: STANDINGS_EPOCH,
    generatedAt: new Date(0).toISOString(),
    modelRev,
    nights: 0,
    totals: { runs: 0, battles: 0, soloRuns: 0 },
    lastNight: { battles: 0, soloRuns: 0 },
    parts: {},
    conditions: {},
  };
}

/** Light shape check for data read from the network or storage. */
export function isStandingsData(value: unknown): value is StandingsData {
  const v = value as StandingsData | null;
  return (
    !!v &&
    typeof v === "object" &&
    v.version === STANDINGS_VERSION &&
    typeof v.generatedAt === "string" &&
    !!v.totals &&
    typeof v.totals.runs === "number" &&
    !!v.parts &&
    typeof v.parts === "object" &&
    !!v.conditions &&
    typeof v.conditions === "object"
  );
}

/** Add one night of runs to the running standings. A new epoch starts over. */
export function mergeNight(
  previous: StandingsData | null,
  night: { battles: BattleResult[]; soloRuns: number; modelRev: string; at: Date },
): StandingsData {
  const base =
    previous && isStandingsData(previous) && previous.epoch === STANDINGS_EPOCH
      ? (JSON.parse(JSON.stringify(previous)) as StandingsData)
      : emptyStandings(night.modelRev);

  for (const battle of night.battles) {
    const condition = (base.conditions[battle.scenarioId] ??= { battles: 0, wins: {} });
    condition.battles += 1;
    battle.placings.forEach((placing, index) => {
      const part = (base.parts[placing.key] ??= {
        label: placing.label,
        family: placing.family,
        battles: 0,
        wins: 0,
        podiums: 0,
        firstOut: 0,
        placeSum: 0,
        failures: {},
      });
      part.label = placing.label;
      part.battles += 1;
      part.placeSum += index + 1;
      if (index === 0) {
        part.wins += 1;
        condition.wins[placing.key] = (condition.wins[placing.key] ?? 0) + 1;
      }
      if (index < 3) part.podiums += 1;
      if (placing.failureName) {
        part.failures[placing.failureName] = (part.failures[placing.failureName] ?? 0) + 1;
      }
    });
    if (battle.firstOutKey && base.parts[battle.firstOutKey]) base.parts[battle.firstOutKey].firstOut += 1;
  }

  base.version = STANDINGS_VERSION;
  base.epoch = STANDINGS_EPOCH;
  base.generatedAt = night.at.toISOString();
  base.modelRev = night.modelRev;
  base.nights += 1;
  base.totals.battles += night.battles.length;
  base.totals.soloRuns += night.soloRuns;
  base.totals.runs = base.totals.battles + base.totals.soloRuns;
  base.lastNight = { battles: night.battles.length, soloRuns: night.soloRuns };
  return base;
}

export type BattleRanked = { key: string; part: PartRecord; value: number };

/** Battles a part must have fought before its win rate counts. */
export const MIN_BATTLES_FOR_RATE = 20;

export function battleBoards(data: StandingsData) {
  const parts = Object.entries(data.parts).map(([key, part]) => ({ key, part }));
  const by = (value: (p: PartRecord) => number, filter: (p: PartRecord) => boolean = () => true, n = 5) =>
    parts
      .filter(({ part }) => filter(part))
      .map(({ key, part }) => ({ key, part, value: value(part) }))
      .sort((a, b) => b.value - a.value || a.part.label.localeCompare(b.part.label))
      .slice(0, n);
  const qualified = (p: PartRecord) => p.battles >= MIN_BATTLES_FOR_RATE;
  return {
    mostWins: by((p) => p.wins),
    winRate: by((p) => p.wins / p.battles, qualified),
    firstOut: by((p) => p.firstOut / p.battles, qualified, 3),
    conditionChampions: Object.entries(data.conditions).map(([scenarioId, c]) => {
      const [key, wins] =
        Object.entries(c.wins).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] ?? [null, 0];
      return { scenarioId, battles: c.battles, key, wins, part: key ? data.parts[key] : null };
    }),
  };
}

export function topFailure(part: PartRecord): string | null {
  return Object.entries(part.failures).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
