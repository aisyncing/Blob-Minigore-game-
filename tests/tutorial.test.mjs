import test from 'node:test';
import assert from 'node:assert/strict';
import { createTutorial } from '../src/game/tutorial.js';
import { RULES } from '../src/game/rules.js';

const C = RULES.tutorial, DT = 1 / 60;
const run = (t, secs, input) => { for (let i = 0; i < Math.round(secs / DT); i++) t.update(DT, input); };
const NEAR = { enemyDist: 6 }, FAR = { enemyDist: 12 }, ON = { enemyDist: 6, aimErr: 0.05 };
const atWait = () => { const t = createTutorial(); t.begin(); run(t, 0.5, { moveMag: 1 }); run(t, C.gap + 0.1, { moveMag: 0 }); return t; };
const withEnemy = () => { const t = atWait(); t.expectKill(); return t; };      // main.js calls expectKill() when the lesson enemy is placed
const atAim = () => { const t = withEnemy(); run(t, 0.1, NEAR); return t; };
const atShoot = () => { const t = atAim(); run(t, 0.5, ON); return t; };
const afterLesson = () => { const t = atShoot(); t.onEnemyDead(); run(t, C.ease + 0.1, {}); return t; };

test('begin starts the lesson at step 1 in slow motion; waves must wait', () => {
  const t = createTutorial(); assert.equal(t.state.stage, 'off'); assert.equal(t.active, false); assert.equal(t.timeScale, 1); assert.equal(t.prompt, null);
  t.begin(); assert.equal(t.state.stage, 'move'); assert.equal(t.active, true); assert.equal(t.timeScale, C.slow); assert.equal(t.prompt, 'move');
});

test('stick drift and short flicks do not complete the movement step', () => {
  const t = createTutorial(); t.begin();
  run(t, 10, { moveMag: 0 }); assert.equal(t.state.stage, 'move');                       // dead stick (drift is below the deadzone, so it reads 0)
  run(t, 10, { moveMag: C.moveMag - 0.01 }); assert.equal(t.state.stage, 'move');        // a light touch below the threshold
  for (let i = 0; i < 20; i++) { run(t, C.moveHold - 0.07, { moveMag: 1 }); run(t, 0.05, { moveMag: 0 }); }   // many taps, each shorter than the hold
  assert.equal(t.state.stage, 'move');
});

test('pushing the stick completes step 1; then a breather, then the enemy walks in (no prompt yet)', () => {
  const t = createTutorial(); t.begin();
  run(t, C.moveHold + 0.05, { moveMag: 0.8 }); assert.equal(t.state.stage, 'gap'); assert.equal(t.prompt, null);
  assert.equal(t.active, true, 'waves still wait during the breather');
  run(t, C.gap - 0.2, {}); assert.equal(t.state.stage, 'gap');
  run(t, 0.4, {}); assert.equal(t.state.stage, 'wait'); assert.equal(t.prompt, null, 'no card while the enemy is on its way'); assert.equal(t.active, true);
});

test('the aim prompt waits until the enemy is inside the shooting radius, and until the gun can fire', () => {
  const t = withEnemy();
  run(t, 3, FAR); assert.equal(t.state.stage, 'wait', 'a far enemy does not start it');
  run(t, 3, { enemyDist: C.engage + 0.01 }); assert.equal(t.state.stage, 'wait', 'just outside does not either');
  run(t, 3, { enemyDist: null }); assert.equal(t.state.stage, 'wait', 'no enemy yet (still rising) does not either');
  run(t, 1, { enemyDist: C.engage, gunReady: false }); assert.equal(t.state.stage, 'wait', 'a gun that cannot fire waits');
  run(t, 0.1, { enemyDist: C.engage, gunReady: true }); assert.equal(t.state.stage, 'aim'); assert.equal(t.prompt, 'aim');
});

test('the engage distance can be passed in (the gun\'s full-damage distance may be shorter)', () => {
  const t = withEnemy(); run(t, 1, { enemyDist: 7, engage: 6 }); assert.equal(t.state.stage, 'wait'); run(t, 0.1, { enemyDist: 5.9, engage: 6 }); assert.equal(t.state.stage, 'aim');
});

test('without any enemy the wait gives up after waitMax and the lesson falls back to "shoot anything"', () => {
  const t = atWait(); run(t, C.waitMax - 1, {}); assert.equal(t.state.stage, 'wait'); run(t, 1.2, {});
  assert.equal(t.state.stage, 'shoot', 'it gave up waiting, and with nothing to line up with it goes straight to shooting'); t.onShot(); assert.equal(t.state.stage, 'done');
});

