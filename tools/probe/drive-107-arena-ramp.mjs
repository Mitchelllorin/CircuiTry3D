// The Arena's Ramp strip, driven the way a thumb would: Run climbs from the
// slider, Pause parks the load, + and - nudge it, Fast is quicker, the part
// breaks, Run again. Usage: node drive-107-arena-ramp.mjs [width] [height] [shotPrefix]
import { openBuilder } from './_harness.mjs';
const [w = 360, h = 640] = process.argv.slice(2, 4).map(Number); const shot = process.argv[4];
const R = [];
const check = (n, p, d = '') => { R.push(p); console.log(`${p ? 'PASS' : 'FAIL'}  ${n} - ${d}`); };
const { browser, page, logs } = await openBuilder({ gpu: true });
await page.setViewportSize({ width: w, height: h });
await page.evaluate(() => document.querySelector('[aria-label="Open the Arena"]').click());
await page.waitForSelector('.rs', { timeout: 20000 }); await page.waitForTimeout(3000);
const pic = (n) => (shot ? page.screenshot({ path: `${shot}-${w}-${n}.png` }) : null);
const read = () => page.evaluate(() => ({
  v: Number(document.querySelector('.rs-track input').value), text: document.querySelector('.rs-readout').textContent,
  run: document.querySelector('.rs-run').textContent, state: [...document.querySelector('.rs').classList].find((c) => c.startsWith('rs-state')),
  ticks: document.querySelectorAll('.rs-tick--break').length, temp: document.querySelector('.arena-dash__margin')?.textContent }));
const tap = (sel, text) => page.evaluate(([sel, text]) => [...document.querySelectorAll(sel)].find((b) => !text || b.textContent.trim() === text)?.click(), [sel, text]);
const wait = (ms) => page.waitForTimeout(ms);
const layout = () => page.evaluate(() => {
  const d = document.querySelector('.arena-dash').getBoundingClientRect();
  const els = [...document.querySelectorAll('.arena-dash button, .arena-dash__display, .arena-dash .rs-track, .arena-dash__fader, .rs-readout')].map((e) => ({ n: e.className + ':' + e.textContent.slice(0, 12), r: e.getBoundingClientRect() })).filter((e) => e.r.width);
  const off = els.filter((e) => e.r.left < -1 || e.r.right > innerWidth + 1 || e.r.bottom > innerHeight + 1).map((e) => e.n), over = [];
  els.forEach((a, i) => els.slice(i + 1).forEach((b) => { if (Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 1 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 1) over.push(a.n + ' / ' + b.n); }));
  return { share: Math.round((d.height / innerHeight) * 100), off, over, min: Math.min(...els.filter((e) => /rs-(chip|nudge|run)/.test(e.n)).map((e) => Math.round(e.r.height))) };
});
let l = await layout();
check('layout', !l.off.length && !l.over.length, JSON.stringify(l)); await pic('solo');
const idle = await read(); check('idle', idle.run === 'Run' && idle.ticks === 1, JSON.stringify(idle));
await tap('.rs-nudge[aria-label="Load up"]'); // no pointer behind it: the keyboard path
await page.locator('.rs-nudge[aria-label="Load up"]').click(); await wait(150);
const up = await read(); check('plus', up.v > idle.v, `${idle.text} -> ${up.text}`);
await page.locator('.rs-nudge[aria-label="Load down"]').click(); await wait(150); check('minus', (await read()).v < up.v, (await read()).text);
await tap('.rs-run'); await wait(1300); const a = await read(); check('run.climbs', a.v > up.v && a.run === 'Pause', `${up.text} -> ${a.text}`);
await tap('.rs-run'); await wait(250); const p1 = await read(); await wait(900); const p2 = await read();
check('pause.holds', p1.v === p2.v && p2.run === 'Resume', `${p1.text} = ${p2.text}`); check('pause.heats', p1.temp !== p2.temp, `${p1.temp} -> ${p2.temp}`); await pic('paused');
await tap('.rs-chip', 'Fast'); await tap('.rs-run'); await wait(700); check('resume.climbs', (await read()).v > p2.v, (await read()).text);
let e; for (let i = 0; i < 150; i++) { e = await read(); if (/failed|done/.test(e.state)) break; await wait(150); }
check('breaks', /failed/.test(e.state) && /Broke at/.test(e.text) && e.run === 'Run again', JSON.stringify(e)); await pic('broke');
await tap('.rs-run'); await wait(700); const again = await read(); check('run.again', again.v < e.v && again.run === 'Pause', again.text);
await tap('.rs-reset'); await wait(300); const z = await read(); check('reset', z.v === 0 && z.run === 'Run', z.text);
const pace = async (r) => { await tap('.rs-chip', r); await tap('.rs-run'); await wait(1000); const v = (await read()).v; await tap('.rs-reset'); await wait(300); return v; };
const slow = await pace('Slow'), fast = await pace('Fast'); check('fast.is.quicker', fast / slow > 2.2, `${(fast / slow).toFixed(1)}x`);
for (const m of ['Battle', 'Part vs part']) { await tap('.rs-chip', m); await wait(2500); l = await layout(); const s = await read();
  check(m, s.ticks >= 2 && !l.off.length && !l.over.length, `${s.ticks} marks ${JSON.stringify(l)}`); await tap('.rs-run'); await wait(1500); check(`${m}.runs`, (await read()).v > 0, (await read()).text); await pic(m[0]); await tap('.rs-reset'); await wait(400); }
const errs = logs.filter((x) => /pageerror|weberror/.test(x.type)); check('no page errors', !errs.length, errs[0]?.text);
await browser.close(); console.log(`${R.filter(Boolean).length}/${R.length} passed`); process.exit(R.every(Boolean) ? 0 : 1);
