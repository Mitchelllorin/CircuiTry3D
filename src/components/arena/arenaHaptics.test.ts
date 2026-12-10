import { describe, expect, it, vi } from "vitest";
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock("@capacitor/haptics", () => ({ Haptics: {}, ImpactStyle: {}, NotificationType: {} }));
import { buzzLose, buzzPartFailed, buzzWin } from "./arenaHaptics";

describe("arena haptics in a browser", () => {
  it("uses navigator.vibrate with distinct patterns", () => {
    const vibrate = vi.fn();
    vi.stubGlobal("navigator", { vibrate });
    buzzPartFailed();
    buzzWin();
    buzzLose();
    expect(vibrate.mock.calls.map((c) => c[0])).toEqual([60, [40, 60, 40, 60, 250], [450]]);
  });
  it("does nothing, and does not throw, with no vibration", () => {
    vi.stubGlobal("navigator", {});
    expect(() => buzzWin()).not.toThrow();
  });
});