test('aim: the gun must be lined up on the enemy by the player, steadily, before step 3', () => {
  const t = atAim();
  run(t, 5, { enemyDist: 6, aimErr: null }); assert.equal(t.state.stage, 'aim', 'no aiming input does not count (aim help alone is not the lesson)');
  run(t, 5, { enemyDist: 6, aimErr: C.aimTol + 0.05 }); assert.equal(t.state.stage, 'aim', 'pointing at the wrong place does not count');
  for (let i = 0; i < 20; i++) { run(t, C.aimHold - 0.1, { enemyDist: 6, aimErr: 0.02 }); run(t, 0.05, { enemyDist: 6, aimErr: 1 }); }
  assert.equal(t.state.stage, 'aim', 'a sweep across the enemy is not a hold');
  run(t, C.aimHold + 0.05, ON); assert.equal(t.state.stage, 'shoot'); assert.equal(t.prompt, 'shoot');
});

test('a shot alone never ends the lesson while there is an enemy; killing the enemy does, from any step after the wait', () => {
  const t = atAim(); t.onShot(); assert.equal(t.state.stage, 'aim');
  const u = atShoot(); u.onShot(); assert.equal(u.state.stage, 'shoot'); u.onEnemyDead(); assert.equal(u.state.stage, 'done'); assert.equal(u.active, false); assert.equal(u.prompt, null);
  const v = atAim(); v.onEnemyDead(); assert.equal(v.state.stage, 'done', 'shot down before the aim step finished: done');
  const w = withEnemy(); w.onEnemyDead(); assert.equal(w.state.stage, 'done');
});

test('stage order cannot be skipped: moving during later steps or a shot during step 1 changes nothing', () => {
  const t = atShoot(); run(t, 2, { moveMag: 1, ...ON }); assert.equal(t.state.stage, 'shoot');
  const u = createTutorial(); u.begin(); u.onShot(); run(u, 1, { moveMag: 0 }); assert.equal(u.state.stage, 'move');
  const w = withEnemy(); run(w, 1, { moveMag: 1, aimErr: 0, enemyDist: 12 }); assert.equal(w.state.stage, 'wait', 'a far enemy and perfect aim cannot skip the wait');
});

test('game speed: slow for move, normal while the enemy walks in, slower for aim and shoot (kept until the hit), then normal', () => {
  const t = createTutorial(); t.begin(); run(t, 1, { moveMag: 0 }); assert.equal(t.timeScale, C.slow);
  run(t, C.moveHold + 0.05, { moveMag: 1 }); assert.equal(t.state.stage, 'gap');           // step 1 completes; speed is on its way back to 1
  assert.ok(t.timeScale > C.slow && t.timeScale < 1, 'mid-ease: ' + t.timeScale);
  run(t, C.ease + 0.05, {}); assert.equal(t.timeScale, 1, 'settles on exactly 1');
  t.expectKill(); run(t, C.gap, {}); assert.equal(t.state.stage, 'wait'); run(t, 2, FAR); assert.equal(t.timeScale, 1, 'the walk-in is at normal speed');
  run(t, 0.1, NEAR); assert.equal(t.state.stage, 'aim'); run(t, C.ease + 0.05, NEAR); assert.equal(t.timeScale, C.slowShoot, 'aiming is in slow motion');
  run(t, 3, ON); assert.equal(t.state.stage, 'shoot'); assert.equal(t.timeScale, C.slowShoot, 'and it stays slow through the aim-to-shoot change');
  t.onShot(); run(t, 2, ON); assert.equal(t.timeScale, C.slowShoot, 'a shot that does not kill keeps the slow motion');
  t.onEnemyDead(); run(t, C.ease + 0.05, {}); assert.equal(t.timeScale, 1, 'normal speed after the hit');
});

test('cancel restores normal speed at once and the next begin starts over; a finished lesson never restarts', () => {
  const t = atShoot();
  t.cancel(); assert.equal(t.timeScale, 1); assert.equal(t.state.stage, 'off'); assert.equal(t.active, false); assert.equal(t.state.needKill, false);
  t.begin(); assert.equal(t.state.stage, 'move');
  const d = atShoot(); d.onEnemyDead(); d.cancel(); assert.equal(d.state.stage, 'done'); assert.equal(d.timeScale, 1);
  d.begin(); assert.equal(d.state.stage, 'done', 'retry after completion skips the lesson');
});

