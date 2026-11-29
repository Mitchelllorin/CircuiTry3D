import { describe, expect, it } from "vitest";
import { CATALOG_COMPONENTS } from "../../data/componentCatalog";
import { ARENA_GROUPS, ARENA_LIBRARY, ARENA_PICK_PARTS, arenaActionById, libraryIdOf } from "./arenaLibrary";
import { arenaSourceFromLibrary, buildArenaAgents } from "./arenaData";
import { evaluateStress } from "./stressTest";
import { ARENA_SCENARIOS } from "./scenarios";
import { canFail, groupParts, randomPick } from "./ramp-strip/PartPicker";

describe("every component in the Arena", () => {
  it("has every catalogue part on the list", () => {
    const ids = new Set(ARENA_LIBRARY.map((a) => a.id));
    for (const part of CATALOG_COMPONENTS) expect(ids.has(part.id)).toBe(true);
    expect(ids.has("ground")).toBe(false);
    expect(ids.has("junction")).toBe(false);
  });

  it("files every row under a known group, branded first", () => {
    for (const p of ARENA_PICK_PARTS) expect(ARENA_GROUPS).toContain(p.group);
    const fuses = groupParts(ARENA_PICK_PARTS).find((g) => g.group === "Fuses")!;
    const firstGeneric = fuses.parts.findIndex((p) => !p.maker);
    expect(firstGeneric).toBeGreaterThan(0);
    expect(fuses.parts.slice(firstGeneric).every((p) => !p.maker)).toBe(true);
    const row = ARENA_PICK_PARTS.find((p) => p.id === "littelfuse-250500")!;
    expect(row.maker).toBe("Littelfuse");
    expect(row.holds).toBe(true);
  });

  it("lets a part with no failure model on the bench, and it holds", () => {
    const action = arenaActionById("te-282104-1")!;
    const [agent] = buildArenaAgents([arenaSourceFromLibrary(action, 0)], null);
    expect(libraryIdOf(agent.id)).toBe("te-282104-1");
    expect(agent.manufacturer).toBe("TE Connectivity");
    // Every scenario, the hardest load on the ramp, full heat: it holds.
    for (const scenario of ARENA_SCENARIOS) {
      const out = evaluateStress(agent, 6, 1, scenario);
      expect(out.failed).toBe(false);
      expect(out.failureName).toMatch(/Holds/);
    }
  });

  it("Random only lands on parts that can fail", () => {
    let last: string | undefined;
    for (let i = 0; i < 300; i++) {
      const id = randomPick(ARENA_PICK_PARTS, last)!;
      expect(canFail(ARENA_PICK_PARTS.find((p) => p.id === id)!)).toBe(true);
      expect(id).not.toBe(last);
      last = id;
    }
  });
});
