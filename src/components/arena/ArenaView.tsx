import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useWorkspaceMode } from "../../context/WorkspaceModeContext";
import "../../styles/arena.css";
import { ArenaOverlay } from "./ArenaOverlay";
import { ArenaFuseForecast } from "./ArenaFuseForecast";
import { ArenaTestLog } from "./ArenaInstrumentation";
import { ArenaLeaderboard } from "./ArenaLeaderboard";
import { importFamilyBundle, loadFamilyLog } from "./fuseHistory";
import {
  resetLevelCache,
  saveLog as saveFuseLog,
  type FuseRecord,
} from "../../lib/fuseRecord";
import { ArenaPartEditor } from "./ArenaPartEditor";
import { ArenaDashboard } from "./ArenaDashboard";
import { ArenaQuickBar } from "./ArenaQuickBar";
import {
  isMatchup,
  randomField,
  randomMatchup,
  randomPool,
  randomScenario,
  whichGoesFirst,
} from "./arenaRandom";
import { ARENA_SCENARIOS } from "./scenarios";
import { UNIFIED_COMPONENT_ACTIONS } from "../builder/componentLibrary";
import { ArenaScene } from "./ArenaScene";
import { thermalReportFor } from "./thermalModel";
import {
  ARENA_ROSTER_MAX,
  arenaSourceFromLibrary,
  arenaSourcesFrom,
  buildArenaAgents,
} from "./arenaData";
import { entriesFromRun, mergeEntries, type LeaderboardEntry } from "./leaderboardModel";
import {
  RUN_HISTORY_MAX,
  runRecordFrom,
  type ArenaRunRecord,
} from "./runHistory";
import { fileRunToFuseLog } from "./fuseLog";
import { formatSI } from "./formatSI";
import type { RampRate } from "./ramp-strip/RampStrip";
import { RAMP_RATE_SCALE } from "./rampTrack";
import { nominalRailOf } from "./seriesLoad";
import { loadFromSupply, supplyDivider } from "./supplyLoad";
import {
  loadArenaBoard,
  loadArenaRunHistory,
  loadArenaSessionPayload,
  saveArenaBoard,
  saveArenaRunHistory,
} from "./arenaStorage";
import type { ComponentAction } from "../builder/types";
import type {
  ArenaBattleAgent,
  ArenaSourceComponent,
  ArenaViewProps,
  ArenaViewTransitionPhase,
} from "./types";
import { useArenaBattle } from "./useArenaBattle";
import ArenaBenchView from "./ArenaBenchView";
import FamilyIcon from "../FamilyIcon";

const ENTER_TRANSITION_MS = 1800;

