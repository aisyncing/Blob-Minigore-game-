// Wave design and the director that runs it. Pure: it only says what should spawn and when; the game decides where.
import { RULES } from './rules.js';

/**
 * What wave n (1, 2, 3 ...) is made of: a hand-written table for the first ten waves so the ramp can be tuned wave by wave, then a formula that keeps
 * growing it. big/mid/small are the tiers that spawn (a big also breaks into 2 mids when shot); `interval` is the average seconds between spawns.
 * Wave 1 is four mids and nothing else, so a first-time player meets one kind of enemy; the first giant arrives in wave 2.
 */
const TABLE = [            // wave:   big mid small  interval
  [0, 4, 0, 1.5],          //  1   four mids and nothing else, spread out
  [1, 5, 0, 1.1],          //  2   the first giant
  [1, 6, 4, 1.0],          //  3   fast minis join
  [2, 7, 6, 0.95],         //  4
  [3, 8, 9, 0.85],         //  5   HORDE
  [3, 9, 10, 0.8],         //  6
  [4, 10, 12, 0.75],       //  7
  [4, 11, 14, 0.7],        //  8
  [5, 12, 16, 0.65],       //  9
  [6, 14, 20, 0.55],       // 10   HORDE
];
export const isHorde = n => n > 0 && n % RULES.ramp.horde === 0;
export function waveSpec(n) {
  const [big, mid, small, interval] = n <= TABLE.length ? TABLE[n - 1] : [Math.floor(n * 0.55), Math.round(6 + n * 0.8), Math.round(n * 2), Math.max(0.4, 0.55 - 0.02 * (n - 10))];
  return { big, mid, small, total: big + mid + small, interval };
}

/**
 * The pace of the run at wave n: how many critters may still be alive when the next wave begins, and how long the pause is. Early waves end
 * cleanly with a breather; from wave 4 the next one starts while a few are still around, and the breather shrinks. (Pass this to createDirector as `pace`.)
 */
export function paceFor(n) {
  const R = RULES.ramp, O = R.overlap;
  return { left: n >= O.from ? Math.min(O.max, Math.round(O.base + O.per * n)) : 0, rest: Math.max(R.rest.min, R.rest.first - R.rest.per * Math.max(0, n - 1)) };
}

/** Turns a wave spec into a shuffled list of tiers to spawn. */
export function waveQueue(n, rand = Math.random) {
  const s = waveSpec(n), q = [];
  for (let i = 0; i < s.big; i++) q.push('big');
  for (let i = 0; i < s.mid; i++) q.push('mid');
  for (let i = 0; i < s.small; i++) q.push('small');
  for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; }
  return q;
}

/**
 * step(dt, live) -> events: { type: 'wave', n } | { type: 'spawn', tier } | { type: 'clear', n }
 * `live` is how many critters exist right now (including ones still climbing out). New ones wait while the arena is full.
 */
export function createDirector({ rand = Math.random, maxLive = 100, firstDelay = 1.5, restDelay = 3.2, surgeEvery = 0.38, pace = null } = {}) {
  const st = { wave: 0, phase: 'rest', t: firstDelay, queue: [], spawnT: 0, surge: false, surgeT: 0 };
  return {
    state: st,
    reset() { st.wave = 0; st.phase = 'rest'; st.t = firstDelay; st.queue = []; st.spawnT = 0; st.surge = false; st.surgeT = 0; },
    /** While a beast is running: extra critters keep arriving (mostly small and mid), whatever the phase, so there is a crowd to rampage through. */
    setSurge(on) { st.surge = on; st.surgeT = 0.2; },
    step(dt, live) {
      const ev = [];
      if (st.surge && st.wave > 0) {
        st.surgeT -= dt;
        while (st.surgeT <= 0 && live + ev.filter(e => e.type === 'spawn').length < maxLive) { ev.push({ type: 'spawn', tier: rand() < 0.6 ? 'small' : 'mid', surge: true }); st.surgeT += surgeEvery; }
        if (st.surgeT < 0) st.surgeT = 0;
      }
      if (st.phase === 'rest') {
        st.t -= dt;
        if (st.t <= 0) { st.wave++; st.queue = waveQueue(st.wave, rand); st.spawnT = 0.6; st.phase = 'fight'; ev.push({ type: 'wave', n: st.wave, total: st.queue.length }); }
      } else {
        st.spawnT -= dt;
        while (st.queue.length && st.spawnT <= 0 && live + ev.filter(e => e.type === 'spawn').length < maxLive) {
          ev.push({ type: 'spawn', tier: st.queue.shift() }); st.spawnT += waveSpec(st.wave).interval * (0.6 + rand() * 0.8);
        }
        if (st.spawnT < 0) st.spawnT = 0;
        const pc = pace ? pace(st.wave) : null;      // with a pace, the wave counts as done (and the next begins after a short breather) while a few critters are still alive
        if (!st.queue.length && live <= (pc ? pc.left : 0)) { st.phase = 'rest'; st.t = pc ? pc.rest : restDelay; ev.push({ type: 'clear', n: st.wave }); }
      }
      return ev;
    },
  };
}
