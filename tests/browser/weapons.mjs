// The Minigore-style weapons in the real game loop: the machine gun never runs dry, crates give a shotgun / grenade launcher, two crates dual-wield, more upgrade.
import assert from 'node:assert/strict';
import { openGame, freeze } from './harness.mjs';
const g = await openGame({ practice: false, query: '?tutorial=off&stage=range' }); const { page } = g;
await page.waitForTimeout(400); await page.evaluate(() => document.querySelector('#bStart')?.click());
await page.evaluate(() => { const H = __hero; H.setMode('play'); H.choose(0); }); await page.waitForTimeout(300); await freeze(page);
const run = fn => page.evaluate(fn);
const setup = () => run(() => { const H = __hero; H.health.reset(); H.run.state = 'playing'; H.director.reset(); H.critters.length = 0; for (const t of H.targets) { t.alive = false; t.respawnT = 1e9; } H.loadout.reset(); H.grenades.clear(); H.pellets.clear();
  const p = H.player; p.x = 0; p.y = 0; p.aimX = 0; p.aimY = 1; p.hasAim = true; Object.assign(H.snap, { mouseAim: false, fire: false }); H.snap.aim.x = 0; H.snap.aim.y = 1; H.snap.aim.mag = 1; });
const ok = m => console.log('ok', m);

// machine gun: unlimited, ~10 a second, no reload
await setup();
const mg = await run(() => { const H = __hero; H.snap.fire = true; const n0 = H.stats.shots; for (let i = 0; i < 120 * 12; i++) { H.simStep(1 / 120); } H.snap.fire = false; return { shots: H.stats.shots - n0, reloading: H.gun.reloading, weapon: H.heroes[H.state().selected].weapon }; });
assert.ok(mg.shots > 100 && !mg.reloading && mg.weapon === 'mg', 'twelve seconds of holding the trigger: ' + JSON.stringify(mg)); ok('machine gun: ' + mg.shots + ' shots in 12 s of holding, never reloads');

// shotgun crate
await setup();
const sg = await run(() => { const H = __hero, h = H.heroes[H.state().selected]; H.loadout.give('shotgun'); H.snap.fire = true; const p0 = H.stats.pellets; let maxPellets = 0;
  for (let i = 0; i < 40; i++) { H.simStep(1 / 120); maxPellets = Math.max(maxPellets, H.pellets.pellets.length); } H.snap.fire = false; return { weapon: h.weapon, dual: h.dual, maxPellets, ammo: H.loadout.state.hands[0].ammo }; });
assert.equal(sg.weapon, 'shotgun'); assert.ok(sg.maxPellets >= 5, 'a blast of pellets: ' + sg.maxPellets); assert.ok(sg.ammo < 14, 'it uses rounds'); ok('shotgun crate: ' + sg.maxPellets + ' pellets a shot, ammo ' + sg.ammo);

// grenade launcher: bursts at its fixed range and hurts what is there
await setup();
const gl = await run(() => { const H = __hero, C = H.critters[0]?.constructor; H.loadout.give('launcher'); const S = H.weaponStats('launcher', 1); H.setLob(S.range);
  const mk = (y) => { const c = new (H.critters.constructor === Array ? Object : Object)(); return c; };
  const T = H.targets.find(t => t.kind !== 'critter'); Object.assign(T, { x: 0, y: S.range + 1.2, alive: true, hp: 200, maxHp: 200, respawnT: 1e9 }); const hp0 = T.hp;
  H.snap.fire = true; let blastAt = null; H.simStep(1 / 120); H.snap.fire = false; const gr = H.grenades.list[0]; const flying = !!gr;
  for (let i = 0; i < 120 * 2; i++) H.simStep(1 / 120);
  return { flying, hurt: hp0 - T.hp, left: H.grenades.list.length, hp0, range: S.range }; });
assert.ok(gl.flying, 'the shot is a grenade in the air'); assert.equal(gl.left, 0, 'it burst'); assert.ok(gl.hurt > 10, 'the burst hurt what was near the landing spot: ' + gl.hurt); ok('grenade launcher: lands at its range and hurts (' + Math.round(gl.hurt) + ')');

