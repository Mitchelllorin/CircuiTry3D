#!/usr/bin/env node
/**
 * Films the idle show (public/js/idle-show.js) from the real app build.
 *
 * Opens the workspace (legacy.html) on its own, lets the showcase circuit load,
 * starts the show, and steps the page clock one frame at a time, so a slow
 * software GPU costs time and nothing else: every clip comes out an even frame
 * rate. Only the 3D canvas is kept on screen (and the show's own veil).
 *
 *   node scripts/film-idle-show.mjs --url http://127.0.0.1:4173/ --plan scripts/film-plan.json --out film
 *
 * The plan is a list of shots:
 *   { "id": "turn0", "turn": 0, "from": 0, "to": 12.6, "fps": 30 }          a clip
 *   { "id": "stills", "turns": [0,1,2], "at": [2, 5, 8], "still": true }    PNGs
 */
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const args = process.argv.slice(2);
const flag = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const URL_ = flag('--url', 'http://127.0.0.1:4173/');
const OUT = flag('--out', 'film');
const plan = JSON.parse(readFileSync(flag('--plan', 'scripts/film-plan.json'), 'utf8'));
const W = plan.width || 405, H = plan.height || 720, DPR = plan.dpr || (1080 / 405);
mkdirSync(OUT, { recursive: true });
const log = (...m) => console.log(...m);

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const ctx = await browser.newContext({
  viewport: { width: W, height: H }, deviceScaleFactor: DPR, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36',
});
await ctx.addInitScript(() => {
  try { localStorage.setItem('circuitry3d:circuit-sweep:dismissed:v1', '1'); } catch {}
  // The film clock. Until __filmStart() the page runs in real time; after it,
  // animation frames run only when __filmStep(ms) says so, and performance.now()
  // reads the film's time, so every frame is exactly 1/fps apart however long the
  // software renderer takes to draw it.
  const realNow = performance.now.bind(performance), realRaf = window.requestAnimationFrame.bind(window);
  let film = null, queue = [];
  performance.now = () => (film == null ? realNow() : film);
  window.requestAnimationFrame = (cb) => { if (film == null) return realRaf(cb); queue.push(cb); return queue.length; };
  window.__filmStart = () => { film = realNow(); };
  window.__filmStep = (ms) => { film += ms; const run = queue; queue = []; run.forEach((cb) => { try { cb(film); } catch (e) { console.error(e); } }); };
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });

await page.goto(new URL('legacy.html' + (plan.query || ''), URL_).href, { waitUntil: 'domcontentloaded', timeout: 180000 });

// Let the workspace boot and the showcase circuit load, on the page's own clock.
let ready = false;
for (let i = 0; i < 240 && !ready; i++) {
  await page.waitForTimeout(500);
  ready = await page.evaluate(() => typeof renderer !== 'undefined' && renderer && typeof components !== 'undefined' &&
    components.length > 0 && !!window.IdleShow).catch(() => false);
}
if (!ready) {
  log('workspace never came up with parts; errors:', errors.slice(0, 8));
  await page.screenshot({ path: join(OUT, 'boot-failed.png') });
  await browser.close();
  process.exit(1);
}
await page.waitForTimeout(3000);
await page.evaluate((n) => { window.__noLine = n; window.__filmStart(); }, !!plan.noLine);
const step = async (ms, n = 2) => { for (let i = 0; i < n; i++) await page.evaluate((d) => window.__filmStep(d), ms / n); };
for (let i = 0; i < 30; i++) await step(1000 / 30);

// Keep only the 3D canvas and the show's veil on screen.
await page.evaluate(() => {
  const keep = new Set([renderer.domElement]);
  for (let e = renderer.domElement; e; e = e.parentElement) keep.add(e);
  document.querySelectorAll('body *').forEach((el) => {
    if (keep.has(el) || el.classList.contains('idle-show-veil') || renderer.domElement.contains(el)) return;
    if ([...keep].some((k) => el.contains(k))) return;
    el.style.setProperty('visibility', 'hidden', 'important');
  });
  const s = document.createElement('style');
  s.textContent = '.idle-show-veil{visibility:visible!important}';
  document.head.appendChild(s);
});

const cast = await page.evaluate(() => components.map((c) => c.type));
log('cast on the board:', cast.join(', '));
log('canvas', JSON.stringify(await page.evaluate(() => [renderer.domElement.width, renderer.domElement.height, renderer.getPixelRatio()])));
// "finale" in a plan means the turn where they all dance together.
const turnOf = (v) => (v === 'finale' ? cast.length : Number(v));

await page.evaluate(() => window.__ct3dShowNow());
for (let i = 0; i < 20; i++) {
  await step(50);
  if (await page.evaluate(() => !!(window.__ct3dShow() && window.__ct3dShow().running))) break;
}
const info = await page.evaluate(() => window.__ct3dShow() && window.__ct3dShow().now);
log('show:', JSON.stringify(info));
if (!info) { log('show did not start', errors.slice(0, 8)); await browser.close(); process.exit(1); }

