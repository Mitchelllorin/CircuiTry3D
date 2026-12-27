/**
 * The two failures on the bench that have a SHAPE of their own, modelled.
 *
 * Most parts fail in a way the generic kit can carry: the surface burns from a
 * hot spot (damageShader.ts), the package cracks, pieces come off, it smokes.
 * Two families do something else entirely, and drawing them the generic way is
 * exactly what made them look fake:
 *
 * ELECTROLYTIC CAPACITOR — the can does NOT split down its length. It was
 * drawn that way (two hinged half-cylinders with a perfect spiral inside), and
 * no real capacitor has ever done it. What happens:
 *   - pressure builds and the scored top domes upward (Premier Guitar: "internal
 *     pressure forced the terminal to bulge out"; "bulging of the capacitor's
 *     case or bursting of the vent" in the capacitor plague write-ups)
 *   - the top tears along its score lines and the petals between them fold up
 *     and back. Genuine Nichicon tops are scored in a K, the fakes that failed
 *     in an X (hackaday "experiences with capacitor failure", 2019)
 *   - hot electrolyte vapour comes out, over 100 °C, "not smoke" (Chemi-con and
 *     Panasonic application notes) — a white jet out of the split, not a fire
 *   - the paper and foil winding is pushed up into the opening; a big can can
 *     spray it ("paper fluff and aluminum glitter … a confetti cannon")
 *   - what does not boil off is left as a brown crust round the vent and a run
 *     of it down the can ("a thin discoloration of leaking fluid")
 *
 * LED — the package survives. Nothing flies off a 5 mm LED that is overdriven:
 * the bond wire fuses open and the die burns out inside the epoxy (CALCE LED
 * failure sites: "electrical overstress-induced bond wire fracture … no light,
 * open circuit"; encapsulant carbonization; die and lens cracking). It was
 * drawn as a dome that opened in three petals. Now: the die flashes and goes
 * dark, the gold wire parts with a bead on each end, the epoxy browns around
 * the cup, and a crack runs through the clear epoxy over the die.
 *
 * Everything here hangs off the part's BODY, because it is the part: it rides
 * every tremor and slump the body makes. Created at the break, never before,
 * and disposed with the rest of the failure.
 */

import {
  createFragmentGeometry,
  createLumpGeometry,
  jaggedEdge,
  seededRandom,
} from "./fractureGeometry";

type Three = typeof import("three");
type Obj3D = import("three").Object3D;
type Mesh = import("three").Mesh;

export type FamilyRupture = {
  /**
   * @param dt        ms since the previous frame
   * @param sinceFail ms since the break
   */
  update: (dt: number, sinceFail: number) => void;
  dispose: () => void;
};

type CasingTag = {
  kind: string;
  radius: number;
  length: number;
  axis: [number, number, number];
  color: string;
  opacity: number;
};

function casingOf(object: Obj3D): CasingTag | null {
  const tag = object.userData?.casing as CasingTag | undefined;
  return tag && (object as Mesh).isMesh ? tag : null;
}

/**
 * The capacitor's top: the disc that caps the can at its +axis end. Found by
 * shape, not by index — the narrower cylinder sitting past the end of the can.
 */
export function findVentDisc(body: Obj3D): { disc: Mesh; can: Mesh } | null {
  let can: Mesh | null = null;
  for (const child of body.children) {
    const tag = casingOf(child);
    if (!tag || tag.kind !== "cylinder") continue;
    if (!can || tag.radius > (casingOf(can)?.radius ?? 0)) can = child as Mesh;
  }
  if (!can) return null;
  const canTag = casingOf(can) as CasingTag;
  const canTop = can.position.y + canTag.length / 2;
  for (const child of body.children) {
    const tag = casingOf(child);
    if (!tag || child === can || tag.kind !== "cylinder") continue;
    if (tag.radius < canTag.radius && tag.radius > canTag.radius * 0.6 && child.position.y >= canTop - 0.02) {
      return { disc: child as Mesh, can };
    }
  }
  return null;
}

