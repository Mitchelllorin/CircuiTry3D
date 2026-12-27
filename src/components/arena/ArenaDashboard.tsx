import { useEffect, useMemo, useRef, useState } from "react";
import { breakTimeOf } from "./failMoment";
import { buzzBreak } from "../../utils/haptics";
import { RampStrip, shortLabel, type RampLevel, type RampRate } from "./ramp-strip/RampStrip";
import { breakAtMs, rampCeilingMs, trackLengthMs } from "./rampTrack";
import type { ArenaScenario } from "./scenarios";
import type { BenchStressor } from "./useBenchSession";
import { SERIES_OHMS_MAX, seriesOhmsFor, seriesTFor } from "./supplyLoad";
import { ArenaThermalSheet } from "./ArenaThermalSheet";
import type { ThermalReport } from "./thermalModel";
import type { ArenaBattleAgent, ArenaBattleStatus } from "./types";

type ArenaDashboardProps = {
  status: ArenaBattleStatus;
  seriesOhms: number;
  onSeriesOhmsChange: (ohms: number) => void;
  /** The parts as they were put on the bench, for where each one breaks. */
  roster: ArenaBattleAgent[];
  /** The same parts live, mid-run. */
  agents: ArenaBattleAgent[];
  scenario: ArenaScenario;
  /** What is being ramped. A battle always ramps the load. */
  stressor?: BenchStressor;
  /** Where the run is on the ramp, in ramp time, and moving it by hand. */
  rampAtMs: number;
  onRampAt: (ms: number) => void;
  /** The ramp position in real units ("1.25× · 31 V"). */
  readout: string;
  /** Battle: the part that let go first. */
  firstFailedId?: string | null;
  rate: RampRate;
  onRate: (rate: RampRate) => void;
  paused: boolean;
  onRun: () => void;
  onPause: () => void;
  onResume: () => void;
  /** Which bench you are standing at — one part to failure, or a field of them. */
  mode: "bench" | "battle" | "parts";
  onSwitchMode: (mode: "bench" | "battle" | "parts") => void;
  /** Put the bench back to untested: clears failures, scorch and the result. */
  onReset: () => void;
  /**
   * The selected part's margin against its DERATED rating, or null when nothing
   * is selected.
   *
   * Computed by the view and handed down rather than derived here, because the
   * figure depends on the load factor the run is actually driving at — which
   * the console is not the owner of.
   */
  thermal?: ThermalReport | null;
  /**
   * Reports how tall the console currently is, so the scene can compose the
   * circuit into the space left above it. Measured rather than assumed: the
   * height changes when a sheet opens, and a hard-coded number would drift the
   * moment anything in here gained a line.
   */
  onHeightChange?: (px: number) => void;
};

const MODES = [
  { id: "bench", label: "Solo", note: "One part to its limit" },
  { id: "battle", label: "Battle", note: "A field of different parts" },
  { id: "parts", label: "Part vs part", note: "Same kind, maker against maker" },
];

/**
 * A part's name short enough for a mark on the track. A value keeps its unit:
 * "470 Ω" and "470 µF" are different parts, "470" is neither.
 */
function markName(name: string): string {
  const word = shortLabel(name);
  return /^[\d.,¼½¾]+$/.test(word) ? name.trim().split(/\s+/).slice(0, 2).join(" ") : word;
}

/** How hard the worst part still standing is being pushed. */
function levelOf(agents: ArenaBattleAgent[], failed: boolean): RampLevel {
  const standing = agents.filter((agent) => agent.phase !== "failed");
  if (failed || (agents.length > 0 && standing.length === 0)) return "failed";
  const worst = Math.max(0, ...standing.map((agent) => agent.severity));
  return worst >= 1.2 ? "critical" : worst >= 0.85 ? "warning" : worst >= 0.45 ? "stressed" : "safe";
}

/**
 * The failed parts whose break has been SEEN. The bench knows a part has failed
 * before the camera has reached it, and the strip should not call the break, or
 * buzz, ahead of the picture.
 */
function useBrokenOnScreen(agents: ArenaBattleAgent[]): Set<string> {
  const [shown, setShown] = useState<Set<string>>(() => new Set());
  const failed = agents.filter((agent) => agent.phase === "failed").map((agent) => agent.id).join("|");
  useEffect(() => {
    const ids = failed ? failed.split("|") : [];
    setShown((previous) => new Set(ids.filter((id) => previous.has(id))));
    if (ids.length === 0) return undefined;
    const since = performance.now();
    const timer = setInterval(() => {
      const at = performance.now();
      const seen = ids.filter((id) => {
        const breakAt = breakTimeOf(id);
        // A part with no shot (no scene, reduced motion) must not hold the strip up.
        return breakAt != null ? at >= breakAt : at - since > 20000;
      });
      setShown((previous) => (seen.every((id) => previous.has(id)) ? previous : new Set([...previous, ...seen])));
      if (seen.length === ids.length) clearInterval(timer);
    }, 80);
    return () => clearInterval(timer);
  }, [failed]);
  return shown;
}