/**
 * One frame straight off the WebGL canvas, rendered on demand so nothing else on
 * the page (panels, menus) can get in front of it, with the show's own veil
 * (the house lights going down) painted over it the way the page draws it.
 */
const shoot = async (file) => {
  const url = await page.evaluate(() => {
    renderer.render(scene, camera);
    const src = renderer.domElement, W = src.width, H = src.height;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    const veil = document.querySelector('.idle-show-veil');
    const op = veil ? Number(veil.style.opacity || 0) : 0;
    if (op > 0) {
      const k = W / src.clientWidth;
      const at = (veil.dataset.at || '').match(/(-?[\d.]+)px (-?[\d.]+)px/);
      const x = at ? Number(at[1]) * k : W / 2, y = at ? Number(at[2]) * k : H / 2;
      const vmin = Math.min(innerWidth, innerHeight) / 100 * k;
      g.save();
      g.globalAlpha = op;
      g.translate(x, y);
      g.scale(78 / 92, 1);
      const r = g.createRadialGradient(0, 0, 0, 0, 0, 92 * vmin);
      [[0, 0], [0.48, 0.08], [0.82, 0.62], [1, 0.8]].forEach(([s, a]) => r.addColorStop(s, `rgba(4,6,16,${a})`));
      g.fillStyle = r;
      g.fillRect(-W * 3, -H * 3, W * 6, H * 6);
      g.restore();
    }
    // The show's line, drawn where the page puts it.
    const line = document.querySelector('.idle-show-line');
    const lo = line ? Number(line.style.opacity || 0) : 0;
    if (lo > 0 && line.textContent && !window.__noLine) {
      const k = W / src.clientWidth, cs = getComputedStyle(line), box = line.getBoundingClientRect();
      g.save();
      g.globalAlpha = lo;
      g.font = `${cs.fontWeight} ${parseFloat(cs.fontSize) * k}px ${cs.fontFamily}`;
      g.textAlign = 'center';
      g.textBaseline = 'top';
      g.fillStyle = '#fff';
      g.shadowColor = 'rgba(0,0,0,0.85)';
      g.shadowBlur = 10 * k;
      g.shadowOffsetY = 2 * k;
      g.fillText(line.textContent, (box.left + box.width / 2) * k, box.top * k, box.width * k);
      g.restore();
    }
    return c.toDataURL('image/png');
  });
  writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
};
const manifest = [];

async function seekTo(turn, at) {
  // Seek a little early and play into the moment, so the camera has caught up.
  const lead = Math.min(at, 1.2);
  await page.evaluate(([turn, t]) => window.__ct3dShow().seek(turn, t), [turn, at - lead]);
  const steps = Math.round(lead * 30);
  for (let i = 0; i < steps; i++) await step(1000 / 30);
}

for (const shot of plan.shots) {
  if (shot.still) {
    for (const turn of shot.turns.map(turnOf)) {
      for (const at of shot.at) {
        await seekTo(turn, at);
        const now = await page.evaluate(() => window.__ct3dShow().now);
        const file = join(OUT, `${shot.id}-t${turn}-${String(at).replace('.', '_')}.png`);
        await shoot(file);
        manifest.push({ file, turn, at, type: now && now.type, dance: now && now.dance, line: now && now.line });
        log('  still', file, now && now.type, now && now.dance);
      }
    }
    continue;
  }
  const fps = shot.fps || 30, dir = join(OUT, `${shot.id}-frames`);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  await seekTo(turnOf(shot.turn || 0), shot.from || 0);
  const n = Math.round(((shot.to || 12) - (shot.from || 0)) * fps);
  const meta = await page.evaluate(() => window.__ct3dShow().now);
  const t0 = Date.now();
  for (let i = 0; i < n; i++) {
    await step(1000 / fps);
    await shoot(join(dir, `f${String(i).padStart(5, '0')}.png`));
    if (i % 60 === 0) log(`  ${shot.id}: frame ${i}/${n} (${((Date.now() - t0) / 1000 / (i + 1)).toFixed(2)} s/frame)`);
  }
  const file = join(OUT, `${shot.id}.mp4`);
  const r = spawnSync('ffmpeg', ['-y', '-v', 'error', '-framerate', String(fps), '-i', join(dir, 'f%05d.png'),
    '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '16', '-preset', 'slow', file], { encoding: 'utf8' });
  if (r.status !== 0) log('ffmpeg failed', r.stderr);
  if (!shot.keepFrames && r.status === 0) rmSync(dir, { recursive: true, force: true });
  manifest.push({ file, turn: turnOf(shot.turn || 0), from: shot.from, to: shot.to, fps, type: meta && meta.type, dance: meta && meta.dance });
  log('  clip', file, meta && meta.type, meta && meta.dance);
}

writeFileSync(join(OUT, 'manifest.json'), JSON.stringify({ cast, errors: errors.slice(0, 20), shots: manifest }, null, 2));
await browser.close();
log('done');
