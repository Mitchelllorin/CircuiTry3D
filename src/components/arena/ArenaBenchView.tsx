import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArenaScene } from "./ArenaScene";
import { ArenaTestLog } from "./ArenaInstrumentation";
import { ArenaFuseForecast } from "./ArenaFuseForecast";
import { ArenaDashboard } from "./ArenaDashboard";
import { ArenaQuickBar } from "./ArenaQuickBar";
import { pickOther, randomScenario } from "./arenaRandom";
import { ARENA_SCENARIOS } from "./scenarios";
import { thermalReportFor } from "./thermalModel";
import type { ComponentAction } from "../builder/types";
import type { BenchStressor } from "./useBenchSession";
import {
  formatAxisValue,
  stressorValueAt,
  useBenchSession,
} from "./useBenchSession";
import { loadFromSupply, supplyDivider } from "./supplyLoad";
import type { RampRate } from "./ramp-strip/RampStrip";
import { RAMP_RATE_SCALE } from "./rampTrack";
import type { ArenaBattleAgent } from "./types";

type ArenaBenchViewProps = {
  /** Components available to bench-test (the same roster battle mode uses). */
  roster: ArenaBattleAgent[];
  /** Slow or Fast, shared by every mode. */
  rate: RampRate;
  onRate: (rate: RampRate) => void;
  /** Switch to head-to-head battle mode. */
  onSwitchToBattle: () => void;
  /** Into Part vs part: same-kind parts from different makers. */
  onSwitchToParts?: () => void;
  /**
   * Selection is OWNED BY THE ARENA, not by this view.
   *
   * The bench used to keep its own `selectedId`, which made it a third
   * selection model on top of the workspace's and the battle arena's — and
   * because it was local, walking from the bench to battle mode lost track of
   * the part you were looking at. Here "selected" and "the part under test"
   * are the same thing, which is exactly what selection should mean on a bench
   * that tests one part at a time.
   */
  selectedAgentId: string | null;
  onSelectAgent: (id: string | null) => void;
  /** Add a library part to the bench, or swap it for the selected one. */
  onAddComponent: (action: ComponentAction) => void;
  /** Random: swap the benched part for one of a different type. */
  onRandomPart?: () => void;
  onRemoveAgent: (id: string) => void;
  onEditAgent: (id: string) => void;
  rosterFull: boolean;
  /** Whether the part's own metric nameplate is drawn — see ArenaQuickBar. */
  nameplates: boolean;
  readouts: boolean;
  onToggleReadouts: () => void;
  /** The shared board element, shown in the quick bar's Results sheet. */
  board: ReactNode;
  /**
   * Files this bench's finished runs into that same board.
   *
   * The bench must report too, not just battle mode: comparing ONE part across
   * ratings is the primary thing a solo bench is for, so a board that only
   * heard about battles would miss the comparison it exists to show.
   */
  onRunComplete: (agents: ArenaBattleAgent[], scenarioName: string) => void;
};

/**
 * The solo bench: one part, ramped until it breaks.
 *
 * There is no params panel any more. It covered y208–757 of a 915px phone —
 * the 3D bench was a strip along the top — and nearly everything in it was a
 * second copy of something already on the arena: the part picker and the
 * conditions are on the quick bar, the Test button is the console's switch,
 * Battle mode and Reset are on the console's bench row. The three things only
 * the panel carried moved to where they are used: the F.U.S.E. forecast into
 * the Parts sheet (it is how you choose a part), the envelope and the test log
 * into Results (they are what a run found).
 */
