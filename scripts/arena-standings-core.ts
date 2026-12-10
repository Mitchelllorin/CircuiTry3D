/**
 * One night of arena runs, for scripts/arena-standings.mjs.
 *
 *   battles  random six-part fields (every part a different type, the same
 *            deal as Random in the app) under random conditions, run to the
 *            end on the app's own battle step
 *   grid     every part in the deck to failure under every condition
 *
 * Seeded, so a night can be run again and give the same battles.
 */
import { ARENA_ROSTER_MAX, arenaSourceFromLibrary, buildArenaAgents } from "../src/components/arena/arenaData";
import { randomField, randomPool, randomScenario } from "../src/components/arena/arenaRandom";
import { ARENA_SCENARIOS } from "../src/components/arena/scenarios";
import { labelFor, partKey, runToFailure } from "../src/components/arena/standings";
import { mergeNight, type BattleResult, type StandingsData } from "../src/components/arena/standingsData";
import { createInitialBattleState, step } from "../src/components/arena/useArenaBattle";
import { UNIFIED_COMPONENT_ACTIONS } from "../src/components/builder/componentLibrary";

const MAX_TICKS = 3000;

/** Small, fast, seedable. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const deck = () => randomPool(UNIFIED_COMPONENT_ACTIONS);

export function runBattle(rng: () => number): BattleResult | null {
  const field = randomField(deck(), ARENA_ROSTER_MAX, rng);
  const scenario = randomScenario(ARENA_SCENARIOS, null, rng);
  if (field.length < 2 || !scenario) return null;
  const agents = buildArenaAgents(
    field.map((action, index) => arenaSourceFromLibrary(action, index)),
    null,
  );
  let state = { ...createInitialBattleState(agents, scenario), status: "battling" as const } as ReturnType<
    typeof createInitialBattleState
  >;
  for (let tick = 0; tick < MAX_TICKS && state.status === "battling"; tick += 1) state = step(state);
  if (state.status !== "complete" || !state.summary) return null;
  const byId = new Map(state.agents.map((agent) => [agent.id, agent]));
  const placings = state.summary.ranking
    .map((id) => byId.get(id))
    .filter((agent): agent is NonNullable<typeof agent> => !!agent)
    .map((agent) => ({
      key: partKey(agent),
      label: labelFor(agent),
      family: agent.family,
      failureName: agent.phase === "failed" ? (agent.failureName ?? null) : null,
    }));
  const first = state.failOrder[0] ? byId.get(state.failOrder[0]) : undefined;
  return { scenarioId: scenario.id, placings, firstOutKey: first ? partKey(first) : null };
}

export function runGrid(): number {
  const cards = deck();
  let runs = 0;
  cards.forEach((action, index) => {
    const agent = buildArenaAgents([arenaSourceFromLibrary(action, index)], null)[0];
    for (const scenario of ARENA_SCENARIOS) {
      runToFailure(agent, scenario);
      runs += 1;
    }
  });
  return runs;
}

export function runNight({ seed, battles }: { seed: number; battles: number }) {
  const rng = mulberry32(seed);
  const results: BattleResult[] = [];
  for (let i = 0; i < battles; i += 1) {
    const result = runBattle(rng);
    if (result) results.push(result);
  }
  return { battles: results, soloRuns: runGrid() };
}

export function nightInto(
  previous: StandingsData | null,
  options: { seed: number; battles: number; modelRev: string; at?: Date },
): StandingsData {
  const night = runNight(options);
  return mergeNight(previous, { ...night, modelRev: options.modelRev, at: options.at ?? new Date() });
}
