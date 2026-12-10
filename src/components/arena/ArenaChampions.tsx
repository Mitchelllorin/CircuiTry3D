import { useEffect, useMemo, useState } from "react";
import type { ComponentAction } from "../builder/types";
import { arenaSourceFromLibrary, buildArenaAgents } from "./arenaData";
import type { ArenaRunRecord } from "./runHistory";
import { ARENA_SCENARIOS } from "./scenarios";
import {
  computeStandings,
  fmtJoules,
  formatMeasure,
  type Ranked,
  type Standings,
} from "./standings";
import { battleBoards, MIN_BATTLES_FOR_RATE, topFailure } from "./standingsData";
import { useStandingsData } from "./useStandingsData";

/**
 * The champions board. Who is the toughest part in the arena, who is the
 * champion of power, current, voltage and heat, who wins under each set of
 * conditions, the best and worst of every kind of part, and how parts fail.
 *
 * Worked out from every part in the deck run to failure under every set of
 * conditions (see standings.ts), so it is full the first time it opens. Your
 * own runs are on top of it: battle wins and the parts you have run most.
 *
 * Plain text in the sheet, no cards: the sheet is already the container.
 */

let cached: { deck: readonly ComponentAction[]; standings: Standings } | null = null;

function standingsFor(deck: readonly ComponentAction[]): Standings {
  if (cached && cached.deck === deck) return cached.standings;
  const agents = deck.map((action, index) => buildArenaAgents([arenaSourceFromLibrary(action, index)], null)[0]);
  const standings = computeStandings(agents, ARENA_SCENARIOS);
  cached = { deck, standings };
  return standings;
}

const MEDALS = ["🥇", "🥈", "🥉", "4.", "5."];

const pct = (v: number) => `${Math.round(v * 100)}%`;

function fmtDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short" }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

/** A battle record in the Podium's shape. */
function asRanked(r: { key: string; part: { label: string; family: string }; value: number }): Ranked {
  return { part: { key: r.key, label: r.part.label, family: r.part.family } as Ranked["part"], value: r.value };
}

function Podium({ ranked, format }: { ranked: Ranked[]; format: (v: number) => string }) {
  const [first, ...rest] = ranked;
  if (!first) return null;
  return (
    <>
      <p className="arena-champs__winner">
        <span className="arena-champs__medal" aria-hidden>🥇</span>
        <span className="arena-champs__name">{first.part.label}</span>
        <b className="arena-champs__value">{format(first.value)}</b>
      </p>
      {rest.length > 0 ? (
        <ol className="arena-champs__rest" start={2}>
          {rest.map((r, i) => (
            <li key={r.part.key}>
              <span aria-hidden>{MEDALS[i + 1]}</span> {r.part.label} <b>{format(r.value)}</b>
            </li>
          ))}
        </ol>
      ) : null}
    </>
  );
}

/** Your bench, from the runs on this phone: battle wins and the most-run parts. */
function yourRecord(runs: readonly ArenaRunRecord[]) {
  const wins = new Map<string, number>();
  const outings = new Map<string, number>();
  const failures = new Map<string, number>();
  for (const run of runs) {
    if (run.mode === "battle" && run.winnerName) wins.set(run.winnerName, (wins.get(run.winnerName) ?? 0) + 1);
    for (const part of run.parts) {
      outings.set(part.name, (outings.get(part.name) ?? 0) + 1);
      if (!part.survived) failures.set(part.name, (failures.get(part.name) ?? 0) + 1);
    }
  }
  const top = (m: Map<string, number>) =>
    [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3);
  return {
    battles: runs.filter((r) => r.mode === "battle").length,
    solo: runs.filter((r) => r.mode === "bench").length,
    wins: top(wins),
    outings: top(outings),
    failures: top(failures),
  };
}