// the landing distance is under the player's control: the ring, Q / E, and a grenade that comes down where the ring was
await setup();
const lob = await run(() => { const H = __hero; H.loadout.give('launcher'); H.setLob(6); H.input.keys.add('KeyE'); for (let i = 0; i < 120; i++) H.simStep(1 / 120); H.input.keys.delete('KeyE'); const up = H.getLob();
  H.input.keys.add('KeyQ'); for (let i = 0; i < 480; i++) H.simStep(1 / 120); H.input.keys.delete('KeyQ'); const down = H.getLob();
  H.setLob(5); H.snap.fire = true; H.simStep(1 / 120); H.snap.fire = false; const g = H.grenades.list[0]; return { up, down, range: g && g.range }; });
assert.ok(lob.up > 6.5, 'E lengthens it: ' + lob.up); assert.ok(lob.down <= 2.6, 'Q shortens it to the minimum: ' + lob.down); assert.ok(lob.range && lob.range > 3 && lob.range < 5, 'the grenade is lobbed the distance that was set (5 from the hero): ' + lob.range); ok('grenade distance: E longer, Q shorter, lands where set');

// a grenade flies OVER something close in front of it
await setup();
const over = await run(() => { const H = __hero; H.loadout.give('launcher'); H.setLob(9.5); const T = H.targets.find(t => t.kind !== 'critter'); Object.assign(T, { x: 0, y: 3, alive: true, hp: 200, maxHp: 200, respawnT: 1e9 });
  H.snap.fire = true; H.simStep(1 / 120); H.snap.fire = false; for (let i = 0; i < 120 * 2; i++) H.simStep(1 / 120); return 200 - T.hp; });
assert.ok(over < 5, 'a target right in front is out of the burst: ' + over); ok('launcher: fixed range (something close is not hit)');

// dual wield and upgrades
await setup();
const du = await run(() => { const H = __hero, h = H.heroes[H.state().selected]; H.loadout.give('shotgun'); const how = H.loadout.give('launcher'); for (let i = 0; i < 6; i++) H.simStep(1 / 120);
  H.snap.fire = true; const seen = new Set(); for (let i = 0; i < 120 * 3; i++) { H.simStep(1 / 120); if (H.pellets.pellets.length) seen.add('pellets'); if (H.grenades.list.length) seen.add('grenade'); } H.snap.fire = false;
  h.update(1 / 60, { x: 0, y: 0, vx: 0, vy: 0, speed: 0, aimYaw: 0, reload: -1 }, H.P); return { how, dual: h.dual, hands: h.hands.slice(), seen: [...seen] }; });
assert.equal(du.how, 'dual'); assert.ok(du.dual, 'both hands hold a gun'); assert.ok(du.seen.includes('pellets') && du.seen.includes('grenade'), 'both guns fire: ' + du.seen); ok('dual wield: ' + du.hands.join(' + '));
const up = await run(() => { const H = __hero; H.loadout.reset(); H.loadout.give('shotgun'); H.loadout.give('shotgun'); const r = H.loadout.give('shotgun'); return { r, lvl: H.loadout.state.level.shotgun }; });
assert.equal(up.r, 'upgrade'); assert.equal(up.lvl, 2); ok('a third crate upgrades the weapon');

// empty hands hand the machine gun back
const back = await run(() => { const H = __hero, h = H.heroes[H.state().selected]; H.loadout.reset(); H.loadout.give('shotgun'); H.loadout.state.hands[0].ammo = 1; H.snap.fire = true; for (let i = 0; i < 120; i++) H.simStep(1 / 120); H.snap.fire = false; for (let i = 0; i < 10; i++) H.simStep(1 / 120); return h.weapon; });
assert.equal(back, 'mg'); ok('out of rounds: the machine gun is back in hand');
assert.deepEqual(g.errors, []); await g.close(); console.log('weapons: all passed');
