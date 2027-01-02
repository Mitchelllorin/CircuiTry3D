/**
 * CircuiTry3D — DETAILS, the way a set of prints has them (pure logic, no three.js).
 *
 * The same feature as ThePrints3D's and AutoMotive3D's details, so the three apps
 * work the same way (Mitchell, 1 Jan 2027: details like a set of prints, plus
 * "zoom in on a certain area and get the detail of it anyway no matter where it
 * is"). The design and the wording here are Claude's.
 *
 *  - A BUBBLE on each kind of part: the detail number over its sheet (D1, D2…).
 *    Parts that are the same (same type, same value) share one bubble, marked
 *    TYP. with how many there are, at the copy furthest from the others.
 *  - SECTION LINES A and B cross the board. A section cuts the circuit there and
 *    numbers the parts the cut passes through.
 *  - Open a part's detail and the camera closes in on it; its keynotes are what it
 *    is made of (ComponentCompositions), numbered, at the edge of the screen.
 *  - TAP ANY SPOT and that spot gets a detail of its own: the parts round it.
 *
 * Nothing is typed in: it is all read off the circuit as drawn.
 *
 * Parts come in as { id, type, name, tag, value, box: { min:[x,y,z], max:[x,y,z] } }.
 * Browser: window.PrintDetails. Node/vitest: module.exports.
 */
