// Iteration 9 in the real game loop: Auto-aim only locks up close and only while moving; standing still brings the crowd in behind you with fast critters.
import assert from 'node:assert/strict';
import { openGame, freeze } from './harness.mjs';
const g = await openGame({ practice: false, query: '?tutorial=off&stage=range' }); const { page } = g;
await page.waitForTimeout(400); await page.evaluate(() => document.querySelector('#bStart')?.click());
await page.evaluate(() => { const H = __hero; H.setMode('play'); H.choose(0); H.tuning.set('assist.mode', 2); }); await page.waitForTimeout(300); await freeze(page);
const ok = m => console.log('ok', m);
// a critter that the real spawner makes, parked at a set distance
const place = d => page.evaluate(d => { const H = __hero, p = H.player; H.director.reset(); H.critters.length = 0; H.camp.reset();
  p.x = 0; p.y = 0; p.v.x = p.v.y = 0; p.kb.x = p.kb.y = 0; p.aimX = 1; p.aimY = 0; Object.assign(H.snap, { mouseAim: false, fire: false }); H.snap.aim.x = H.snap.aim.y = H.snap.aim.mag = 0; H.snap.move.x = H.snap.move.y = H.snap.move.mag = 0;
  const [c] = H.spawner.spawn('mid', p); H.addCritter(c); c.x = 0; c.y = d; return true; }, d);
const aimInfo = (move) => page.evaluate(m => { const H = __hero, p = H.player; const c = H.critters[0]; c.state = 'chase'; c.alive = true; c.hp = c.maxHp = 1e6; c.speed = 0; c.x = 0; c.y = m.d; H.snap.fire = true; H.snap.move.x = m.vx; H.snap.move.y = 0; H.snap.move.mag = m.vx ? 1 : 0;
  for (let i = 0; i < 60; i++) { c.x = 0; c.y = m.d; H.simStep(1 / 120); } return { target: !!p.assistTarget, aimX: p.aimX, aimY: p.aimY, speed: p.speed }; }, move);
await place(5); let a = await aimInfo({ d: 5, vx: 0 }); assert.equal(a.target, false, 'standing still: no auto lock even on a critter 5 units away'); ok('auto-aim off while standing still');
await place(5); a = await aimInfo({ d: 5, vx: 1 }); assert.ok(a.speed > 1.5 && a.target === true, 'moving: it locks a critter 5 units away ' + JSON.stringify(a)); ok('auto-aim on while moving, up close');
await place(11); a = await aimInfo({ d: 11, vx: 1 }); assert.equal(a.target, false, 'moving but the critter is 11 units away: no lock'); ok('auto-aim does not reach far (7 units)');
// camping in a run
const camp = await page.evaluate(() => { const H = __hero; H.startRun?.(); H.setMode('play'); const p = H.player; H.critters.length = 0; H.camp.reset(); p.v.x = p.v.y = 0; Object.assign(H.snap, { fire: false }); H.snap.move.x = H.snap.move.y = H.snap.move.mag = 0; H.snap.aim.mag = 0; p.aimX = 0; p.aimY = 1;
  const t = []; for (let i = 0; i < 120 * 9; i++) { H.simStep(1 / 120); if (i % 120 === 60) t.push({ active: H.camp.active, hot: H.critters.filter(c => c.hot).length }); }
  const hot = H.critters.filter(c => c.hot), behind = H.critters.filter(c => c.y < p.y - 3).length; return { t, hot: hot.length, total: H.critters.length, behind, active: H.camp.active }; });
assert.equal(camp.t[0].active, false, 'not at 1 s'); assert.equal(camp.t[3].active, true, 'active by 4 s'); assert.ok(camp.hot >= 1, 'a hot critter joined: ' + JSON.stringify(camp)); ok('standing still: camp active, ' + camp.hot + ' hot critter(s), ' + camp.total + ' critters on the field');
assert.deepEqual(g.errors, []); await g.close(); console.log('anti-camp: all passed');
