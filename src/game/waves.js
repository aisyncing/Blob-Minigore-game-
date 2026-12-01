// Wave design and the director that runs it. Pure: it only says what should spawn and when; the game decides where.

/**
 * What wave n (1, 2, 3 ...) is made of: a hand-written table for the first ten waves so the ramp can be tuned wave by wave, then a formula that keeps
 * growing it. big/mid/small are the tiers that spawn (a big also breaks into 2 mids when shot); `interval` is the average seconds between spawns.
 * Wave 1 is four mids and nothing else, so a first-time player meets one kind of enemy; the first giant arrives in wave 2.
 */
const TABLE = [            // wave:   big mid small  interval
  [0, 4, 0, 1.2],          //  1
  [1, 4, 0, 1.1],          //  2
  [1, 5, 3, 1.05],         //  3   fast minis join
  [1, 5, 5, 1.0],          //  4
  [2, 6, 6, 0.95],         //  5
  [2, 6, 8, 0.9],          //  6
  [3, 7, 9, 0.85],         //  7
  [3, 7, 11, 0.8],         //  8
  [4, 8, 12, 0.75],        //  9
  [4, 8, 14, 0.7],         // 10
];
export function waveSpec(n) {
  const [big, mid, small, interval] = n <= TABLE.length ? TABLE[n - 1] : [Math.floor(n * 0.4), Math.round(4 + n * 0.4), Math.round(n * 1.4), Math.max(0.4, 0.7 - 0.025 * (n - 10))];
  return { big, mid, small, total: big + mid + small, interval };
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
export function createDirector({ rand = Math.random, maxLive = 100, firstDelay = 1.5, restDelay = 3.2, surgeEvery = 0.38 } = {}) {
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
        if (!st.queue.length && live === 0) { st.phase = 'rest'; st.t = restDelay; ev.push({ type: 'clear', n: st.wave }); }
      }
      return ev;
    },
  };
}
