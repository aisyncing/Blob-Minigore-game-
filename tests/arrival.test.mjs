import test from 'node:test';
import assert from 'node:assert/strict';
import { markRadius, markerAt, arrivalShake, ARRIVAL_SHAKE, ARRIVAL_FAR } from '../src/hero/arrival.js';

test('the marker is never smaller than 0.9 units, and grows with the critter', () => {
  assert.equal(markRadius(0.38), 0.9); assert.ok(markRadius(0.7) > 0.9); assert.ok(markRadius(1.2) > markRadius(0.7));
});
test('marker: the ring closes in from 2.2x to exactly 1x, and the fill grows and brightens', () => {
  let ring = Infinity, fill = 0, op = 0;
  for (let i = 0; i <= 20; i++) { const m = markerAt(i / 20, 0); assert.ok(m.ring <= ring + 1e-9); assert.ok(m.fillScale >= fill - 1e-9); assert.ok(m.ringOpacity >= op - 1e-9); ring = m.ring; fill = m.fillScale; op = m.ringOpacity; }
  assert.equal(markerAt(0).ring, 2.2); assert.ok(Math.abs(markerAt(1).ring - 1) < 1e-9);
  assert.ok(markerAt(0).ringOpacity >= 0.5, 'visible from the first moment');
});
test('marker values stay in range for any k and age (opacity 0..1)', () => {
  for (const k of [-1, 0, 0.5, 1, 7]) for (const age of [0, 0.3, 5, 99]) { const m = markerAt(k, age); for (const v of [m.ringOpacity, m.fillOpacity]) assert.ok(v >= 0 && v <= 1, `${k},${age}: ${v}`); }
});
test('arrival shake is subtle, bounded, and fades with distance', () => {
  for (const tier of ['small', 'mid', 'big']) for (const how of ['drop', 'rise']) {
    let prev = Infinity;
    for (let d = 0; d <= 30; d += 2) { const s = arrivalShake(tier, how, d); assert.ok(s >= 0 && s <= 0.25 + 1e-9, `${tier} ${how} ${d}: ${s}`); assert.ok(s <= prev + 1e-9, 'never grows with distance'); prev = s; }
    assert.equal(arrivalShake(tier, how, ARRIVAL_FAR), 0); assert.equal(arrivalShake(tier, how, 99), 0);
  }
});
test('a drop thumps harder than a climb, a giant harder than a mid, a mid harder than a mini', () => {
  assert.ok(arrivalShake('mid', 'drop', 3) > arrivalShake('mid', 'rise', 3));
  assert.ok(arrivalShake('big', 'drop', 3) > arrivalShake('mid', 'drop', 3)); assert.ok(arrivalShake('mid', 'drop', 3) > arrivalShake('small', 'drop', 3));
});
test('the loudest arrival is well below the giant slam (0.45), so it stays a subtle thump', () => { assert.ok(Math.max(...Object.values(ARRIVAL_SHAKE)) <= 0.25); assert.ok(arrivalShake('mid', 'drop', 0) <= 0.12); });
test('unknown tier shakes nothing', () => { assert.equal(arrivalShake('weird', 'drop', 1), 0); });