/** Points on the vent plane, in the body frame, at radius r and angle a. */
function onPlane(r: number, a: number): [number, number] {
  return [Math.cos(a) * r, Math.sin(a) * r];
}

function easeOutBack(t: number): number {
  const c = 1.4;
  const x = Math.min(Math.max(t, 0), 1) - 1;
  return 1 + (c + 1) * x * x * x + c * x * x;
}

/**
 * The vented electrolytic. Returns null if the body has no vent disc (a
 * ceramic disc capacitor shares the family and has no vent at all).
 */
export function createCapacitorVent(three: Three, body: Obj3D): FamilyRupture | null {
  const found = findVentDisc(body);
  if (!found) return null;
  const { disc, can } = found;
  const discTag = casingOf(disc) as CasingTag;
  const canTag = casingOf(can) as CasingTag;
  const rng = seededRandom(Math.random() * 1000 + 1);
  const disposables: { dispose: () => void }[] = [];
  const root = new three.Group();
  body.add(root);

  const R = discTag.radius;
  const planeY = disc.position.y + discTag.length / 2;
  const rv = R * 0.8; // the scored area; the outer band stays crimped on
  const discMaterial = disc.material as import("three").MeshStandardMaterial;
  const topColor = discMaterial.color.clone();

  // ── The rim that stays on ────────────────────────────────────────────────
  const rimMaterial = new three.MeshStandardMaterial({
    color: topColor,
    roughness: 0.5,
    metalness: 0.3,
  });
  disposables.push(rimMaterial);
  const rimTop = new three.RingGeometry(rv, R, 40);
  rimTop.rotateX(-Math.PI / 2);
  rimTop.translate(0, planeY, 0);
  const rimSide = new three.CylinderGeometry(R, R, discTag.length, 40, 1, true);
  rimSide.translate(0, disc.position.y, 0);
  disposables.push(rimTop, rimSide);
  root.add(new three.Mesh(rimTop, rimMaterial), new three.Mesh(rimSide, rimMaterial));

  // ── Inside: the dark mouth and the winding pushed up into it ────────────
  const mouthMaterial = new three.MeshStandardMaterial({ color: "#0b0806", roughness: 1 });
  disposables.push(mouthMaterial);
  const mouth = new three.CircleGeometry(rv, 32);
  mouth.rotateX(-Math.PI / 2);
  mouth.translate(0, planeY - discTag.length * 0.8, 0);
  disposables.push(mouth);
  root.add(new three.Mesh(mouth, mouthMaterial));

  const wadMaterial = new three.MeshStandardMaterial({
    color: "#6b5238",
    roughness: 0.95,
    emissive: new three.Color("#ff6a1a"),
    emissiveIntensity: 0,
  });
  disposables.push(wadMaterial);
  const wadGeometry = createLumpGeometry(three, rv * 0.78, 0.55, rng);
  disposables.push(wadGeometry);
  const wad = new three.Mesh(wadGeometry, wadMaterial);
  wad.scale.set(1, 0.001, 1);
  wad.position.y = planeY - discTag.length;
  root.add(wad);

  // ── The petals: the top tearing along its scores ─────────────────────────
  // A K score (genuine parts) gives three or four uneven petals. The angles
  // are jittered so the tear is never a perfect cross.
  const scoreCount = rng() < 0.5 ? 3 : 4;
  const scores: number[] = [];
  const base = rng() * Math.PI * 2;
  for (let index = 0; index < scoreCount; index += 1) {
    scores.push(base + (index / scoreCount) * Math.PI * 2 + (rng() - 0.5) * 0.5);
  }
  const apex: [number, number] = [(rng() - 0.5) * rv * 0.12, (rng() - 0.5) * rv * 0.12];
  const outsideMaterial = new three.MeshStandardMaterial({
    color: topColor,
    roughness: 0.55,
    metalness: 0.25,
    side: three.FrontSide,
  });
  // Torn sheet shows bare aluminium on its underside and on its torn edges.
  const undersideMaterial = new three.MeshStandardMaterial({
    color: "#b9bcc1",
    roughness: 0.38,
    metalness: 0.85,
    side: three.BackSide,
  });
  disposables.push(outsideMaterial, undersideMaterial);

  type Petal = {
    geometry: import("three").BufferGeometry;
    rest: Float32Array;
    mid: number;
    target: number;
    delay: number;
  };
  const petals: Petal[] = [];
  for (let index = 0; index < scoreCount; index += 1) {
    const a0 = scores[index];
    const a1 = scores[(index + 1) % scoreCount] + (index + 1 === scoreCount ? Math.PI * 2 : 0);
    const mid = (a0 + a1) / 2;
    // Outline: along the attached rim, then the torn score line in to the
    // apex, then the other torn score line back out.
    const outline: [number, number][] = [];
    const arcSteps = 6;
    for (let step = 0; step <= arcSteps; step += 1) {
      outline.push(onPlane(rv, a0 + ((a1 - a0) * step) / arcSteps));
    }
    const end1 = onPlane(rv, a1);
    outline.push(...jaggedEdge(rng, end1, apex, 7, 0.16));
    outline.push(apex);
    const start = onPlane(rv, a0);
    outline.push(...jaggedEdge(rng, apex, start, 7, 0.16));

    // Fan from a point just inside the rim at the petal's middle.
    const hub = onPlane(rv * 0.9, mid);
    const positions: number[] = [];
    for (let i = 0; i < outline.length; i += 1) {
      const p = outline[i];
      const q = outline[(i + 1) % outline.length];
      positions.push(hub[0], 0, hub[1], q[0], 0, q[1], p[0], 0, p[1]);
    }
    const geometry = new three.BufferGeometry();
    const array = new Float32Array(positions);
    geometry.setAttribute("position", new three.BufferAttribute(array.slice(), 3));
    geometry.computeVertexNormals();
    disposables.push(geometry);
    const holder = new three.Group();
    holder.position.y = planeY;
    holder.add(new three.Mesh(geometry, outsideMaterial), new three.Mesh(geometry, undersideMaterial));
    root.add(holder);
    petals.push({
      geometry,
      rest: array,
      mid,
      // Each petal folds back a different amount: tears are not symmetric.
      target: 1.5 + rng() * 1.1,
      delay: rng() * 90,
    });
  }

  /** Bend every petal: dome before the tear, then roll up from the rim. */
  const shapePetals = (dome: number, open: number[]) => {
    const hinge = rv * 0.9;
    petals.forEach((petal, index) => {
      const ux = Math.cos(petal.mid);
      const uz = Math.sin(petal.mid);
      const attr = petal.geometry.getAttribute("position") as import("three").BufferAttribute;
      const angle = open[index] * petal.target;
      const curl = angle / Math.max(hinge, 1e-4);
      for (let v = 0; v < attr.count; v += 1) {
        const x = petal.rest[v * 3];
        const z = petal.rest[v * 3 + 2];
        const rho = x * ux + z * uz;
        const tx = x - rho * ux;
        const tz = z - rho * uz;
        const r2 = (x * x + z * z) / (rv * rv);
        // The dome: highest in the middle, zero at the crimp.
        let y = dome * Math.max(0, 1 - r2);
        let newRho = rho;
        const s = hinge - rho;
        if (s > 0 && curl > 1e-4) {
          newRho = hinge - Math.sin(curl * s) / curl;
          y += (1 - Math.cos(curl * s)) / curl;
        }
        attr.setXYZ(v, tx + newRho * ux, y, tz + newRho * uz);
      }
      attr.needsUpdate = true;
      petal.geometry.computeVertexNormals();
    });
  };

  // ── Electrolyte residue: crust round the vent and a run toward the bench ──
  const crustMaterial = new three.MeshStandardMaterial({
    color: "#4a2c12",
    roughness: 0.32,
    metalness: 0.05,
  });
  disposables.push(crustMaterial);
  const crusts: { mesh: Mesh; delay: number; scale: import("three").Vector3 }[] = [];
  for (let index = 0; index < 7; index += 1) {
    const geometry = createLumpGeometry(three, R * (0.06 + rng() * 0.08), 0.7, rng);
    disposables.push(geometry);
    const mesh = new three.Mesh(geometry, crustMaterial);
    const angle = rng() * Math.PI * 2;
    const radius = rv * (0.85 + rng() * 0.35);
    mesh.position.set(Math.cos(angle) * radius, planeY + 0.004, Math.sin(angle) * radius);
    const scale = new three.Vector3(1 + rng(), 0.35 + rng() * 0.3, 1 + rng() * 0.6);
    mesh.scale.setScalar(0.001);
    mesh.rotation.y = rng() * Math.PI;
    root.add(mesh);
    crusts.push({ mesh, delay: 300 + rng() * 900, scale });
  }
  // The run: from the vent, over the rim on the side gravity pulls toward,
  // and down the can. Gravity is the world's, not the part's, so the side is
  // worked out from how the part is actually lying on the bench.
  const down = new three.Vector3(0, -1, 0);
  const bodyQuat = new three.Quaternion();
  body.getWorldQuaternion(bodyQuat);
  down.applyQuaternion(bodyQuat.invert());
  const across = new three.Vector2(down.x, down.z);
  const lowAngle = across.lengthSq() > 1e-4 ? Math.atan2(across.y, across.x) : rng() * Math.PI * 2;
  const runGeometry = new three.CapsuleGeometry(R * 0.045, 1, 3, 8);
  disposables.push(runGeometry);
  const run = new three.Mesh(runGeometry, crustMaterial);
  run.visible = false;
  root.add(run);
  // Down the side of the can from the crimp, when the can stands upright; on
  // the end face toward the lowest point of the rim when it lies on its side.
  const upright = Math.abs(down.y) > 0.7;
  const runFrom = new three.Vector3(
    Math.cos(lowAngle) * (upright ? R : rv * 0.4),
    upright ? planeY - discTag.length : planeY + 0.003,
    Math.sin(lowAngle) * (upright ? R : rv * 0.4),
  );
  const runDir = upright
    ? new three.Vector3(0, -1, 0)
    : new three.Vector3(Math.cos(lowAngle), 0, Math.sin(lowAngle));
  const runLength = upright ? canTag.length * 0.45 : (R - rv * 0.4) * 1.05;

  // Shut the lid on the real top: the rim and petals ARE the top from here on.
  disc.visible = false;

  let clock = 0;
  shapePetals(0, petals.map(() => 0));
  return {
    update(_dt, sinceFail) {
      clock = sinceFail;
      // The dome is already up at the break (the strain swelled it); the
      // tear is near instant and the petals overshoot as the sheet springs.
      const dome = R * 0.16 * Math.max(0, 1 - sinceFail / 120);
      const open = petals.map((petal) => easeOutBack((clock - petal.delay) / 260));
      shapePetals(dome, open);

      // The winding is shoved up into the hole and stays there.
      const push = easeOutBack(clock / 420);
      wad.scale.set(1, Math.max(0.001, 0.45 * push), 1);
      wad.position.y = planeY - discTag.length * 0.6;
      const heat = Math.max(0, 1 - clock / 2500);
      wadMaterial.emissiveIntensity = heat * heat * 0.8;

      for (const crust of crusts) {
        const t = Math.min(1, Math.max(0, (clock - crust.delay) / 1400));
        const s = t * (2 - t);
        crust.mesh.scale.set(
          Math.max(0.001, crust.scale.x * s),
          Math.max(0.001, crust.scale.y * s),
          Math.max(0.001, crust.scale.z * s),
        );
      }
      const runT = Math.min(1, Math.max(0, (clock - 700) / 3800));
      if (runT > 0) {
        run.visible = true;
        const length = runLength * runT;
        run.scale.set(1, Math.max(length, 0.001), 1);
        run.position.copy(runFrom).addScaledVector(runDir, length / 2);
        run.quaternion.setFromUnitVectors(new three.Vector3(0, 1, 0), runDir);
      }
    },
    dispose() {
      for (const item of disposables) item.dispose();
      root.parent?.remove(root);
      disc.visible = true;
    },
  };
}

