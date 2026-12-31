/**
 * Heat damage drawn INTO a part's surface, where it really happens.
 *
 * Before this, a part that overheated changed colour all at once: every
 * material on the body was lerped toward one brown and then one black, leads
 * included, evenly, from end to end. Nothing real burns like that, and it is
 * the single biggest reason a failed part read as "computer generated" rather
 * than as a burnt component. A real overload is LOCAL:
 *
 *   - a film resistor fails at a hot spot on its film (ROHM: current crowds
 *     under the trim groove, the element melts there and "the main body may
 *     crack"). The coating browns around that spot first, the colour bands
 *     go dark one by one as the brown spreads, and the middle ends up charred
 *     and cracked while the ends are still the factory colour.
 *   - an electrolytic heats from the winding out, and the damage collects at
 *     the vent end, where the pressure and the escaping electrolyte are.
 *   - an LED's encapsulant carbonises around the die, not across the lens
 *     (CALCE LED failure sites: encapsulant carbonization, lens cracking).
 *   - a blown glass fuse is clear at the ends and sooted in the middle, over
 *     the element that vaporised (glass "blackened, cloudy, or smeared with a
 *     dark metallic residue").
 *
 * So the damage here grows outward from a hot spot along a ragged, noisy front:
 * first toasted brown, then soot black with grey ash flecks, then a network of
 * cracks across the burnt coating that glow while the part underneath is still
 * hot. Glass and lenses cloud over in the same place instead of going opaque
 * all over.
 *
 * It is a patch on the part's existing MeshStandardMaterial (onBeforeCompile),
 * applied when the bench is BUILT with every amount at zero, so the program is
 * compiled before anything is under load and the moment a part fails costs no
 * shader compile. Every patched material shares one program per variant
 * (customProgramCacheKey). The noise is only evaluated where a part has any
 * damage at all, so a healthy bench pays a branch per pixel and nothing more.
 */

type Three = typeof import("three");
type StandardMaterial = import("three").MeshStandardMaterial;

/** Uniform values for one material. All amounts 0 → 1. */
export type DamageUniforms = {
  /** How far the damage front has spread from the hot spot. */
  uDmgSpread: { value: number };
  /** How far the damaged zone goes past brown into soot. */
  uDmgBurn: { value: number };
  /** How open the crack network across the burnt coating is. */
  uDmgCrack: { value: number };
  /** Heat still in the part: lights the cracks and the hot spot from inside. */
  uDmgGlow: { value: number };
  /** Glass and clear epoxy clouding over in the damaged zone. */
  uDmgCloud: { value: number };
  /**
   * 1 confines the part's own emissive (its heat glow) to the hot zone, so an
   * overheating resistor glows at its hot spot rather than evenly from end to
   * end, leads and all. 0 leaves emissive alone (an LED lens lighting up).
   */
  uDmgLocalGlow: { value: number };
  /** How much this surface takes the damage at all (tinned leads barely do). */
  uDmgTake: { value: number };
  uDmgSeed: { value: number };
  /** The hot spot, in the part's own (core) space. */
  uDmgHot: { value: import("three").Vector3 };
  /** Size of the part around the hot spot, per axis, in core space. */
  uDmgSize: { value: import("three").Vector3 };
  /** This mesh's placement inside the core, so every mesh shares one space. */
  uDmgMeshToCore: { value: import("three").Matrix4 };
  uDmgToast: { value: import("three").Color };
  uDmgSoot: { value: import("three").Color };
  uDmgAsh: { value: import("three").Color };
  uDmgEmber: { value: import("three").Color };
};

const VERTEX_HEAD = /* glsl */ `
uniform mat4 uDmgMeshToCore;
varying vec3 vDmgPos;
`;

