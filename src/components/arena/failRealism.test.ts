import { afterEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { damageAt } from "./damageShader";
import { createFragmentGeometry, raggedOutline, seededRandom } from "./fractureGeometry";
import {
  APPROACH_TIME_SCALE,
  BREAK_MS,
  MOMENT_LEAD_MS,
  SETTLE_MS,
  STRAIN_MS,
  approachMoment,
  breakRate,
  cancelApproach,
  easeSweep,
  startScaledTicker,
  breakTimeOf,
  clockScale,
  currentMoment,
  resetMoments,
  strikeMoment,
  tickMoments,
} from "./failMoment";
import { isMatchup, randomMatchup, whichGoesFirst } from "./arenaRandom";
import { BLOWOUT_BY_FAMILY } from "./failureFx";

describe("heat damage grows from the hot spot, not all at once", () => {
  const base = { char: 0.9, cracks: true, glass: false, hotAfter: false };

  it("a part well under its limit is unmarked", () => {
    const d = damageAt({ ...base, heat: 0.3, sinceMs: null });
    expect(d.spread).toBe(0);
    expect(d.burn).toBe(0);
  });

  it("browns before it fails, but does not crack or burn through", () => {
    const d = damageAt({ ...base, heat: 1, sinceMs: null });
    expect(d.spread).toBeGreaterThan(0);
    expect(d.crack).toBe(0);
    expect(d.glow).toBe(0);
  });

  it("after the break the burn spreads further, crazes, and cools", () => {
    const early = damageAt({ ...base, heat: null, sinceMs: 100 });
    const late = damageAt({ ...base, heat: null, sinceMs: 6000 });
    expect(late.spread).toBeGreaterThan(early.spread);
    expect(late.crack).toBeGreaterThan(early.crack);
    expect(late.glow).toBeLessThan(early.glow);
  });

  it("glass clouds instead of charring or cracking", () => {
    const d = damageAt({ ...base, glass: true, heat: null, sinceMs: 2000 });
    expect(d.cloud).toBeGreaterThan(0.5);
    expect(d.crack).toBe(0);
  });
});

describe("broken pieces are not repeated shapes", () => {
  it("no two outlines are the same and none is regular", () => {
    const rng = seededRandom(42);
    const outlines = Array.from({ length: 12 }, () => raggedOutline(rng));
    const keys = new Set(outlines.map((outline) => JSON.stringify(outline)));
    expect(keys.size).toBe(outlines.length);
    for (const outline of outlines) {
      const radii = outline.map(([x, z]) => Math.hypot(x, z));
      expect(Math.max(...radii) - Math.min(...radii)).toBeGreaterThan(0.05);
    }
  });

  it("a fragment carries the outside finish on one face and the inside on the rest", () => {
    const geometry = createFragmentGeometry(THREE, {
      size: 0.1,
      thickness: 0.4,
      curl: 0.3,
      outer: new THREE.Color("#ff0000"),
      inner: new THREE.Color("#0000ff"),
      rng: seededRandom(7),
    });
    const colors = geometry.getAttribute("color");
    let red = 0;
    let blue = 0;
    for (let index = 0; index < colors.count; index += 1) {
      if (colors.getX(index) > 0.9) red += 1;
      if (colors.getZ(index) > 0.9) blue += 1;
    }
    expect(red).toBeGreaterThan(0);
    expect(blue).toBeGreaterThan(red);
  });

  it("an electrolytic throws paper and foil, not fire and sparks", () => {
    // Chemi-con / Panasonic: the vent releases electrolyte vapour, "not smoke".
    expect(BLOWOUT_BY_FAMILY.capacitor.debris).toBe("confetti");
    expect(BLOWOUT_BY_FAMILY.capacitor.flameMs).toBe(0);
    expect(BLOWOUT_BY_FAMILY.capacitor.sparks).toBe(0);
  });
});

describe("the fail moment runs AutoMotive3D's beats", () => {
  afterEach(() => resetMoments());

  it("slows the run while the camera is on its way, then holds it for the shot", () => {
    expect(clockScale(0)).toBe(1);
    approachMoment("r1", 0);
    expect(clockScale(100)).toBe(APPROACH_TIME_SCALE);
    strikeMoment("r1", 1000);
    expect(clockScale(1100)).toBe(0);
  });

  it("the part breaks only after the camera lands and the strain has played", () => {
    approachMoment("r1", 0);
    strikeMoment("r1", 1000);
    expect(breakTimeOf("r1")).toBe(MOMENT_LEAD_MS + STRAIN_MS);
    const moment = currentMoment();
    expect(moment?.endAt).toBe(MOMENT_LEAD_MS + STRAIN_MS + BREAK_MS + SETTLE_MS);
  });

  it("a part that goes without an approach still gets the whole shot", () => {
    strikeMoment("c1", 500);
    expect(breakTimeOf("c1")).toBe(500 + MOMENT_LEAD_MS + STRAIN_MS);
  });

  it("parts that go together each get their own shot, in turn", () => {
    strikeMoment("a", 0);
    strikeMoment("b", 10);
    expect(currentMoment()?.id).toBe("a");
    const end = currentMoment()?.endAt ?? 0;
    tickMoments(end + 1);
    expect(currentMoment()).toBeNull();
    tickMoments(end + 2000);
    expect(currentMoment()?.id).toBe("b");
  });

  it("plays the break at speed, then slows to watch it", () => {
    expect(breakRate(100)).toBe(1);
    expect(breakRate(BREAK_MS + 500)).toBeLessThan(0.5);
  });
});

describe("part vs part deals one kind, maker against maker", () => {
  const pool = [
    { id: "a", label: "A", action: "component", builderType: "resistor", initialProperties: { manufacturer: "Vishay" } },
    { id: "b", label: "B", action: "component", builderType: "resistor", initialProperties: { manufacturer: "Yageo" } },
    { id: "c", label: "C", action: "component", builderType: "led", initialProperties: { manufacturer: "Cree" } },
    { id: "d", label: "D", action: "component", builderType: "led", initialProperties: { manufacturer: "Osram" } },
    { id: "e", label: "E", action: "component", builderType: "diode" },
  ] as unknown as Parameters<typeof randomMatchup>[0];

  it("every part dealt is the same kind, and only real makers' parts are dealt", () => {
    for (let seed = 1; seed < 20; seed += 1) {
      const matchup = randomMatchup(pool, 3, seededRandom(seed));
      expect(matchup.length).toBe(2);
      expect(isMatchup(matchup.map((action) => action.builderType))).toBe(true);
      expect(matchup.some((action) => action.builderType === "diode")).toBe(false);
    }
  });

  it("reads the question it answers", () => {
    expect(whichGoesFirst(["A", "B"])).toBe("Which goes first: A, B");
  });
});

describe("the damage patch lands in the standard material's shader", () => {
  it("finds every anchor it hooks into", async () => {
    const { applyDamageShader } = await import("./damageShader");
    const material = new THREE.MeshStandardMaterial();
    applyDamageShader(THREE, material);
    const shader = {
      uniforms: {} as Record<string, unknown>,
      vertexShader: THREE.ShaderLib.physical.vertexShader,
      fragmentShader: THREE.ShaderLib.physical.fragmentShader,
    };
    material.onBeforeCompile(shader as never, undefined as never);
    expect(shader.vertexShader).toContain("vDmgPos = (uDmgMeshToCore");
    expect(shader.fragmentShader).toContain("float dmgZone = 0.0;");
    expect(shader.fragmentShader).toContain("roughnessFactor = mix(roughnessFactor, 0.97");
    expect(shader.fragmentShader).toContain("metalnessFactor = mix(metalnessFactor, 0.0");
    expect(shader.fragmentShader).toContain("totalEmissiveRadiance *= dmgGlowMask;");
    expect(shader.uniforms.uDmgSpread).toBeTruthy();
    expect(material.customProgramCacheKey()).toBe("ct3d-heat-damage-v1");
  });
});

describe("a healthy part keeps its stock shader", () => {
  it("puts the damage patch on only once the part shows damage", async () => {
    const { applyDamageShader, syncDamageShader, resetDamageShaderRefusal } = await import("./damageShader");
    resetDamageShaderRefusal();
    const material = new THREE.MeshStandardMaterial();
    const stockKey = material.customProgramCacheKey();
    const uniforms = applyDamageShader(THREE, material, { deferred: true });
    syncDamageShader([material]);
    expect(material.userData.damageActive).toBeFalsy();
    expect(material.customProgramCacheKey()).toBe(stockKey);
    uniforms.uDmgSpread.value = 0.2;
    syncDamageShader([material]);
    expect(material.userData.damageActive).toBe(true);
    expect(material.customProgramCacheKey()).toBe("ct3d-heat-damage-v1");
  });

  it("takes the patch off every part, for good, when the GPU refuses it", async () => {
    const { applyDamageShader, syncDamageShader, refuseDamageShader, damageShaderIsRefused, resetDamageShaderRefusal } =
      await import("./damageShader");
    resetDamageShaderRefusal();
    const burning = new THREE.MeshStandardMaterial();
    const stockKey = burning.customProgramCacheKey();
    applyDamageShader(THREE, burning);
    expect(burning.customProgramCacheKey()).toBe("ct3d-heat-damage-v1");
    refuseDamageShader();
    expect(damageShaderIsRefused()).toBe(true);
    expect(burning.userData.damageActive).toBe(false);
    expect(burning.customProgramCacheKey()).toBe(stockKey);
    const later = new THREE.MeshStandardMaterial();
    const uniforms = applyDamageShader(THREE, later, { deferred: true });
    uniforms.uDmgSpread.value = 1;
    syncDamageShader([later]);
    expect(later.userData.damageActive).toBeFalsy();
    resetDamageShaderRefusal();
  });
});

describe("the two failures with a shape of their own", () => {
  /** A body built the way the arena builds one: primitives tagged with their casing. */
  function bodyFrom(type: "capacitor" | "led"): THREE.Group {
    const body = new THREE.Group();
    const add = (
      kind: "cylinder" | "sphere",
      radius: number,
      length: number,
      y: number,
      color: string,
      opacity = 1,
    ) => {
      const geometry =
        kind === "cylinder"
          ? new THREE.CylinderGeometry(radius, radius, length, 16)
          : new THREE.SphereGeometry(radius, 16, 12);
      const mesh = new THREE.Mesh(
        geometry,
        new THREE.MeshStandardMaterial({ color, transparent: opacity < 1, opacity }),
      );
      mesh.position.set(0, y, 0);
      mesh.userData.casing = { kind, radius, length, axis: [0, 1, 0], color, opacity, finish: "plastic" };
      body.add(mesh);
      return mesh;
    };
    if (type === "capacitor") {
      add("cylinder", 0.4, 0.8, 0, "#2C5F8D");
      add("cylinder", 0.35, 0.05, 0.45, "#1A1A1A");
    } else {
      add("cylinder", 0.35, 0.5, 0.3, "#FF4444", 0.7);
      add("sphere", 0.35, 0.7, 0.6, "#FF4444", 0.7);
    }
    return body;
  }

  it("an electrolytic tears its top open and leaves the can whole", async () => {
    const { createCapacitorVent, findVentDisc } = await import("./familyRupture");
    const body = bodyFrom("capacitor");
    const found = findVentDisc(body);
    expect(found).not.toBeNull();
    const vent = createCapacitorVent(THREE, body);
    expect(vent).not.toBeNull();
    // The scored top is replaced by the torn one; the can is untouched.
    expect(found?.disc.visible).toBe(false);
    expect(found?.can.visible).toBe(true);
    for (const at of [0, 60, 300, 1500, 5000]) vent?.update(16, at);
    vent?.dispose();
    expect(found?.disc.visible).toBe(true);
  });

  it("a ceramic disc has no vent to tear", async () => {
    const { createFamilyRupture } = await import("./familyRupture");
    const body = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.15, 16), new THREE.MeshStandardMaterial());
    disc.userData.casing = { kind: "cylinder", radius: 0.5, length: 0.15, axis: [0, 0, 1], color: "#E8B76C", opacity: 1 };
    body.add(disc);
    expect(createFamilyRupture(THREE, "capacitor", body)).toBeNull();
  });

  it("an LED dies inside its lens and throws nothing", async () => {
    const { createFamilyRupture } = await import("./familyRupture");
    const body = bodyFrom("led");
    const before = body.children.length;
    const burnout = createFamilyRupture(THREE, "led", body);
    expect(burnout).not.toBeNull();
    // The lens is still there: nothing of the package is hidden.
    expect(body.children.slice(0, before).every((child) => child.visible)).toBe(true);
    for (const at of [0, 50, 100, 400, 3000]) burnout?.update(16, at);
    burnout?.dispose();
    expect(body.children.length).toBe(before);
  });

  it("other families keep the generic failure", async () => {
    const { createFamilyRupture } = await import("./familyRupture");
    expect(createFamilyRupture(THREE, "resistor", new THREE.Group())).toBeNull();
    expect(createFamilyRupture(THREE, "led", null)).toBeNull();
  });
});

