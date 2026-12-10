import { useEffect, useRef, useState, type ReactNode } from "react";
import { RAMP_SPEEDS, rampSpeedLabel, stepRampSpeed, type RampSpeed } from "./rampSpeed";
import { ArenaScenarioSelect } from "./ArenaInstrumentation";
import { ArenaRosterPicker } from "./ArenaRosterPicker";
import type { ArenaScenario } from "./scenarios";
import type { BenchStressor } from "./useBenchSession";
import type { ComponentAction } from "../builder/types";
import type { ArenaBattleAgent, ArenaBattleStatus } from "./types";

type ArenaQuickBarProps = {
  agents: ArenaBattleAgent[];
  selectedAgentId: string | null;
  onSelectAgent: (id: string | null) => void;
  onAddComponent: (action: ComponentAction) => void;
  /**
   * Random, beside Parts: sets up a whole run in one tap — the part (or the
   * whole field in Battle) and the conditions. Every arena in the family has
   * it in the same place.
   */
  onRandom?: () => void;
  onRemoveAgent: (id: string) => void;
  onEditAgent: (id: string) => void;
  rosterFull: boolean;
  scenario: ArenaScenario;
  onSelectScenario: (id: string) => void;
  /**
   * Which axis the solo bench ramps along, and how to change it.
   *
   * Omitted by battle mode, which has no such choice: a field of parts ramps
   * on load together, and that is the whole format.
   */
  stressor?: BenchStressor;
  onSelectStressor?: (stressor: BenchStressor) => void;
  /**
   * Where the strip's bottom edge lands, in viewport pixels.
   *
   * The scene composes the circuit into the space BETWEEN the chrome at the top
   * and the console at the bottom, and this is the top of that space. Measured
   * here because this component is the thing that knows where it sits — it
   * already positions itself from the nav.
   */
  onInsetChange?: (px: number) => void;
  status: ArenaBattleStatus;
  /** Rendered inside the third sheet — see the Results button. */
  board: ReactNode;
  /**
   * Shown under the picker in the Parts sheet — the F.U.S.E. forecast. It is
   * how you decide WHICH part is worth a run, so it belongs where you choose
   * the part, not in a panel you have to open over the bench to read.
   */
  partsFooter?: ReactNode;
  /**
   * One more control on the end of the strip — battle mode puts Ramp/Free run
   * here. It belongs with these and not on the console: like Parts and
   * Conditions it says what the next run IS, where the console's faders and
   * switch are what you do to a run once it is going.
   */
  extra?: ReactNode;
  /**
   * Whether the parts' own metric nameplates are drawn on the bench.
   *
   * A TOGGLE rather than a fixture, and it starts off. The plates are useful
   * right up until they are in the way, and "in the way" depends entirely on
   * where the camera and the part happen to be — so it is the user's call, not
   * a hard-coded one. They live here rather than on the console because, like
   * Parts and Conditions, they change what the bench DISPLAYS, not what a run
   * does when it is going.
   */
  readouts: boolean;
  onToggleReadouts: () => void;
  /**
   * Bench clock speed, slower or faster. Works mid-run: it changes how fast
   * the bench clock runs, not the physics, so a part fails at the same load
   * and temperature at every speed.
   */
  rampSpeed?: RampSpeed;
  onRampSpeedChange?: (speed: RampSpeed) => void;
};

/**
 * What is on the bench, in what conditions, and where the results went —
 * written straight onto the arena as text, at the top of the view.
 *
 * It has moved twice and each move was for the same reason: this reads what
 * the next run WILL be, so it wants to be visible without costing anything.
 * It began in the params panel, which collapses the moment a run starts, so
 * swapping a part meant re-opening the panel over the bench, changing it, and
 * closing it again — every time. It then became a row of chips inside the
 * bottom console, which put it in reach but charged a whole band of the screen
 * for three words: pill borders, blurred backgrounds and padding, stacked
 * under the faders, in the one place where height is fought over.
 *
 * Now it is a HUD, in the sky above the circuit: no containers, no borders, no
 * backgrounds — dim label, bright value, a text-shadow to hold it against the
 * scene, the same treatment as the nameplates floating on the parts. It costs
 * space nothing was using. Tapping one still drops a short translucent sheet
 * beneath it, and those sheets mount the same `ArenaRosterPicker` and
 * `ArenaScenarioSelect` the panel uses — one component picker in the app.
 */
const AXIS_OPTIONS: { id: BenchStressor; label: string }[] = [
  { id: "current", label: "Current" },
  { id: "voltage", label: "Voltage" },
  { id: "temperature", label: "Temperature" },
  { id: "time", label: "Duration" },
];

/** What each axis actually does, in one sentence. */
const AXIS_TAGLINE: Record<BenchStressor, string> = {
  current: "Holds the rail at rated volts and drives the current up. Wattage climbs with the square of it.",
  voltage: "Raises the rail above nominal — same experiment from the other side of Ohm's law.",
  temperature: "Holds rated load and raises the ambient until the junction limit is crossed. This is the run that shows what derating costs.",
  time: "Holds rated load and soaks. Nothing is overdriven; the part simply gets to its own steady temperature and lives there.",
};

