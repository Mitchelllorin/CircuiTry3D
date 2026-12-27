/**
 * The bench's throw switch: a knife switch wired into the circuit's top rail.
 *
 * Mitchell, 24 Dec 2026: "I still dont have a throw switch!" The Throw control
 * left the Arena on 23 Dec, when the family Ramp strip took over the bottom of
 * the screen with its Run button. The strip is shared byte-for-byte with
 * AutoMotive3D and stays as it is. This puts the switch back where a circuit
 * keeps one: IN the loop, between the battery and the parts, so the thing you
 * throw is the thing that visibly breaks and makes the circuit.
 *
 * Built like the real part: a slate base, a copper hinge on one end, a sprung
 * copper jaw on the other, a copper blade between them and an insulated
 * handle on the blade's free end. Throw it closed and the blade drops into the
 * jaw and the run starts; throw it open and the blade lifts out and the
 * circuit is broken.
 *
 * Contract with the render loop in ArenaScene (unchanged from the old panel
 * toggle, so the same "ka-chunk" throw, halo and glow drive it):
 *   - the root is named "switch" and is what a tap is tested against;
 *   - "switchLever" is a group whose rotation.x moves between the loop's open
 *     and closed angles;
 *   - "controlHalo" and "switchGlow" are the breathing ring and its light.
 */
import type * as ThreeNS from "three";

type Three = typeof ThreeNS;

export type KnifeSwitchOptions = {
  /** Height of the rails, so the blade lines up with the wire it joins. */
  railY: number;
  /** The loop's lever angle with the switch open. */
  rotOpen: number;
  /** The loop's lever angle with the switch closed. */
  rotClosed: number;
};

/** Half the distance between the two terminals, before scaling. */
export const KNIFE_SWITCH_HALF_SPAN = 0.62;

/** How far the blade stands up from the jaw when open, radians (about 65°). */
export const KNIFE_SWITCH_OPEN_LIFT = 1.14;

/**
 * Builds the switch with its terminals on world X (along the rail), centred on
 * the origin. The jaw is at -X (the battery side) and the hinge at +X.
 */
