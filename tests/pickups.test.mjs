// Ground pickups (src/game/pickups.js) and the nav map's rebuild when a crate is smashed (src/game/nav.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPickups, PICKUP_RULES } from '../src/game/pickups.js';
import { createNav } from '../src/game/nav.js';

test('a broken crate drops a heart only sometimes, and the heart is taken by walking over it while hurt', () => {
  const never = createPickups({ rand: () => 0.99 }), always = createPickups({ rand: () => 0.0 });
  assert.equal(never.drop(1, 1), null); assert.ok(always.drop(1, 1)); assert.equal(always.list.length, 1);
  assert.deepEqual(always.step(0.1, { x: 5, y: 5 }, true), [], 'too far to take');
  assert.deepEqual(always.step(0.1, { x: 1.2, y: 1 }, false), [], 'at full health nothing is taken');
  assert.equal(always.list.length, 1, 'and it stays for later');
  const ev = always.step(0.1, { x: 1.2, y: 1 }, true); assert.equal(ev.length, 1); assert.equal(ev[0].kind, 'heart'); assert.equal(always.list.length, 0);
});

test('an untouched heart fades away after its lifetime', () => {
  const p = createPickups({ rand: () => 0 }); p.drop(0, 0); p.step(PICKUP_RULES.life - 1, { x: 9, y: 9 }, true); assert.equal(p.list.length, 1); p.step(2, { x: 9, y: 9 }, true); assert.equal(p.list.length, 0);
  assert.ok(PICKUP_RULES.dropChance > 0 && PICKUP_RULES.dropChance < 0.6, 'only sometimes');
});

test('nav.rebuild() opens a route once the crate that blocked it is gone', () => {
  const crate = { x: 0, y: 0, hw: 0.6, hh: 1.0, crate: true };
  const world = { bounds: { minX: -6, maxX: 6, minY: -6, maxY: 6 }, circles: [], boxes: [{ x: 0, y: -3.5, hw: 0.4, hh: 2.5 }, { x: 0, y: 3.5, hw: 0.4, hh: 2.5 }, crate], pockets: [] };
  const nav = createNav(world); nav.update(4, 0);
  assert.equal(Number.isFinite(nav.distance('small', -4, 0)), false, 'the wall with the crate in its only gap is shut');
  world.boxes.splice(world.boxes.indexOf(crate), 1); nav.rebuild(); nav.update(4.5, 0); nav.update(4, 0);
  assert.equal(Number.isFinite(nav.distance('small', -4, 0)), true, 'with the crate gone the gap is a way through');
});