const VERTEX_BODY = /* glsl */ `
vDmgPos = (uDmgMeshToCore * vec4(transformed, 1.0)).xyz;
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform float uDmgSpread;
uniform float uDmgBurn;
uniform float uDmgCrack;
uniform float uDmgGlow;
uniform float uDmgCloud;
uniform float uDmgLocalGlow;
uniform float uDmgTake;
uniform float uDmgSeed;
uniform vec3 uDmgHot;
uniform vec3 uDmgSize;
uniform vec3 uDmgToast;
uniform vec3 uDmgSoot;
uniform vec3 uDmgAsh;
uniform vec3 uDmgEmber;
varying vec3 vDmgPos;

float dmgHash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float dmgNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(dmgHash(i), dmgHash(i + vec3(1.0, 0.0, 0.0)), f.x),
        mix(dmgHash(i + vec3(0.0, 1.0, 0.0)), dmgHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
    mix(mix(dmgHash(i + vec3(0.0, 0.0, 1.0)), dmgHash(i + vec3(1.0, 0.0, 1.0)), f.x),
        mix(dmgHash(i + vec3(0.0, 1.0, 1.0)), dmgHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y),
    f.z);
}
float dmgFbm(vec3 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 3; i++) {
    sum += amp * dmgNoise(p);
    p = p * 2.07 + vec3(1.7, 9.2, 4.1);
    amp *= 0.5;
  }
  return sum;
}
// Distance to the nearest cell border: thin, branching, irregular lines,
// which is what a crazed coating looks like (rather than a grid or rings).
float dmgCellEdge(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  for (int z = -1; z <= 1; z++) {
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec3 g = vec3(float(x), float(y), float(z));
        vec3 o = vec3(dmgHash(i + g), dmgHash(i + g + 19.19), dmgHash(i + g + 47.47));
        vec3 r = g + o - f;
        float d = dot(r, r);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
      }
    }
  }
  return sqrt(d2) - sqrt(d1);
}
`;

const FRAGMENT_COLOR = /* glsl */ `
float dmgZone = 0.0;
float dmgLine = 0.0;
float dmgHotCore = 0.0;
if (uDmgTake > 0.001 && (uDmgSpread > 0.001 || uDmgCloud > 0.001 || uDmgGlow > 0.001)) {
  vec3 q = vDmgPos * 6.0 + vec3(uDmgSeed);
  float n = dmgFbm(q * 1.6);
  vec3 rel = (vDmgPos - uDmgHot) / max(uDmgSize, vec3(0.001));
  // The front is ragged: noise pushes it in and out by up to half the part.
  float d = length(rel) + (n - 0.5) * 0.95;
  float front = uDmgSpread * 1.55;
  dmgZone = (1.0 - smoothstep(front - 0.32, front + 0.04, d)) * step(0.001, uDmgSpread) * uDmgTake;
  dmgHotCore = (1.0 - smoothstep(0.0, 0.75, d)) * uDmgTake;

  vec3 col = diffuseColor.rgb;
  // Stage one: baked. Coatings toast unevenly, so the brown is mottled.
  float toast = smoothstep(0.0, 0.55, dmgZone);
  col = mix(col, uDmgToast * (0.7 + 0.6 * n), toast * 0.88);
  // Stage two: carbonised, from the inside of the zone outward.
  float soot = smoothstep(0.4, 0.95, dmgZone) * uDmgBurn;
  col = mix(col, uDmgSoot * (0.8 + 0.5 * dmgNoise(q * 3.1)), soot);
  // Ash: pale grey flecks left on the fully burnt surface.
  float fleck = smoothstep(0.74, 0.8, dmgNoise(q * 8.5 + 3.3));
  col = mix(col, uDmgAsh, fleck * soot * 0.75);

  // Only where the coating has actually burnt: the crack search is the
  // dearest thing here, and a phone should pay for it on the burn alone.
  if (uDmgCrack > 0.001 && dmgZone > 0.35) {
    float edge = dmgCellEdge(q * 0.9 + vec3(n * 1.4));
    float width = 0.015 + 0.07 * uDmgCrack;
    dmgLine = (1.0 - smoothstep(width * 0.4, width, edge)) * smoothstep(0.35, 0.8, dmgZone);
    col = mix(col, vec3(0.018, 0.012, 0.008), dmgLine);
  }

  diffuseColor.rgb = col;
  // Glass and clear epoxy: soot and residue deposit on the inside, in the
  // damaged zone, so the part clouds where it burnt and stays clear elsewhere.
  float cloud = uDmgCloud * max(dmgZone, dmgHotCore * 0.6);
  diffuseColor.rgb = mix(diffuseColor.rgb, uDmgSoot * 1.6, cloud * 0.85);
  diffuseColor.a = mix(diffuseColor.a, 1.0, cloud);
}
`;

