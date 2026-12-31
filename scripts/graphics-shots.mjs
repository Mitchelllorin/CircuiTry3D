// Graphics upgrade stills (31 Dec 2026): the builder workspace (legacy.html,
// with its showcase circuit) before (store-window-fixes, PR 892) and after
// (graphics-upgrade), at phone size (360x640, a 3x screen, an Android phone)
// and in a PC window (1366x768). Then the parts up close. Server on SHOT_URL.
// `?gfxhold=1` pins the resolution at its ceiling: this runner has no graphics
// card, so every frame is slow and the stepping would take it down to 1x.
import { chromium } from 'playwright'
const OUT = process.env.SHOT_DIR ?? 'shots'
const TAG = process.env.SHOT_TAG ?? 'After'
const BASE = process.env.SHOT_URL ?? 'http://127.0.0.1:4173/'
const b = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})

async function run(view, phone) {
  const ctx = await b.newContext({
    viewport: view, deviceScaleFactor: phone ? 3 : 1, isMobile: phone, hasTouch: phone,
    ...(phone ? { userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36' } : {}),
  })
  await ctx.addInitScript(() => {
    try { localStorage.setItem('circuitry3d:circuit-sweep:dismissed:v1', '1') } catch {}
  })
  const p = await ctx.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(String(e).slice(0, 200)))
  await p.goto(new URL('legacy.html?embed=1&gfxhold=1', BASE).href, { waitUntil: 'domcontentloaded', timeout: 180000 })
  let ready = false
  for (let i = 0; i < 240 && !ready; i++) {
    await p.waitForTimeout(500)
    ready = await p.evaluate(() => typeof renderer !== 'undefined' && renderer && typeof components !== 'undefined' && components.length > 0).catch(() => false)
  }
  const label = phone ? 'phone' : 'PC'
  if (!ready) {
    console.log(`${TAG} ${label}: workspace never came up; ${errors.slice(0, 4).join(' | ')}`)
    await p.screenshot({ path: `${OUT}/${TAG} ${label}, boot failed.png` })
    await ctx.close()
    return
  }
  await p.waitForTimeout(8000)
  await p.screenshot({ path: `${OUT}/${TAG} ${label}, workspace.png` })
  // Up close: the workspace's own zoom, to a bit over half the distance.
  const closed = await p.evaluate(() => {
    try { cameraDistance = cameraDistance * 0.42; updateCameraPosition(); return true } catch (e) { return String(e) }
  })
  await p.waitForTimeout(6000)
  await p.screenshot({ path: `${OUT}/${TAG} ${label}, parts up close.png` })
  const info = await p.evaluate(() => [renderer.domElement.width, renderer.domElement.height, renderer.getPixelRatio(), renderer.shadowMap.enabled, window.__ct3dGraphics ? window.__ct3dGraphics.tier : 'none'])
  console.log(`${TAG} ${label}: canvas ${JSON.stringify(info)}, close-up ${closed}, page errors ${errors.length}${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`)
  await ctx.close()
}

await run({ width: 360, height: 640 }, true)
await run({ width: 1366, height: 768 }, false)
await b.close()
