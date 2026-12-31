import { describe, expect, it, vi } from "vitest";
import "../public/js/idle-show.js";
import "../public/js/show-beat.js";

const show = (globalThis as any).IdleShow;
const beat = (globalThis as any).ShowBeat;

// A stand-in for the Web Audio API that records what gets played and when.
function fakeAudio() {
  const played: { kind: string; at: number }[] = [];
  const param = () => ({
    value: 0,
    setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {},
    setTargetAtTime() {}, cancelScheduledValues() {},
  });
  const node = (kind: string) => ({
    kind, gain: param(), frequency: param(), Q: param(), detune: param(),
    threshold: param(), ratio: param(), attack: param(), release: param(),
    type: "", buffer: null as unknown,
    connect(next: any) { return next; }, disconnect() {},
    start(at: number) { played.push({ kind, at }); }, stop() {},
  });
  const ctx = {
    currentTime: 0, sampleRate: 8000, state: "running", destination: node("out"),
    resume: () => Promise.resolve(),
    createGain: () => node("gain"), createOscillator: () => node("osc"),
    createBiquadFilter: () => node("filter"), createDynamicsCompressor: () => node("comp"),
    createBufferSource: () => node("noise"),
    createBuffer: (_c: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
  };
  return { ctx, played };
}

describe("the idle show's music", () => {
  it("keeps one steady beat from dancer to dancer: a turn is a whole six bars", () => {
    expect(show.TURN_BEATS).toBe(24);
    expect(show.T_TURN / show.BEAT_S).toBeCloseTo(24, 9);
  });

  it("puts the kick on 1 and the snare on 2 and 4 of every bar", () => {
    expect(beat.KICK[0]).toBe(1);
    expect(beat.SNARE[4]).toBe(1);
    expect(beat.SNARE[12]).toBe(1);
    expect(beat.BASS).toHaveLength(4);
    expect(beat.CHORDS).toHaveLength(4);
  });

  it("is silent with the volume at 0 or the music switched off", () => {
    const store: Record<string, string> = {};
    vi.stubGlobal("localStorage", { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v; } });
    expect(beat.savedVolume()).toBeCloseTo(0.7);
    store["circuitry:app-settings"] = JSON.stringify({ accessibility: { soundVolume: 0 } });
    expect(beat.savedVolume()).toBe(0);
    store["circuitry:app-settings"] = JSON.stringify({ accessibility: { soundVolume: 90, showMusic: false } });
    expect(beat.savedVolume()).toBe(0);
    vi.unstubAllGlobals();
    const music = beat.create({ beatNow: () => 0, volume: () => 0 });
    expect(music.start()).toBe(false);
    expect(music.playing).toBe(false);
  });

  it("books each sound on the dancers' own beat", () => {
    const { ctx, played } = fakeAudio();
    vi.stubGlobal("window", { AudioContext: function () { return ctx; } });
    vi.useFakeTimers();
    let now = 0;
    const music = beat.create({ beatNow: () => now / 0.52, volume: () => 0.7, beatSeconds: 0.52 });
    expect(music.start()).toBe(true);
    for (let i = 0; i < 40; i++) {
      now += 0.025;
      ctx.currentTime = now;
      vi.advanceTimersByTime(25);
    }
    music.stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    // The first kick lands on beat 0, the first snare on beat 1 (0.52 s).
    const kicks = played.filter((p) => p.kind === "osc").map((p) => p.at);
    expect(kicks[0]).toBeCloseTo(0, 3);
    expect(played.some((p) => p.kind === "noise" && Math.abs(p.at - 0.52) < 0.001)).toBe(true);
    expect(music.playing).toBe(false);
  });
});