const FRAGMENT_ROUGHNESS = /* glsl */ `
// Burnt coatings and soot are dead matte; a toasted lacquer loses its shine.
roughnessFactor = mix(roughnessFactor, 0.97, clamp(dmgZone * 1.1, 0.0, 1.0) * 0.9);
`;

const FRAGMENT_METALNESS = /* glsl */ `
metalnessFactor = mix(metalnessFactor, 0.0, dmgZone * uDmgBurn * 0.9);
`;

const FRAGMENT_EMISSIVE = /* glsl */ `
// Heat glow belongs to the hot spot, not to the whole part.
float dmgGlowMask = mix(1.0, clamp(dmgHotCore * 1.4, 0.0, 1.0), uDmgLocalGlow);
totalEmissiveRadiance *= dmgGlowMask;
// What is still glowing inside shows through the cracks and at the hot spot.
totalEmissiveRadiance += uDmgEmber * uDmgGlow * (dmgLine * 3.2 + dmgHotCore * dmgZone * 0.6);
`;

/** Build the uniform set for one material. Every amount starts at zero. */
export function createDamageUniforms(three: Three): DamageUniforms {
  return {
    uDmgSpread: { value: 0 },
    uDmgBurn: { value: 0 },
    uDmgCrack: { value: 0 },
    uDmgGlow: { value: 0 },
    uDmgCloud: { value: 0 },
    uDmgLocalGlow: { value: 0 },
    uDmgTake: { value: 1 },
    uDmgSeed: { value: Math.random() * 40 },
    uDmgHot: { value: new three.Vector3() },
    uDmgSize: { value: new three.Vector3(0.5, 0.5, 0.5) },
    uDmgMeshToCore: { value: new three.Matrix4() },
    // Toasted epoxy / lacquer. Colours from the part, not a cartoon brown.
    uDmgToast: { value: new three.Color("#6a3d17") },
    uDmgSoot: { value: new three.Color("#120d09") },
    uDmgAsh: { value: new three.Color("#8a8278") },
    uDmgEmber: { value: new three.Color("#ff5a12") },
  };
}

/**
 * Patch a material so it can show heat damage. Idempotent. Returns the uniform
 * set, which lives on `material.userData.damage` for the frame loop to drive.
 *
 * `deferred` keeps the part on its stock material until it actually takes
 * damage (see syncDamageShader). A healthy part then draws with the same
 * shader as the battery and the switch, which every GPU handles. On a Windows
 * laptop in the Microsoft Store app (Edge, Direct3D) the patched shader drew
 * parts dark until they glowed at their failure, so the patch only goes on
 * once there is damage to draw, and comes off for good if the GPU refuses it.
 */
export function applyDamageShader(
  three: Three,
  material: StandardMaterial,
  options: { deferred?: boolean } = {},
): DamageUniforms {
  const existing = material.userData.damage as DamageUniforms | undefined;
  if (existing) {
    if (!options.deferred) activateDamageShader(material);
    return existing;
  }
  const uniforms = createDamageUniforms(three);
  material.userData.damage = uniforms;
  if (!options.deferred) activateDamageShader(material);
  return uniforms;
}

/** True once a GPU has refused the patched shader: every part stays stock. */
let damageShaderRefused = false;
const patchedMaterials = new Set<StandardMaterial>();
const stockOnBeforeCompile = new WeakMap<StandardMaterial, StandardMaterial["onBeforeCompile"]>();
const stockCacheKey = new WeakMap<StandardMaterial, StandardMaterial["customProgramCacheKey"]>();

