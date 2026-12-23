// The idle show. The one thing that must be true: it is a LIE told to the GPU.
// component.position and the save payload must be identical before, during and
// after, and any touch puts every part, light and the camera back at once.
import { openBuilder, ws } from './_harness.mjs';

const R = [];
const check = (name, pass, detail) => { R.push(pass); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ' - ' + detail : ''}`); };
const { browser, page, logs } = await openBuilder({ gpu: true });
const f = ws(page);

// One of each special part as well, so their powers are exercised.
await f.evaluate(() => {
  Object.keys(window.NoveltyParts.PARTS).forEach((type, i) => {
    const c = new Component(type, new THREE.Vector3(-4 + i * 2, 0, i % 2 ? -7 : 7));
    components.push(c); scene.add(c.mesh);
  });
});
const snap = () => f.evaluate(() => {
  const r = (v) => v.toArray().slice(0, 4).map((n) => +(+n).toFixed(3));
  return {
    dancing: window.__ct3dIdle.dancing, now: window.__ct3dShow()?.now ?? null,
    payload: JSON.stringify(components.map((c) => ({ type: c.type, position: c.position.toArray(), rotation: c.rotation, properties: c.properties, n: c.componentNumber, id: c.id }))),
    mesh: JSON.stringify(components.map((c) => [r(c.mesh.position), r(c.mesh.quaternion), r(c.mesh.scale), c.mesh.visible, c.mesh.children.filter((o) => o.visible).length])),
    lights: JSON.stringify(scene.children.filter((o) => o.isLight).map((l) => [l.intensity, r(l.position)])),
    camera: JSON.stringify([camera.fov, !!(camera.view && camera.view.enabled)]),
    scene: scene.children.length, veil: document.querySelectorAll('.idle-show-veil').length,
    plates: components.filter((c) => c.labelDiv && c.labelDiv.style.display !== 'none').length,
    shapes: components.map((c) => c.mesh.children.filter((o) => o.isMesh && !o.userData.isSelectionBox && !o.userData.isConnectionPoint).length),
  };
});
const before = await snap();
check('parts.visible', before.shapes.every((n) => n > 0), `every part has a model: ${before.shapes.join(',')}`);

await f.evaluate(() => window.__ct3dShowNow());
await page.waitForTimeout(400);
const cast = (await snap()).now?.cast ?? 0;
check('show.starts', cast === 9, `${cast} in the cast`);
const seen = []; let drift = 0, plates = 0;
for (let turn = 0; turn < cast; turn++) {
  for (const t of [1.2, 4, 7, 9.5]) {
    await f.evaluate(([turn, t]) => { const s = window.__ct3dShow(); s.seek(turn, t - 0.4); let n = performance.now(); for (let i = 0; i < 12; i++) s.update((n += 33)); }, [turn, t]);
    const sm = await snap();
    if (sm.payload !== before.payload) drift++;
    plates += sm.plates;
    if (t === 4) seen.push(`${sm.now.type}:${sm.now.dance}`);
  }
}
check('show.everyone', new Set(seen.map((s) => s.split(':')[0])).size === cast, seen.join('  '));
check('show.save-untouched', drift === 0, drift ? `payload changed on ${drift} samples` : 'the file you would save is identical throughout');
check('show.no-plates', plates === 0, 'no readouts bouncing about');

const fps = await f.evaluate(() => new Promise((res) => { window.__ct3dShow().seek(0, 3); let n = 0; const t0 = performance.now(); const go = () => { n++; performance.now() - t0 < 3000 ? requestAnimationFrame(go) : res(n / 3); }; go(); }));
console.log(`      frame rate while dancing: ${fps.toFixed(0)} fps`);

await f.evaluate(() => document.dispatchEvent(new Event('pointerdown')));
await page.waitForTimeout(120);
const after = await snap();
for (const k of ['mesh', 'payload', 'lights', 'camera', 'scene', 'veil']) check(`home.${k}`, after[k] === before[k], after[k] === before[k] ? 'back as it was' : `${String(before[k]).slice(0, 160)} -> ${String(after[k]).slice(0, 160)}`);
check('home.stopped', !after.dancing && after.plates === before.plates, `${after.plates} of ${before.plates} plates back`);
const errs = logs.filter((l) => l.type === 'pageerror' || l.type === 'weberror');
check('console.clean', errs.length === 0, errs[0]?.text ?? 'no page errors');
await browser.close();
console.log(`\n${R.filter(Boolean).length}/${R.length} passed`);
process.exit(R.every(Boolean) ? 0 : 1);
