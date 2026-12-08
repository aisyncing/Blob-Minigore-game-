// The wooden crate props can be shot to pieces: after enough hits the crate's collider is gone (bullets and critters pass), it can leave a heart, and a heart heals when walked over.
import assert from 'node:assert/strict';
import { openGame, freeze } from './harness.mjs';
const g = await openGame({ practice: false, query: '?tutorial=off' }); const { page } = g;
await page.waitForTimeout(400); await page.evaluate(() => document.querySelector('#bStart')?.click());
await page.evaluate(() => { const H = __hero; H.setMode('play'); H.choose(0); }); await page.waitForTimeout(300); await freeze(page);
const ok = m => console.log('ok', m);
const r = await page.evaluate(() => {
  const H = __hero, w = H.arena.world, crates = () => w.boxes.filter(b => b.crate), n0 = crates().length, c = crates()[0];
  H.pickups.rules.dropChance = 1; H.critters.length = 0;
  const fire = k => { for (let i = 0; i < k; i++) H.pellets.spawn(c.x, c.y + 4, 0, -1, { speed: 60, range: 30, damage: 5, src: 'bullet', shot: 500 + i }); for (let s = 0; s < 90; s++) H.simStep(1 / 120); };
  fire(3); const afterFew = crates().length; fire(10);
  return { n0, afterFew, afterMany: crates().length, hearts: H.pickups.list.length, at: { x: c.x, y: c.y } };
});
assert.ok(r.n0 >= 2, 'the meadow has crates'); assert.equal(r.afterFew, r.n0, 'a few hits only shake it'); assert.equal(r.afterMany, r.n0 - 1, 'enough hits break it'); ok('a crate breaks after enough hits and not before');
assert.equal(r.hearts, 1, 'it left a heart (drop chance forced to 1)'); ok('a broken crate can leave a heart');
const heal = await page.evaluate(({ at }) => {
  const H = __hero, p = H.player; H.health.hit(1); const hp0 = H.health.state.hp; p.x = at.x + 6; p.y = at.y; for (let s = 0; s < 30; s++) H.simStep(1 / 120);
  const far = H.health.state.hp; p.x = at.x; p.y = at.y; for (let s = 0; s < 30; s++) H.simStep(1 / 120); return { hp0, far, near: H.health.state.hp, left: H.pickups.list.length };
}, r);
assert.equal(heal.far, heal.hp0, 'a heart far away does nothing'); assert.ok(heal.near > heal.far, 'walking over the heart heals'); assert.equal(heal.left, 0, 'and it is gone'); ok('walking over a heart heals one');
const again = await page.evaluate(() => { const H = __hero; H.startRun(); return { crates: H.arena.world.boxes.filter(b => b.crate).length, hearts: H.pickups.list.length }; });
assert.equal(again.crates, r.n0, 'a new run puts every crate back'); assert.equal(again.hearts, 0); ok('a new run restores the crates');
assert.deepEqual(g.errors, []); await g.close(); console.log('crates-break: all passed');