/** Puts the damage patch on a material that has its uniforms. */
export function activateDamageShader(material: StandardMaterial): boolean {
  const uniforms = material.userData.damage as DamageUniforms | undefined;
  if (!uniforms || damageShaderRefused) return false;
  if (material.userData.damageActive) return true;
  stockOnBeforeCompile.set(material, material.onBeforeCompile);
  stockCacheKey.set(material, material.customProgramCacheKey);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX_HEAD}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERTEX_BODY}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_HEAD}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${FRAGMENT_COLOR}`)
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>\n${FRAGMENT_ROUGHNESS}`,
      )
      .replace(
        "#include <metalnessmap_fragment>",
        `#include <metalnessmap_fragment>\n${FRAGMENT_METALNESS}`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>\n${FRAGMENT_EMISSIVE}`,
      );
  };
  material.customProgramCacheKey = () => DAMAGE_PROGRAM_KEY;
  material.userData.damageActive = true;
  material.needsUpdate = true;
  patchedMaterials.add(material);
  return true;
}

/** The program cache key every patched material shares. */
export const DAMAGE_PROGRAM_KEY = "ct3d-heat-damage-v1";

/** Is there any damage on this uniform set worth drawing? */
export function damageShowing(uniforms: DamageUniforms): boolean {
  return (
    uniforms.uDmgSpread.value > 0.001 ||
    uniforms.uDmgBurn.value > 0.001 ||
    uniforms.uDmgCrack.value > 0.001 ||
    uniforms.uDmgGlow.value > 0.001 ||
    uniforms.uDmgCloud.value > 0.001 ||
    uniforms.uDmgLocalGlow.value > 0.001
  );
}

/**
 * Called each frame after the frame loop has written a part's damage: puts the
 * patch on the first time the part shows any. It never comes off again on its
 * own, so a part is compiled at most once more in its life.
 */
export function syncDamageShader(materials: readonly StandardMaterial[]): void {
  if (damageShaderRefused) return;
  for (const material of materials) {
    if (material.userData.damageActive) continue;
    const uniforms = material.userData.damage as DamageUniforms | undefined;
    if (uniforms && damageShowing(uniforms)) activateDamageShader(material);
  }
}

/**
 * The GPU would not build the patched shader: take the patch off every part and
 * keep it off, so they draw with the stock shader. Their heat glow and failure
 * still show; only the painted-on burn is lost.
 */
export function refuseDamageShader(): void {
  damageShaderRefused = true;
  for (const material of patchedMaterials) {
    material.onBeforeCompile = stockOnBeforeCompile.get(material) ?? (() => undefined);
    const key = stockCacheKey.get(material);
    if (key) material.customProgramCacheKey = key;
    material.userData.damageActive = false;
    material.needsUpdate = true;
  }
  patchedMaterials.clear();
}

/** For tests. */
export function damageShaderIsRefused(): boolean {
  return damageShaderRefused;
}

/** For tests: forget a refusal. */
export function resetDamageShaderRefusal(): void {
  damageShaderRefused = false;
}

/**
 * Where a family's damage starts, as a fraction of the part's own extent.
 *
 * The point is placed in the part's bounding box: 0.5 is the middle, 1 is the
 * +axis end. These come from where each part really fails (see the header):
 * mid-film for a resistor, just off centre because the hot spot is the trim
 * groove and not the exact middle; the vent end of an electrolytic; the die
 * at the base of an LED's lens; the middle of a fuse's element.
 */
const HOT_SPOT: Record<string, [number, number, number]> = {
  resistor: [0.56, 0.5, 0.5],
  capacitor: [0.5, 0.9, 0.5],
  led: [0.5, 0.22, 0.5],
  fuse: [0.5, 0.5, 0.5],
  lamp: [0.5, 0.62, 0.5],
  diode: [0.48, 0.5, 0.5],
  zener_diode: [0.48, 0.5, 0.5],
  bjt: [0.5, 0.58, 0.5],
  mosfet: [0.5, 0.42, 0.5],
  ic: [0.5, 0.55, 0.5],
  opamp: [0.5, 0.55, 0.5],
  voltage_regulator: [0.5, 0.4, 0.5],
  battery: [0.5, 0.85, 0.5],
};

/** How much each kind of surface takes damage. Metal barely discolours. */
export function damageTakeFor(metalness: number): number {
  return metalness > 0.5 ? 0.22 : 1;
}

/**
 * Lay the hot spot and the part's size onto every damage material of one part.
 *
 * `core` is the part's body group; each mesh's placement inside it is written
 * into the uniform, so one hot spot reads continuously across the body, its
 * bands and its end caps instead of restarting on every primitive.
 */
export function placeDamage(
  three: Three,
  core: import("three").Object3D,
  family: string,
): void {
  const box = new three.Box3();
  const meshes: import("three").Mesh[] = [];
  core.updateMatrix();
  core.traverse((object) => {
    const mesh = object as import("three").Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const material = mesh.material as StandardMaterial;
    if (!material?.userData?.damage) return;
    meshes.push(mesh);
  });
  // The body is what burns; the leads and tinned caps are only along for the
  // ride, so they do not count toward where the middle of the part is.
  const isBody = (mesh: import("three").Mesh) =>
    (mesh.material as StandardMaterial).metalness <= 0.5;
  const bodyMeshes = meshes.some(isBody) ? meshes.filter(isBody) : meshes;
  for (const mesh of meshes) {
    mesh.updateMatrix();
  }
  for (const mesh of bodyMeshes) {
    mesh.geometry.computeBoundingBox();
    const local = mesh.geometry.boundingBox?.clone();
    if (!local) continue;
    // Meshes are direct children of the core; placement is the mesh matrix.
    local.applyMatrix4(mesh.matrix);
    box.union(local);
  }
  if (box.isEmpty()) return;
  const fraction = HOT_SPOT[family] ?? [0.5, 0.5, 0.5];
  const size = box.getSize(new three.Vector3());
  const hot = new three.Vector3(
    box.min.x + size.x * fraction[0],
    box.min.y + size.y * fraction[1],
    box.min.z + size.z * fraction[2],
  );
  // Damage spreads mostly along the part's length: half the longest side sets
  // the scale on every axis, so the front is a ball around the hot spot that
  // reaches the ends of a long part at full spread.
  const reach = Math.max(size.x, size.y, size.z) * 0.5;
  const scale = new three.Vector3(reach, reach, reach);
  for (const mesh of meshes) {
    const material = mesh.material as StandardMaterial;
    const uniforms = material.userData.damage as DamageUniforms;
    uniforms.uDmgHot.value.copy(hot);
    uniforms.uDmgSize.value.copy(scale);
    uniforms.uDmgMeshToCore.value.copy(mesh.matrix);
  }
}

/**
 * What the damage looks like at a point in a part's life. Pure, so it can be
 * tested: given how hot the part is (before) and how long it has been dead
 * (after), how far the burn has spread and how open the cracks are.
 *
 * @param heat      0 → 1 heat before failure (1 = at its limit), or null once failed
 * @param sinceMs   ms since the break, or null while still whole
 * @param char      how far this family carbonises (death signature `char`)
 * @param cracks    whether this family's body crazes (coatings, epoxy) at all
 * @param glass     whether its body is glass or clear epoxy (clouds instead of chars)
 */
export function damageAt(params: {
  heat: number | null;
  sinceMs: number | null;
  char: number;
  cracks: boolean;
  glass: boolean;
  hotAfter: boolean;
}): {
  spread: number;
  burn: number;
  crack: number;
  glow: number;
  cloud: number;
} {
  const { heat, sinceMs, char, cracks, glass, hotAfter } = params;
  if (sinceMs == null) {
    // Still whole: only browning, and only once it is past the point where a
    // real part starts to discolour (the old rule: half way to its limit).
    const h = Math.max(0, Math.min(1.25, heat ?? 0));
    const t = Math.max(0, (h - 0.5) / 0.5);
    return {
      spread: Math.min(t, 1) * 0.42,
      burn: Math.max(0, h - 0.95) * 1.4 * char,
      crack: 0,
      glow: 0,
      cloud: glass ? Math.min(t, 1) * 0.15 : 0,
    };
  }
  // After: the burn spreads quickly as it lets go, then slowly as it smoulders.
  const fast = Math.min(1, sinceMs / 900);
  const slow = Math.min(1, sinceMs / 5000);
  const spread = Math.min(1, 0.42 + fast * 0.38 + slow * 0.2) * Math.max(char, 0.35);
  const cool = Math.max(0, 1 - sinceMs / (hotAfter ? 7000 : 3200));
  return {
    spread: glass ? Math.max(spread, 0.6) : spread,
    burn: glass ? 0.4 : Math.min(1, 0.35 + fast * 0.65) * char,
    crack: cracks && !glass ? Math.min(1, sinceMs / 1400) : 0,
    glow: cool * cool,
    cloud: glass ? Math.min(1, 0.25 + fast * 0.75) : 0,
  };
}