/**
 * The LED's insides and how they die. The library LED is a lens with nothing in
 * it, so the die, its reflector cup, the anode post and the bond wire are built
 * here — at the moment the light goes out, which is the first moment you could
 * see into the lens anyway.
 */
export function createLedBurnout(three: Three, body: Obj3D): FamilyRupture | null {
  let lens: Mesh | null = null;
  for (const child of body.children) {
    const tag = casingOf(child);
    if (tag && tag.kind === "cylinder" && tag.opacity < 1) {
      lens = child as Mesh;
      break;
    }
  }
  if (!lens) return null;
  const lensTag = casingOf(lens) as CasingTag;
  const rng = seededRandom(Math.random() * 1000 + 3);
  const disposables: { dispose: () => void }[] = [];
  const root = new three.Group();
  body.add(root);

  const R = lensTag.radius;
  const floor = lens.position.y - lensTag.length / 2;
  const cupY = floor + lensTag.length * 0.42;
  const cupX = -R * 0.25;

  const metal = new three.MeshStandardMaterial({ color: "#c9ccd2", metalness: 0.9, roughness: 0.28 });
  disposables.push(metal);
  // Cathode: the post with the reflector cup on top.
  const anvilGeometry = new three.BoxGeometry(R * 0.32, cupY - floor, R * 0.12);
  anvilGeometry.translate(cupX, (floor + cupY) / 2, 0);
  const cupGeometry = new three.CylinderGeometry(R * 0.3, R * 0.17, R * 0.16, 18, 1, true);
  cupGeometry.translate(cupX, cupY + R * 0.08, 0);
  const cupFloor = new three.CircleGeometry(R * 0.17, 18);
  cupFloor.rotateX(-Math.PI / 2);
  cupFloor.translate(cupX, cupY + 0.002, 0);
  // Anode: a thin post beside it.
  const postTop = cupY + R * 0.22;
  const postX = R * 0.42;
  const postGeometry = new three.BoxGeometry(R * 0.12, postTop - floor, R * 0.08);
  postGeometry.translate(postX, (floor + postTop) / 2, 0);
  disposables.push(anvilGeometry, cupGeometry, cupFloor, postGeometry);
  const cupMaterial = metal.clone();
  cupMaterial.side = three.DoubleSide;
  disposables.push(cupMaterial);
  root.add(
    new three.Mesh(anvilGeometry, metal),
    new three.Mesh(cupGeometry, cupMaterial),
    new three.Mesh(cupFloor, cupMaterial),
    new three.Mesh(postGeometry, metal),
  );

  // The die: a speck of semiconductor in the bottom of the cup.
  const dieMaterial = new three.MeshStandardMaterial({
    color: "#3b3f4a",
    roughness: 0.4,
    metalness: 0.2,
    emissive: new three.Color("#ffffff"),
    emissiveIntensity: 0,
  });
  disposables.push(dieMaterial);
  const dieSize = R * 0.16;
  const dieGeometry = new three.BoxGeometry(dieSize, dieSize * 0.45, dieSize);
  dieGeometry.translate(cupX, cupY + dieSize * 0.25, 0);
  disposables.push(dieGeometry);
  root.add(new three.Mesh(dieGeometry, dieMaterial));

  // The burnt spot on the die, which is how a dead die looks under a loupe.
  const burnMaterial = new three.MeshStandardMaterial({ color: "#050403", roughness: 1 });
  disposables.push(burnMaterial);
  const burnGeometry = createLumpGeometry(three, dieSize * 0.32, 0.6, rng);
  burnGeometry.scale(1, 0.25, 1);
  burnGeometry.translate(cupX + (rng() - 0.5) * dieSize * 0.3, cupY + dieSize * 0.48, (rng() - 0.5) * dieSize * 0.3);
  disposables.push(burnGeometry);
  const burn = new three.Mesh(burnGeometry, burnMaterial);
  burn.visible = false;
  root.add(burn);

  // The bond wire, die to anode. It fuses near the die and the two ends pull
  // back into beads.
  const gold = new three.MeshStandardMaterial({ color: "#e6b84a", metalness: 1, roughness: 0.25 });
  disposables.push(gold);
  const start = new three.Vector3(cupX, cupY + dieSize * 0.5, 0);
  const end = new three.Vector3(postX, postTop, 0);
  const peak = new three.Vector3((cupX + postX) / 2, postTop + R * 0.35, 0);
  const wireCurve = new three.QuadraticBezierCurve3(start, peak, end);
  const breakAt = 0.18 + rng() * 0.2;
  const makeWire = (from: number, to: number) => {
    const points: import("three").Vector3[] = [];
    for (let i = 0; i <= 12; i += 1) points.push(wireCurve.getPoint(from + ((to - from) * i) / 12));
    const geometry = new three.TubeGeometry(new three.CatmullRomCurve3(points), 16, R * 0.012, 5, false);
    disposables.push(geometry);
    return new three.Mesh(geometry, gold);
  };
  const wholeWire = makeWire(0, 1);
  const stubA = makeWire(0, breakAt - 0.04);
  const stubB = makeWire(breakAt + 0.07, 1);
  stubA.visible = false;
  stubB.visible = false;
  const beadGeometry = new three.SphereGeometry(R * 0.028, 8, 6);
  disposables.push(beadGeometry);
  const beadA = new three.Mesh(beadGeometry, gold);
  const beadB = new three.Mesh(beadGeometry, gold);
  beadA.position.copy(wireCurve.getPoint(breakAt - 0.04));
  beadB.position.copy(wireCurve.getPoint(breakAt + 0.07));
  beadA.visible = false;
  beadB.visible = false;
  root.add(wholeWire, stubA, stubB, beadA, beadB);

  // The crack through the clear epoxy over the die: thin, glassy, irregular
  // sheets that run out from the cup in a few milliseconds.
  const crackMaterial = new three.MeshStandardMaterial({
    color: "#f4efe6",
    roughness: 0.08,
    metalness: 0,
    transparent: true,
    opacity: 0.42,
    side: three.DoubleSide,
    depthWrite: false,
  });
  disposables.push(crackMaterial);
  const cracks: Mesh[] = [];
  const crackCount = 2 + Math.floor(rng() * 2);
  for (let index = 0; index < crackCount; index += 1) {
    const geometry = createFragmentGeometry(three, {
      size: R * (0.32 + rng() * 0.22),
      thickness: 0.02,
      curl: (rng() - 0.5) * 0.6,
      outer: new three.Color("#ffffff"),
      inner: new three.Color("#ffffff"),
      rng,
    });
    disposables.push(geometry);
    const crack = new three.Mesh(geometry, crackMaterial);
    crack.position.set(cupX + (rng() - 0.3) * R * 0.3, cupY + R * (0.35 + rng() * 0.4), (rng() - 0.5) * R * 0.3);
    crack.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    crack.scale.setScalar(0.001);
    root.add(crack);
    cracks.push(crack);
  }

  return {
    update(_dt, sinceFail) {
      // White-hot for an instant as the junction goes, then dead.
      const flash = sinceFail < 160 ? 1 - sinceFail / 160 : 0;
      dieMaterial.emissiveIntensity = flash * 9;
      if (sinceFail > 60) {
        dieMaterial.color.set("#16161a");
        burn.visible = true;
      }
      const parted = sinceFail > 40;
      wholeWire.visible = !parted;
      stubA.visible = parted;
      stubB.visible = parted;
      beadA.visible = parted;
      beadB.visible = parted;
      const grow = Math.min(1, Math.max(0, (sinceFail - 30) / 140));
      for (const crack of cracks) {
        crack.scale.setScalar(Math.max(0.001, grow));
      }
    },
    dispose() {
      for (const item of disposables) item.dispose();
      root.parent?.remove(root);
    },
  };
}

/** The family's own rupture, or null when the generic kit carries it. */
export function createFamilyRupture(
  three: Three,
  family: string,
  body: Obj3D | null,
): FamilyRupture | null {
  if (!body) return null;
  if (family === "capacitor") return createCapacitorVent(three, body);
  if (family === "led") return createLedBurnout(three, body);
  return null;
}
