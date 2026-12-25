import { describe, expect, it } from "vitest";
import "../public/js/idle-show.js";
import "../public/js/novelty-parts.js";

type Foot = { x: number; y: number; z: number; yaw: number; pitch: number };
type Pose = { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; inv: number; L: Foot; R: Foot };
const show = (globalThis as any).IdleShow;
const novelty = (globalThis as any).NoveltyParts;
const names: string[] = Object.keys(show.DANCES);
const pose = (name: string, beat: number, env = 1): Pose => show.poseAt(name, beat, env);
const numbers = (p: Pose) => [p.x, p.y, p.z, p.pitch, p.roll, p.inv, p.L.x, p.L.y, p.L.z, p.L.pitch, p.R.x, p.R.y, p.R.z, p.R.pitch];

describe("the idle show", () => {
  it.each(names)("%s keeps its feet on or above the floor and never jumps", (name) => {
    let was: number[] | null = null;
    for (let b = 0; b <= show.BEATS; b += 0.01) {
      const p = pose(name, b);
      const now = numbers(p);
      expect(now.every(Number.isFinite)).toBe(true);
      expect(Math.min(p.L.y, p.R.y)).toBeGreaterThanOrEqual(0);
      if (was) {
        const step = Math.max(...now.map((v, i) => Math.abs(v - (was as number[])[i])));
        expect(step, `${name} at beat ${b.toFixed(2)}`).toBeLessThan(0.08);
      }
      was = now;
    }
  });

  it.each(names)("%s starts and ends standing still", (name) => {
    const still = numbers(show.rest());
    for (const beat of [0, show.BEATS]) {
      numbers(pose(name, beat, 0)).forEach((v, i) => expect(v).toBeCloseTo(still[i], 6));
    }
  });

  it.each(names)("%s moves both hands smoothly, from hanging at the start and end", (name) => {
    for (const side of [-1, 1]) {
      let was: { x: number; y: number; z: number } | null = null;
      for (let b = 0; b <= show.BEATS; b += 0.01) {
        const h = show.handAt(name, b, 1, pose(name, b), side);
        expect([h.x, h.y, h.z].every(Number.isFinite)).toBe(true);
        if (was) expect(Math.hypot(h.x - was.x, h.y - was.y, h.z - was.z), `${name} at beat ${b.toFixed(2)}`).toBeLessThan(0.08);
        was = h;
      }
      const still = show.handAt(name, 0, 0, pose(name, 0, 0), side);
      expect(still.x).toBeCloseTo(show.HANG.x, 6);
      expect(still.y).toBeCloseTo(show.HANG.y, 6);
    }
  });

  it("has a group number made of dances that exist", () => {
    expect(show.FINALE.length).toBeGreaterThan(0);
    for (const name of show.FINALE) expect(show.DANCES[name]).toBeTruthy();
  });

  it("has shoes and a hat for every dance", () => {
    for (const name of names) {
      expect(show.OUTFITS[name]?.shoes).toBeTruthy();
      expect(show.OUTFITS[name]?.hat).toBeTruthy();
    }
  });

  it("gives neighbours different dances", () => {
    for (let i = 0; i < 40; i += 1) expect(show.danceFor("resistor", i)).not.toBe(show.danceFor("resistor", i + 1));
  });

  it("gives all five special parts a power of their own, and ordinary parts none", () => {
    const types = Object.keys(novelty.PARTS);
    expect(types).toHaveLength(5);
    expect(types).toContain("nova-core");
    expect(new Set(types.map((t) => novelty.powerOf(t))).size).toBe(5);
    for (const t of types) expect(show.POWER_BEATS[novelty.powerOf(t)]).toBeTruthy();
    expect(novelty.powerOf("resistor")).toBeNull();
  });

  it("runs time backwards for the flux capacitor and nobody else", () => {
    expect(show.warpBeat("time", 9)).toBeLessThan(show.warpBeat("time", 7.5));
    expect(show.warpBeat("time", 16)).toBeCloseTo(16);
    expect(show.warpBeat("warp", 9)).toBe(9);
  });
  it("has short, distinct lines, and never says one again until ten others have gone by", () => {
    const all: string[] = Object.values(show.LINES as Record<string, string[]>).flat();
    expect(new Set(all).size).toBe(all.length);
    all.forEach((l) => {
      expect(l.length, l).toBeLessThanOrEqual(40);
      expect(l, l).toMatch(/^[A-Z].*[.]$/);
    });
    for (const type of ["battery", "resistor", "led", "switch", "everyone", "some-new-part"]) {
      const said: string[] = [];
      for (let i = 0; i < 400; i++) {
        const next = show.nextLine(type, said);
        expect(typeof next).toBe("string");
        const window = type === "everyone" ? said.slice(-(show.LINES.everyone.length - 1)) : said.slice(-10);
        expect(window, `${type} #${i}`).not.toContain(next);
        said.push(next);
      }
    }
  });
});
