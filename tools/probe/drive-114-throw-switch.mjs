// The Arena's knife switch on the top rail, thrown the way a thumb would: tap
// it closed and the run starts, tap it open mid-run and the run stops, and Run
// on the strip still throws it too. Usage:
//   node drive-114-throw-switch.mjs [width] [height] [shotPrefix]
import { openBuilder } from './_harness.mjs';
const [w = 360, h = 640] = process.argv.slice(2, 4).map(Number); const shot = process.argv[4];
const R = [];
const check = (n, p, d = '') => { R.push(p); console.log(`${p ? 'PASS' : 'FAIL'}  ${n} - ${d}`); };
const { browser, page, logs } = await openBuilder({ gpu: !!process.env.PROBE_GPU });
await page.setViewportSize({ width: w, height: h });
await page.evaluate(() => document.querySelector('[aria-label="Open the Arena"]').click());
await page.waitForSelector('.rs', { timeout: 30000 });
// Let the field introduction finish its tour and hand the bench back.
await page.waitForTimeout(9000);
const pic = (n) => (shot ? page.screenshot({ path: `${shot}-${w}x${h}-${n}.png` }) : null);
const wait = (ms) => page.waitForTimeout(ms);
const run = () => page.evaluate(() => document.querySelector('.rs-run')?.textContent.trim());
const at = () => page.evaluate(() => {
  const root = document.querySelector('.arena-scene'); const v = root?.dataset.switchAt;
  if (!v) return null; const [x, y] = v.split(',').map(Number); const r = root.getBoundingClientRect();
  return { x: r.left + x, y: r.top + y };
});
const onScreen = (p) => !!p && p.x > 8 && p.x < w - 8 && p.y > 8 && p.y < h - 8;

// Is the switch on screen, and not under the strip at the bottom?
let p = await at();
const stripTop = await page.evaluate(() => document.querySelector('.arena-dash')?.getBoundingClientRect().top ?? innerHeight);
check('switch on screen', onScreen(p) && p.y < stripTop, `${JSON.stringify(p)} strip top ${Math.round(stripTop)}`);
await pic('1-open');
check('idle', (await run()) === 'Run', await run());

// Throw it closed: the run starts.
p = await at(); await page.mouse.click(p.x, p.y); await wait(500);
const a = await run(); check('tap closes and runs', a === 'Pause', a);
await wait(900); await pic('2-closed-running');

// Throw it open mid-run: the run stops and the strip is back to Run.
p = await at(); await page.mouse.click(p.x, p.y); await wait(700);
const b = await run(); check('tap opens and stops', b === 'Run', b);
await pic('3-opened');

// Run on the strip throws the switch too (the lever is driven by the run).
await page.evaluate(() => document.querySelector('.rs-run')?.click()); await wait(1200);
check('strip Run still works', (await run()) === 'Pause', await run());
await pic('4-strip-run');
await page.evaluate(() => document.querySelector('.rs-reset')?.click()); await wait(500);

// Battle has more parts on the rails: the switch must still sit clear of them.
await page.evaluate(() => [...document.querySelectorAll('.rs-chip')].find((c) => c.textContent.trim() === 'Battle')?.click());
await wait(9000);
p = await at(); check('battle: switch on screen', onScreen(p), JSON.stringify(p));
await pic('5-battle');

const errs = logs.filter((x) => /pageerror|weberror/.test(x.type)); check('no page errors', !errs.length, errs[0]?.text);
await browser.close(); console.log(`${R.filter(Boolean).length}/${R.length} passed`); process.exit(R.every(Boolean) ? 0 : 1);