test('skip finishes everything at normal speed', () => {
  const t = createTutorial(); t.begin(); t.skip(); assert.equal(t.state.stage, 'done'); assert.equal(t.timeScale, 1); assert.equal(t.active, false);
  run(t, 1, { launcher: true, enemyNear: true }); assert.equal(t.prompt, null, 'no grenade lesson after a skip');
});

/* ---- the grenade lesson ---- */
const LAUNCH = { launcher: true, enemyNear: true };

test('grenade lesson: nothing until the first lesson is finished', () => {
  const t = atShoot(); run(t, 1, { ...ON, ...LAUNCH }); assert.equal(t.state.lob.phase, 'off');
  const off = createTutorial(); run(off, 2, LAUNCH); assert.equal(off.prompt, null, 'no lesson at all (practice range, ?tutorial=off) means no grenade card either');
});

test('grenade lesson: needs a launcher in hand AND an enemy about', () => {
  const t = afterLesson();
  run(t, 2, { launcher: true, enemyNear: false }); assert.equal(t.prompt, null, 'no enemy: no card');
  run(t, 2, { launcher: false, enemyNear: true }); assert.equal(t.prompt, null, 'no launcher: no card');
  run(t, 0.1, { ...LAUNCH, lobDist: 6 }); assert.equal(t.prompt, 'lob'); assert.equal(t.active, false, 'waves never wait for it');
});

test('grenade lesson: mild slow motion while it is up; ends once the landing ring has been moved, then normal speed, and never again', () => {
  const t = afterLesson(); run(t, 0.1, { ...LAUNCH, lobDist: 6 }); run(t, C.ease + 0.05, { ...LAUNCH, lobDist: 6 }); assert.equal(t.timeScale, C.lobSlow);
  run(t, 2, { ...LAUNCH, lobDist: 6 }); assert.equal(t.prompt, 'lob', 'standing there does not end it');
  for (let d = 6; d < 6 + C.lobMove + 0.2; d += 0.1) t.update(DT, { ...LAUNCH, lobDist: d });
  assert.equal(t.prompt, null); assert.equal(t.state.lob.phase, 'done'); run(t, C.ease + 0.05, LAUNCH); assert.equal(t.timeScale, 1);
  run(t, 5, { ...LAUNCH, lobDist: 7 }); assert.equal(t.prompt, null, 'shown once only');
});

test('grenade lesson: either bumper counts (the ring can move nearer or farther) and it is short even if ignored', () => {
  const t = afterLesson(); run(t, 0.1, { ...LAUNCH, lobDist: 8 }); assert.equal(t.prompt, 'lob');
  for (let d = 8; d > 8 - C.lobMove - 0.2; d -= 0.1) t.update(DT, { ...LAUNCH, lobDist: d }); assert.equal(t.state.lob.phase, 'done', 'L1 (nearer) counts too');
  const u = afterLesson(); run(u, 0.1, { ...LAUNCH, lobDist: 6 }); run(u, C.lobMax - 0.5, { ...LAUNCH, lobDist: 6 }); assert.equal(u.prompt, 'lob'); run(u, 1, { ...LAUNCH, lobDist: 6 });
  assert.equal(u.prompt, null, 'it times out'); assert.equal(u.state.lob.phase, 'done');
});

test('grenade lesson: if the launcher runs dry while it shows, it hides and waits for the next one', () => {
  const t = afterLesson(); run(t, 0.1, { ...LAUNCH, lobDist: 6 }); assert.equal(t.prompt, 'lob');
  run(t, 0.1, { launcher: false, enemyNear: true, lobDist: 6 }); assert.equal(t.prompt, null); assert.equal(t.state.lob.phase, 'off');
  run(t, 0.1, { ...LAUNCH, lobDist: 6 }); assert.equal(t.prompt, 'lob', 'a new launcher shows it again (it was never tried)');
});

test('grenade lesson: restarting the run mid-lesson hides it at once; a finished one stays finished', () => {
  const t = afterLesson(); run(t, 0.1, { ...LAUNCH, lobDist: 6 }); t.cancel(); assert.equal(t.prompt, null); assert.equal(t.timeScale, 1); assert.equal(t.state.lob.phase, 'off');
  const d = afterLesson(); run(d, 0.1, { ...LAUNCH, lobDist: 6 }); d.skip(); d.cancel(); assert.equal(d.state.lob.phase, 'done');
});
