// Iteration 7: how the run climbs. Critters get faster and tougher each wave, some learn to pounce, the pauses shrink and waves overlap.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Critter, rampAt, lungeChance, TIERS } from '../src/game/critters.js';
import { createDirector, paceFor, isHorde, waveSpec } from '../src/game/waves.js';
import { createShotgun } from '../src/game/shotgun.js';
import { createSpawner } from '../src/game/spawn.js';
import { buildWorld } from '../src/game/layout.js';
import { RULES } from '../src/game/rules.js';

test('critters are faster and tougher every wave, up to a cap', () => {
  assert.deepEqual(rampAt(1), { speed: 1, hp: 1 });
  for (let n = 1; n < 40; n++) { const a = rampAt(n), b = rampAt(n + 1); assert.ok(b.speed >= a.speed && b.hp >= a.hp); }
  assert.ok(rampAt(6).speed > rampAt(2).speed && rampAt(6).hp > rampAt(2).hp);
  assert.equal(rampAt(999).speed, RULES.ramp.speed.max); assert.equal(rampAt(999).hp, RULES.ramp.hp.max);
  const base = new Critter({ tier: 'mid', x: 0, y: 0, warn: 0, rise: 0 }), tough = new Critter({ tier: 'mid', x: 0, y: 0, warn: 0, rise: 0, hpK: 1.5, speedK: 1.3, rand: () => 0.5 });
  assert.equal(base.maxHp, TIERS.mid.hp); assert.equal(tough.maxHp, Math.round(TIERS.mid.hp * 1.5)); assert.ok(tough.speed > TIERS.mid.speed * 1.2);
});

test('a giant that splits hands its wave\'s strength on to the two mids', () => {
  const big = new Critter({ tier: 'big', x: 5, y: 5, warn: 0, rise: 0, hpK: 1.4, speedK: 1.2, lunge: true }), kids = big.splits();
  assert.equal(kids.length, 2); for (const k of kids) { assert.equal(k.maxHp, Math.round(TIERS.mid.hp * 1.4)); assert.equal(k.speedK, 1.2); assert.equal(k.lunge, true); }
});

test('nobody pounces before wave 3, and the share that do grows with the waves', () => {
  assert.equal(lungeChance(1), 0); assert.equal(lungeChance(2), 0); assert.ok(lungeChance(3) > 0);
  for (let n = 3; n < 30; n++) assert.ok(lungeChance(n + 1) >= lungeChance(n)); assert.ok(lungeChance(99) <= RULES.ramp.lunge.max + 1e-9);
});

test('the spawner hands every critter its wave\'s strength; giants never pounce', () => {
  const world = buildWorld(), sp = createSpawner({ world, rand: (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })() });
  sp.begin(9, 20, { x: 0, y: 0 });
  let pounce = 0, n = 0; for (let i = 0; i < 80; i++) for (const c of sp.spawn(i % 5 === 0 ? 'big' : 'mid', { x: 0, y: 0 })) { n++; assert.equal(c.hpK, rampAt(9).hp); assert.equal(c.speedK, rampAt(9).speed); if (c.tier === 'big') assert.equal(c.lunge, false); else if (c.lunge) pounce++; }
  assert.ok(pounce > 10 && pounce < 60, `about ${Math.round(lungeChance(9) * 100)}% of the small and mid ones pounce: ${pounce} of ${n}`);
});

test('a pouncer crouches where it stands (the warning), then dashes at you fast, and cannot steer in the dash', () => {
  const world = buildWorld(), c = new Critter({ tier: 'mid', x: 0, y: 0, warn: 0, rise: 0, lunge: true, rand: () => 0.5 });
  c.lungeCd = 0; c.heading = 0; const player = { x: 0, y: 4, r: 0.6 }, ctx = { player, world, others: [] };
  c.step(1 / 120, ctx); assert.equal(c.state, 'windup'); assert.equal(c.lunging, true, 'it crouches first');
  const y0 = c.y; for (let i = 0; i < 20; i++) c.step(1 / 120, ctx); assert.ok(Math.abs(c.y - y0) < 0.2, 'planted while it crouches');
  let steps = 0; while (c.state === 'windup' && steps++ < 200) c.step(1 / 120, ctx);
  assert.equal(c.state, 'chase'); assert.ok(c.dashT > 0, 'then the dash begins');
  const y1 = c.y; for (let i = 0; i < 12; i++) c.step(1 / 120, ctx); const dashSpeed = (c.y - y1) / (12 / 120); assert.ok(dashSpeed > c.speed * 1.8, `the dash is fast: ${dashSpeed.toFixed(1)} vs walking ${c.speed.toFixed(1)}`);
});

test('a critter that cannot pounce never crouches at range', () => {
  const world = buildWorld(), c = new Critter({ tier: 'mid', x: 0, y: 0, warn: 0, rise: 0, lunge: false }), ctx = { player: { x: 0, y: 4, r: 0.6 }, world, others: [] };
  for (let i = 0; i < 60; i++) { c.step(1 / 120, ctx); assert.ok(c.state !== 'windup'); }
});

test('the pace: no overlap early, then waves start while a few are alive; the pauses shrink to a floor', () => {
  for (let n = 1; n < RULES.ramp.overlap.from; n++) assert.equal(paceFor(n).left, 0);
  assert.ok(paceFor(RULES.ramp.overlap.from).left > 0); for (let n = 1; n < 40; n++) { assert.ok(paceFor(n).left <= RULES.ramp.overlap.max); assert.ok(paceFor(n + 1).rest <= paceFor(n).rest); }
  assert.equal(paceFor(99).rest, RULES.ramp.rest.min); assert.equal(paceFor(1).rest, RULES.ramp.rest.first);
  assert.deepEqual([4, 5, 9, 10].map(isHorde), [false, true, false, true]); assert.ok(waveSpec(5).total > waveSpec(4).total + 2, 'a horde wave is a visible step up');
});

test('with a pace, the next wave starts while a few critters are still alive; without one it waits for the arena to be empty', () => {
  const run = pace => { const d = createDirector({ rand: () => 0.5, firstDelay: 0, restDelay: 1, pace }); let waves = 0, live = 0; for (let t = 0; t < 600; t += 0.05) { for (const e of d.step(0.05, live)) { if (e.type === 'spawn') live++; if (e.type === 'wave') waves = e.n; } if (t % 4 < 0.05 && live > 3) live -= 3; if (waves >= 6) return { waves, live, t }; } return { waves, live, t: 600 }; };
  const kind = run(null), tough = run(paceFor);
  assert.ok(tough.t <= kind.t + 1e-9, `overlapping waves get through six waves no slower (${tough.t} vs ${kind.t})`);
});

test('holding the trigger fires slower than tapping it; the old behaviour is unchanged when no hold time is given', () => {
  const run = (params, hold) => { const g = createShotgun({ capacity: 99, reload: 1, ...params }); let shots = 0, t = 0; for (; t < 3; t += 1 / 120) shots += g.update(1 / 120, { fire: hold ? true : (Math.floor(t * 120) % 12 < 6) }).filter(e => e.type === 'shot').length; return shots; };
  const held = run({ interval: 0.17, hold: 0.36 }, true), tapped = run({ interval: 0.17, hold: 0.36 }, false), legacy = run({ interval: 0.17 }, true);
  assert.ok(Math.abs(held - 3 / 0.36) <= 1.5, `held: ${held} shots in 3 s`); assert.ok(tapped >= held + 4, `tapping (${tapped}) beats holding (${held})`); assert.ok(legacy >= tapped, `no hold time: held fires every interval (${legacy})`);
});
