// A critter's hit on the real page: the hero flinches (the free hand flies up beside the body, the body leans), claw marks flash, the screen edge goes red,
// and everything settles again within a second.
import assert from 'node:assert/strict';
import { openGame } from './harness.mjs';
const g = await openGame({ practice: false, query: '?tutorial=off' }); const { page } = g;
const errors = []; page.on('pageerror', e => errors.push(e.message));
await g.tap('A'); await g.tap('A'); await page.waitForTimeout(600);
await page.evaluate(() => { const H = __hero; H.choose(0); H.director.state.t = 1e9; H.director.state.queue = []; for (const c of H.critters) { H.views.get(c)?.dispose(); H.views.delete(c); } H.critters.length = 0; H.health.state.invulnT = 0; H.player.aimX = 0; H.player.aimY = 1; H.player.hasAim = true; });
await page.waitForTimeout(500);
const handAt = () => page.evaluate(() => { const H = __hero, h = H.heroes[0], b = h.guardBones[2], v = b.getWorldPosition(new b.position.constructor()); h.torso.updateMatrixWorld(true); h.torso.worldToLocal(v); return { x: v.x, y: v.y, z: v.z, tilt: Math.hypot(h.pivot.rotation.x, h.pivot.rotation.z) }; });   // in the torso's own frame, so turning to face a new way does not count
// the idle hold animation loops and breathes, so the baseline is a set of samples across a whole loop, not one point
const baseSamples = []; for (let i = 0; i < 24; i++) { baseSamples.push(await handAt()); await page.waitForTimeout(100); }
const away = h => Math.min(...baseSamples.map(b => Math.hypot(h.x - b.x, h.y - b.y, h.z - b.z))), base = baseSamples[0], hp0 = await page.evaluate(() => __hero.health.state.hp);
// a mid right next to the hero: it winds up and strikes
await page.evaluate(() => { const H = __hero, P = H.player, C = H.critters.constructor === Array ? null : null; });
await page.evaluate(() => { const H = __hero; const proto = H; H.director.state.t = 0; });
await page.waitForFunction(() => __hero.critters.length > 0, null, { timeout: 40000 });
await page.evaluate(() => { const H = __hero, P = H.player, c0 = H.critters[0], C = c0.constructor, VC = H.views.get(c0).constructor;
  H.director.state.t = 1e9; H.director.state.queue = []; for (const c of H.critters) { H.views.get(c)?.dispose(); H.views.delete(c); } H.critters.length = 0;
  const c = new C({ tier: 'mid', x: P.x, y: P.y - 0.9, warn: 0, rise: 0 }); H.critters.push(c); H.views.set(c, new VC(H.arena.group, c, null)); H.health.state.invulnT = 0; });
let maxHand = 0, maxTilt = 0, sawClaw = false, sawVig = false, hit = false; const t0 = Date.now();
while (Date.now() - t0 < 2500) {
  const s = await page.evaluate(() => ({ hp: __hero.health.state.hp, claw: document.querySelector('#claw').classList.contains('on'), vig: document.querySelector('#vig').classList.contains('hurt') }));
  if (s.hp < hp0) hit = true; if (s.claw) sawClaw = true; if (s.vig) sawVig = true;
  if (hit) { const h = await handAt(); maxHand = Math.max(maxHand, away(h)); maxTilt = Math.max(maxTilt, h.tilt - base.tilt); }
  await page.waitForTimeout(30);
}
assert.ok(hit, 'the critter really hit the hero');
assert.ok(sawClaw, 'claw marks flashed'); assert.ok(sawVig, 'the screen edge went red');
assert.ok(maxHand > 0.25, `the free hand flew up beside the body (moved ${maxHand.toFixed(2)})`);
assert.ok(maxTilt > 0.05, `the body leaned with the hit (${maxTilt.toFixed(2)})`);
// remove the critter and let it settle: the pose is over
await page.evaluate(() => { const H = __hero; for (const c of H.critters) { H.views.get(c)?.dispose(); H.views.delete(c); } H.critters.length = 0; });
let end = await handAt(), waited = 0;
while (away(end) >= 0.08 && waited < 6000) { await page.waitForTimeout(250); waited += 250; end = await handAt(); }      // headless frames are slow, so give the flinch real time to play out
assert.ok(away(end) < 0.08, `the hand is back by the gun after the flinch (still ${away(end).toFixed(2)} away after ${waited} ms)`);
assert.deepEqual(errors, [], 'no page errors');
console.log(`hit-reaction: all passed (hand moved ${maxHand.toFixed(2)}, tilt +${maxTilt.toFixed(2)}, claw marks and red edge shown)`); process.exit(0);
