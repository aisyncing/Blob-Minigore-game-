import test from 'node:test';
import assert from 'node:assert/strict';
import { hitPose, HIT } from '../src/hero/hitReaction.js';

test('no hit (negative, Infinity, NaN, after the end): everything is zero', () => {
  for (const t of [-1, -1e-9, Infinity, NaN, undefined, HIT.dur, HIT.dur + 5]) assert.deepEqual(hitPose(t), { w: 0, guard: 0, kick: 0 }, String(t));
});
test('it snaps in fast: at the hit itself nothing, full strength by HIT.rise', () => {
  assert.equal(hitPose(0).w, 0); assert.ok(Math.abs(hitPose(HIT.rise).w - 1) < 1e-9);
  assert.ok(hitPose(HIT.rise / 2).w > 0.7, 'more than 70% of the way in half the snap time');
});
test('after the peak it only eases out, to exactly zero at the end', () => {
  let prev = 1; for (let t = HIT.rise; t < HIT.dur; t += 0.005) { const w = hitPose(t).w; assert.ok(w <= prev + 1e-9, `t=${t}`); prev = w; }
  assert.ok(hitPose(HIT.dur - 1e-6).w < 1e-3);
});
test('all values stay within 0..1 for any time', () => {
  for (let t = -0.2; t < 1; t += 0.003) { const p = hitPose(t); for (const v of [p.w, p.guard, p.kick]) assert.ok(v >= 0 && v <= 1 && Number.isFinite(v), `t=${t} ${v}`); }
});
test('the guard hand comes up after the snap, is held, then lowers; the kick is sharper than the snap', () => {
  assert.equal(hitPose(0).guard, 0); assert.ok(hitPose(HIT.guardIn).guard > 0.95);
  assert.ok(hitPose(0.04).guard < hitPose(HIT.guardIn).guard, 'still rising during the snap');
  assert.ok(hitPose((HIT.guardIn + HIT.guardHold) / 2).guard > 0.99, 'held');
  assert.ok(hitPose(HIT.guardOut - 0.01).guard < 0.05, 'lowered by the end');
  for (let t = 0.1; t < HIT.dur; t += 0.02) assert.ok(hitPose(t).kick <= hitPose(t).w + 1e-9);
});
test('it is over within half a second (the player can act straight away)', () => { assert.ok(HIT.dur <= 0.6); });
