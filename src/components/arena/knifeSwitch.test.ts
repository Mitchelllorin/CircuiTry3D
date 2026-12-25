import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { createKnifeSwitch, KNIFE_SWITCH_OPEN_LIFT } from "./knifeSwitch";

/**
 * The knife switch has to obey the render loop's contract (names it looks up
 * and the lever angles it drives) and, at those angles, actually look shut or
 * open: blade flat in the jaw when closed, standing up out of it when open.
 */
const RAIL_Y = 0.4;
const OPEN = 0.42;
const CLOSED = -0.72;

function bladeTip(sw: THREE.Group): THREE.Vector3 {
  sw.updateMatrixWorld(true);
  // The handle's knob is the last thing on the blade's free end.
  const lever = sw.getObjectByName("switchLever")!;
  const parts = lever.children[0].children;
  const knob = parts[parts.length - 1];
  return knob.getWorldPosition(new THREE.Vector3());
}

describe("knife switch", () => {
  it("carries the names the render loop drives", () => {
    const sw = createKnifeSwitch(THREE, { railY: RAIL_Y, rotOpen: OPEN, rotClosed: CLOSED });
    expect(sw.name).toBe("switch");
    expect(sw.getObjectByName("switchLever")).toBeTruthy();
    expect(sw.getObjectByName("switchHit")).toBeTruthy();
  });

  it("lies flat in the jaw when closed and stands up when open", () => {
    const sw = createKnifeSwitch(THREE, { railY: RAIL_Y, rotOpen: OPEN, rotClosed: CLOSED });
    const lever = sw.getObjectByName("switchLever")!;

    lever.rotation.x = CLOSED;
    const closedTip = bladeTip(sw);
    // Closed: the handle is over the battery side (-X), low, right by the jaw.
    expect(closedTip.x).toBeLessThan(0);
    expect(closedTip.y).toBeLessThan(RAIL_Y + 0.6);

    lever.rotation.x = OPEN;
    const openTip = bladeTip(sw);
    // Open: lifted well clear of the rail.
    expect(openTip.y).toBeGreaterThan(closedTip.y + 0.8);
    expect(OPEN - CLOSED).toBeCloseTo(KNIFE_SWITCH_OPEN_LIFT, 5);
  });

  it("keeps its terminals on the rail axis", () => {
    const sw = createKnifeSwitch(THREE, { railY: RAIL_Y, rotOpen: OPEN, rotClosed: CLOSED });
    const box = new THREE.Box3().setFromObject(sw.getObjectByName("switchLever")!.parent!);
    // Long along X (the rail), narrow across it.
    expect(box.max.x - box.min.x).toBeGreaterThan(box.max.z - box.min.z);
  });
});
