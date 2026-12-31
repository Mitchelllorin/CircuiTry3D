import { describe, expect, it } from "vitest";
import { GRAPHICS_LEVELS, arenaGraphics, resolveLevel } from "./graphicsLevels";

describe("Graphics level (31 Dec 2026)", () => {
  it("offers the same four choices as ThePrints3D and AutoMotive3D", () => {
    expect(GRAPHICS_LEVELS.map((l) => l.label)).toEqual(["Auto", "Low", "Medium", "High"]);
  });

  it("Auto is High on a computer, Medium on a phone, Low on a 2 GB phone", () => {
    expect(resolveLevel("auto", false)).toBe("high");
    expect(resolveLevel("auto", true, 4)).toBe("medium");
    expect(resolveLevel("auto", true, 2)).toBe("low");
  });

  it("Low on a phone is the Arena as it was: 1.5x, no antialiasing, 1024 shadows", () => {
    expect(arenaGraphics("low", true, 3)).toEqual({ tier: "low", antialias: false, pixelRatio: 1.5, shadowMap: 1024 });
  });

  it("Medium on a phone allows 2x", () => {
    expect(arenaGraphics("medium", true, 3).pixelRatio).toBe(2);
  });

  it("High on a computer antialiases with the 2048 shadow map", () => {
    expect(arenaGraphics("high", false, 2)).toEqual({ tier: "high", antialias: true, pixelRatio: 2, shadowMap: 2048 });
  });

  it("never asks a 1x screen for less than 1x", () => {
    expect(arenaGraphics("medium", false, 1).pixelRatio).toBe(1);
  });
});
