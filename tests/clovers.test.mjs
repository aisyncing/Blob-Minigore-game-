// Clovers and beast mode (src/game/clovers.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createClovers, createBeast, CLOVER } from '../src/game/clovers.js';

const seq = (...v) => { let i = 0; return () => v[Math.min(i++, v.length - 1)]; };

test('a kill drops a clover with the configured chance for its size; big critters drop most often', () => {
  assert.ok(CLOVER.drop.big > CLOVER.drop.mid && CLOVER.drop.mid > CLOVER.drop.small);
  const c = createClovers({ rand: seq(0.0) }); assert.ok(c.maybeDrop(3, 4, 'mid')); assert.equal(c.list.length, 1);
  const n = createClovers({ rand: seq(0.99) }); assert.equal(n.maybeDrop(0, 0, 'big'), null); assert.equal(n.list.length, 0);
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const g = createClovers({ rand: rnd }); let drops = 0; for (let i = 0; i < 4000; i++) if (g.maybeDrop(0, 0, 'big')) { drops++; g.reset(); }
  assert.ok(drops / 4000 > 0.72 && drops / 4000 < 0.85, `big drop rate ${(drops / 4000).toFixed(2)}`);
});

test('pity: after a run of kills without a drop the next one always drops', () => {
  const c = createClovers({ rand: () => 0.999 }); let first = -1; for (let i = 1; i <= 20; i++) if (c.maybeDrop(0, 0, 'small')) { first = i; break; }
  assert.equal(first, CLOVER.pity);
});

test('walking over a clover collects it; far away does nothing; an old clover fades; at most `max` lie around', () => {
  const c = createClovers({ rand: () => 0 }); c.maybeDrop(5, 5, 'mid');
  assert.equal(c.step(0.1, { x: 9, y: 9 }), 0); assert.equal(c.list.length, 1);
  assert.equal(c.step(0.1, { x: 5 + CLOVER.pickupRadius - 0.01, y: 5 }), 1); assert.equal(c.list.length, 0);
  c.maybeDrop(0, 0, 'mid'); c.step(CLOVER.ttl + 0.1, { x: 50, y: 50 }); assert.equal(c.list.length, 0, 'it faded');
  for (let i = 0; i < CLOVER.max + 5; i++) c.maybeDrop(i, 0, 'mid'); assert.equal(c.list.length, CLOVER.max); assert.ok(c.list.every(x => x.x >= 5), 'the oldest gave way');
});

test('collecting enough clovers starts beast mode: timed, with a warning at the end, double score, then it stops', () => {
  const b = createBeast();
  for (let i = 0; i < CLOVER.needed - 1; i++) assert.equal(b.collect(1), false);
  assert.equal(b.state.meter, CLOVER.needed - 1); assert.equal(b.active, false); assert.equal(b.scoreMult, 1);
  assert.equal(b.collect(1), true); assert.ok(b.active); assert.equal(b.state.meter, 0); assert.equal(b.scoreMult, CLOVER.scoreMult); assert.equal(b.warning, false);
  let t = 0, warnedAt = null, endedAt = null; while (t < 30) { t += 0.05; if (b.step(0.05)) { endedAt = t; break; } if (b.warning && warnedAt === null) warnedAt = t; }
  assert.ok(Math.abs(endedAt - CLOVER.seconds) < 0.1, `lasted ${endedAt}`); assert.ok(Math.abs((endedAt - warnedAt) - CLOVER.warn) < 0.2, `warning ${endedAt - warnedAt}s`);
  assert.equal(b.active, false); assert.equal(b.scoreMult, 1);
});

test('clovers collected while a beast is running do not start another one or pile up; reset clears everything; start({forever}) never ends', () => {
  const b = createBeast(); b.start(); assert.equal(b.collect(3), false); assert.equal(b.state.meter, 0);
  b.reset(); assert.equal(b.active, false); assert.equal(b.state.meter, 0);
  b.start({ forever: true }); for (let i = 0; i < 10000; i++) b.step(1); assert.ok(b.active && !b.warning);
});
