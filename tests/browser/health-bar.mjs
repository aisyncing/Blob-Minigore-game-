// The portrait health bar in the real game: the right hero's name and picture, the bar follows health, and it turns gold only while a beast is running DURING play. (No flames anywhere: they were removed.)
import assert from 'node:assert/strict';
import { openGame } from './harness.mjs';
const g = await openGame({ practice: false, query: '?tutorial=off&beast' }); const { page } = g;
await page.waitForTimeout(500); await page.evaluate(() => document.querySelector('#bStart')?.click());
const info = () => page.evaluate(() => { const b = document.querySelector('#hpbar'); return { show: getComputedStyle(b).display, hero: b.dataset.hero, name: b.querySelector('.name').textContent, pic: b.querySelector('.pic img').src.slice(0, 22), beast: b.classList.contains('beast'), flames: b.querySelectorAll('.flames, .fl, .glowfire').length, low: b.classList.contains('low'), fill: b.querySelector('.fill').style.transform }; });
const ok = m => console.log('ok', m);
for (const [i, n] of ['Gumdrop', 'Sprout', 'Marshmallow'].entries()) {
  await page.evaluate(i => { const H = __hero; H.setMode('play'); H.choose(i); H.beastMode.reset(); }, i); await page.waitForTimeout(600);
  const a = await info(); assert.equal(a.show, 'block'); assert.equal(a.name, n); assert.equal(a.hero, n.toLowerCase()); assert.ok(a.pic.startsWith('data:image/png'), 'a portrait picture'); assert.equal(a.flames, 0, 'no flame elements at all'); assert.equal(a.beast, false);
}
ok('name, picture and hero colour follow the chosen hero; no fire when calm');
await page.evaluate(() => { __hero.beastMode.start({ forever: true }); }); await page.waitForTimeout(500);
let b = await info(); assert.equal(b.beast, true); assert.equal(b.flames, 0, 'no fire on the icon in beast mode'); ok('beast mode: the bar turns gold, the icon does not burn');
await page.evaluate(() => { __hero.run.state = 'over'; }); await page.waitForTimeout(400); b = await info(); assert.equal(b.beast, false); ok('game over: back to normal even though the beast timer was running');
await page.evaluate(() => { const H = __hero; H.run.state = 'playing'; }); await page.waitForTimeout(400); b = await info(); assert.equal(b.beast, true); ok('back in play: gold again');
await page.evaluate(() => __hero.setMode('compare')); await page.waitForTimeout(400); b = await info(); assert.equal(b.show, 'none'); ok('menu: the bar is not shown at all');
await page.evaluate(() => { const H = __hero; H.setMode('play'); H.beastMode.reset(); H.health.hit(4); }); await page.waitForTimeout(700); b = await info(); assert.equal(b.low, true, 'one hit left pulses'); assert.match(b.fill, /scaleX\(0\.2\)/); ok('health drains the bar and one hit left pulses it');
assert.deepEqual(g.errors, []); await g.close(); console.log('health-bar: all passed');