/**
 * The bench's dashboard — fixed, at the bottom of the screen, in the DOM.
 *
 * It used to be a 3D object standing on the board: a beautifully built one,
 * with a machined bezel and a ka-chunk lever, and it was the wrong thing.
 * Three problems, all of them consequences of it being IN the scene:
 *
 *   - you had to CHASE it. Orbit the bench or let the camera cut to a failure
 *     and your controls wandered off frame. A dashboard you have to go and
 *     find is not a dashboard.
 *   - its displays could not be read. A tile face was 0.6 world units against
 *     a 0.75 column pitch, so it could not grow without columns colliding —
 *     about thirty pixels on a phone, which no canvas resolution rescues.
 *   - it competed with the circuit for the board, having to be sized against
 *     it so as not to read as a second bench.
 *
 * Fixed and in the DOM, all three dissolve at once: it is always exactly where
 * you left it, the numbers are real text at whatever size is legible, and the
 * board is handed back to the circuit it exists to show.
 *
 * The 3D dashboard is not "gone" so much as promoted — this is what it was
 * trying to be.
 *
 * What you operate a run with is the family Ramp strip (ramp-strip/), the same
 * file AutoMotive3D runs: the modes, Slow / Fast, one ramp with − and +, Run.
 * This component is the adapter that feeds it. Above it stay the things only
 * this app has: the four circuit totals, the selected part's margin and the
 * series resistance. Parts, Conditions, Random and Results are on the arena
 * itself ({@link ArenaQuickBar}), so the strip does not repeat them.
 */