export function ArenaChampions({
  deck,
  runs,
}: {
  deck: readonly ComponentAction[];
  runs: readonly ArenaRunRecord[];
}) {
  // A beat after the sheet opens, so the sheet itself appears at once.
  const [standings, setStandings] = useState<Standings | null>(() =>
    cached && cached.deck === deck ? cached.standings : null,
  );
  useEffect(() => {
    if (standings) return;
    const id = window.setTimeout(() => setStandings(standingsFor(deck)), 30);
    return () => window.clearTimeout(id);
  }, [deck, standings]);
  const mine = useMemo(() => yourRecord(runs), [runs]);
  const data = useStandingsData();
  const battles = useMemo(() => (data ? battleBoards(data) : null), [data]);

  const conditionChampion = (scenarioId: string) => {
    const found = battles?.conditionChampions.find((c) => c.scenarioId === scenarioId);
    return found && found.part ? found : null;
  };

  if (!standings) {
    return <p className="arena-champs__note">Running every part to failure…</p>;
  }

  return (
    <div className="arena-champs">
      <p className="arena-champs__note">
        {data
          ? `${data.totals.runs.toLocaleString()} arena runs · ${standings.partCount} parts · updated ${fmtDate(data.generatedAt)}`
          : `${standings.partCount} parts, each run to failure under all ${ARENA_SCENARIOS.length} conditions`}
      </p>

      {battles && battles.winRate.length > 0 ? (
        <section className="arena-champs__block arena-champs__block--headline">
          <h3 className="arena-champs__title">🏆 Arena champion</h3>
          <p className="arena-champs__measure">
            wins as a share of the battles it was in (at least {MIN_BATTLES_FOR_RATE} battles)
          </p>
          <p className="arena-champs__winner arena-champs__winner--big">
            <span className="arena-champs__medal" aria-hidden>🥇</span>
            <span className="arena-champs__name">{battles.winRate[0].part.label}</span>
            <b className="arena-champs__value">{pct(battles.winRate[0].value)}</b>
          </p>
          <p className="arena-champs__line">
            {battles.winRate[0].part.wins.toLocaleString()} wins in {battles.winRate[0].part.battles.toLocaleString()} battles
          </p>
          <ol className="arena-champs__rest" start={2}>
            {battles.winRate.slice(1).map((r, i) => (
              <li key={r.key}>
                <span aria-hidden>{MEDALS[i + 1]}</span> {r.part.label} <b>{pct(r.value)}</b>{" "}
                <em>
                  {r.part.wins.toLocaleString()} of {r.part.battles.toLocaleString()}
                </em>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {battles && battles.mostWins.length > 0 ? (
        <section className="arena-champs__block">
          <h3 className="arena-champs__title">Most battle wins</h3>
          <p className="arena-champs__measure">last part standing, counted</p>
          <Podium ranked={battles.mostWins.map((r) => asRanked(r))} format={(v) => `${v.toLocaleString()} wins`} />
        </section>
      ) : null}

      <section className="arena-champs__block">
        <h3 className="arena-champs__title">Toughest in the arena</h3>
        <p className="arena-champs__measure">most energy it took before it failed, averaged over every condition</p>
        <Podium ranked={standings.overall} format={fmtJoules} />
      </section>

      {standings.categories.map((category) => (
        <section key={category.id} className="arena-champs__block">
          <h3 className="arena-champs__title">{category.title}</h3>
          <p className="arena-champs__measure">{category.measure}</p>
          <Podium ranked={category.top} format={category.format} />
        </section>
      ))}

      <section className="arena-champs__block">
        <h3 className="arena-champs__title">Weakest</h3>
        <p className="arena-champs__measure">fails soonest past its own operating point, in its worst conditions</p>
        <ol className="arena-champs__rest arena-champs__rest--worst">
          {standings.weakest.map((r) => (
            <li key={r.part.key}>
              {r.part.label} <b>{r.value.toFixed(2)}×</b>
              {r.part.failureName ? <em> {r.part.failureName.toLowerCase()}</em> : null}
            </li>
          ))}
        </ol>
      </section>

      {battles && battles.firstOut.length > 0 ? (
        <section className="arena-champs__block">
          <h3 className="arena-champs__title">First out</h3>
          <p className="arena-champs__measure">most often the first part in its battle to fail</p>
          <ol className="arena-champs__rest arena-champs__rest--worst">
            {battles.firstOut.map((r) => (
              <li key={r.key}>
                {r.part.label} <b>{pct(r.value)}</b>
                <em> of {r.part.battles.toLocaleString()} battles{topFailure(r.part) ? `, ${topFailure(r.part)!.toLowerCase()}` : ""}</em>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section className="arena-champs__block">
        <h3 className="arena-champs__title">By conditions</h3>
        <ul className="arena-champs__list">
          {standings.conditions.map((c) => (
            <li key={c.scenario.id}>
              <span className="arena-champs__row-head">
                {c.scenario.icon} {c.scenario.name}
                <em> parts last {c.avgSeconds.toFixed(1)} s on average</em>
              </span>
              {conditionChampion(c.scenario.id) ? (
                <span>
                  Champion <b>{conditionChampion(c.scenario.id)!.part!.label}</b>{" "}
                  {conditionChampion(c.scenario.id)!.wins.toLocaleString()} wins in{" "}
                  {conditionChampion(c.scenario.id)!.battles.toLocaleString()} battles
                </span>
              ) : (
                <span>
                  Champion <b>{c.champion.label}</b> {c.champion.heldTo.toFixed(2)}×
                </span>
              )}
              <span>
                First out <b>{c.firstOut.label}</b> {c.firstOut.seconds.toFixed(1)} s
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="arena-champs__block">
        <h3 className="arena-champs__title">Best and worst of each kind</h3>
        <p className="arena-champs__measure">ranked on what kills that kind of part: watts, amps or volts when it failed</p>
        <ul className="arena-champs__list">
          {standings.families.map((f) => (
            <li key={f.family}>
              <span className="arena-champs__row-head">
                {f.label} <em>{f.count} {f.count === 1 ? "part" : "parts"}</em>
              </span>
              <span>
                Best <b>{f.best.part.label}</b> {formatMeasure(f.best.value, f.measure)}
              </span>
              {f.count > 1 ? (
                <span>
                  Worst <b>{f.worst.part.label}</b> {formatMeasure(f.worst.value, f.measure)}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="arena-champs__block">
        <h3 className="arena-champs__title">How parts fail</h3>
        <ul className="arena-champs__causes">
          {standings.causes.map((c) => (
            <li key={c.name}>
              <span>{c.name}</span>
              <b>{Math.round((c.count / standings.runCount) * 100)}%</b>
            </li>
          ))}
        </ul>
      </section>

      <section className="arena-champs__block">
        <h3 className="arena-champs__title">Your bench</h3>
        {mine.battles + mine.solo === 0 ? (
          <p className="arena-champs__measure">Throw the switch and your battle winners show up here.</p>
        ) : (
          <>
            <p className="arena-champs__measure">
              {mine.battles} {mine.battles === 1 ? "battle" : "battles"}, {mine.solo} solo{" "}
              {mine.solo === 1 ? "run" : "runs"} on this phone
            </p>
            {mine.wins.length > 0 ? (
              <p className="arena-champs__line">
                Most battle wins:{" "}
                {mine.wins.map(([name, n], i) => (
                  <span key={name}>
                    {i > 0 ? ", " : ""}
                    <b>{name}</b> {n}
                  </span>
                ))}
              </p>
            ) : null}
            {mine.failures.length > 0 ? (
              <p className="arena-champs__line">
                Failed most often:{" "}
                {mine.failures.map(([name, n], i) => (
                  <span key={name}>
                    {i > 0 ? ", " : ""}
                    <b>{name}</b> {n}
                  </span>
                ))}
              </p>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
