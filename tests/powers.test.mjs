// Beast powers, the crate weapon, airdrops and the beast surge (src/game/powers.js, special.js, crates.js, waves.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { flameHits, chompHits, pulseHits } from '../src/game/powers.js';
import { createSpecial } from '../src/game/special.js';
import { createCrates } from '../src/game/crates.js';
import { createDirector } from '../src/game/waves.js';
import { buildWorld } from '../src/game/layout.js';
import { RULES } from '../src/game/rules.js';

const T = (x, y, o = {}) => ({ x, y, r: 0.5, hp: 20, alive: true, state: 'chase', kind: 'critter', ...o });
const P = { x: 0, y: 0 }, F = RULES.powers;

test('flame: hits what is in the cone and in range, nothing behind, to the side or too far; damage scales with time', () => {
  const ts = [T(4, 0), T(4, 2.6), T(-4, 0), T(F.flame.range + 2, 0), T(1.2, 0.2)], hits = flameHits(P, { x: 1, y: 0 }, ts, 0.5);
  const got = hits.map(h => h.t); assert.ok(got.includes(ts[0]) && got.includes(ts[4])); assert.ok(!got.includes(ts[1]) && !got.includes(ts[2]) && !got.includes(ts[3]));
  assert.ok(Math.abs(hits[0].amount - F.flame.dps * 0.5) < 1e-9); assert.ok(Math.abs(Math.hypot(hits[0].dx, hits[0].dy) - 1) < 1e-9);
  assert.equal(flameHits(P, { x: 1, y: 0 }, [T(4, 0, { alive: false })], 1).length, 0, 'dead things are skipped');
});
test('flame: a big critter right up close is not missed by the narrow cone', () => { assert.equal(flameHits(P, { x: 1, y: 0 }, [T(1.5, 1.4, { r: 1.2 })], 0.1).length, 1); });

test('chomp: small and mid critters are eaten at once, a giant takes a bite, each only once per interval, dummies are ignored', () => {
  const small = T(0.9, 0, { hp: 11 }), big = T(0, 1.4, { hp: 64, r: 1.2 }), far = T(5, 5), dummy = T(0.8, 0.5, { kind: 'dummy' });
  const h = chompHits(P, 0.66, [small, big, far, dummy], 0.016); assert.equal(h.length, 2);
  const a = h.find(x => x.t === small), b = h.find(x => x.t === big); assert.ok(a.eaten && a.amount > small.hp); assert.ok(!b.eaten && b.amount === F.chomp.bigDamage);
  assert.equal(chompHits(P, 0.66, [small, big], 0.016).length, 0, 'bitten a moment ago');
  assert.equal(chompHits(P, 0.66, [big], F.chomp.every + 0.01).length, 1, 'and again after the interval');
});

test('pulse: fires on its timer, hits everything in the radius, a little less at the edge', () => {
  const st = {}, ts = [T(1, 0), T(F.pulse.radius - 0.4, 0), T(F.pulse.radius + 2, 0)]; let hits = null, t = 0;
  while (!hits && t < 5) { hits = pulseHits(st, 0.05, P, ts); t += 0.05; } assert.ok(hits && t <= F.pulse.every, `first pulse after ${t}`);
  assert.equal(hits.length, 2); assert.ok(hits[0].amount > hits[1].amount && hits[1].amount > 0);
  let again = null, t2 = 0; while (!again && t2 < 5) { again = pulseHits(st, 0.05, P, ts); t2 += 0.05; } assert.ok(Math.abs(t2 - F.pulse.every) < 0.1, `then every ${t2}`);
});

test('the crate SMG: limited ammo, fires at its own rate, stops and hands back the shotgun when empty', () => {
  const s = createSpecial(); assert.equal(s.active, false); assert.equal(s.update(0.01, true), 0);
  s.give('smg'); assert.ok(s.active && s.state.ammo === RULES.smg.ammo);
  let shots = 0, t = 0; while (s.active && t < 60) { shots += s.update(1 / 120, true); t += 1 / 120; }
  assert.equal(shots, RULES.smg.ammo); assert.ok(Math.abs(t - RULES.smg.ammo * RULES.smg.interval) < 1.5, `emptied in ${t.toFixed(1)} s`); assert.equal(s.active, false); assert.equal(s.state.id, null);
  s.give(); let one = 0; for (let i = 0; i < 120; i++) one += s.update(1 / 120, false); assert.equal(one, 0, 'no trigger, no shots');
});

test('crates: due from the first wave and every few waves; land near the hero after the fall; open on contact; expire if left; never inside a wall', () => {
  const w = buildWorld(), c = createCrates({ rand: (() => { let s = 3; return () => (s = (s * 16807) % 2147483647) / 2147483647; })() });
  const due = []; for (let n = 1; n <= 12; n++) if (c.dueIn(n)) due.push(n); assert.deepEqual(due, [4, 7, 10]);
  const p = { x: 0, y: 0 }; for (let i = 0; i < 30; i++) { const k = c.drop(p, w); assert.ok(k); const d = Math.hypot(k.x - p.x, k.y - p.y); assert.ok(d >= RULES.crate.near - 1e-9 && d <= RULES.crate.far + 1e-9); assert.ok(!w.circles.some(q => Math.hypot(k.x - q.x, k.y - q.y) < q.r + 1.1)); c.reset(); }
  const k = c.drop(p, w); assert.equal(k.state, 'falling'); assert.equal(c.step(RULES.crate.fall - 0.1, { x: k.x, y: k.y }).length, 0, 'cannot be opened while falling');
  assert.equal(c.step(0.2, { x: 99, y: 99 })[0].type, 'land'); assert.equal(c.list[0].state, 'landed');
  assert.equal(c.step(0.1, { x: k.x + 0.5, y: k.y })[0].type, 'open'); assert.equal(c.list.length, 0);
  const k2 = c.drop(p, w); c.step(RULES.crate.fall + 0.1, { x: 99, y: 99 }); assert.equal(c.step(RULES.crate.ttl + 0.1, { x: 99, y: 99 })[0].type, 'expire');
});

test('beast surge: while on, extra small and mid critters keep arriving, in every phase; off, nothing extra', () => {
  const d = createDirector({ rand: (() => { let s = 5; return () => (s = (s * 16807) % 2147483647) / 2147483647; })() }); let spawns = 0, surged = 0;
  for (let i = 0; i < 120 * 6; i++) for (const e of d.step(1 / 120, 0)) if (e.type === 'spawn') spawns++;
  const base = spawns; d.setSurge(true); for (let i = 0; i < 120 * 6; i++) for (const e of d.step(1 / 120, 0)) if (e.type === 'spawn' && e.surge) { surged++; assert.ok(e.tier === 'small' || e.tier === 'mid'); }
  assert.ok(surged >= 12 && surged <= 20, `${surged} extra in 6 s`); d.setSurge(false); const before = surged; for (let i = 0; i < 120 * 3; i++) for (const e of d.step(1 / 120, 0)) assert.ok(!e.surge);
  d.reset(); assert.equal(d.state.surge, false);
});
