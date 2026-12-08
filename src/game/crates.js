// Airdrops (Iteration 6): from the mid game a crate falls near the hero. Its landing spot is marked while it falls, it waits for a while after
// landing, and walking over it opens it. What it holds (a shotgun or a grenade launcher, as in Minigore) changes every few seconds: you get what it shows when you open it.
// Crates come with the waves and also after a run of kills. Pure: no DOM, no three.js.
import { RULES } from './rules.js';

export function createCrates({ rand = Math.random, rules = RULES.crate } = {}) {
  const R = rules, list = []; let nextId = 1, killsLeft = 0;
  const nextKills = () => Math.round(R.kills[0] + rand() * (R.kills[1] - R.kills[0]));
  killsLeft = nextKills();
  const clear = (w, x, y, r) => {
    if (x < w.bounds.minX + 2 || x > w.bounds.maxX - 2 || y < w.bounds.minY + 2 || y > w.bounds.maxY - 2) return false;
    for (const q of w.pockets || []) if (x > q.x0 - r && x < q.x1 + r && y > q.y0 - r && y < q.y1 + r) return false;      // never in a gate pocket
    for (const c of w.circles) if (Math.hypot(x - c.x, y - c.y) < c.r + r) return false;
    for (const b of w.boxes) { const qx = Math.max(b.x - b.hw, Math.min(b.x + b.hw, x)), qy = Math.max(b.y - b.hh, Math.min(b.y + b.hh, y)); if (Math.hypot(x - qx, y - qy) < r) return false; }
    return true;
  };
  return {
    list,
    /** Does wave n bring a crate? */
    dueIn(n) { return n >= R.firstWave && (n - R.firstWave) % R.every === 0; },
    /** Drop one near the hero p, inside `world`. Returns the crate or null if no spot was found. */
    drop(p, world, contents = rand() < 0.5 ? 'shotgun' : 'launcher') {
      if (list.length >= R.max) return null;
      for (let i = 0; i < 40; i++) {
        const a = rand() * Math.PI * 2, d = R.near + rand() * (R.far - R.near), x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
        if (!clear(world, x, y, 1.1)) continue;
        const c = { id: nextId++, x, y, contents, state: 'falling', t: 0, fall: R.fall, wait: 0, swapT: 0 }; list.push(c); return c;
      }
      return null;
    },
    /** Advance. Returns events: { type: 'land' | 'open' | 'expire', crate }. */
    step(dt, p) {
      const ev = [];
      for (let i = list.length - 1; i >= 0; i--) {
        const c = list[i]; c.t += dt;
        if (c.state === 'falling') { if (c.t >= c.fall) { c.state = 'landed'; c.wait = 0; ev.push({ type: 'land', crate: c }); } continue; }
        c.wait += dt; c.swapT += dt; if (c.swapT >= R.swap) { c.swapT = 0; c.contents = c.contents === 'shotgun' ? 'launcher' : 'shotgun'; ev.push({ type: 'swap', crate: c }); }
        if (Math.hypot(c.x - p.x, c.y - p.y) <= R.pickupRadius) { list.splice(i, 1); ev.push({ type: 'open', crate: c }); }
        else if (c.wait >= R.ttl) { list.splice(i, 1); ev.push({ type: 'expire', crate: c }); }
      }
      return ev;
    },
    /** A critter died: after enough kills a crate drops near the hero. Returns the new crate or null. */
    onKill(p, world) { if (--killsLeft > 0) return null; killsLeft = nextKills(); return this.drop(p, world); },
    reset() { list.length = 0; killsLeft = nextKills(); },
  };
}
