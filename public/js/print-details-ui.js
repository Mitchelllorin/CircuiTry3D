/**
 * CircuiTry3D — DETAILS in the workspace (the scene half of js/print-details.js).
 *
 * Loaded after the workspace script, so it reads the workspace's own globals:
 * components, wires, junctions, camera, renderer, cameraTarget, cameraDistance,
 * cameraAngleX, cameraAngleY, updateCameraPosition, expandByDrawn, screenToWorld,
 * viewInsets. The host turns it on with the builder action "set-details".
 *
 * With Details on, the nameplates give way to detail bubbles (the number over its
 * sheet) and section lines A and B cross the board. Tap a bubble and the camera
 * closes in on that part, the rest of the board steps out of the way, and what
 * the part is made of is listed at the edge. Tap a section mark and the circuit
 * is cut there, with the parts the cut passes through numbered. Tap any other
 * spot and it gets a detail of its own. Back puts everything as it was.
 *
 * While Details is on the board is read-only (orbit and zoom still work), so a
 * tap opens a detail instead of picking up a part.
 */
(function () {
  "use strict";
  const PD = window.PrintDetails;
  if (!PD) return;

  // Plain names for the part types (the bubble's title and the keynotes).
  const NAMES = {
    battery: "Battery", resistor: "Resistor", led: "LED", switch: "Switch", capacitor: "Capacitor",
    "capacitor-ceramic": "Ceramic capacitor", inductor: "Inductor", diode: "Diode", "zener-diode": "Zener diode",
    photodiode: "Photodiode", thermistor: "Thermistor", crystal: "Crystal", bjt: "Transistor",
    "bjt-npn": "NPN transistor", "bjt-pnp": "PNP transistor", darlington: "Darlington transistor",
    mosfet: "MOSFET", fuse: "Fuse", potentiometer: "Potentiometer", lamp: "Lamp", ground: "Ground",
    ac_source: "AC source", motor: "Motor", speaker: "Speaker", opamp: "Op amp", transformer: "Transformer",
    relay: "Relay", "voltage-regulator": "Voltage regulator", "flux-capacitor": "Flux capacitor",
  };
  const nameOf = (type) => NAMES[type] || String(type || "Part").replace(/[-_]/g, " ").replace(/^./, (c) => c.toUpperCase());

  const state = {
    on: false,
    open: null,          // the open detail (PD.openCallout result)
    hidden: [],          // objects stepped out of the way, to put back
    spots: [],           // details made by a tap, in the order they were made
    parts: [],
    callouts: [],
    sections: [],
    marks: [],           // [{ el, p, callout }]
    keynoteMarks: [],
    tween: null,
    shownHow: false,
  };

  // ── DOM ────────────────────────────────────────────────────────────────────
  const css = document.createElement("style");
  css.textContent = `
    body.pd-on .component-label-floating { display: none !important; }
    .pd-layer { position: fixed; inset: 0; pointer-events: none; z-index: 10; }
    .pd-bubble { position: absolute; left: 0; top: 0; width: 48px; height: 48px; margin: -24px 0 0 -24px;
      display: flex; align-items: center; justify-content: center; background: none; border: 0; padding: 0;
      pointer-events: auto; cursor: pointer; transition: opacity .12s; }
    .pd-bubble:active { opacity: .7; }
    .pd-ring { width: 34px; height: 34px; border-radius: 50%; border: 1.6px solid #fff; display: flex; flex-direction: column;
      align-items: center; justify-content: center; color: #fff; font: 700 11px/1 Inter, system-ui, sans-serif;
      background: rgba(6, 16, 34, .55); backdrop-filter: blur(3px); -webkit-backdrop-filter: blur(3px);
      box-shadow: 0 1px 4px rgba(0,0,0,.6); position: relative; }
    .pd-ring::before { content: ""; position: absolute; left: 5px; right: 5px; top: 50%; border-top: 1px solid rgba(255,255,255,.85); }
    .pd-ring > span { display: block; padding: 2px 0; }
    .pd-sheet { font-size: 9px; font-weight: 600; opacity: .9; }
    .pd-typ { position: absolute; top: 100%; margin-top: 1px; left: 50%; transform: translateX(-50%); font: 700 9px/1 Inter, system-ui, sans-serif;
      color: #fff; text-shadow: 0 1px 3px #000, 0 0 2px #000; letter-spacing: .04em; white-space: nowrap; }
    .pd-section .pd-ring { border-color: #58a6ff; color: #cfe3ff; }
    .pd-keynote { position: absolute; left: 0; top: 0; width: 22px; height: 22px; margin: -11px 0 0 -11px; border-radius: 50%;
      border: 1.4px solid #ffd166; color: #ffd166; font: 700 11px/19px Inter, system-ui, sans-serif; text-align: center;
      background: rgba(6, 16, 34, .55); text-shadow: 0 1px 2px #000; }
    .pd-card { position: fixed; pointer-events: auto; color: #fff; font: 500 13px/1.35 Inter, system-ui, sans-serif;
      text-shadow: 0 1px 3px #000, 0 0 2px #000; max-width: min(64vw, 280px); }
    .pd-card__head { display: flex; align-items: center; gap: 10px; }
    .pd-card__head .pd-ring { flex: none; }
    .pd-card__title { font-weight: 700; }
    .pd-card__back { margin-left: 4px; min-width: 48px; min-height: 48px; background: none; border: 0; color: #8ec5ff;
      font: 700 13px/1 Inter, system-ui, sans-serif; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
    .pd-card__listhead { margin: 2px 0 2px; font-size: 11px; letter-spacing: .06em; text-transform: uppercase; opacity: .8; }
    .pd-card ol { margin: 0; padding: 0; list-style: none; max-height: 30vh; overflow: auto; }
    .pd-card li { display: flex; gap: 8px; padding: 1px 0; }
    .pd-card li b { color: #ffd166; min-width: 16px; text-align: right; }
    .pd-hint { position: fixed; pointer-events: none; color: #fff; font: 600 12px/1.2 Inter, system-ui, sans-serif;
      text-shadow: 0 1px 3px #000, 0 0 2px #000; }
  `;
  document.head.appendChild(css);
  const layer = document.createElement("div");
  layer.className = "pd-layer";
  layer.setAttribute("aria-hidden", "false");
  const card = document.createElement("div");
  card.className = "pd-card";
  card.hidden = true;
  const hint = document.createElement("div");
  hint.className = "pd-hint";
  hint.textContent = "Tap a bubble or any spot";
  hint.hidden = true;
  document.body.appendChild(layer);
  document.body.appendChild(card);
  document.body.appendChild(hint);

  const ring = (mark, sheet) => `<span class="pd-ring"><span>${mark}</span><span class="pd-sheet">${sheet}</span></span>`;

  // ── Reading the circuit ────────────────────────────────────────────────────
  function readParts() {
    if (typeof components === "undefined") return [];
    const out = [];
    components.forEach((c) => {
      if (!c || !c.mesh) return;
      const b = new THREE.Box3();
      expandByDrawn(b, c.mesh);
      if (b.isEmpty()) return;
      let value = null;
      try { value = typeof c.getValueTextAndColor === "function" ? (c.getValueTextAndColor().text || null) : null; } catch (e) { value = null; }
      let tag = "";
      try { tag = typeof c.getComponentIdentifier === "function" ? c.getComponentIdentifier() : ""; } catch (e) { tag = ""; }
      out.push({ id: c.id, type: c.type, name: nameOf(c.type), tag, value, box: { min: b.min.toArray(), max: b.max.toArray() }, ref: c });
    });
    return out;
  }

  function rebuild() {
    state.parts = readParts();
    state.callouts = PD.partCallouts(state.parts);
    state.sections = PD.sections(state.parts);
    drawMarks();
  }

  // ── Marks on screen ────────────────────────────────────────────────────────
  function clearMarks() {
    layer.innerHTML = "";
    state.marks = [];
    state.keynoteMarks = [];
  }

  function bubble(c, p, cls) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = `pd-bubble${cls ? " " + cls : ""}`;
    el.innerHTML = ring(c.mark, c.sheet) + (c.typical ? `<span class="pd-typ">TYP.${c.count > 1 ? " " + c.count : ""}</span>` : "");
    el.setAttribute("aria-label", c.kind === "section"
      ? `${c.title}, sheet ${c.sheet}: cut the circuit here`
      : `Detail ${c.mark} on sheet ${c.sheet}: ${c.title}${c.typical ? `, typical at ${c.count}` : ""}`);
    el.title = c.title;
    // A tap on a bubble is not a tap on the board behind it.
    ["pointerdown", "mousedown", "touchstart"].forEach((t) => el.addEventListener(t, (e) => e.stopPropagation(), { passive: true }));
    el.addEventListener("click", (e) => { e.stopPropagation(); openDetail(c); });
    layer.appendChild(el);
    state.marks.push({ el, p, callout: c });
  }

  function drawMarks() {
    clearMarks();
    if (!state.on) return;
    if (state.open) {
      state.open.keynotes.forEach((k) => {
        if (!k.at) return;
        const el = document.createElement("span");
        el.className = "pd-keynote";
        el.textContent = String(k.n);
        el.title = k.text;
        layer.appendChild(el);
        state.keynoteMarks.push({ el, p: k.at });
      });
      return;
    }
    // Section marks first: the detail bubbles step up out of their way.
    state.sections.forEach((s) => { bubble(s, s.at, "pd-section"); bubble(s, s.end, "pd-section"); });
    state.callouts.concat(state.spots).forEach((c) => bubble(c, c.at));
  }

  const V = new THREE.Vector3();
  function project(p, rect) {
    V.set(p[0], p[1], p[2]).project(camera);
    return { x: rect.left + ((V.x + 1) / 2) * rect.width, y: rect.top + ((1 - V.y) / 2) * rect.height, behind: V.z > 1 };
  }

  // Nothing on top of anything: a mark that would land on one already placed is
  // lifted a step at a time until it is clear, and kept whole at the side edges.
  function place(list, rect, minPx, stepPx, keepWhole) {
    const placed = [];
    list.forEach((m) => {
      const s = project(m.p, rect);
      // A bubble past the side edge is drawn just inside it, so it can still be
      // tapped; a keynote number there is left off (it is still in the list).
      if (s.behind || (!keepWhole && (s.x < rect.left + 12 || s.x > rect.right - 12))) { m.el.style.visibility = "hidden"; return; }
      const x0 = Math.min(rect.right - 18, Math.max(rect.left + 18, s.x));
      // Taken: the nearest clear spot round it, up first, then the sides, then below.
      const top = keepWhole ? rect.top + rect.height * 0.14 : rect.top;
      const free = (px, py) => px >= rect.left + 18 && px <= rect.right - 18 && py >= top && py <= rect.bottom - 18
        && !placed.some(([qx, qy]) => Math.hypot(qx - px, qy - py) < minPx);
      let x = x0, y = s.y;
      if (!free(x, y)) {
        search: for (let r = 1; r <= 5; r++) {
          for (const [ox, oy] of [[0, -1], [1, 0], [-1, 0], [1, -1], [-1, -1], [0, 1], [1, 1], [-1, 1]]) {
            if (free(x0 + ox * r * stepPx, s.y + oy * r * stepPx)) { x = x0 + ox * r * stepPx; y = s.y + oy * r * stepPx; break search; }
          }
        }
      }
      placed.push([x, y]);
      m.el.style.visibility = "";
      m.el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    });
  }

  let lines = [];
  function drawSectionLines() {
    lines.forEach((l) => { scene.remove(l); l.geometry.dispose(); l.material.dispose(); });
    lines = [];
    if (!state.on || state.open) return;
    state.sections.forEach((s) => {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...s.at), new THREE.Vector3(...s.end)]);
      const m = new THREE.LineDashedMaterial({ color: 0x58a6ff, dashSize: 0.35, gapSize: 0.22, depthTest: false, transparent: true });
      const l = new THREE.Line(g, m);
      l.computeLineDistances();
      l.renderOrder = 998;
      l.raycast = () => {};
      l.userData.isPrintDetail = true;
      scene.add(l);
      lines.push(l);
    });
  }

  function placeCardAndHint() {
    const ins = (typeof viewInsets !== "undefined" && viewInsets) || { top: 0, bottom: 0, left: 0, right: 0 };
    // The perimeter: bottom left, inside the rails and above the host's sheet.
    const left = Math.max(80, (ins.left || 0) + 12);
    const bottom = (ins.bottom || 0) + 14;
    card.style.left = `${left}px`;
    card.style.bottom = `${bottom}px`;
    hint.style.left = `${left}px`;
    hint.style.bottom = `${bottom}px`;
  }

  // Called by the workspace's frame loop, after the nameplates have been placed.
  function frame() {
    if (!state.on || !renderer) return;
    const rect = renderer.domElement.getBoundingClientRect();
    if (state.open) place(state.keynoteMarks, rect, 22, 22, false);
    else place(state.marks, rect, 44, 46, true);
  }

  // ── Opening and closing a detail ──────────────────────────────────────────
  function stepAside(frameBox) {
    const box = new THREE.Box3(new THREE.Vector3(...frameBox.min), new THREE.Vector3(...frameBox.max));
    const hide = (obj) => { if (obj && obj.visible) { obj.visible = false; state.hidden.push(obj); } };
    components.forEach((c) => {
      if (!c.mesh) return;
      const b = new THREE.Box3();
      expandByDrawn(b, c.mesh);
      if (!b.intersectsBox(box)) hide(c.mesh);
    });
    (typeof junctions !== "undefined" ? junctions : []).forEach((j) => {
      if (j.mesh && !box.containsPoint(j.mesh.getWorldPosition(new THREE.Vector3()))) hide(j.mesh);
    });
    (typeof wires !== "undefined" ? wires : []).forEach((w) => {
      const g = w.wireGroup || w.mesh;
      if (!g) return;
      const b = new THREE.Box3().setFromObject(g);
      if (!b.intersectsBox(box)) hide(g);
    });
  }

  function putBack() {
    state.hidden.forEach((o) => { o.visible = true; });
    state.hidden = [];
    if (renderer) renderer.clippingPlanes = [];
  }

  function moveCamera(to, ms) {
    if (state.tween) cancelAnimationFrame(state.tween);
    const from = { ax: cameraAngleX, ay: cameraAngleY, d: cameraDistance, t: cameraTarget.clone() };
    // Turn the short way round.
    let dax = to.ax - from.ax;
    dax = ((dax + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    const start = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - start) / ms);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      cameraAngleX = from.ax + dax * e;
      cameraAngleY = from.ay + (to.ay - from.ay) * e;
      cameraDistance = from.d + (to.d - from.d) * e;
      cameraTarget.lerpVectors(from.t, to.t, e);
      updateCameraPosition();
      state.tween = k < 1 ? requestAnimationFrame(step) : null;
    };
    state.tween = requestAnimationFrame(step);
  }

  // The distance at which the whole box fits inside the free part of the screen.
  function fitDistance(box, ax, ay) {
    const el = renderer.domElement;
    const W = el.clientWidth || window.innerWidth || 1;
    const H = el.clientHeight || window.innerHeight || 1;
    const ins = viewInsets || {};
    const freeW = Math.max(W * 0.4, W - 2 * Math.min(76, W * 0.2) - (ins.left || 0) - (ins.right || 0));
    // The card takes the bottom of the screen: keep the detail above it.
    const freeH = Math.max(H * 0.3, H - (ins.top || 0) - (ins.bottom || 0) - H * 0.28);
    const tanHalf = Math.tan((camera.fov * Math.PI / 180) / 2);
    const tanV = tanHalf * (freeH / H) * 0.86;
    const tanH = tanHalf * (W / H) * (freeW / W) * 0.86;
    const back = new THREE.Vector3(Math.cos(ay) * Math.cos(ax), Math.sin(ay), Math.cos(ay) * Math.sin(ax)).normalize();
    const fwd = back.clone().negate();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
    const c = box.getCenter(new THREE.Vector3());
    const p = new THREE.Vector3();
    let d = 0;
    for (let i = 0; i < 8; i++) {
      p.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(c);
      const depth = p.dot(back);
      d = Math.max(d, Math.abs(p.dot(right)) / tanH + depth, Math.abs(p.dot(up)) / tanV + depth);
    }
    return Math.max(1.2, Math.min(typeof ZOOM_MAX !== "undefined" ? ZOOM_MAX : 100, d));
  }

  function openDetail(c) {
    if (!state.on) return;
    putBack();
    state.home = state.home || { ax: cameraAngleX, ay: cameraAngleY, d: cameraDistance, t: cameraTarget.clone() };
    const open = PD.openCallout(c, state.parts, window.ComponentCompositions);
    state.open = open;
    state.shownHow = true;
    const box = new THREE.Box3(new THREE.Vector3(...open.frame.min), new THREE.Vector3(...open.frame.max));
    let ax = cameraAngleX;
    let ay = Math.max(0.45, Math.min(1.1, cameraAngleY));
    if (open.cut) {
      const n = new THREE.Vector3(...open.cut.normal);
      renderer.localClippingEnabled = true;
      renderer.clippingPlanes = [new THREE.Plane(n, open.cut.constant)];
      // Look at the cut face from the side that was cut away, a little from above.
      ax = c.axis === 0 ? Math.PI - 0.4 : -Math.PI / 2 + 0.4;
      ay = 0.5;
    } else {
      stepAside(open.frame);
    }
    moveCamera({ ax, ay, d: fitDistance(box, ax, ay), t: box.getCenter(new THREE.Vector3()) }, 700);
    drawSectionLines();
    drawMarks();
    drawCard();
    notify();
  }

  function closeDetail() {
    putBack();
    state.open = null;
    if (state.home) { moveCamera(state.home, 600); state.home = null; }
    drawSectionLines();
    drawMarks();
    drawCard();
    notify();
  }

  function drawCard() {
    placeCardAndHint();
    hint.hidden = !state.on || !!state.open || state.shownHow;
    const o = state.open;
    card.hidden = !o;
    if (!o) { card.innerHTML = ""; return; }
    const typ = o.typical ? ` · TYP. at ${o.count}` : "";
    const list = o.keynotes.length
      ? `<div class="pd-card__listhead">${o.listTitle}</div><ol aria-label="Keynotes">${o.keynotes.map((k) => `<li><b>${k.n}</b><span>${k.text}</span></li>`).join("")}</ol>`
      : "";
    card.innerHTML = `<div class="pd-card__head">${ring(o.mark, o.sheet)}<span class="pd-card__title">${o.title}${typ}</span>`
      + `<button type="button" class="pd-card__back" aria-label="Close ${o.kind === "section" ? o.title : "detail " + o.mark}">Back</button></div>${list}`;
    card.querySelector(".pd-card__back").addEventListener("click", closeDetail);
  }

  function notify() {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: "legacy:details-state", payload: { on: state.on, open: state.open ? state.open.title : null } }, "*");
      }
    } catch (e) { /* the host may be gone */ }
  }

  function setOn(on) {
    on = !!on;
    try { console.info("[Details] set", on); } catch (e) { /* no console */ }
    if (on === state.on) return;
    state.on = on;
    document.body.classList.toggle("pd-on", on);
    if (!on) {
      if (state.open) closeDetail();
      state.spots = [];
      clearMarks();
      drawSectionLines();
      drawCard();
      notify();
      return;
    }
    rebuild();
    drawSectionLines();
    drawCard();
    notify();
    // The idle show lets go of the parts on the next frame: read them again then.
    setTimeout(() => { if (state.on && !state.open) { rebuild(); drawSectionLines(); } }, 400);
  }

  // ── Tap any spot ───────────────────────────────────────────────────────────
  const downs = new Map();
  let multi = false;
  function onDown(e) {
    downs.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp });
    if (downs.size > 1) multi = true;
  }
  function onUp(e) {
    const d = downs.get(e.pointerId);
    downs.delete(e.pointerId);
    const wasMulti = multi;
    if (downs.size === 0) multi = false;
    const why = (r) => { state.lastTap = r; };
    if (!state.on || state.open || !d || wasMulti) return why(!d ? "no press seen" : "not now");
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8 || e.timeStamp - d.t > 450) return why("a drag, not a tap");
    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    const rc = new THREE.Raycaster();
    rc.setFromCamera(ndc, camera);
    const meshes = components.map((c) => c.mesh).filter(Boolean);
    const hit = rc.intersectObjects(meshes, true).find((h) => h.object.visible);
    let p = hit ? hit.point : (typeof screenToWorld === "function" ? screenToWorld(e.clientX, e.clientY) : null);
    if (!p) return why("missed the board");
    // A tap on bare board, away from every part, has nothing to show.
    if (!PD.partsIn(PD.spotBox([p.x, p.y, p.z]), state.parts).length) return why(`bare board at ${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}${hit ? " (on " + hit.object.type + ")" : ""}`);
    why("opened");
    const c = PD.spotCallout([p.x, p.y, p.z], state.callouts.length + state.spots.length + 1, state.parts);
    state.spots = state.spots.filter((s) => s.id !== c.id).concat([c]).slice(-24);
    openDetail(c);
  }

  function hookCanvas() {
    if (typeof renderer === "undefined" || !renderer || !renderer.domElement) { setTimeout(hookCanvas, 300); return; }
    const el = renderer.domElement;
    el.addEventListener("pointerdown", onDown, { passive: true });
    el.addEventListener("pointerup", onUp, { passive: true });
    el.addEventListener("pointercancel", (e) => { downs.delete(e.pointerId); if (downs.size === 0) multi = false; }, { passive: true });
  }
  hookCanvas();

  window.addEventListener("resize", () => { if (state.on) drawCard(); });

  window.PrintDetailsUI = {
    active: () => state.on,
    setOn,
    frame,
    rebuild: () => { if (state.on && !state.open) { rebuild(); drawSectionLines(); } },
    // For the picture checks and the film: what is on screen, in words.
    state: () => ({
      on: state.on,
      bubbles: state.marks.map((m) => m.el.getAttribute("aria-label")),
      detail: state.open ? { kind: state.open.kind, mark: state.open.mark, sheet: state.open.sheet, title: state.open.title,
        count: state.open.count, keynotes: state.open.keynotes.map((k) => `${k.n} ${k.text}`) } : null,
    }),
    close: closeDetail,
    debug: () => ({ on: state.on, parts: state.parts.length, callouts: state.callouts.length, sections: state.sections.length, marks: state.marks.length,
      components: typeof components !== "undefined" ? components.length : -1, lastTap: state.lastTap || null,
      partBoxes: state.parts.map((q) => `${q.tag} ${q.box.min.map((v) => v.toFixed(1))}..${q.box.max.map((v) => v.toFixed(1))}`) }),
  };
}());
