import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
} from "react";
import { ArenaFailureCard } from "./ArenaFailureCard";
import { ArenaScene } from "./ArenaScene";
import { arenaSourceFromLibrary, buildArenaAgents } from "./arenaData";
import {
  breakAxisFor,
  breakingLoadFor,
  gaugeFor,
  ratedLoadFor,
  stressBandFor,
} from "./breakIt";
import { overdriveCeiling } from "./stressTest";
import { formatAxisValue, useBenchSession } from "./useBenchSession";
import { useArenaBattle } from "./useArenaBattle";
import type { ArenaBattleAgent } from "./types";
import { ARENA_LIBRARY, ARENA_PICK_PARTS, libraryIdOf } from "./arenaLibrary";
import {
  RampStrip,
  battleTicks,
  defaultSet,
  randomPart,
  randomSet,
  shortLabel,
  type RampLevel,
  type RampOption,
  type RampRate,
  type RampState,
  type RampTick,
} from "./ramp-strip/RampStrip";

type ArenaBreakItProps = {
  roster: ArenaBattleAgent[];
  selectedAgentId: string | null;
  onSelectAgent: (id: string | null) => void;
  /** Walk to the full bench (leaderboard, editor, supply faders) or the full battle. */
  onSwitchMode: (mode: "bench" | "battle") => void;
};

/** One tap of the incrementer, in multiples of rated load. */
const NUDGE = 0.05;
/** The bench clock under each speed: the scenario's own ramp, or three times it. */
const RATE: Record<RampRate, number> = { slow: 1, fast: 3 };
const MODES = [
  { id: "solo", label: "Solo" },
  { id: "battle", label: "Battle" },
];
const LEVEL_RANK: RampLevel[] = ["safe", "stressed", "warning", "critical", "failed"];
const worse = (a: RampLevel, b: RampLevel) => (LEVEL_RANK.indexOf(b) > LEVEL_RANK.indexOf(a) ? b : a);

/** Picker rows (group, maker, part number, holds) by library id. */
const PICK_ROW = new Map(ARENA_PICK_PARTS.map((row) => [row.id, row]));
/** The library in the picker's order: by type, the way the picker groups it. */
const LIBRARY_IN_ORDER = ARENA_PICK_PARTS.map((row) => ARENA_LIBRARY.find((a) => a.id === row.id)!).filter(Boolean);

/**
 * THE RAMP — the arena's front door, on the family strip (ramp-strip/).
 *
 * Solo breaks one part; Battle puts two to five on the board together and the
 * first to break ends the run. Parts come from your circuit first, then the
 * whole library, by type; Random beside the picker picks for you. Run starts the climb at once from wherever
 * the slider sits; the slider and − / + scrub the load mid-run and the climb
 * carries on from there. Pause parks the load and lets the heat build. The 3D
 * workspace is the show and the failure card reports the break, so nothing
 * else lives on the strip. ⋯ walks to the full bench.
 */