export function createKnifeSwitch(
  THREE: Three,
  { railY, rotOpen, rotClosed }: KnifeSwitchOptions,
): ThreeNS.Group {
  const root = new THREE.Group();
  root.name = "switch";

  // Everything is modelled with the blade along local Z and the hinge pin
  // along local X, then turned a quarter so the terminals sit on the rail.
  // That keeps the hinge on X, which is the axis the render loop turns.
  const frame = new THREE.Group();
  frame.rotation.y = Math.PI / 2; // local +Z -> world +X
  root.add(frame);

  const H = KNIFE_SWITCH_HALF_SPAN;

  const slate = new THREE.MeshStandardMaterial({
    color: "#2b3138",
    metalness: 0.05,
    roughness: 0.82,
  });
  const copper = new THREE.MeshStandardMaterial({
    color: "#c9753d",
    metalness: 0.92,
    roughness: 0.3,
  });
  const brass = new THREE.MeshStandardMaterial({
    color: "#b89a52",
    metalness: 0.9,
    roughness: 0.34,
  });
  const bakelite = new THREE.MeshStandardMaterial({
    color: "#1a1412",
    metalness: 0.1,
    roughness: 0.45,
  });
  const redFibre = new THREE.MeshStandardMaterial({
    color: "#8e2a22",
    metalness: 0.05,
    roughness: 0.6,
  });

  // ── Base ─────────────────────────────────────────────────────────────────
  // A slate block under both terminals, top a little below the rail so the
  // copper stands proud of it and the wire meets the copper, not the stone.
  const baseTop = railY - 0.16;
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.78, 0.14, 2 * H + 0.9),
    slate,
  );
  base.position.y = baseTop - 0.07;
  frame.add(base);
  // Four countersunk screws, the way a switch is fixed to a board.
  for (const sx of [-0.28, 0.28]) {
    for (const sz of [-(H + 0.12), H + 0.12]) {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 12), brass);
      screw.position.set(sx, baseTop + 0.01, sz);
      frame.add(screw);
    }
  }

  // ── Hinge (the +Z end, toward the parts) ─────────────────────────────────
  const cheekHeight = railY + 0.14 - baseTop;
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.05, cheekHeight, 0.2), copper);
    cheek.position.set(side * 0.07, baseTop + cheekHeight / 2, H);
    frame.add(cheek);
  }
  const hingeFoot = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.32), copper);
  hingeFoot.position.set(0, baseTop + 0.02, H);
  frame.add(hingeFoot);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.26, 12), brass);
  pin.rotation.z = Math.PI / 2;
  pin.position.set(0, railY, H);
  frame.add(pin);
  // The terminal the rail wire lands on, with its binding nut.
  const hingeLug = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.22), copper);
  hingeLug.position.set(0, railY - 0.04, H + 0.3);
  frame.add(hingeLug);
  const hingeNut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 6), brass);
  hingeNut.position.set(0, railY + 0.02, H + 0.32);
  frame.add(hingeNut);

  // ── Jaw (the -Z end, toward the battery) ────────────────────────────────
  // Two sprung copper leaves the blade wedges between.
  for (const side of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.04, cheekHeight + 0.02, 0.18), copper);
    leaf.position.set(side * 0.055, baseTop + (cheekHeight + 0.02) / 2, -H);
    leaf.rotation.z = side * -0.06; // a slight flare at the mouth
    frame.add(leaf);
  }
  const jawFoot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.3), copper);
  jawFoot.position.set(0, baseTop + 0.02, -H);
  frame.add(jawFoot);
  const jawLug = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.22), copper);
  jawLug.position.set(0, railY - 0.04, -H - 0.34);
  frame.add(jawLug);
  const jawNut = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 6), brass);
  jawNut.position.set(0, railY + 0.02, -H - 0.36);
  frame.add(jawNut);

  // ── Blade and handle ─────────────────────────────────────────────────────
  // `lever` turns on the hinge pin and is what the loop drives. `blade` sits
  // inside it, tilted so the loop's CLOSED angle lays it flat in the jaw and
  // its OPEN angle stands it up out of it.
  const lever = new THREE.Group();
  lever.name = "switchLever";
  lever.position.set(0, railY, H);
  lever.rotation.x = rotOpen;
  frame.add(lever);

  const blade = new THREE.Group();
  blade.rotation.x = -rotClosed; // closed -> flat
  lever.add(blade);

  const bladeLength = 2 * H + 0.12;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, bladeLength), copper);
  bar.position.set(0, 0, -bladeLength / 2);
  blade.add(bar);
  // The blade's eye round the pin.
  const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 16), copper);
  eye.rotation.z = Math.PI / 2;
  blade.add(eye);

  // Insulated handle on the free end, standing up off the blade: the part a
  // hand actually holds, so it is the part that reads at a glance.
  const tipZ = -bladeLength;
  const ferrule = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.12), redFibre);
  ferrule.position.set(0, 0.02, tipZ - 0.02);
  blade.add(ferrule);
  const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.34, 16), bakelite);
  shank.position.set(0, 0.22, tipZ - 0.02);
  blade.add(shank);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.1, 18, 12), bakelite);
  knob.scale.set(1, 1.15, 1);
  knob.position.set(0, 0.44, tipZ - 0.02);
  blade.add(knob);

  // ── Tap target ───────────────────────────────────────────────────────────
  // The copper is a few pixels on a phone; this is the control that starts
  // the run, so the target is generous and invisible.
  const hit = new THREE.Mesh(
    new THREE.SphereGeometry(H + 0.35, 12, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hit.position.y = railY + 0.2;
  hit.name = "switchHit";
  root.add(hit);

  root.userData.halfSpan = H + 0.45;
  /** Where each rail wire should stop: the end of its terminal lug. */
  root.userData.terminalHalfX = H + 0.42;
  return root;
}

/**
 * The switch's name and state as plain text over the board ("Switch open",
 * "Switch closed"). A sprite with a dark outline, like the battery's + and −,
 * so it reads over a bright floor or a failure flash with no plate behind it.
 * Redrawn only when the state changes.
 */
export function createSwitchLabel(THREE: Three): {
  sprite: ThreeNS.Sprite;
  set: (closed: boolean) => void;
} {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  sprite.scale.set(2.0, 0.5, 1);
  sprite.name = "switchLabel";
  let shown: boolean | null = null;
  const set = (closed: boolean) => {
    if (shown === closed) return;
    shown = closed;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.font = "600 64px system-ui, -apple-system, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.lineWidth = 12;
    context.lineJoin = "round";
    context.strokeStyle = "rgba(0,0,0,0.88)";
    const text = closed ? "Switch closed" : "Switch open";
    context.strokeText(text, 256, 68);
    context.fillStyle = closed ? "#9be7a8" : "#e8eef6";
    context.fillText(text, 256, 68);
    texture.needsUpdate = true;
  };
  set(false);
  return { sprite, set };
}
