// The first-run lesson: step 1 "move" (left stick), a short breather, a lesson enemy walks in, step 2 "aim" (right stick until the gun
// points at it, slow motion), step 3 "shoot" (R2, slow motion) and back to normal speed once it is hit. Pure: it only tracks which step the
// player is on and what game speed that step wants. main.js decides what to hold back (waves) and the view draws the prompt.
//
//   off -> move -> gap -> wait -> aim -> shoot -> done          (only ever forward; cancel() goes back to off unless the lesson is done)
//
// After the lesson there is one more, shorter one: the first time a grenade launcher is in hand and an enemy is about, a card shows
// L1 / R1 (or Q / E) for the landing distance until the player has tried it. It runs beside the game (waves keep coming), in mild slow motion.
//
// Time passed to update() is REAL time, so easing and the stick holds are unaffected by the slow motion this module asks for.
import { RULES } from './rules.js';

export function createTutorial(cfg = RULES.tutorial) {
  const st = { stage: 'off', hold: 0, gapT: 0, waitT: 0, scale: 1, needKill: false, lob: { phase: 'off', t: 0, moved: 0, last: 0 } };
  const lob = st.lob, STEP = { move: 1, aim: 1, shoot: 1 };
  const target = () => (st.stage === 'aim' || st.stage === 'shoot' ? (cfg.slowShoot ?? cfg.slow) : st.stage === 'move' ? cfg.slow : lob.phase === 'show' ? (cfg.lobSlow ?? cfg.slow) : 1);
  return {
    state: st,
    /** true while the first lesson is up (waves must wait) */
    get active() { return st.stage === 'move' || st.stage === 'gap' || st.stage === 'wait' || st.stage === 'aim' || st.stage === 'shoot'; },
    get done() { return st.stage === 'done'; },
    /** which prompt card is up: 'move' | 'aim' | 'shoot' | 'lob', or null (also during the breather and while the enemy walks in) */
    get prompt() { return STEP[st.stage] ? st.stage : lob.phase === 'show' ? 'lob' : null; },
    /** game speed multiplier for this frame; exactly 1 whenever the lesson is not asking for slow motion */
    get timeScale() { return st.scale; },
    /** start the lesson (does nothing once it has been completed) */
    begin() { if (st.stage !== 'off') return; st.stage = 'move'; st.hold = 0; st.gapT = 0; st.waitT = 0; st.scale = cfg.slow; },
    /** abandon an unfinished lesson (menu, practice mode, restart): normal speed at once, and next begin() starts from step 1 */
    cancel() { if (st.stage !== 'done') st.stage = 'off'; if (lob.phase !== 'done') lob.phase = 'off'; st.needKill = false; st.hold = 0; st.gapT = 0; st.waitT = 0; st.scale = 1; },
    skip() { st.stage = 'done'; lob.phase = 'done'; st.scale = 1; },
    /** Call once per frame with real seconds and what the game sees:
     *    moveMag    the shaped left-stick magnitude
     *    gunReady   whether a pull of the trigger would fire
     *    enemyDist  distance to the lesson enemy once it is up and walking, else null
     *    engage     how close the enemy must be before the aim prompt shows (default RULES.tutorial.engage)
     *    aimErr     angle (radians) between where the gun points and the lesson enemy, but only while the player is aiming themselves (stick, arrows, mouse); else null
     *    launcher   a grenade launcher is in hand;  enemyNear  a live enemy is within lobRange;  lobDist  the landing distance now */
    update(realDt, { moveMag = 0, gunReady = true, enemyDist = null, aimErr = null, engage = cfg.engage, launcher = false, enemyNear = false, lobDist = 0 } = {}) {
      if (st.stage === 'move') {
        st.hold = moveMag >= cfg.moveMag ? st.hold + realDt : 0;
        if (st.hold >= cfg.moveHold) { st.stage = 'gap'; st.gapT = 0; st.hold = 0; }
      } else if (st.stage === 'gap') {
        st.gapT += realDt;
        if (st.gapT >= cfg.gap) { st.stage = 'wait'; st.waitT = 0; }
      } else if (st.stage === 'wait') {             // the enemy walks in at normal speed; the prompt waits until it is within reach (and the gun can fire)
        st.waitT += realDt;
        if (gunReady && ((enemyDist != null && enemyDist <= engage) || st.waitT >= cfg.waitMax)) { st.stage = 'aim'; st.hold = 0; }
      } else if (st.stage === 'aim') {
        if (!st.needKill) st.stage = 'shoot';       // no enemy could be placed: nothing to line up with
        else { st.hold = aimErr != null && aimErr <= cfg.aimTol ? st.hold + realDt : 0; if (st.hold >= cfg.aimHold) { st.stage = 'shoot'; st.hold = 0; } }
      } else if (st.stage === 'done' && lob.phase !== 'done') {
        if (lob.phase === 'off') { if (launcher && enemyNear) { lob.phase = 'show'; lob.t = 0; lob.moved = 0; lob.last = lobDist; } }
        else {
          lob.t += realDt; lob.moved += Math.abs(lobDist - lob.last); lob.last = lobDist;
          if (!launcher) lob.phase = 'off';                                         // it ran dry (or the flamethrower took over): wait for the next one
          else if (lob.moved >= cfg.lobMove || lob.t >= cfg.lobMax) lob.phase = 'done';
        }
      }
      const want = target(), rate = (1 - Math.min(cfg.slow, cfg.slowShoot ?? cfg.slow, cfg.lobSlow ?? cfg.slow)) / cfg.ease * realDt;
      st.scale = Math.abs(st.scale - want) <= rate ? want : st.scale + Math.sign(want - st.scale) * rate;
    },
    /** the gun reports every shot it really fires; without a lesson enemy the first one during aim or shoot completes the lesson */
    onShot() { if ((st.stage === 'aim' || st.stage === 'shoot') && !st.needKill) st.stage = 'done'; },
    /** the lesson has an enemy to shoot: it only completes when that enemy dies, not at the first pull of the trigger */
    expectKill() { st.needKill = true; },
    onEnemyDead() { if (st.stage === 'wait' || st.stage === 'aim' || st.stage === 'shoot') st.stage = 'done'; },
  };
}
