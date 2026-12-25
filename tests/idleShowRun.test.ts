import { describe, expect, it } from "vitest";
import * as THREE from "three";
import "../public/js/idle-show.js";
import "../public/js/novelty-parts.js";

// Runs the whole show (every solo, the group number, the walk home) against a
// real three.js scene, the way the workspace drives it, and checks that every
// part stays finite and that stopping leaves the scene as it found it.
const show = (globalThis as any).IdleShow;
const novelty = (globalThis as any).NoveltyParts;

const ctx2d = new Proxy({}, {
  get: (_t, k) => (k === "createRadialGradient" || k === "createLinearGradient") ? () => ({ addColorStop() {} }) : () => {},
});
(globalThis as any).document ??= {
  createElement: () => ({ width: 0, height: 0, style: { setProperty() {} }, dataset: {}, getContext: () => ctx2d }),
};

function stage(types: string[], aspect: number) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, aspect, 0.1, 500);
  camera.position.set(0, 8, 12);
  scene.add(new THREE.DirectionalLight(0xffffff, 1));
  const comps = types.map((type, i) => {
    const mesh = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.2, 12), new THREE.MeshStandardMaterial());
    body.rotation.z = Math.PI / 2;
    mesh.add(body);
    mesh.position.set(-4 + i * 1.6, 0.6, i % 2 ? -2 : 2);
    scene.add(mesh);
    return { type, mesh, position: mesh.position.clone() };
  });
  const run = show.create({
    THREE, scene, camera, isMobile: aspect < 1, floorHalf: 10,
    powerOf: novelty ? novelty.powerOf : null,
    createPower: novelty ? (t: string) => novelty.createPower(THREE, t) : null,
  });
  return { scene, camera, comps, run };
}

function finite(scene: THREE.Scene) {
  let bad = 0;
  scene.traverse((o: any) => {
    if (!o.visible) return;
    if (![o.position.x, o.position.y, o.position.z, o.quaternion.w].every(Number.isFinite)) bad++;
    const a = o.geometry?.attributes?.position?.array;
    if (a) for (let i = 0; i < a.length; i += 17) if (!Number.isFinite(a[i])) { bad++; break; }
  });
  return bad;
}

describe("the idle show, run on a real scene", () => {
  it.each([
    ["an upright phone", 9 / 16, ["resistor", "led", "battery", "switch"]],
    ["a wide screen", 16 / 9, ["resistor", "capacitor", "battery", "led", "flux-capacitor", "nova-core"]],
  ] as const)("dances every part and the group number on %s, then puts the scene back", (_label, aspect, types) => {
    const { scene, comps, run } = stage([...types], aspect);
    const before = scene.children.length;
    expect(run.start(comps, 0, { target: new THREE.Vector3() })).toBeTruthy();
    const kinds = new Set<string>();
    let bad = 0;
    let now = 0;
    let lastTurn = -1;
    let lastLine = "";
    const frames = 30 * show.T_TURN * (types.length + 2);
    for (let f = 0; f < frames; f++) {
      now += 1000 / 30;
      run.update(now);
      const at = run.now;
      if (at && at.type) kinds.add(at.type);
      if (at && at.turn !== lastTurn) {
        expect(at.line, `turn ${at.turn}`).toBeTruthy();
        expect(at.line).not.toBe(lastLine);
        lastTurn = at.turn;
        lastLine = at.line;
      }
      if (f % 23 === 0) bad += finite(scene);
    }
    expect(bad).toBe(0);
    expect(kinds.has("everyone")).toBe(true);
    run.stop();
    expect(scene.children.length).toBe(before);
    comps.forEach((c) => expect(c.mesh.position.distanceTo(c.position)).toBeLessThan(1e-6));
  });
});
