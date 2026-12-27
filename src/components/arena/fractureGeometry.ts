/**
 * Broken pieces that look broken.
 *
 * The debris used to be TetrahedronGeometry, squashed: every fragment off every
 * part was the same four-faced pyramid at a different scale, and that is what
 * "perfect parts" meant when Mitchell looked at a failure. Real fracture has no
 * repeated shape. A piece of a cracked coating is a thin, curved flake with a
 * ragged outline; a piece of an epoxy package is a chunk with one smooth outer
 * face (the moulded surface) and rough broken faces everywhere else; the
 * confetti a vented can throws is torn paper and foil.
 *
 * Everything here is built from one irregular outline:
 *
 *   - a random polygon of 5 to 9 points at uneven radii (no two pieces alike)
 *   - extruded to a thickness that is itself uneven across the piece
 *   - bent, for a piece that came off something round
 *   - coloured per face: the OUTER face carries the part's own finish, the
 *     broken faces carry what the inside is made of (ceramic white under a
 *     resistor's paint, grey epoxy under a black package)
 *
 * Non-indexed with flat normals, so every facet catches the light on its own:
 * a fragment's edges glinting as it tumbles is most of why it reads as solid.
 */

type Three = typeof import("three");

/** A small deterministic generator, so a test or a replay can repeat a break. */
export function seededRandom(seed: number): () => number {
  let state = (Math.floor(seed * 2654435761) >>> 0) || 1;
  return () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}

export type FragmentShape = {
  /** Rough radius of the piece, world units. */
  size: number;
  /** Thickness as a fraction of size: 0.08 is a flake, 0.6 a chunk. */
  thickness: number;
  /** Bend across the piece (0 = flat). A flake off a cylinder curls. */
  curl: number;
  /** The part's finish, on the face that was the outside. */
  outer: import("three").Color;
  /** What the broken faces show. */
  inner: import("three").Color;
  rng: () => number;
};

/**
 * The outline every piece is cut from: a ragged polygon, never regular.
 * Exported for tests.
 */
export function raggedOutline(rng: () => number, points?: number): [number, number][] {
  const count = points ?? 5 + Math.floor(rng() * 5);
  const out: [number, number][] = [];
  // Uneven angular steps, so the corners are not evenly spaced either.
  const steps: number[] = [];
  let total = 0;
  for (let index = 0; index < count; index += 1) {
    const step = 0.55 + rng() * 0.9;
    steps.push(step);
    total += step;
  }
  let angle = rng() * Math.PI * 2;
  for (let index = 0; index < count; index += 1) {
    angle += (steps[index] / total) * Math.PI * 2;
    // Elongated: real fragments are seldom round.
    const radius = 0.45 + rng() * 0.6;
    out.push([Math.cos(angle) * radius * 1.25, Math.sin(angle) * radius * 0.8]);
  }
  return out;
}

/** Build one fragment. The geometry carries vertex colours (outer vs broken). */
export function createFragmentGeometry(
  three: Three,
  shape: FragmentShape,
): import("three").BufferGeometry {
  const { size, thickness, curl, outer, inner, rng } = shape;
  const outline = raggedOutline(rng);
  const n = outline.length;
  const half = (thickness * size) / 2;
  // Each corner gets its own thickness, so the broken edge is not a clean band.
  const topY = outline.map(() => half * (0.6 + rng() * 0.8));
  const botY = outline.map(() => -half * (0.6 + rng() * 0.8));
  const bend = (x: number, z: number) => curl * (x * x + z * z * 0.3) * size;

  const positions: number[] = [];
  const colors: number[] = [];
  const push = (x: number, y: number, z: number, color: import("three").Color) => {
    positions.push(x * size, y + bend(x, z), z * size);
    colors.push(color.r, color.g, color.b);
  };

  // A slightly darker, uneven outer face: soot catches on the outside of a
  // piece that came off a burning part.
  const outerTint = outer.clone();
  const innerTint = inner.clone();
  const centreTop = half * 1.05;
  const centreBot = -half * 1.05;
  for (let index = 0; index < n; index += 1) {
    const next = (index + 1) % n;
    const [ax, az] = outline[index];
    const [bx, bz] = outline[next];
    // Outer face: a fan from the centre.
    push(0, centreTop, 0, outerTint);
    push(bx, topY[next], bz, outerTint);
    push(ax, topY[index], az, outerTint);
    // Broken face underneath.
    push(0, centreBot, 0, innerTint);
    push(ax, botY[index], az, innerTint);
    push(bx, botY[next], bz, innerTint);
    // Broken edge.
    push(ax, topY[index], az, innerTint);
    push(bx, topY[next], bz, innerTint);
    push(bx, botY[next], bz, innerTint);
    push(ax, topY[index], az, innerTint);
    push(bx, botY[next], bz, innerTint);
    push(ax, botY[index], az, innerTint);
  }

  const geometry = new three.BufferGeometry();
  geometry.setAttribute("position", new three.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new three.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * A torn flap: the outline of a piece of sheet that is still attached along
 * one edge — the lip of a crack, the petal of a split vent. Laid out in the XZ
 * plane with the attached edge along X at z = 0 and the free edge out toward
 * +Z, so a caller hinges it by rotating about X.
 *
 * `points` is the outline in that plane. The torn edges are jagged; the
 * attached edge is left straight because it did not tear.
 */
export function jaggedEdge(
  rng: () => number,
  from: [number, number],
  to: [number, number],
  segments: number,
  roughness: number,
): [number, number][] {
  const out: [number, number][] = [];
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const length = Math.hypot(dx, dz) || 1;
  const nx = -dz / length;
  const nz = dx / length;
  for (let index = 1; index < segments; index += 1) {
    const t = index / segments;
    // Tears wander more in the middle of a run than at its ends.
    const swing = (rng() - 0.5) * roughness * length * Math.sin(t * Math.PI);
    out.push([from[0] + dx * t + nx * swing, from[1] + dz * t + nz * swing]);
  }
  return out;
}

/**
 * An irregular lump: a low sphere pushed in and out by a hash of each vertex's
 * position. Position-keyed rather than index-keyed, so the seam vertices that
 * SphereGeometry duplicates move together and the surface stays closed.
 */
export function createLumpGeometry(
  three: Three,
  radius: number,
  roughness: number,
  rng: () => number,
): import("three").BufferGeometry {
  const geometry = new three.SphereGeometry(1, 10, 7);
  const position = geometry.getAttribute("position");
  const offsets = new Map<string, number>();
  const salt = rng() * 1000;
  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index);
    const y = position.getY(index);
    const z = position.getZ(index);
    const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
    let push = offsets.get(key);
    if (push === undefined) {
      const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + salt) * 43758.5453;
      push = 1 + ((h - Math.floor(h)) - 0.5) * roughness;
      offsets.set(key, push);
    }
    position.setXYZ(index, x * radius * push, y * radius * push, z * radius * push);
  }
  geometry.computeVertexNormals();
  return geometry;
}