export default function ArenaView({
  variant = "page",
  onNavigateBack,
  onOpenBuilder,
}: ArenaViewProps) {
  const { setWorkspaceMode } = useWorkspaceMode();
  const isWorkspace = variant === "workspace";
  const [sessionPayload, setSessionPayload] = useState(() => loadArenaSessionPayload());
  const [transitionPhase, setTransitionPhase] =
    useState<ArenaViewTransitionPhase>("entering");
  // Workspace variant: terminal exit sweep, distinct from the panel-driven camera.
  const [isExiting, setIsExiting] = useState(false);
  // Arena entry: solo bench first ("playable datasheet"), then head-to-head battle.
  /**
   * Which bench: one part to failure (Solo), a field of different parts
   * (Battle), or parts of the same kind from different makers against each
   * other (Part vs part — Mitchell, 21 Dec: "Make it part vs part").
   */
  const [arenaMode, setArenaMode] = useState<"bench" | "battle" | "parts">("bench");

  useEffect(() => {
    const refreshPayload = () => setSessionPayload(loadArenaSessionPayload());

    refreshPayload();
    window.addEventListener("storage", refreshPayload);
    window.addEventListener("focus", refreshPayload);

    return () => {
      window.removeEventListener("storage", refreshPayload);
      window.removeEventListener("focus", refreshPayload);
    };
  }, []);

  useEffect(() => {
    if (isWorkspace) {
      return;
    }
    setTransitionPhase("entering");
    const timerId = window.setTimeout(() => {
      setTransitionPhase("active");
    }, ENTER_TRANSITION_MS);

    return () => window.clearTimeout(timerId);
  }, [isWorkspace, sessionPayload]);

  // The bench roster is EDITABLE, and that is the whole point of holding it as
  // state rather than deriving it. It seeds from the last builder session — the
  // arena should still open showing the circuit you just built — but from then
  // on the arena's own picker owns it, so testing a different component no
  // longer means leaving for the builder and coming back.
  const [rosterSources, setRosterSources] = useState<ArenaSourceComponent[]>(
    () => arenaSourcesFrom(sessionPayload),
  );
  // A newly-exported session replaces the bench: that export IS the user
  // saying "test this circuit", so it outranks whatever they had assembled.
  useEffect(() => {
    setRosterSources(arenaSourcesFrom(sessionPayload));
  }, [sessionPayload]);

  const arenaAgents = useMemo(
    () => buildArenaAgents(rosterSources, sessionPayload),
    [rosterSources, sessionPayload],
  );

  // Which part the user has tapped — shared by the 3D scene (selection ring +
  // camera) and the panel (chip highlight + what a library pick replaces).
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);

  const handleAddComponent = useCallback(
    (action: ComponentAction) => {
      // Resolved OUT here, not inside the updater: the pick's destination slot
      // is needed after the update too, to re-select the part once it exists.
      const selectedIndex = selectedAgentId
        ? arenaAgents.findIndex((agent) => agent.id === selectedAgentId)
        : -1;
      setRosterSources((previous) => {
        const part = arenaSourceFromLibrary(action, previous.length);
        // With a part selected the pick is a SWAP, not an addition — which is
        // also the only way to change anything once the bench is full.
        if (selectedIndex >= 0) {
          const next = [...previous];
          next[selectedIndex] = part;
          return next;
        }
        if (previous.length >= ARENA_ROSTER_MAX) {
          return previous;
        }
        return [...previous, part];
      });
      // The part you just picked becomes the part you are looking at.
      //
      // This used to clear the selection outright, and on the solo bench that
      // made the picker do NOTHING VISIBLE. The bench tests
      // `roster.find(selected) ?? roster[0]` — so with nothing selected it kept
      // testing the first part in the roster, while the part you chose was
      // quietly appended to the end. Pick a MOSFET, watch the same resistor
      // die. In battle mode it was milder but still wrong: the new part landed
      // on the board with the camera and the ring left behind on nothing.
      //
      // The selection cannot be set here, because ids are regenerated when the
      // roster rebuilds and the new one does not exist yet. So the INDEX is
      // recorded and resolved to an id once the rebuild lands, below.
      pendingPickIndexRef.current =
        selectedIndex >= 0 ? selectedIndex : Math.min(rosterSources.length, ARENA_ROSTER_MAX - 1);
      setSelectedAgentId(null);
    },
    [arenaAgents, selectedAgentId, rosterSources.length],
  );

  /** Which roster slot the last pick landed in, until its agent id exists. */
  const pendingPickIndexRef = useRef<number | null>(null);

  // ── Random ─────────────────────────────────────────────────────────────
  // The cards Random deals from. Random itself (dealRandomField, below) puts a
  // full field of six on the bench and runs it, from either bench.
  const randomDeck = useMemo(() => randomPool(UNIFIED_COMPONENT_ACTIONS), []);

  useEffect(() => {
    const index = pendingPickIndexRef.current;
    if (index == null) return;
    const picked = arenaAgents[index];
    if (!picked) return;
    pendingPickIndexRef.current = null;
    setSelectedAgentId(picked.id);
  }, [arenaAgents]);

  // ── Leaderboard ───────────────────────────────────────────────────────
  // Accumulated across runs for the session, not per run: the comparison this
  // bench exists for is BETWEEN runs — change a part's rating, run it again,
  // see the two side by side. Kept in memory here; when save/load lands this
  // is the shape that gets persisted.
  //
  // PERSISTED. The board used to be in memory only, so walking back to the
  // builder — or Android reclaiming the tab — threw away every comparison the
  // bench had built. Comparing one part across ratings IS what a solo bench is
  // for, so losing that on the way out lost the experiment.
  const [savedBoard] = useState(() => loadArenaBoard());
  const [board, setBoard] = useState<LeaderboardEntry[]>(savedBoard.entries);
  const runCountRef = useRef(savedBoard.runs);
  // Recorded on the transition INTO "complete" rather than while complete, or
  // every re-render of a finished bench would file the same run again.
  const lastRecordedStatus = useRef<string>("ready");

  // Written on every change, including the clear below. The board is at most a
  // few dozen small records, so there is nothing to debounce.
  useEffect(() => {
    saveArenaBoard({ entries: board, runs: runCountRef.current });
  }, [board]);

  // ── Run history ───────────────────────────────────────────────────────
  // The board is a MAP — one best row per contender. The history is a LOG — one
  // record per finished run, roster and all — because "which part is best" and
  // "what happened on Tuesday" are different questions and merging answers only
  // the first. Kept in its own key so clearing the board to start a fresh
  // comparison does not erase the runs that taught you what it is telling you.
  const [runs, setRuns] = useState<ArenaRunRecord[]>(() => loadArenaRunHistory());
  // The family record is read back, not derived: a run files its rows into the
  // shared log (`fileRun`), and the tab shows a snapshot of that log. Refreshing
  // when a run lands keeps the two from disagreeing without re-reading on every
  // render of a bench that is already running at frame rate.
  const [familyLog, setFamilyLog] = useState<FuseRecord[]>(() => loadFamilyLog());
  useEffect(() => {
    saveArenaRunHistory(runs);
    setFamilyLog(loadFamilyLog());
  }, [runs]);

  const handleClearFamilyLog = () => {
    saveFuseLog(typeof window === "undefined" ? null : window.localStorage, []);
    // The transition guard holds the last level per subject in memory. Clearing
    // the log without clearing that would leave a failing part writing nothing
    // until it happened to change again.
    resetLevelCache();
    setFamilyLog([]);
  };

  const handleImportFamilyText = (text: string) => {
    const result = importFamilyBundle(
      typeof window === "undefined" ? null : window.localStorage,
      text,
    );
    // Imported rows are the new baseline: a subject already in the log must not
    // look "new" on the next change just because this load saw an empty cache.
    resetLevelCache();
    setFamilyLog(loadFamilyLog());
    return result;
  };

  /**
   * File one finished run: into the board, and into the history.
   *
   * Both are written here rather than at each call site, because the run number
   * is what ties them together — a history row says "run 12" and the board rows
   * from that run say the same, which is the whole reason the two are readable
   * side by side. Two call sites incrementing their own counters would drift.
   */
  const fileRun = useCallback(
    (
      finished: ArenaBattleAgent[],
      scenarioName: string,
      mode: "bench" | "battle",
      winnerId: string | null,
    ) => {
      runCountRef.current += 1;
      const runIndex = runCountRef.current;
      setBoard((current) =>
        mergeEntries(current, entriesFromRun(finished, scenarioName, runIndex)),
      );
      const record = runRecordFrom({
        agents: finished,
        scenarioName,
        runIndex,
        mode,
        winnerId,
      });
      setRuns((current) => [record, ...current].slice(0, RUN_HISTORY_MAX));
      // Also file it into the family record, which is the one log every app in
      // the line writes to. The run stays this app's detail; the family log is
      // the row another app can count beside its own. Ids are derived from the
      // run, so a second fire of the same run is a no-op rather than a second
      // death.
      fileRunToFuseLog(record);
    },
    [],
  );

  /** Which part's editor is open, if any. */
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null);
  // Resolved from the LIVE roster, so an editor left open across a roster
  // change closes itself rather than editing a part that no longer exists.
  const editingAgent = useMemo(
    () => arenaAgents.find((agent) => agent.id === editingAgentId) ?? null,
    [arenaAgents, editingAgentId],
  );

  /**
   * Escape belongs to the Arena while the Arena is the thing on screen.
   *
   * It used to have no owner here at all, so it fell through to the workspace's
   * own window handler, which closes the workspace panels and swaps the mode
   * back to build — pressing Escape to put the part editor away instead put
   * "Workspace Settings" in front of the bench. The editor also had no key of
   * its own, so the one gesture every sheet in the app answers did nothing.
   *
   * Bound in the CAPTURE phase and stopped there: both listeners sit on window,
   * so stopping in the bubble phase would already be too late.
   */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      event.stopPropagation();
      setEditingAgentId(null);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  /**
   * Write edited values back into the ROSTER, not into the live agent.
   *
   * `buildArenaAgents` then rebuilds the part from its properties — deriving
   * metrics and re-reading ratings through F.U.S.E. exactly as it does for a
   * part picked from the library. An edited part is therefore the same kind of
   * object as a fresh one, and `useArenaBattle` re-arms the bench off the new
   * roster identity, so the change takes effect on the next run rather than
   * half-applying to the current one.
   */
  const handleEditProperties = useCallback(
    (agentId: string, patch: Record<string, number | null>) => {
      const index = arenaAgents.findIndex((agent) => agent.id === agentId);
      if (index < 0) {
        return;
      }
      setRosterSources((previous) =>
        previous.map((source, position) => {
          if (position !== index) {
            return source;
          }
          const properties = { ...(source.properties ?? {}) };
          for (const [key, value] of Object.entries(patch)) {
            // null clears the property — which is how you hand `current` back
            // to Ohm's law after having pinned it to a number.
            if (value === null) {
              delete properties[key];
            } else {
              properties[key] = value;
            }
          }
          return { ...source, properties };
        }),
      );
      setEditingAgentId(null);
    },
    [arenaAgents],
  );

  const handleRemoveAgent = useCallback(
    (id: string) => {
      const index = arenaAgents.findIndex((agent) => agent.id === id);
      if (index < 0) {
        return;
      }
      setRosterSources((previous) =>
        previous.length <= 1
          ? previous // a bench with nothing on it is not a bench
          : previous.filter((_, position) => position !== index),
      );
      setSelectedAgentId(null);
    },
    [arenaAgents],
  );

  /** Slow or Fast on the Ramp strip. One setting for every mode; Slow to begin with. */
  const [rampRate, setRampRate] = useState<RampRate>("slow");

  const {
    agents,
    log,
    status,
    winnerId,
    stressFactor,
    progress,
    highlight,
    mostStressedId,
    scenario,
    summary,
    startTest,
    startFreeRun,
    freeRun,
    resetTest,
    selectScenario,
    setLoad,
    paused,
    setPaused,
    rampAt,
    setRampAt,
    failOrder,
  } = useArenaBattle({ initialAgents: arenaAgents, pace: RAMP_RATE_SCALE[rampRate] });

  // ── Random six: the quick loop ────────────────────────────────────────
  // One tap: a full field (ARENA_ROSTER_MAX parts, every one a different type)
  // under new conditions, straight into Battle. When the field is down,
  // "Next 6" on the result does it again.
  //
  // It does NOT start the run. Throwing the switch is the user's, every time
  // (Mitchell's call, 9 Dec 2026): the field is dealt, the camera introduces
  // each part in place (see ArenaScene's introKey), and the run starts when
  // the switch is thrown — during the introduction or after it.
  const [introKey, setIntroKey] = useState(0);
  const dealRandomField = useCallback(() => {
    if (arenaMode === "parts") {
      dealMatchupRef.current();
      return;
    }
    const field = randomField(randomDeck, ARENA_ROSTER_MAX);
    if (field.length === 0) return;
    setArenaMode("battle");
    setRosterSources(field.map((action, index) => arenaSourceFromLibrary(action, index)));
    pendingPickIndexRef.current = null;
    setSelectedAgentId(null);
    const next = randomScenario(ARENA_SCENARIOS, scenario.id);
    if (next) selectScenario(next.id);
    setIntroKey((key) => key + 1);
  }, [arenaMode, randomDeck, scenario.id, selectScenario]);

  /**
   * Part vs part's Random: two or three parts of ONE kind from different
   * makers or specs, under new conditions. The same one-tap loop as Battle's,
   * and the run still starts only when the switch is thrown.
   */
  const dealMatchupRef = useRef<() => void>(() => {});
  dealMatchupRef.current = () => {
    const currentType = rosterSources[0]?.type ?? null;
    const matchup = randomMatchup(randomDeck, 2 + Math.floor(Math.random() * 2), Math.random, currentType);
    if (matchup.length < 2) return;
    setArenaMode("parts");
    setRosterSources(matchup.map((action, index) => arenaSourceFromLibrary(action, index)));
    pendingPickIndexRef.current = null;
    setSelectedAgentId(null);
    const next = randomScenario(ARENA_SCENARIOS, scenario.id);
    if (next) selectScenario(next.id);
    setIntroKey((key) => key + 1);
  };
  /** Into Part vs part: keep a same-kind field, otherwise deal one. */
  const enterPartVsPart = useCallback(() => {
    setArenaMode("parts");
    if (!isMatchup(rosterSources.map((source) => source.type))) {
      dealMatchupRef.current();
    }
  }, [rosterSources]);

  // ── The supply, now that the dashboard is DOM ─────────────────────────
  // These two used to live inside ArenaScene's closure, because the faders
  // were 3D objects it owned. The controls are React now, so the values are
  // too — and the maths that turns them into a load lives in one shared module
  // (supplyLoad) rather than being reimplemented on each side, which would
  // drift and leave the bench disagreeing with itself about what it is doing.
  const [seriesOhms, setSeriesOhms] = useState(0);

  // The series fader changes how much of the supply reaches the parts. The
  // supply's own setting is remembered so easing the resistance back out
  // returns to the load you came from.
  const supplyRef = useRef(1);
  const changeSeries = useCallback(
    (ohms: number) => {
      const divider = supplyDivider(agents, seriesOhms);
      if (stressFactor > 1.001 && divider > 0) supplyRef.current = stressFactor / divider;
      else if (seriesOhms === 0) supplyRef.current = 1;
      setSeriesOhms(ohms);
      setLoad(loadFromSupply(agents, supplyRef.current, ohms));
    },
    [agents, seriesOhms, stressFactor, setLoad],
  );

  // How much of the canvas the console covers, measured live, so the circuit
  // composes into the space actually left for it.
  const [dashHeight, setDashHeight] = useState(0);
  /** The strip's bottom edge — the top of the scene's free space. */
  const [topInset, setTopInset] = useState(0);

  // Mark the shell while the arena is up, so app-level furniture can stand down.
  // The tips ticker is the reason: in workspace it is z-index 1310 pinned 56px
  // off the bottom, which lands it exactly on the dashboard's readouts — it was
  // covering I and R outright, so half the instrument panel could not be read
  // while a part was cooking. The arena carries its own instrumentation and its
  // own quick bar; a builder tip strip over the console is not part of it.
  useEffect(() => {
    const shell = document.querySelector(".app-shell");
    shell?.classList.add("is-arena");
    return () => shell?.classList.remove("is-arena");
  }, []);

  // File the run once, on the transition INTO "complete". Watching the value
  // rather than the transition would re-file the same result on every
  // subsequent render of a finished bench.
  useEffect(() => {
    if (status === lastRecordedStatus.current) {
      return;
    }
    const previous = lastRecordedStatus.current;
    lastRecordedStatus.current = status;
    if (status !== "complete" || previous === "complete") {
      return;
    }
    fileRun(agents, scenario.name, "battle", winnerId);
  }, [status, agents, scenario.name, winnerId, fileRun]);

  const handleClearBoard = useCallback(() => {
    setBoard([]);
    runCountRef.current = 0;
    // Written directly as well as through the effect: clearing an already-empty
    // board would not change state, so the effect would not run and the old
    // entries would come back on the next launch.
    saveArenaBoard({ entries: [], runs: 0 });
  }, []);

  /**
   * Clearing the history is NOT clearing the board.
   *
   * They answer different questions and the user clears them for different
   * reasons — "start this comparison fresh" is common, "forget every run I have
   * done" is deliberate. So this does not touch `runCountRef`: the run numbers
   * on the board keep meaning what they meant, and the next run continues the
   * sequence rather than re-numbering from 1 over rows that still say run 12.
   */
  const handleClearRuns = useCallback(() => {
    setRuns([]);
    saveArenaRunHistory([]);
  }, []);

  /** Shared by both modes, so one board holds every run on this bench. */
  const handleRunComplete = useCallback(
    (finished: ArenaBattleAgent[], scenarioName: string) => {
      // A solo bench run declares no winner — there is usually one part on it —
      // so the record derives one from the same ordering the board ranks by.
      fileRun(finished, scenarioName, "bench", null);
    },
    [fileRun],
  );

  const handleExitComplete = useCallback(() => {
    if (typeof onNavigateBack === "function") {
      onNavigateBack();
      return;
    }

    setWorkspaceMode("build");
  }, [onNavigateBack, setWorkspaceMode]);

  const handleReturnToWorkspace = useCallback(() => {
    if (isWorkspace) {
      setIsExiting(true);
      return;
    }
    setTransitionPhase((phase) => (phase === "exiting" ? phase : "exiting"));
  }, [isWorkspace]);

  const winner = useMemo(
    () => agents.find((agent) => agent.id === winnerId) ?? null,
    [agents, winnerId],
  );
  const winnerName = winner?.name ?? null;
  const survivorCount = useMemo(
    () => agents.filter((agent) => agent.phase !== "failed").length,
    [agents],
  );

  /**
   * The selected part's margin against its DERATED rating.
   *
   * Reads the LIVE agent so the numbers move with the run, and the load factor
   * the physics is using: at 2.4× the rail a part dissipates 5.8× its rated
   * wattage, which is the figure that decides whether it survives.
   */
  const thermalAgent = useMemo(
    () => agents.find((agent) => agent.id === selectedAgentId) ?? null,
    [agents, selectedAgentId],
  );
  const thermal = useMemo(
    () => thermalReportFor(thermalAgent, scenario, stressFactor),
    [thermalAgent, scenario, stressFactor],
  );

  const sessionLabel = sessionPayload?.sessionName ?? "CircuiTry3D Arena";

  /**
   * The parts' own metric nameplates — OFF to begin with.
   *
   * They used to start OFF, and the reason was sound at the time: the plate was
   * a padded slab of tinted glass hanging over the one part the run was about,
   * so the default put a window between you and your experiment. That slab is
   * gone — a plate is now four lines of bare text with a halo, the same
   * treatment as every other floating readout on this stage — and the pass that
   * lays them out now guarantees two of them never share a pixel (see the
   * stacking step in ArenaScene). With both of those true, off-by-default was
   * hiding the instrument's own numbers for no remaining reason: a readout you
   * have to go looking for is a readout that is not telling you anything, and
   * the question "why have readouts I cannot read" is answered by making them
   * readable and leaving them on.
   *
   * That is no longer the default. A plate names its part and prints its load
   * over the top of it, and on the surface where the parts are the experiment
   * that name is the one thing on screen you did not ask for — "RESISTOR" over
   * a resistor teaches nothing and covers it. The numbers it carried are all on
   * the console, so the default is OFF and this legend turns them back on.
   *
   * Held in the VIEW rather than in either bench, because the bench and the
   * battle are one instrument with a different experiment in it, and walking
   * between them should not silently change what the display is doing.
   */
  const [showReadouts, setShowReadouts] = useState(false);
  const toggleReadouts = useCallback(
    () => setShowReadouts((on) => !on),
    [],
  );

  if (isWorkspace) {
    if (arenaMode === "bench") {
      return (
        <>
          <ArenaBenchView
            roster={arenaAgents}
            onSwitchToBattle={() => setArenaMode("battle")}
            rate={rampRate}
            onRate={setRampRate}
            onSwitchToParts={enterPartVsPart}
            // One selection and one roster across both arena modes, so walking
            // from the bench into a battle keeps the part you were looking at.
            selectedAgentId={selectedAgentId}
            onSelectAgent={setSelectedAgentId}
            onAddComponent={handleAddComponent}
            // Random on the bench is the same one-tap loop as in Battle: six
            // random parts, into Battle, ready for the switch. A single part is
            // still picked by hand in Parts.
            onRandomPart={dealRandomField}
            onRemoveAgent={handleRemoveAgent}
            onEditAgent={setEditingAgentId}
            rosterFull={rosterSources.length >= ARENA_ROSTER_MAX}
            nameplates={showReadouts}
            readouts={showReadouts}
            onToggleReadouts={toggleReadouts}
            board={<ArenaLeaderboard
              entries={board}
              runs={runs}
              familyLog={familyLog}
              onClear={handleClearBoard}
              onClearRuns={handleClearRuns}
              onClearFamilyLog={handleClearFamilyLog}
              onImportFamilyText={handleImportFamilyText}
            />}
            onRunComplete={handleRunComplete}
          />
          {/* The editor is owned by the arena, not by either mode, so the same
              part opens the same editor whichever bench you are standing on. */}
          {editingAgent ? (
            <ArenaPartEditor
              agent={editingAgent}
              onApply={handleEditProperties}
              onClose={() => setEditingAgentId(null)}
              disabled={status === "battling"}
            />
          ) : null}
        </>
      );
    }
    return (
      <div
        className={`arena-view arena-view--workspace${isExiting ? " arena-view--exiting" : ""}`}
        // The console's measured height, published so the params panel can
        // retract on top of it instead of behind it.
        style={{ "--arena-dash-height": `${dashHeight}px` } as React.CSSProperties}
      >
        <ArenaScene
          agents={agents}
          activeAgentId={mostStressedId}
          highlight={highlight}
          transitionPhase={isExiting ? "exiting" : "active"}
          status={status}
          stressFactor={stressFactor}
          stressMax={scenario.stressMax}
          progress={progress}
          onStartTest={startTest}
          onStopTest={resetTest}
          onLoadChange={setLoad}
          winnerName={winnerName}
          winnerId={winnerId}
          survivorCount={survivorCount}
          workspaceMode
          nameplates={showReadouts}
          // There is no params panel any more, so the scene is never holding
          // its locked preview pose: the camera belongs to the user and to the
          // run (push-in, failure cut, victor shot) from the moment you arrive.
          panelOpen={false}
          selectedAgentId={selectedAgentId}
          onSelectAgent={setSelectedAgentId}
          onLongPressAgent={setEditingAgentId}
          bottomInsetPx={dashHeight}
          topInsetPx={topInset}
          explode={0}
          introKey={introKey}
          onExitTransitionComplete={handleExitComplete}
        />
        {editingAgent ? (
          <ArenaPartEditor
            agent={editingAgent}
            onApply={handleEditProperties}
            onClose={() => setEditingAgentId(null)}
            disabled={status === "battling"}
          />
        ) : null}
        {status === "complete" && winner ? (
          <div className="arena-result arena-result--workspace" role="status">
            <span className="arena-result__trophy" aria-hidden>
              <FamilyIcon name="trophy" />
            </span>
            {/* The verdict was the one thing a run never actually said. It
                reported "most robust" in the same weight as everything else,
                so the result of the test read like another readout. Naming the
                outcome — WINNER, or LAST TO FAIL when the bench killed them
                all — is the difference between a number and a result. */}
            {/* Always "Winner". The ramp is a DESTRUCTIVE test — it climbs into
                overdrive until the field is down — so "all failed" is the normal
                outcome, not a washout, and the part that outlasted the rest won.
                Labelling that "Last to fail" made every single run read as a
                consolation prize. The qualifier belongs in the stat line below,
                where it says what was actually achieved. */}
            <span className="arena-result__title">Winner</span>
            <span className="arena-result__name">{winner.name}</span>
            {/* Every number carries its reference. The old banner showed a bare
                "Toughness 87/100" — a score against nothing, on a slab covering
                the middle of the arena. Load multiples are what the ramp
                actually does, so that is what gets reported. */}
            <span className="arena-result__stat">
              {survivorCount > 0
                ? `survived the full ramp — ${stressFactor.toFixed(1)}× rated load`
                : `outlasted the field — held to ${(winner.failedAtLoad ?? 0).toFixed(
                    1,
                  )}× rated load`}
            </span>
            <span className="arena-result__actions">
              <button type="button" className="arena-result__btn" onClick={startTest}>
                ↻ Re-run
              </button>
              <button
                type="button"
                className="arena-result__btn arena-result__btn--ghost"
                onClick={resetTest}
              >
                Reset
              </button>
            </span>
          </div>
        ) : null}
        {/* What the next run IS — written on the arena, at the top, over sky
            nothing was using. Not in the panel below (it collapses the moment a
            run starts, so changing the part meant re-opening it over the bench)
            and no longer inside the console either, where three words were
            costing a whole band of the screen. */}
        <ArenaQuickBar
          agents={agents}
          selectedAgentId={selectedAgentId}
          onSelectAgent={setSelectedAgentId}
          onAddComponent={handleAddComponent}
          onRandom={dealRandomField}
          onRemoveAgent={handleRemoveAgent}
          onEditAgent={setEditingAgentId}
          rosterFull={rosterSources.length >= ARENA_ROSTER_MAX}
          // Part vs part reads the question it answers, as AutoMotive3D's
          // parts mode does: "Which goes first: …".
          fieldLabel={
            arenaMode === "parts"
              ? whichGoesFirst(agents.map((agent) => agent.name))
              : undefined
          }
          scenario={scenario}
          onSelectScenario={selectScenario}
          onInsetChange={setTopInset}
          status={status}
          readouts={showReadouts}
          onToggleReadouts={toggleReadouts}
          // Read before a run, where the part is chosen — see ArenaBenchView.
          partsFooter={
            <ArenaFuseForecast
              agents={agents}
              scenario={scenario}
              status={status}
              selectedAgentId={selectedAgentId}
              onSelectAgent={setSelectedAgentId}
            />
          }
          board={
            <>
              <ArenaLeaderboard
              entries={board}
              runs={runs}
              familyLog={familyLog}
              onClear={handleClearBoard}
              onClearRuns={handleClearRuns}
              onClearFamilyLog={handleClearFamilyLog}
              onImportFamilyText={handleImportFamilyText}
            />
              <ArenaTestLog log={log} winnerName={winnerName} heading="Test Log" />
            </>
          }
          extra={
            /* What KIND of run the switch starts. Which bench you are standing
               at is on the console's bench row now, next to Reset. */
            <button
              type="button"
              className={`arena-quickbar__btn${freeRun ? " is-open" : ""}`}
              onClick={freeRun ? resetTest : startFreeRun}
              aria-pressed={freeRun}
            >
              <span className="arena-quickbar__label">Run</span>
              <span className="arena-quickbar__value">{freeRun ? "Free run" : "Ramp"}</span>
            </button>
          }
        />

        {/* No explode bar in the Battle arena (Mitchell's call): a battle is six
            parts running at once, and the bar only ever opened the one selected
            part. ArenaExplodeRail is kept for any bench that wants it back. */}

        {/* The console. Fixed at the bottom, and now only what you operate a
            LIVE run with: the circuit totals, the two faders, the switch. */}
        <ArenaDashboard
          status={status}
          seriesOhms={seriesOhms}
          onSeriesOhmsChange={changeSeries}
          onHeightChange={setDashHeight}
          roster={arenaAgents}
          agents={agents}
          scenario={scenario}
          rampAtMs={rampAt}
          onRampAt={setRampAt}
          readout={`${stressFactor.toFixed(2)}× · ${formatSI(
            nominalRailOf(arenaAgents.map((agent) => agent.metrics)) * stressFactor,
            "V",
            { space: true },
          )}`}
          firstFailedId={failOrder[0] ?? null}
          rate={rampRate}
          onRate={setRampRate}
          paused={paused || freeRun}
          onRun={startTest}
          onPause={() => setPaused(true)}
          onResume={() => setPaused(false)}
          mode={arenaMode === "parts" ? "parts" : "battle"}
          onSwitchMode={(next) => {
            if (next === "bench") setArenaMode("bench");
            else if (next === "battle") setArenaMode("battle");
            else enterPartVsPart();
          }}
          onReset={resetTest}
          thermal={thermal}
        />
        {/* The quick loop's second tap. When the field is down, one plain text
            button over the console deals six new parts, ready for the switch. Plain
            text, not a card: the result card above is hidden by the arena's
            no-panel rule, so the loop cannot live on it. */}
        {status === "complete" ? (
          <button
            type="button"
            className="arena-next6"
            style={{ insetBlockEnd: `${dashHeight + 52}px` }}
            onClick={dealRandomField}
            aria-label={
              arenaMode === "parts"
                ? "Next matchup: new parts of one kind and new conditions. Press Run to start."
                : "Next 6: six new random parts and new conditions. Press Run to start."
            }
          >
            {arenaMode === "parts" ? <><FamilyIcon name="dice" /> Next matchup</> : <><FamilyIcon name="dice" /> Next 6</>}
          </button>
        ) : null}
        {/* The params panel that sat here is gone — see ArenaBenchView for why,
            and where each thing it carried went. */}
      </div>
    );
  }

  const containerClassName = `arena-view arena-view--${variant} arena-view--${transitionPhase}`;
  const showOpenBuilderButton = typeof onOpenBuilder === "function";

  return (
    <section className={containerClassName}>
      <ArenaScene
        agents={agents}
        activeAgentId={mostStressedId}
        highlight={highlight}
        transitionPhase={transitionPhase}
        status={status}
        stressFactor={stressFactor}
        stressMax={scenario.stressMax}
        onStartTest={startTest}
        onStopTest={resetTest}
        onLoadChange={setLoad}
        onExitTransitionComplete={handleExitComplete}
      />
      <ArenaOverlay
        agents={agents}
        log={log}
        mostStressedId={mostStressedId}
        status={status}
        stressFactor={stressFactor}
        progress={progress}
        sessionLabel={sessionLabel}
        transitionPhase={transitionPhase}
        winnerName={winnerName}
        survivorCount={survivorCount}
        scenario={scenario}
        summary={summary}
        onSelectScenario={selectScenario}
        onStartTest={startTest}
        onResetTest={resetTest}
        onReturnToWorkspace={handleReturnToWorkspace}
        onOpenBuilder={showOpenBuilderButton ? onOpenBuilder : undefined}
      />
    </section>
  );
}
