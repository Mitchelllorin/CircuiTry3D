import { useEffect, useState } from "react";
import { isStandingsData, STANDINGS_URL, type StandingsData } from "./standingsData";

const CACHE_KEY = "circuitry3d.arena.standings.v1";

function newer(a: StandingsData | null, b: StandingsData): boolean {
  if (!a) return true;
  return b.generatedAt > a.generatedAt || (b.generatedAt === a.generatedAt && b.totals.runs > a.totals.runs);
}

function readCache(): StandingsData | null {
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return isStandingsData(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function fetchStandings(url: string, timeoutMs: number): Promise<StandingsData | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: "no-cache" });
    if (!response.ok) return null;
    const parsed = await response.json();
    return isStandingsData(parsed) ? parsed : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * The arena standings: the newest of the copy saved on this phone, the copy
 * the app shipped with, and the published one (when online). Null until one
 * of them loads; the board shows what it can work out on the phone meanwhile.
 */
export function useStandingsData(): StandingsData | null {
  const [data, setData] = useState<StandingsData | null>(readCache);
  useEffect(() => {
    let alive = true;
    const offer = (next: StandingsData | null, save: boolean) => {
      if (!alive || !next) return;
      setData((current) => {
        if (!newer(current, next)) return current;
        if (save) {
          try {
            window.localStorage.setItem(CACHE_KEY, JSON.stringify(next));
          } catch {
            /* storage full or private: it is fetched again next time */
          }
        }
        return next;
      });
    };
    const base = (import.meta.env.BASE_URL as string | undefined) ?? "/";
    void fetchStandings(`${base}arena-standings.json`, 4000).then((d) => offer(d, false));
    void fetchStandings(STANDINGS_URL, 8000).then((d) => offer(d, true));
    return () => {
      alive = false;
    };
  }, []);
  return data;
}
