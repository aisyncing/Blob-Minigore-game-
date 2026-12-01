// Iteration 6: clovers and beast mode. Pure (no DOM, no three.js), unit tested.
//
// Killed critters sometimes drop a clover. Walking over one collects it. Collect `needed` clovers and you turn into a beast: bigger, angrier,
// unable to be hurt, and every kill is worth double, for `seconds`, with a warning for the last `warn` seconds (Minigore's "it wore off while I was
// surrounded" death was a known pain point, so the end is announced by the look of the hero, see src/hero/beast.js).
// There is no on-screen meter: the clovers you hold circle the hero (src/hero/cloverView.js).

export const CLOVER = {
  needed: 4,                 // clovers to collect for one beast mode
  seconds: 10,               // how long it lasts
  warn: 3,                   // the last this-many seconds are the warning
  ttl: 14,                   // a dropped clover stays this long before it fades away
  pickupRadius: 1.2,         // how close the hero has to walk (centre to centre)
  max: 10,                   // clovers lying around at once
  drop: { big: 0.75, mid: 0.35, small: 0.12 },   // chance a dying critter of this size drops one
  pity: 6,                   // after this many kills in a row without a drop, the next kill drops one
  scoreMult: 2,              // kills are worth this much while the beast lasts
  holdMax: 8,                // never carry more than this
};

/** Dropped clovers lying on the ground. */
export function createClovers({ rand = Math.random, rules = CLOVER } = {}) {
  const R = rules, list = []; let dry = 0, nextId = 1;
  return {
    list,
    /** A critter of this tier died at (x, y). Maybe leaves a clover. Returns it or null. */
    maybeDrop(x, y, tier) {
      const p = R.drop[tier] ?? 0.2; dry++;
      if (rand() >= p && dry < R.pity) return null;
      dry = 0; if (list.length >= R.max) list.shift();                        // the oldest one gives way
      const c = { id: nextId++, x, y, age: 0, ttl: R.ttl }; list.push(c); return c;
    },
    /** Advance and collect. p: { x, y }. Returns how many clovers the hero picked up this step. */
    step(dt, p) {
      let got = 0;
      for (let i = list.length - 1; i >= 0; i--) {
        const c = list[i]; c.age += dt;
        if (Math.hypot(c.x - p.x, c.y - p.y) <= R.pickupRadius) { list.splice(i, 1); got++; }
        else if (c.age >= c.ttl) list.splice(i, 1);
      }
      return got;
    },
    reset() { list.length = 0; dry = 0; },
  };
}

/** The meter and the transformation. */
export function createBeast({ rules = CLOVER } = {}) {
  const R = rules, st = { meter: 0, active: false, left: 0, forever: false };
  return {
    state: st,
    get active() { return st.active; },
    /** true while the last seconds are ticking down */
    get warning() { return st.active && !st.forever && st.left <= R.warn; },
    /** Add collected clovers. Returns true when this started beast mode. */
    collect(n = 1) {
      if (st.active) return false;                                        // picked up during a beast: nothing is banked, the beast has to end first
      st.meter = Math.min(R.holdMax, st.meter + n);
      if (st.meter >= R.needed) { st.meter = 0; st.active = true; st.left = R.seconds; return true; }
      return false;
    },
    /** Start by hand (tests, the ?beast shortcut). forever: no countdown (the home screen's side-by-side look). */
    start({ forever = false } = {}) { st.meter = 0; st.active = true; st.forever = forever; st.left = forever ? Infinity : R.seconds; },
    end() { st.active = false; st.forever = false; st.left = 0; },
    /** Returns true on the step beast mode ends. */
    step(dt) {
      if (!st.active || st.forever) return false;
      st.left -= dt; if (st.left <= 0) { this.end(); return true; } return false;
    },
    /** Score multiplier for kills right now. */
    get scoreMult() { return st.active ? R.scoreMult : 1; },
    reset() { st.meter = 0; this.end(); },
  };
}
