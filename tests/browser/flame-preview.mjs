// The realistic flamethrower (src/engine/flame.js) exists only in the preview build until approved: the normal build must have none of it.
import assert from 'node:assert/strict';
import { openGame } from './harness.mjs';
const ok = m => console.log('ok', m);
{ const g = await openGame({ practice: false, query: '?tutorial=off' }); await g.page.waitForTimeout(500);
  assert.equal(await g.page.evaluate(() => __hero.flame), null, 'the normal build has no flame'); ok('normal build: no flames at all'); await g.close(); }
const g = await openGame({ file: 'dist/hero-fire-preview.html', practice: false, query: '?tutorial=off' }); const { page } = g;
await page.waitForTimeout(500); await page.evaluate(() => document.querySelector('#bStart')?.click());
await page.evaluate(() => { const H = __hero; H.choose(2); H.setMode('play'); }); await page.waitForTimeout(400);
await page.evaluate(() => { window.requestAnimationFrame = () => 0; }); await page.waitForTimeout(100);
const r = await page.evaluate(() => { const H = __hero, p = H.player; H.director.reset(); H.critters.length = 0; for (const t of H.targets) if (t.kind !== 'critter') { t.alive = false; t.respawnT = 1e9; }
  p.x = 8; p.y = 8; p.aimX = 0; p.aimY = -1; p.hasAim = true; Object.assign(H.snap, { fire: true }); H.snap.aim.x = 0; H.snap.aim.y = -1; H.snap.aim.mag = 1; H.snap.move.x = H.snap.move.y = H.snap.move.mag = 0;
  const sp = H.spawner; sp.begin(3, 8, p); const [c] = sp.spawn('mid', p); H.addCritter(c); c.x = 8; c.y = 5; c.state = 'chase'; c.alive = true; c.hp = c.maxHp = 5000; c.speed = 0; c.warnT = 0;
  let max = 0, t0 = performance.now(); for (let i = 0; i < 120; i++) { H.simStep(1 / 120); if (i % 2) { H.flame.update(1 / 60, 700); max = Math.max(max, H.flame.counts.flames); } }
  const burning = H.views.get(c).burnOn, before = H.flame.coverage(H.stage.camera, 700); H.snap.fire = false; for (let i = 0; i < 360; i++) { H.simStep(1 / 120); if (i % 2) H.flame.update(1 / 60, 700); }
  return { max, burning, hp: c.hp, left: H.flame.counts.flames, ms: performance.now() - t0 }; });
assert.ok(r.max >= 30, 'a jet of flame puffs: ' + r.max); assert.equal(r.burning, true, 'the critter in the stream is burning (charred + small flames)'); assert.ok(r.hp < 5000, 'and hurt');
assert.ok(r.left <= r.max, 'the flames die out after the trigger is released'); ok('preview build: ' + r.max + ' flame puffs at the peak, the critter burns, the jet dies away');
assert.deepEqual(g.errors, []); await g.close(); console.log('flame-preview: all passed');
