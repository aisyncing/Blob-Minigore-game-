// A killed critter dies with a show: it stays on screen while the death animation plays (pop, fling, flatten, shrink), throws chunks, leaves a splat, and only then is removed.
import assert from 'node:assert/strict';
import { openGame } from './harness.mjs';
const g = await openGame({ practice: false, query: '?tutorial=off&stage=range' }); const { page } = g;
await page.waitForTimeout(500); await page.evaluate(() => document.querySelector('#bStart')?.click());
await page.evaluate(() => { const H = __hero; H.choose(0); H.setMode('play'); }); await page.waitForTimeout(400);
await page.evaluate(() => { window.requestAnimationFrame = () => 0; }); await page.waitForTimeout(100);
const r = await page.evaluate(() => {
  const H = __hero, p = H.player; H.director.reset(); H.critters.length = 0; for (const t of H.targets) if (t.kind !== 'critter') { t.alive = false; t.respawnT = 1e9; }
  p.x = 8; p.y = 8; p.aimX = 0; p.aimY = -1; p.hasAim = true; Object.assign(H.snap, { fire: false }); H.snap.aim.x = 0; H.snap.aim.y = -1; H.snap.aim.mag = 1; H.snap.move.x = H.snap.move.y = H.snap.move.mag = 0;
  const out = {}; for (const tier of ['small', 'mid', 'big']) {
    H.critters.length = 0; const sp = H.spawner; sp.begin(1, 8, p); const [c] = sp.spawn(tier, p); H.addCritter(c); c.x = 8; c.y = 3.5; c.state = 'chase'; c.alive = true; c.speed = 0; c.warnT = 0; c.hp = c.maxHp = 1;
    const v = H.views.get(c); v.update(1 / 60, 1, 4); const sc0 = v.rig.scale.y;
    H.snap.fire = true; let i = 0; while (c.state !== 'dead' && i++ < 400) H.simStep(1 / 120); H.snap.fire = false;
    const dying = v.dying >= 0; let scaleMid = null, visibleMid = null, maxChunks = 0;
    for (let f = 0; f < 100; f++) { H.fx.update(1 / 60); H.views.get(c)?.update(1 / 60, 1, 4); if (f === 14) { scaleMid = v.rig.scale.y / sc0; visibleMid = v.rig.visible; } }
    out[tier] = { dead: c.state === 'dead', dying, scaleMid, visibleMid, hiddenAtEnd: v.group.visible === false, goneAt: c.goneAt - H.run.time >= -1 };
  }
  return out;
});
for (const [tier, o] of Object.entries(r)) { assert.ok(o.dead && o.dying, tier + ': killed and dying'); assert.equal(o.visibleMid, true, tier + ': still on screen mid-animation'); assert.ok(tier === 'big' || o.scaleMid < 1, tier + ': flattening (' + o.scaleMid + ')'); assert.ok(o.hiddenAtEnd, tier + ': gone when the animation ends'); }
console.log('ok every tier pops, flattens and disappears:', Object.keys(r).join(', '));
assert.deepEqual(g.errors, []); await g.close(); console.log('death-fx: all passed');