export function ArenaBreakIt({
  roster,
  selectedAgentId,
  onSelectAgent,
  onSwitchMode,
}: ArenaBreakItProps) {
  // Every component in the Arena library (arenaLibrary.ts), as a ready-built
  // part, once per visit: the circuit you built first, then the whole catalogue
  // by type, makers first. Parts with no failure model are on it and hold.
  const library = useMemo(
    () => LIBRARY_IN_ORDER.map((action, index) => buildArenaAgents([arenaSourceFromLibrary(action, index)], null)[0]),
    [],
  );
  const pool = useMemo(() => [...roster, ...library], [roster, library]);
  const byId = useMemo(() => new Map(pool.map((part) => [part.id, part])), [pool]);
  const parts = useMemo<RampOption[]>(
    () =>
      pool.map((part, index) => {
        const row = PICK_ROW.get(libraryIdOf(part.id) ?? "");
        const fromCircuit = index < roster.length;
        return {
          id: part.id,
          label: part.name,
          group: fromCircuit ? "Your circuit" : row?.group ?? "Parts",
          maker: row?.maker ?? (part.manufacturer || undefined),
          partNo: row?.partNo,
          holds: row?.holds,
          note: row?.note,
        };
      }),
    [pool, roster.length],
  );

  const [mode, setMode] = useState<"solo" | "battle">("solo");
  const battle = mode === "battle";
  const [soloId, setSoloId] = useState<string | null>(null);
  const component =
    (soloId ? byId.get(soloId) : null) ??
    roster.find((agent) => agent.id === selectedAgentId) ??
    roster[0] ??
    library[0] ??
    null;
  const [lineup, setLineup] = useState<string[]>([]);
  const lineupKey = lineup.join("|");
  const lineupAgents = useMemo(
    () => lineupKey.split("|").map((id) => byId.get(id)).filter((a): a is ArenaBattleAgent => Boolean(a)),
    [lineupKey, byId],
  );
  const axis = component ? breakAxisFor(component) : "current";

  const bench = useBenchSession({ component, stressor: axis });
  const fight = useArenaBattle({ initialAgents: lineupAgents });

  const [factor, setFactor] = useState(1);
  const [cardDismissed, setCardDismissed] = useState(false);
  const [consoleHeight, setConsoleHeight] = useState(0);
  const [cardHeight, setCardHeight] = useState(0);
  const [cardEl, setCardEl] = useState<HTMLElement | null>(null);

  const scenario = battle ? fight.scenario : bench.scenario;
  const status = battle ? fight.status : bench.status;
  const stressFactor = battle ? fight.stressFactor : bench.stressFactor;
  const running = status === "battling";
  const ceiling = overdriveCeiling(scenario);

  // Where each part in play breaks. The track runs past the last of them, not
  // to the bench's overdrive ceiling: a resistor that goes at 2× would
  // otherwise use a twentieth of the slider.
  const soloBreaksAt = useMemo(
    () => (component ? breakingLoadFor(component, scenario) : null),
    [component, scenario],
  );
  const lineupBreaks = useMemo(
    () => lineupAgents.map((agent) => breakingLoadFor(agent, scenario)),
    [lineupAgents, scenario],
  );
  const lastBreak = battle
    ? Math.max(0, ...lineupBreaks.map((b) => b ?? 0)) || null
    : soloBreaksAt;
  const trackMax = lastBreak != null ? Math.min(ceiling, Math.max(2, lastBreak * 1.5)) : ceiling;
  const span = Math.max(trackMax - 1, 1e-6);

  // The Ramp's Battle ends at the first break, the same as every app's.
  const firstOut = battle && fight.failOrder.length ? fight.failOrder[0] : null;
  useEffect(() => {
    if (battle && firstOut && fight.status === "battling") fight.halt();
  }, [battle, firstOut, fight]);

  const failed = battle
    ? (firstOut ? fight.agents.find((agent) => agent.id === firstOut) ?? null : null)
    : bench.agent?.phase === "failed"
      ? bench.agent
      : null;
  const load = running ? stressFactor : failed?.failedAtLoad ?? factor;

  // The failure card is a band over the scene too, so the scene composes above
  // its MEASURED height as well as the strip's.
  useEffect(() => {
    if (!cardEl) {
      setCardHeight(0);
      return;
    }
    const report = () => setCardHeight(cardEl.offsetHeight);
    report();
    const observer = new ResizeObserver(report);
    observer.observe(cardEl);
    return () => observer.disconnect();
  }, [cardEl]);

  const cardVisible = Boolean(failed) && !cardDismissed;
  /** The bottom of the free frame: the strip, plus the card when it is up. */
  const deskInset = consoleHeight + (cardVisible ? cardHeight + 8 : 0);

  // A new run is a new failure to show; nothing stays dismissed across runs.
  useEffect(() => {
    setCardDismissed(false);
  }, [status, component?.id, lineupKey, mode]);

  const ticks = useMemo<RampTick[]>(() => {
    if (battle) {
      return battleTicks(
        lineupAgents.map((agent, i) => {
          const b = lineupBreaks[i];
          return { id: agent.id, label: agent.name, breaksAt: b != null && b > 1 ? (b - 1) / span : null };
        }),
      );
    }
    if (!component) return [];
    const out: RampTick[] = [];
    const rated = ratedLoadFor(component, scenario);
    if (rated != null && rated > 1) out.push({ at: (rated - 1) / span, kind: "limit", label: "limit" });
    if (soloBreaksAt != null && soloBreaksAt > 1) {
      out.push({ at: (soloBreaksAt - 1) / span, kind: "break", label: "breaks" });
    }
    return out;
  }, [battle, lineupAgents, lineupBreaks, component, scenario, span, soloBreaksAt]);

  const level: RampLevel = useMemo(() => {
    if (battle) {
      if (running || failed) {
        return fight.agents.reduce<RampLevel>((w, a) => worse(w, stressBandFor(a.severity, a.phase)), "safe");
      }
      return lineupAgents.reduce<RampLevel>((w, a) => worse(w, gaugeFor(a, factor, scenario)?.band ?? "safe"), "safe");
    }
    if (bench.agent && (running || failed)) return stressBandFor(bench.agent.severity, bench.agent.phase);
    return gaugeFor(component, factor, scenario)?.band ?? "safe";
  }, [battle, running, failed, fight.agents, lineupAgents, factor, scenario, bench.agent, component]);

  const paused = battle ? fight.freeRun : bench.heldFactor != null;
  const state: RampState = failed
    ? "failed"
    : status === "complete"
      ? "done"
      : running
        ? paused
          ? "paused"
          : "running"
        : "idle";

  const axisText = (at: number) =>
    component
      ? formatAxisValue(
          (axis === "voltage" ? component.metrics.voltage : component.metrics.current) * at,
          axis,
        )
      : "";
  const standing = fight.agents.filter((agent) => agent.phase !== "failed").length;
  const readout = battle
    ? `${load.toFixed(2)}× · ${running ? `${standing} standing` : `${lineupAgents.length} parts`}`
    : `${load.toFixed(2)}× · ${axisText(load)}`;
  const result =
    failed?.failedAtLoad != null
      ? battle
        ? `${shortLabel(failed.name)} first · ${failed.failedAtLoad.toFixed(2)}×`
        : `Broke at ${failed.failedAtLoad.toFixed(2)}×`
      : status === "complete"
        ? "Held to the top"
        : null;

  const setLoad = battle ? fight.setLoad : bench.setLoad;
  const applyFactor = useCallback(
    (next: number) => {
      const clamped = Math.min(Math.max(next, 1), trackMax);
      setFactor(clamped);
      if (running) setLoad(clamped);
    },
    [trackMax, running, setLoad],
  );

  const resetBoth = useCallback(() => {
    bench.resetTest();
    fight.resetTest();
    setFactor(1);
    setCardDismissed(false);
  }, [bench, fight]);

  // Run starts climbing immediately, from wherever the slider is parked. After
  // a break, Run again starts over from rated load.
  const handleRun = useCallback(() => {
    const from = status === "ready" ? factor : 1;
    if (status !== "ready") setFactor(1);
    if (battle) fight.startTest();
    else bench.startTest();
    if (from > 1) setLoad(from);
  }, [status, factor, battle, fight, bench, setLoad]);

  const pickSolo = (id: string) => {
    resetBoth();
    setSoloId(id);
    if (roster.some((agent) => agent.id === id)) onSelectAgent(id);
  };
  const pickLineup = (ids: string[]) => {
    resetBoth();
    setLineup(ids);
  };

  return (
    <div
      className={`arena-view arena-view--workspace arena-view--break${
        failed ? " is-failed" : ""
      }`}
      // The strip's measured height, for anything else that has to sit clear of
      // it — the F.U.S.E. watermark in the scene.
      style={{ "--arena-console-h": `${consoleHeight}px` } as CSSProperties}
    >
      <ArenaScene
        agents={battle ? fight.agents : bench.agents}
        activeAgentId={battle ? fight.mostStressedId : component?.id ?? null}
        highlight={battle ? fight.highlight : null}
        transitionPhase="active"
        status={status}
        stressFactor={stressFactor}
        stressMax={scenario.stressMax}
        progress={Math.min((stressFactor - 1) / span, 1)}
        onStartTest={handleRun}
        onLoadChange={setLoad}
        winnerName={null}
        winnerId={null}
        survivorCount={0}
        nameplates={false}
        workspaceMode
        panelOpen={false}
        selectedAgentId={battle ? null : component?.id ?? null}
        onSelectAgent={onSelectAgent}
        solo={!battle}
        bottomInsetPx={deskInset}
        onExitTransitionComplete={() => undefined}
      />

      {failed && !cardDismissed ? (
        <ArenaFailureCard
          agent={failed}
          onDismiss={() => setCardDismissed(true)}
          onReset={resetBoth}
          bottomOffsetPx={consoleHeight}
          innerRef={setCardEl}
        />
      ) : null}

      <RampStrip
        modes={MODES}
        mode={mode}
        onMode={(id) => {
          resetBoth();
          if (id === "battle" && lineup.length < 2) setLineup(defaultSet(parts, component?.id, 3));
          setMode(id === "battle" ? "battle" : "solo");
        }}
        parts={parts}
        part={component?.id}
        onPart={pickSolo}
        picked={battle ? lineup : undefined}
        onPicked={battle ? pickLineup : undefined}
        onShuffle={() => {
          if (battle) pickLineup(randomSet(parts, lineup.length || 3, lineup));
          else {
            const id = randomPart(parts, component?.id);
            if (id) pickSolo(id);
          }
        }}
        rate={(battle ? fight.rampRate : bench.rampRate) >= RATE.fast ? "fast" : "slow"}
        onRate={(r) => {
          bench.setRampRate(RATE[r]);
          fight.setRampRate(RATE[r]);
        }}
        value={(load - 1) / span}
        onValue={(v) => applyFactor(1 + v * span)}
        step={NUDGE / span}
        readout={readout}
        level={level}
        ticks={ticks}
        state={state}
        onRun={handleRun}
        onPause={() => (battle ? fight.holdLoad() : bench.holdAt(bench.stressFactor))}
        onResume={() => (battle ? fight.releaseLoad() : bench.releaseHold())}
        onReset={resetBoth}
        result={result}
        onMore={() => onSwitchMode("bench")}
        onHeight={setConsoleHeight}
      />
    </div>
  );
}

/** Re-exported so the tests and any bench preset can ask the same question. */
export { breakingLoadFor };