export default function ArenaBenchView({
  roster,
  rate,
  onRate,
  onSwitchToBattle,
  onSwitchToParts,
  selectedAgentId,
  onSelectAgent,
  onAddComponent,
  onRandomPart,
  onRemoveAgent,
  onEditAgent,
  rosterFull,
  board,
  onRunComplete,
  nameplates,
  readouts,
  onToggleReadouts,
}: ArenaBenchViewProps) {
  // Nothing selected still has to bench SOMETHING, so it falls back to the
  // first part rather than showing an empty bench.
  const component = useMemo(
    () => roster.find((a) => a.id === selectedAgentId) ?? roster[0] ?? null,
    [roster, selectedAgentId],
  );

  //
  // Which axis this run ramps along. Every axis the session declares is wired
  // now — current, voltage, ambient temperature and soak time — because the
  // chips used to advertise the last three and do nothing, and a control that
  // is offered but inert is worse than one that is not there.
  const [stressor, setStressor] = useState<BenchStressor>("current");
  /** The strip's bottom edge — the top of the scene's free space. */
  const [topInset, setTopInset] = useState(0);

  const {
    agent,
    agents,
    status,
    stressFactor,
    elapsedMs,
    progress,
    scenario,
    envelope,
    log,
    startTest,
    resetTest,
    selectScenario,
    setLoad,
    paused,
    setPaused,
    setRampAt,
  } = useBenchSession({ component, stressor, pace: RAMP_RATE_SCALE[rate] });

  // Random on the bench: a new part (from the arena), new conditions and a new
  // axis to ramp along, all in one tap. Each one is different from the last.
  const dealRandom = useCallback(() => {
    onRandomPart?.();
    const next = randomScenario(ARENA_SCENARIOS, scenario.id);
    if (next) selectScenario(next.id);
    const axis = pickOther<BenchStressor>(["current", "voltage", "temperature", "time"], stressor);
    if (axis) setStressor(axis);
  }, [onRandomPart, scenario.id, selectScenario, stressor]);

  // The supply, mirroring battle mode: the controls are DOM, so their values
  // are React state and the load maths comes from the one shared module.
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
  /** The one part on the bench, as it was put there. */
  const bench = useMemo(() => (component ? [component] : []), [component]);

  // How much of the canvas the console covers, measured live, so the circuit
  // composes into the space actually left for it.
  const [dashHeight, setDashHeight] = useState(0);

  const running = status === "battling";
  const complete = status === "complete";

  /** A number on this run's axis, with its unit. */
  const axis = useCallback(
    (value: number | null) =>
      value == null || !Number.isFinite(value)
        ? "—"
        : formatAxisValue(value, stressor),
    [stressor],
  );

  // A temperature or soak run holds the load at rated while its own ramp
  // climbs, so the wattage the console reports must come from the factor the
  // physics is actually driving at — not from the clock.
  const powerFactor =
    stressor === "current" || stressor === "voltage" ? stressFactor : 1;
  const thermal = useMemo(
    () => thermalReportFor(agent, scenario, powerFactor),
    [agent, scenario, powerFactor],
  );

  // File this run once, on the transition INTO "complete" — same guard as
  // battle mode, and for the same reason: watching the value rather than the
  // transition re-files the identical result on every later render.
  const lastStatusRef = useRef<string>(status);
  useEffect(() => {
    const previous = lastStatusRef.current;
    lastStatusRef.current = status;
    if (status === "complete" && previous !== "complete") {
      onRunComplete(agents, scenario.name);
    }
  }, [status, agents, scenario.name, onRunComplete]);

  // ── Safe-operating-area bar: zones the user discovered by ramping the part ──
  const soa = useMemo(() => {
    if (!envelope || envelope.rampMax <= 0) return null;
    const span = envelope.rampMax;
    const pct = (v: number | null) =>
      v == null ? null : Math.max(0, Math.min(100, (v / span) * 100));
    return {
      safe: pct(envelope.safeMax ?? envelope.degradeAt),
      fail: pct(envelope.failAt),
      now: pct(
        agent
          ? stressorValueAt(agent, stressFactor, stressor, scenario, elapsedMs)
          : null,
      ),
    };
  }, [envelope, agent, stressFactor, stressor, scenario, elapsedMs]);

  // ── The envelope the user discovered ──
  const envelopeReadout =
    envelope && (complete || running) ? (
      <div className="arena-bench-envelope" aria-label="Operating envelope">
        <div className="arena-bench-envelope__row">
          <span className="arena-bench-envelope__k arena-bench-envelope__k--safe">
            Safe to
          </span>
          <strong>{axis(envelope.safeMax)}</strong>
        </div>
        <div className="arena-bench-envelope__row">
          <span className="arena-bench-envelope__k arena-bench-envelope__k--degrade">
            Leaves safe zone
          </span>
          <strong>{axis(envelope.degradeAt)}</strong>
        </div>
        <div className="arena-bench-envelope__row">
          <span className="arena-bench-envelope__k arena-bench-envelope__k--fail">
            {envelope.survived ? "Survived ramp" : "Fails"}
          </span>
          <strong>
            {envelope.survived
              ? `≥ ${axis(envelope.rampMax)}`
              : `${axis(envelope.failAt)}${
                  envelope.failureName ? ` · ${envelope.failureName}` : ""
                }`}
          </strong>
        </div>

        {/* Safe-operating-area bar (current axis 0 → ramp max) */}
        {soa ? (
          <div
            className="arena-bench-soa"
            aria-label="Safe operating area along the current axis"
          >
            <div
              className="arena-bench-soa__safe"
              style={{ width: `${soa.safe ?? 0}%` }}
            />
            {soa.fail != null ? (
              <div
                className="arena-bench-soa__fail-marker"
                style={{ left: `${soa.fail}%` }}
              />
            ) : null}
            {soa.now != null && running ? (
              <div
                className="arena-bench-soa__now"
                style={{ left: `${soa.now}%` }}
              />
            ) : null}
            <span className="arena-bench-soa__axis">
              0 — {axis(envelope.rampMax)}
            </span>
          </div>
        ) : null}
      </div>
    ) : null;

  return (
    <div
      className="arena-view arena-view--workspace arena-view--bench"
      style={{ "--arena-dash-height": `${dashHeight}px` } as React.CSSProperties}
    >
      <ArenaScene
        agents={agents}
        activeAgentId={agent?.id ?? null}
        highlight={null}
        transitionPhase="active"
        status={status}
        stressFactor={stressFactor}
        stressMax={scenario.stressMax}
        progress={progress}
        onStartTest={startTest}
        onStopTest={resetTest}
        onLoadChange={setLoad}
        winnerName={null}
        // A solo bench has one part, so surviving IS winning — it gets the
        // victor's ring for the same reason a battle winner does. A part that
        // died gets nothing, which is the whole distinction.
        winnerId={agent && agent.phase !== "failed" ? agent.id : null}
        survivorCount={agent && agent.phase !== "failed" ? 1 : 0}
        // Off unless the quick bar says otherwise — on a bench with ONE part,
        // the plate sits directly over it, which is the middle of the screen.
        nameplates={nameplates}
        workspaceMode
        // No panel, so never "open": the scene only hands the camera to the
        // user (push-in, cut to a failure, orbit) once this is false.
        panelOpen={false}
        // The solo bench already had a selected part — it just had no way to
        // pick one by touching it. Handing the scene the arena's selection
        // means tapping the part on the board, tapping its chip, and tapping
        // its forecast row are all the same act, here and in battle mode.
        selectedAgentId={component?.id ?? null}
        onSelectAgent={onSelectAgent}
        onLongPressAgent={onEditAgent}
        solo
        bottomInsetPx={dashHeight}
        topInsetPx={topInset}
        onExitTransitionComplete={() => undefined}
      />

      {/* Parts / Conditions / Results, on the arena. Same surface as battle
          mode, because the bench and the battle are one instrument with a
          different experiment in it. */}
      <ArenaQuickBar
        agents={roster}
        selectedAgentId={component?.id ?? null}
        onSelectAgent={onSelectAgent}
        onAddComponent={onAddComponent}
        onRandom={dealRandom}
        onRemoveAgent={onRemoveAgent}
        onEditAgent={onEditAgent}
        rosterFull={rosterFull}
        scenario={scenario}
        onSelectScenario={selectScenario}
        stressor={stressor}
        onSelectStressor={setStressor}
        onInsetChange={setTopInset}
        status={status}
        readouts={readouts}
        onToggleReadouts={onToggleReadouts}
        // Same reading as battle mode, against this bench's own scenario —
        // which on a bench is also how you choose WHICH part is worth testing
        // before you spend a run on it.
        partsFooter={
          <ArenaFuseForecast
            agents={roster}
            scenario={scenario}
            status={status}
            selectedAgentId={component?.id ?? null}
            onSelectAgent={onSelectAgent}
          />
        }
        board={
          <>
            {envelopeReadout}
            {board}
            <ArenaTestLog log={log} winnerName={null} heading="Test Log" />
          </>
        }
      />

      {/* The console: fixed at the bottom — the live-run controls, and which
          bench you are at. */}
      <ArenaDashboard
        status={status}
        seriesOhms={seriesOhms}
        onSeriesOhmsChange={changeSeries}
        onHeightChange={setDashHeight}
        roster={bench}
        agents={agents}
        scenario={scenario}
        stressor={stressor}
        rampAtMs={elapsedMs}
        onRampAt={setRampAt}
        readout={
          agent
            ? stressor === "current" || stressor === "voltage"
              ? `${stressFactor.toFixed(2)}× · ${axis(stressorValueAt(agent, stressFactor, stressor, scenario, elapsedMs))}`
              : axis(stressorValueAt(agent, stressFactor, stressor, scenario, elapsedMs))
            : "—"
        }
        rate={rate}
        onRate={onRate}
        paused={paused}
        onRun={startTest}
        onPause={() => setPaused(true)}
        onResume={() => setPaused(false)}
        mode="bench"
        onSwitchMode={(next) => {
          if (next === "battle") onSwitchToBattle();
          else if (next === "parts") onSwitchToParts?.();
        }}
        onReset={resetTest}
        thermal={thermal}
      />
    </div>
  );
}
