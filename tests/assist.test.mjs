import test from 'node:test';
import assert from 'node:assert/strict';
import { aimAuto, wantsFire, chooseAim, threatScore, THREAT } from '../src/game/assist.js';
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} vs ${b}`);
const W = { boxes: [], circles: [] };
const T = (x, y, extra = {}) => ({ x, y, r: 0.55, alive: true, ...extra });
const O = { x: 0, y: 0 };

test('auto aims straight at the nearest visible target', () => {
  const r = aimAuto(O, [T(5, 0), T(0, -9)], W);
  assert.equal(r.aiming, true); near(r.x, 1); near(r.y, 0);
});
test('auto with nothing in range or sight reports not aiming', () => {
  assert.equal(aimAuto(O, [], W).aiming, false);
  assert.equal(aimAuto(O, [T(0, -30)], W, 18).aiming, false, 'out of range');
  assert.equal(aimAuto(O, [T(0, -8, { alive: false })], W).aiming, false, 'dead');
});
test('auto never aims through a wall, and falls to the next target', () => {
  const walls = { boxes: [{ x: 0, y: -4, hw: 3, hh: 0.2 }], circles: [] };
  assert.equal(aimAuto(O, [T(0, -8)], walls).aiming, false);
  const r = aimAuto(O, [T(0, -8), T(9, 0)], walls);
  assert.equal(r.target.x, 9);
});
test('threat: a critter winding up beats a nearer calm one', () => {
  const calm = T(0, -3, { tier: 'mid', state: 'chase' }), hitting = T(4, 0, { tier: 'mid', state: 'windup' });
  assert.equal(aimAuto(O, [calm, hitting], W).target, hitting);
});
test('threat: at similar range a giant beats a mid, a mid beats a mini', () => {
  const mini = T(0, -5, { tier: 'small' }), mid = T(5, 0, { tier: 'mid' }), giant = T(0, 5.2, { tier: 'big' });
  assert.equal(aimAuto(O, [mini, mid, giant], W).target, giant);
  assert.equal(aimAuto(O, [mini, mid], W).target, mid);
});
test('threat does not drag the aim across the arena: a far giant loses to a near mini', () => {
  const mini = T(0, -2, { tier: 'small' }), giant = T(0, 14, { tier: 'big' });
  assert.equal(aimAuto(O, [mini, giant], W).target, mini);
  assert.ok(THREAT.windup + THREAT.tier.big < 12, 'the bonuses stay modest');
});
test('threatScore: plain distance for targets with no tier or state (the dummy)', () => { near(threatScore({}, 7), 7); });
test('equal scores keep list order', () => {
  const a = T(0, -4), b = T(0, -4);
  assert.equal(aimAuto(O, [a, b], W).target, a);
});

test('manual: pushing the aim stick fires, letting go stops', () => {
  assert.equal(wantsFire({ fire: false, aimMag: 0.6, mouseAim: false }, 'manual'), true);
  assert.equal(wantsFire({ fire: false, aimMag: 0, mouseAim: false }, 'manual'), false);
  assert.equal(wantsFire({ fire: false, aimMag: 0.01, mouseAim: false }, 'manual'), false, 'below the dead zone');
});
test('the cursor never fires by hovering; a click does', () => {
  assert.equal(wantsFire({ fire: false, aimMag: 1, mouseAim: true }, 'manual'), false);
  assert.equal(wantsFire({ fire: true, aimMag: 1, mouseAim: true }, 'manual'), true);
});
test('auto: only the fire button fires, the stick alone does not', () => {
  assert.equal(wantsFire({ fire: false, aimMag: 1, mouseAim: false }, 'auto'), false);
  assert.equal(wantsFire({ fire: true, aimMag: 0, mouseAim: false }, 'auto'), true);
});

test('manual never changes the aim and never auto-targets', () => {
  const a = chooseAim(O, { x: 0, y: -1 }, { x: 0, y: 0, mag: 0 }, true, [T(5, 0)], W, { mode: 'manual' });
  assert.deepEqual([a.x, a.y, a.source, a.target], [0, -1, 'explicit', null]);
});
test('manual with no stick: walking direction while firing, else nothing', () => {
  const walk = { x: 1, y: 0, mag: 1 };
  assert.equal(chooseAim(O, { x: 0, y: 0 }, walk, true, [T(0, -5)], W, { mode: 'manual' }).source, 'walk');
  assert.equal(chooseAim(O, { x: 0, y: 0 }, walk, false, [T(0, -5)], W, { mode: 'manual' }).aiming, false);
});
test('auto: the auto-target beats the stick and the walking direction; no target falls back to them', () => {
  const t = [T(0, -8)];
  const a = chooseAim(O, { x: 1, y: 0 }, { x: 0, y: 1, mag: 1 }, true, t, W, { mode: 'auto' });
  assert.equal(a.source, 'auto'); assert.ok(a.y < -0.99);
  const walls = { boxes: [{ x: 0, y: -4, hw: 3, hh: 0.2 }], circles: [] };
  assert.equal(chooseAim(O, { x: 1, y: 0 }, { x: 0, y: 1, mag: 1 }, true, t, walls, { mode: 'auto' }).source, 'explicit');
  assert.equal(chooseAim(O, { x: 0, y: 0 }, { x: 1, y: 0, mag: 1 }, true, t, walls, { mode: 'auto' }).source, 'walk');
});