export function ArenaQuickBar({
  agents,
  selectedAgentId,
  onSelectAgent,
  onAddComponent,
  onRandom,
  onRemoveAgent,
  onEditAgent,
  rosterFull,
  scenario,
  onSelectScenario,
  stressor,
  onSelectStressor,
  onInsetChange,
  status,
  board,
  partsFooter,
  extra,
  readouts,
  onToggleReadouts,
  rampSpeed,
  onRampSpeedChange,
}: ArenaQuickBarProps) {
  const [sheet, setSheet] = useState<"parts" | "scenario" | "board" | null>(null);

  /**
   * Sit directly under the nav, measured rather than guessed.
   *
   * This used to be positioned from the builder's ticker variables --
   * 72px + 32px + 10px -- and those numbers were derived from the nav's OLD
   * height. Halving the nav left the strip where it was, so a band of empty
   * screen opened up between the two: space paid for and used by nothing,
   * on the surface where space is fought over hardest.
   *
   * Measuring the nav means this can never drift again. Change the nav's
   * padding, its type size, let it wrap on a narrow phone -- the strip
   * follows, because it is reading the actual rendered bottom edge rather
   * than a constant that describes what the nav used to be.
   */
  const rootRef = useRef<HTMLDivElement | null>(null);
  // Held in a ref so the placement effect keeps its empty dependency list: it
  // must run once and own the positioning, not re-run on every parent render.
  const onInsetChangeRef = useRef(onInsetChange);
  onInsetChangeRef.current = onInsetChange;
  useEffect(() => {
    const element = rootRef.current;
    if (!element) return;
    const nav = document.querySelector<HTMLElement>(".workspace-mode-bar");
    if (!nav) return; // no nav on this surface: the CSS fallback holds

    const place = () => {
      // 6px of air. Enough to read as two separate things, not enough to
      // read as a gap.
      element.style.insetBlockStart = `${nav.getBoundingClientRect().bottom + 6}px`;
      // And publish where the strip ENDS: that is the top of the free space the
      // circuit has to compose into. Measured after the move above, so a strip
      // that just wrapped to two rows reports its new edge rather than the old
      // one.
      onInsetChangeRef.current?.(Math.round(element.getBoundingClientRect().bottom));
    };
    place();

    const observer = new ResizeObserver(place);
    observer.observe(nav);
    window.addEventListener("resize", place);
    window.addEventListener("orientationchange", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("orientationchange", place);
    };
  }, []);
  /**
   * A sheet has to actually leave, and reaching for the model is one of the
   * ways out. Two gaps this closes:
   *
   * Escape used to fall straight through to the builder's own handler and
   * shut the WHOLE arena — press it to put the parts picker away and you were
   * back in build mode. It listens in the CAPTURE phase and stops propagation
   * there, which is what keeps that other window-level listener from also
   * firing: both are bound to window, so bubble-phase stopPropagation would
   * have been too late.
   *
   * And a tap on the bench did nothing — the sheet just sat over the thing
   * you were reaching for. Now anything outside the strip puts it away, with
   * the CONSOLE exempt: the board is deliberately readable during a run, and
   * throwing the switch to start the next one must not close what you opened
   * to compare against.
   */
  useEffect(() => {
    if (!sheet) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setSheet(null);
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target?.closest?.(".arena-quickbar, .arena-dash")) return;
      setSheet(null);
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [sheet]);

  const running = status === "battling";
  const selected = agents.find((agent) => agent.id === selectedAgentId) ?? null;

  // A running bench is not re-stocked mid-test, and a picker open over a run
  // hides the thing you started it to watch. The BOARD is exempt: reading last
  // run's results changes nothing, and comparing against them while the next
  // run plays out is the point of having them.
  const openSheet = running && sheet !== "board" ? null : sheet;

  return (
    <div className="arena-quickbar" ref={rootRef}>
      {/* The strip comes FIRST in the DOM now, and the sheet after it, because
          the whole thing hangs from the top of the arena and a sheet opens
          downward from what you tapped. */}
      <div className="arena-quickbar__bar">
        <button
          type="button"
          className={`arena-quickbar__btn${openSheet === "parts" ? " is-open" : ""}`}
          onClick={() => setSheet(sheet === "parts" ? null : "parts")}
          disabled={running}
          aria-expanded={openSheet === "parts"}
        >
          <span className="arena-quickbar__label">Parts</span>
          <span className="arena-quickbar__value">
            {selected ? selected.name : `${agents.length} on bench`}
          </span>
        </button>
        {onRandom ? (
          <button
            type="button"
            className="arena-quickbar__btn arena-quickbar__btn--random"
            onClick={() => {
              setSheet(null);
              onRandom();
            }}
            disabled={running}
            aria-label="Random: pick a new part and new conditions"
            title="Random — a new part and new conditions"
          >
            <span className="arena-quickbar__label">Random</span>
            <span className="arena-quickbar__value" aria-hidden="true">⚄</span>
          </button>
        ) : null}
        <button
          type="button"
          className={`arena-quickbar__btn${openSheet === "scenario" ? " is-open" : ""}`}
          onClick={() => setSheet(sheet === "scenario" ? null : "scenario")}
          disabled={running}
          aria-expanded={openSheet === "scenario"}
        >
          <span className="arena-quickbar__label">Conditions</span>
          <span className="arena-quickbar__value">
            {scenario.icon} {scenario.name}
          </span>
        </button>
        {/* Results stays enabled DURING a run, unlike the other two: reading
            what happened last time is not a change to the bench, and it is
            exactly what you want while the next run is going. */}
        <button
          type="button"
          className={`arena-quickbar__btn${openSheet === "board" ? " is-open" : ""}`}
          onClick={() => setSheet(sheet === "board" ? null : "board")}
          aria-expanded={openSheet === "board"}
        >
          <span className="arena-quickbar__label">Leaderboard</span>
          <span className="arena-quickbar__value">🏆 Champions</span>
        </button>
        {rampSpeed !== undefined && onRampSpeedChange ? (
          <div className="arena-quickbar__speed" role="group" aria-label="Ramp speed">
            <span className="arena-quickbar__label">Speed</span>
            <span className="arena-quickbar__speed-row">
              <button
                type="button"
                className="arena-quickbar__speed-btn"
                aria-label="Slower"
                disabled={rampSpeed === RAMP_SPEEDS[0]}
                onClick={() => onRampSpeedChange(stepRampSpeed(rampSpeed, -1))}
              >
                −
              </button>
              <span className="arena-quickbar__value arena-quickbar__speed-value" aria-live="polite">
                {rampSpeedLabel(rampSpeed)}
              </span>
              <button
                type="button"
                className="arena-quickbar__speed-btn"
                aria-label="Faster"
                disabled={rampSpeed === RAMP_SPEEDS[RAMP_SPEEDS.length - 1]}
                onClick={() => onRampSpeedChange(stepRampSpeed(rampSpeed, 1))}
              >
                +
              </button>
            </span>
          </div>
        ) : null}
        {/* The ON/OFF has to be visible in the label itself. "Hidden" named a
            state and "Readouts" named the thing, and between them the control
            read as a heading for a panel rather than as a switch — the plates
            were turned on and then could not be found to turn off again. It now
            says what pressing it does, and the ON state is carried by the pill
            as well as the word. */}
        <button
          type="button"
          className={`arena-quickbar__btn arena-quickbar__btn--switch${readouts ? " is-open" : ""}`}
          onClick={onToggleReadouts}
          aria-pressed={readouts}
          aria-label={`Metric readouts on the parts: ${readouts ? "on" : "off"}. Press to turn them ${readouts ? "off" : "on"}.`}
          title={`Part readouts are ${readouts ? "ON" : "OFF"} — press to turn them ${readouts ? "off" : "on"}`}
        >
          <span className="arena-quickbar__label">Readouts</span>
          <span className="arena-quickbar__value">
            {readouts ? "● On" : "○ Off"}
          </span>
        </button>
        {extra}
      </div>

      {openSheet === "parts" ? (
        <div className="arena-quickbar__sheet">
          <ArenaRosterPicker
            agents={agents}
            selectedAgentId={selectedAgentId}
            onSelectAgent={onSelectAgent}
            onAddComponent={onAddComponent}
            onRemoveAgent={onRemoveAgent}
            onEditAgent={onEditAgent}
            disabled={running}
            full={rosterFull}
          />
          {partsFooter}
        </div>
      ) : null}

      {openSheet === "scenario" ? (
        <div className="arena-quickbar__sheet">
          <ArenaScenarioSelect
            scenario={scenario}
            onSelect={(id) => {
              onSelectScenario(id);
              setSheet(null);
            }}
            disabled={running}
          />
          {/* Which axis the run ramps along, beside the conditions it runs in.
              They are the same kind of decision — what the next run IS — and
              the chips are the same control as the environment picker's, so
              there is nothing new to learn to use them. */}
          {stressor && onSelectStressor ? (
            <div className="arena-stressor">
              <span className="arena-scenario__eyebrow">Ramp axis</span>
              <p className="arena-scenario__tagline">{AXIS_TAGLINE[stressor]}</p>
              <div
                className="arena-scenario__chips"
                role="radiogroup"
                aria-label="Ramp axis"
              >
                {AXIS_OPTIONS.map((option) => {
                  const active = option.id === stressor;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`arena-scenario__chip${active ? " is-active" : ""}`}
                      disabled={running}
                      onClick={() => onSelectStressor(option.id)}
                    >
                      <span className="arena-scenario__name">{option.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {openSheet === "board" ? (
        <div className="arena-quickbar__sheet arena-quickbar__sheet--board">{board}</div>
      ) : null}
    </div>
  );
}
