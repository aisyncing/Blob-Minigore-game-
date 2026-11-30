// Real-page cost of a big crowd: JavaScript per frame (sim + animation + HUD + effects, WebGL draw stubbed out) and the number of draw calls
// and triangles one real frame submits, with N critters chasing the hero. Software GL in headless Chrome is too slow to time, so the GPU side
// is judged by draw calls and triangles.
//   node tools/perf-crowd.mjs [counts, default 40,100,150]
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, PAD_SHIM } from '../tests/browser/harness.mjs';
const counts = (process.argv[2] || '40,100,150').split(',').map(Number);
const STEPPER = `(() => { const realNow = performance.now.bind(performance); window.__realNow = realNow;
  let s = 99; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  let clock = 1000, queue = []; performance.now = () => clock; window.requestAnimationFrame = f => { queue.push(f); return 1; };
  window.__frames = n => { const out = []; for (let i = 0; i < n; i++) { clock += 1000 / 60; const q = queue; queue = []; const t0 = realNow(); for (const f of q) f(clock); out.push(realNow() - t0); } return out; }; })();`;
const browser = await chromium.launch({ args: ['--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort()); await page.addInitScript(STEPPER); await page.addInitScript(PAD_SHIM);
await page.goto(pathToFileURL(resolve('dist/hero.html')).href + '?tutorial=off'); await page.waitForFunction(() => window.__hero && window.__frames);
await page.evaluate(() => { const H = __hero; document.querySelector('#bStart').click(); H.setMode('play'); window.__frames(30); for (let i = 0; i < 120 * 8; i++) H.simStep(1 / 120); window.__C = H.critters[0].constructor; window.__VC = H.views.get(H.critters[0]).constructor; window.__render = H.stage.render; H.health.hit = () => false; });
for (const N of counts) {
  const r = await page.evaluate(N => {
    const H = __hero; for (const c of H.critters) { H.views.get(c)?.dispose(); H.views.delete(c); } H.critters.length = 0; H.director.state.t = 1e9; H.director.state.queue = [];
    H.player.x = 0; H.player.y = 7; const tiers = ['big', 'mid', 'small', 'mid', 'small'];
    for (let i = 0; i < N; i++) { const c = new __C({ tier: tiers[i % 5], x: -22 + (i % 22) * 2, y: -14 + Math.floor(i / 22) * 1.4, warn: 0, rise: 0 }); H.critters.push(c); H.views.set(c, new __VC(H.arena.group, c)); }
    window.__padSet({ axes: [0.4, 0, 0, 0], buttons: { RT: 1 } }); H.stage.render = () => {}; window.__frames(240);                       // the crowd closes in
    window.gc?.(); const h0 = performance.memory.usedJSHeapSize, t0 = window.__realNow(), t = window.__frames(300), total = window.__realNow() - t0;
    H.stage.render = window.__render; window.__frames(1); H.stage.render = () => {}; const i = H.stage.renderer.info;
    const sorted = t.slice().sort((a, b) => a - b);
    return { N: H.critters.length, msPerFrame: +(total / 300).toFixed(2), p95: +sorted[Math.floor(sorted.length * 0.95)].toFixed(2), calls: i.render.calls, tris: i.render.triangles, heapKB: Math.round((performance.memory.usedJSHeapSize - h0) / 1024) };
  }, N);
  console.log(`${String(N).padStart(3)} critters: ${r.msPerFrame} ms JS/frame (p95 ${r.p95})  ${r.calls} draw calls  ${(r.tris / 1000).toFixed(0)}k triangles  heap +${r.heapKB} KB`);
}
await browser.close();