describe("the hot spot sits where the part really fails", () => {
  it("an electrolytic's damage starts at its vent end", async () => {
    const { applyDamageShader, placeDamage } = await import("./damageShader");
    const core = new THREE.Group();
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.8, 16), new THREE.MeshStandardMaterial());
    const lead = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.4, 8), new THREE.MeshStandardMaterial({ metalness: 0.9 }));
    lead.position.y = -0.6;
    core.add(can, lead);
    const canDamage = applyDamageShader(THREE, can.material as THREE.MeshStandardMaterial);
    applyDamageShader(THREE, lead.material as THREE.MeshStandardMaterial);
    placeDamage(THREE, core, "capacitor");
    // The leads do not count toward where the body is: 0.9 of the can's height.
    expect(canDamage.uDmgHot.value.y).toBeCloseTo(0.32, 2);
    expect(canDamage.uDmgSize.value.x).toBeCloseTo(0.4, 2);
  });
});

describe("the bench clock follows the moment", () => {
  afterEach(() => {
    resetMoments();
    vi.useRealTimers();
  });

  it("ticks at full pace, then not at all while a failure is on screen", () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance"] });
    let ticks = 0;
    const stop = startScaledTicker(100, () => {
      ticks += 1;
    });
    vi.advanceTimersByTime(1000);
    const running = ticks;
    expect(running).toBeGreaterThanOrEqual(8);
    strikeMoment("r1", performance.now());
    vi.advanceTimersByTime(1000);
    expect(ticks).toBe(running);
    stop();
  });

  it("backs out of an approach that never breaks", () => {
    approachMoment("r1", 0);
    cancelApproach();
    expect(currentMoment()).toBeNull();
    expect(easeSweep(0)).toBe(0);
    expect(easeSweep(1)).toBeCloseTo(1);
  });
});
