import { describe, it, expect } from "vitest";
import { versionLabel } from "./appVersion";

describe("the version the landing page shows", () => {
  it("a Play build reads like the Play Store", () => {
    expect(versionLabel("1.0.2016", "2016")).toBe("Version 1.0.2016");
  });
  it("a typed release name keeps its build number beside it", () => {
    expect(versionLabel("2.1", "2016")).toBe("Version 2.1 (build 2016)");
  });
  it("the web build says it is the web build", () => {
    expect(versionLabel("web", "")).toBe("Version web");
  });
  it("shows nothing when the phone gives no version", () => {
    expect(versionLabel("", "2016")).toBe("");
  });
});