(function (global) {
  "use strict";

  const PER_SHEET = 6;
  const SPOT_HALF = 1.6;
  const MAX_KEYNOTES = 10;

  const sheetFor = (n) => `D${Math.floor((n - 1) / PER_SHEET) + 1}`;
  const centre = (b) => [0, 1, 2].map((i) => (b.min[i] + b.max[i]) / 2);
  const overlaps = (a, b) => [0, 1, 2].every((i) => a.min[i] <= b.max[i] && a.max[i] >= b.min[i]);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  function unionBox(boxes) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    boxes.forEach((b) => {
      for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], b.min[i]); max[i] = Math.max(max[i], b.max[i]); }
    });
    return { min, max };
  }

  const padBox = (b, p) => ({ min: b.min.map((v) => v - p), max: b.max.map((v) => v + p) });

  function spotBox(p) {
    // Tall on purpose: a tap can land on a part's hit area or nameplate well above
    // the part itself, and the board is flat, so height says little about "near".
    return { min: [p[0] - SPOT_HALF, p[1] - 3, p[2] - SPOT_HALF], max: [p[0] + SPOT_HALF, p[1] + 2, p[2] + SPOT_HALF] };
  }

  /** The parts that count as "the same" share a bubble: same type, same value. */
  const groupKey = (p) => `${p.type}:${p.value == null ? "" : p.value}`;

  /**
   * One instance per group, the one furthest from the instances already chosen,
   * so the bubbles spread over the board instead of bunching at one corner.
   */
  function spreadOut(groups) {
    const picked = [];
    return groups.map((g) => {
      let best = g.parts[0];
      let bestD = -1;
      g.parts.forEach((p) => {
        const c = centre(p.box);
        const d = picked.length ? Math.min(...picked.map((q) => dist(q, c))) : 0;
        if (d > bestD) { bestD = d; best = p; }
      });
      picked.push(centre(best.box));
      return { ...g, at: best, count: g.parts.length, typical: g.parts.length > 1 };
    });
  }

  /** The bubbles: one per kind of part, in the order the parts were built. */
  function partCallouts(parts) {
    const groups = [];
    const byKey = new Map();
    parts.forEach((p) => {
      const k = groupKey(p);
      if (!byKey.has(k)) { byKey.set(k, { key: k, parts: [] }); groups.push(byKey.get(k)); }
      byKey.get(k).parts.push(p);
    });
    return spreadOut(groups).map((g, i) => {
      const n = i + 1;
      const c = centre(g.at.box);
      const title = g.at.value ? `${g.at.name} ${g.at.value}` : g.at.name;
      return {
        id: `part:${g.key}`,
        kind: "part",
        mark: String(n),
        sheet: sheetFor(n),
        title,
        type: g.at.type,
        partId: g.at.id,
        tag: g.at.tag,
        count: g.count,
        typical: g.typical,
        at: [c[0], g.at.box.max[1] + 0.35, c[2]],
        box: padBox(g.at.box, 0.25),
      };
    });
  }

  /**
   * Sections A and B: one across the board along x, one along z, through the
   * middle of the circuit. Each cut keeps the half beyond the line.
   */
  function sections(parts) {
    if (!parts.length) return [];
    const all = unionBox(parts.map((p) => p.box));
    const c = centre(all);
    const y = all.min[1];
    const pad = 0.8;
    const cut = (mark, axis) => {
      const other = axis === 0 ? 2 : 0;
      const at = [c[0], y, c[2]];
      const end = [c[0], y, c[2]];
      at[other] = all.min[other] - pad;
      end[other] = all.max[other] + pad;
      // three.js keeps what lies on the normal's side of a clipping plane
      // (normal·p + constant >= 0): here everything beyond c[axis], so the camera,
      // on the near side, looks at the cut face.
      const normal = [0, 0, 0];
      normal[axis] = 1;
      const dir = axis === 0 ? [1, 0.75, 0.35] : [0.35, 0.75, 1];
      return {
        id: `section:${mark}`,
        kind: "section",
        mark,
        sheet: "S1",
        title: `Section ${mark}`,
        at,
        end,
        plane: { normal, constant: -c[axis] },
        axis,
        cutAt: c[axis],
        dir,
        box: padBox(all, 0.4),
      };
    };
    return [cut("A", 0), cut("B", 2)];
  }

  /** The parts a section's cut passes through, nearest the middle of the board first. */
  function crossedBy(section, parts) {
    const a = section.axis;
    const hit = parts.filter((p) => p.box.min[a] <= section.cutAt && p.box.max[a] >= section.cutAt);
    const mid = centre(section.box);
    return hit.sort((p, q) => dist(centre(p.box), mid) - dist(centre(q.box), mid));
  }

  /** Numbered keynotes on the parts in a box, nearest its middle first. */
  function keynotesOn(list) {
    return list.slice(0, MAX_KEYNOTES).map((p, i) => {
      const c = centre(p.box);
      return { n: i + 1, text: p.tag ? `${p.tag} ${p.name}` : p.name, at: [c[0], p.box.max[1] + 0.15, c[2]] };
    });
  }

  function partsIn(box, parts) {
    const mid = centre(box);
    return parts.filter((p) => overlaps(box, p.box)).sort((p, q) => dist(centre(p.box), mid) - dist(centre(q.box), mid));
  }

  /** What a part is made of, as keynotes (no marks on the model: there is no geometry for them). */
  function madeOf(type, compositions) {
    const comp = compositions && typeof compositions.getComponentComposition === "function"
      ? compositions.getComponentComposition(type) : null;
    if (!comp || !comp.subComponents || !comp.subComponents.length) return [];
    return comp.subComponents.slice(0, MAX_KEYNOTES).map((s, i) => ({ n: i + 1, text: s.name, at: null }));
  }

  /** A detail at any spot: the parts round the point that was tapped. */
  function spotCallout(point, n, parts) {
    const box = spotBox(point);
    const near = partsIn(box, parts);
    const first = near[0];
    return {
      id: `spot:${point.map((v) => v.toFixed(1)).join(",")}`,
      kind: "spot",
      mark: String(n),
      sheet: sheetFor(n),
      title: first ? `At ${first.tag || first.name}` : "Detail",
      count: 1,
      typical: false,
      at: [point[0], point[1] + 0.3, point[2]],
      box,
    };
  }

  /** What an open detail shows: its frame, its cut (sections only) and its keynotes. */
  function openCallout(c, parts, compositions) {
    if (c.kind === "section") {
      return { ...c, frame: c.box, cut: c.plane, keynotes: keynotesOn(crossedBy(c, parts)), listTitle: "Cut through" };
    }
    if (c.kind === "part") {
      const part = parts.find((p) => p.id === c.partId);
      const frame = part ? padBox(part.box, 0.6) : c.box;
      return { ...c, frame, cut: null, keynotes: madeOf(c.type, compositions), listTitle: "Made of" };
    }
    return { ...c, frame: c.box, cut: null, keynotes: keynotesOn(partsIn(c.box, parts)), listTitle: "Parts here" };
  }

  const PrintDetails = {
    PER_SHEET, sheetFor, centre, overlaps, unionBox, padBox, spotBox, groupKey, spreadOut,
    partCallouts, sections, crossedBy, keynotesOn, partsIn, madeOf, spotCallout, openCallout,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = PrintDetails;
  } else {
    global.PrintDetails = PrintDetails;
  }
}(typeof globalThis !== "undefined" ? globalThis : typeof window !== "undefined" ? window : this));