export function ArenaDashboard({
  status,
  seriesOhms,
  onSeriesOhmsChange,
  roster,
  agents,
  scenario,
  stressor = "current",
  rampAtMs,
  onRampAt,
  readout,
  firstFailedId = null,
  rate,
  onRate,
  paused,
  onRun,
  onPause,
  onResume,
  mode,
  onSwitchMode,
  onReset,
  onHeightChange,
  thermal = null,
}: ArenaDashboardProps) {
  const rootRef = useRef<HTMLElement | null>(null);
  /** The formula sheet is transient: the user opens it, and it leaves. */
  const [thermalOpen, setThermalOpen] = useState(false);
  useEffect(() => {
    if (!thermal) setThermalOpen(false);
  }, [thermal]);
  // A ResizeObserver rather than a one-off measure: the console is the floor
  // the scene composes against, and it still changes height (an orientation
  // change, a value growing a digit).
  useEffect(() => {
    const element = rootRef.current;
    if (!element || !onHeightChange) return;
    const report = () => onHeightChange(element.offsetHeight);
    report();
    const observer = new ResizeObserver(report);
    observer.observe(element);
    return () => observer.disconnect();
  }, [onHeightChange]);

  const running = status === "battling";
  const seriesT = seriesTFor(seriesOhms);

  // ── The Ramp strip's numbers ──
  // Worked out from the parts as they were put on the bench, not as they are
  // mid-run, so the marks stand still while the run climbs towards them.
  const breaks = useMemo(
    () => roster.map((agent) => ({ agent, ms: breakAtMs(agent, scenario, stressor) })),
    [roster, scenario, stressor],
  );
  const track = trackLengthMs(breaks.map((b) => b.ms), rampCeilingMs(scenario, stressor));
  const solo = mode === "bench";
  const ticks = breaks
    .filter((b) => b.ms != null)
    .map((b) => ({
      at: (b.ms as number) / track,
      kind: "break" as const,
      label: solo ? "breaks" : markName(b.agent.name),
    }));

  const broken = useBrokenOnScreen(agents);
  const allShown = agents.every((agent) => agent.phase !== "failed" || broken.has(agent.id));
  // The phone buzzes as each part lets go ON CAMERA (its break time from
  // failMoment), solo and field alike. The strip used to buzz a solo break on
  // its own; it no longer does, so every break is felt here, once.
  const buzzed = useRef(0);
  useEffect(() => {
    if (broken.size > buzzed.current) buzzBreak();
    buzzed.current = broken.size;
  }, [broken]);

  const ended = status === "complete" && allShown;
  const failedSolo = solo && agents[0]?.phase === "failed";
  const state =
    status === "ready" ? "idle" : ended ? (failedSolo ? "failed" : "done") : paused && running ? "paused" : "running";
  const first = roster.find((agent) => agent.id === firstFailedId);
  const result = solo
    ? `${failedSolo ? "Broke at" : "Held to"} ${readout}`
    : first
      ? `${markName(first.name)} first · ${(agents.find((a) => a.id === first.id)?.failedAtLoad ?? 1).toFixed(2)}×`
      : "All held";

  return (
    <>
    <section ref={rootRef} className="arena-dash" aria-label="Bench dashboard">
      {/* ── Displays ──────────────────────────────────────────────────
          The four circuit totals, in their W.I.R.E. colours. These are the
          CIRCUIT's numbers, not any one part's: the parts sit in parallel, so
          I is the sum of every branch and R is the parallel combination —
          which is why R climbs as parts fail open and the survivors get hit
          harder. ArenaScene writes into these by their data-wire attributes. */}
      <div className="arena-dash__displays">
        {(
          [
            ["w", "power", "W", "power"],
            ["i", "current", "I", "current"],
            ["r", "resistance", "R", "resistance"],
            ["e", "voltage", "E", "supply"],
          ] as const
        ).map(([key, term, letter, caption]) => (
          <div
            key={key}
            className={`arena-dash__display ct-term-${term}`}
            // The caption is hidden at this size (see the stylesheet): the four
            // W.I.R.E. letters ARE the labels, and saying "POWER" under a lit
            // W cost a line of height on the tallest fixed thing on a phone.
            // Kept in the DOM for the accessible name rather than deleted.
            aria-label={caption}
          >
            <span className="arena-dash__display-letter">{letter}</span>
            <b className="arena-dash__display-value" data-wire={key}>
              —
            </b>
            <span className="arena-dash__display-caption">{caption}</span>
          </div>
        ))}
      </div>

      {/* ── The selected part's margin ─────────────────────────────────
          WHAT THE FOUR TOTALS ABOVE CANNOT SAY.

          The displays are the CIRCUIT's numbers, and they are the right
          numbers to watch a run with — but none of them answers "how close is
          this part to letting go", which is the question the whole bench
          exists to answer. That reading lived only on the part's floating
          nameplate: off by default, and when on, sitting over the part it
          describes. The console is always there and already the instrument, so
          the margin belongs here.

          Compared against the DERATED rating, not the nameplate one — see
          thermalModel. "130% of rated" on a 55 °C bench understates the
          problem; the part is at 170% of what it is actually allowed.

          One row, and tapping it opens the arithmetic. Shape as well as
          colour: the state word changes and the bar fills, so this is still
          readable in sunlight and for a colour-blind user. */}
      {thermal ? (
        <button
          type="button"
          className="arena-dash__margin"
          data-state={thermal.state}
          onClick={() => setThermalOpen((open) => !open)}
          aria-expanded={thermalOpen}
          aria-label={`Thermal margin for ${thermal.name}: ${thermal.utilisationPct.toFixed(
            0,
          )}% of its derated rating, ${Math.round(thermal.tempC)} of ${
            thermal.limitC
          } degrees. Show the working.`}
        >
          <span className="arena-dash__margin-name">{thermal.name}</span>
          <span className="arena-dash__margin-metric">
            <b>{Math.min(thermal.utilisationPct, 999).toFixed(0)}%</b>
            {thermal.saturated ? "+ " : " "}of derated
          </span>
          <span className="arena-dash__margin-metric">
            <b>{Math.round(thermal.tempC)}</b>/{Math.round(thermal.limitC)}°C
          </span>
          <span className="arena-dash__margin-bar" aria-hidden>
            <i style={{ width: `${Math.min(thermal.utilisationPct, 100)}%` }} />
          </span>
        </button>
      ) : null}

      {/* The series resistance stays live during a run: easing it in while a
          part heats is part of the experiment. */}
        <label className="arena-dash__fader">
          <span className="arena-dash__fader-head">
            <span className="ct-term-resistance">Series R</span>
            <b className="ct-term-resistance">
              {seriesOhms >= 1000
                ? `${(seriesOhms / 1000).toFixed(2)} kΩ`
                : `${Math.round(seriesOhms)} Ω`}
            </b>
            <em className="arena-dash__fader-ref">
              of {(SERIES_OHMS_MAX / 1000).toFixed(1)} kΩ
            </em>
          </span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={seriesT}
            onChange={(event) =>
              onSeriesOhmsChange(seriesOhmsFor(Number(event.target.value)))
            }
            aria-label="Series resistance in the supply line"
          />
        </label>

      <RampStrip
        className="ct-ramp-strip"
        modes={MODES.map((m) => ({ ...m, disabled: running && m.id !== mode }))}
        mode={mode}
        onMode={(id) => onSwitchMode(id as typeof mode)}
        rate={rate}
        onRate={onRate}
        value={Math.min(1, rampAtMs / track)}
        onValue={(v) => onRampAt(v * track)}
        step={0.01}
        readout={readout}
        level={levelOf(agents, state === "failed")}
        ticks={ticks}
        state={state}
        onRun={onRun}
        onPause={onPause}
        onResume={onResume}
        onReset={onReset}
        result={result}
      />
    </section>

      {/* OUTSIDE the console, and it has to be.

          The console is glass: `backdrop-filter` makes it the CONTAINING BLOCK
          for fixed-position descendants, and `overflow: hidden` then CLIPS
          them. A sheet rendered inside it was positioned from the console's box
          and cut off above its top edge — measured at 360×640, its close button
          landed behind the canvas and could not be tapped at all. It looked
          right in the DOM and was unreachable on the screen.

          A sibling escapes both, which is the whole fix. It also keeps the
          width measurement honest: `inset-inline` here is the viewport, not the
          console's content box. */}
      {thermalOpen && thermal ? (
        <ArenaThermalSheet report={thermal} onClose={() => setThermalOpen(false)} />
      ) : null}
    </>
  );
}
