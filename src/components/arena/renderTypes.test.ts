/**
 * Every part the Arena can put on the bench draws as its own 3D model. The
 * bench falls back to a resistor for a type the 3D library does not know, which
 * is how a MOSFET in Part vs part came out looking like a resistor.
 */
import { describe, expect, it } from "vitest";
import { UNIFIED_COMPONENT_ACTIONS } from "../builder/componentLibrary";
import { getComponent3D } from "../circuit/Component3DLibrary";
import { arenaSourceFromLibrary, buildArenaAgents } from "./arenaData";
import { randomPool } from "./arenaRandom";

describe("bench models", () => {
  it("draws a MOSFET as a MOSFET", () => {
    const [agent] = buildArenaAgents(
      [
        { id: "m1", name: "IRF540N", type: "mosfet", properties: {} },
        { id: "m2", name: "2N7000", type: "mosfet", properties: {} },
      ] as never,
      null,
    );
    expect(agent.renderType).toBe("transistor-mosfet");
    expect(getComponent3D(agent.renderType)).toBeTruthy();
  });

  it("has a 3D model for every part Random can deal", () => {
    const deck = randomPool(UNIFIED_COMPONENT_ACTIONS);
    const sources = deck.map((action, index) => arenaSourceFromLibrary(action, index));
    const missing = buildArenaAgents(sources, null)
      .filter((agent) => !getComponent3D(agent.renderType))
      .map((agent) => `${agent.componentType} -> ${agent.renderType}`);
    expect(missing).toEqual([]);
  });
});
