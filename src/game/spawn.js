// Where and how critters arrive. Pure (no DOM), unit tested. Owns every spawn decision so waves can be designed as data.
//
// The director (waves.js) says "a mid spawns now"; this module decides WHERE, HOW (rising from the ground or dropping in from above) and in
// what FORMATION. Each wave picks one pattern, so a wave has a recognisable shape:
//   scatter  random spots around the arena (the original behaviour)         from wave 1
//   ring     evenly spaced around the hero, 12.5-16 units out               from wave 3
//   line     a row along one arena edge that then marches in                from wave 4
//   cluster  bursts of a few critters from one spot                         from wave 5
// FAIRNESS RULES, enforced on every position whatever the pattern: at least `minDistance` from the hero (never an ambush at your feet);
// inside the arena and not within `clearance` of any wall or prop; reachable by that size (when a route map is given); and every critter
// gets a visible warning of at least one second before it appears (`warn`). A pattern that cannot place a critter falls back to scatter.
import { RULES } from './rules.js';
import { Critter, TIERS } from './critters.js';

export const PATTERNS = ['scatter', 'ring', 'line', 'cluster'];

export function createSpawner({ world, nav = null, rand = Math.random, rules = RULES.spawn } = {}) {
  const R = rules, bd = world.bounds, TAU = Math.PI * 2, R2 = (a, b) => a + rand() * (b - a);
  const wave = { n: 0, total: 1, idx: 0, pattern: 'scatter', last: null, a0: 0, edge: 0, lineT: 0, centre: null, placed: [] };

  const clearSpot = (x, y, r) => {
    for (const c of world.circles) if (Math.hypot(x - c.x, y - c.y) < c.r + r) return false;
    for (const b of world.boxes) { const qx = Math.max(b.x - b.hw, Math.min(b.x + b.hw, x)), qy = Math.max(b.y - b.hh, Math.min(b.y + b.hh, y)); if (Math.hypot(x - qx, y - qy) < r) return false; }
    return true;
  };
  /** The fairness rules for one position. */
  function valid(tier, x, y, p) {
    const r = TIERS[tier].r;
    if (x < bd.minX + R.edgeMargin || x > bd.maxX - R.edgeMargin || y < bd.minY + R.edgeMargin || y > bd.maxY - R.edgeMargin) return false;
    if (Math.hypot(x - p.x, y - p.y) < R.minDistance) return false;
    if (!clearSpot(x, y, r + R.clearance)) return false;
    if (nav && !Number.isFinite(nav.distance(tier, x, y))) return false;
    return true;
  }
  const apart = (tier, x, y) => { const r = TIERS[tier].r; for (const q of wave.placed) if (Math.hypot(x - q.x, y - q.y) < r + q.r + 0.1) return false; return true; };

  function scatter(tier, p) {
    for (let i = 0; i < R.tries; i++) { const x = R2(bd.minX + R.edgeMargin, bd.maxX - R.edgeMargin), y = R2(bd.minY + R.edgeMargin, bd.maxY - R.edgeMargin); if (valid(tier, x, y, p)) return { x, y }; }
    return null;
  }
  function ring(tier, p) {
    const a = wave.a0 + wave.idx * (TAU / Math.max(1, wave.total));
    for (let i = 0; i < R.tries; i++) {
      const aa = a + (i ? R2(-0.35, 0.35) * Math.min(3, i) : 0), rr = R2(R.ring.min, R.ring.max) * (i > 8 ? R2(0.7, 1.1) : 1);
      const x = p.x + Math.cos(aa) * rr, y = p.y + Math.sin(aa) * rr; if (valid(tier, x, y, p) && apart(tier, x, y)) return { x, y };
    }
    return null;
  }
  function line(tier, p) {
    const horizontal = wave.edge < 2, side = wave.edge % 2 ? 1 : -1, off = (wave.idx - (wave.total - 1) / 2) * R.line.spacing;
    for (let i = 0; i < R.tries; i++) {
      const slide = i ? R2(-1.2, 1.2) * Math.min(4, i) : 0, inset = R.line.inset + (i > 6 ? R2(0, 3) : 0);
      const x = horizontal ? wave.lineT + off + slide : (side < 0 ? bd.minX + inset : bd.maxX - inset), y = horizontal ? (side < 0 ? bd.minY + inset : bd.maxY - inset) : wave.lineT + off + slide;
      if (valid(tier, x, y, p) && apart(tier, x, y)) return { x, y };
    }
    return null;
  }
  function cluster(tier, p) {
    if (!wave.centre || wave.idx % R.cluster.size === 0) { wave.centre = null; wave.placed.length = 0; for (let i = 0; i < R.tries * 2 && !wave.centre; i++) { const c = scatter('big', p); if (c) wave.centre = c; } }
    if (!wave.centre) return null;
    // a crowded burst widens a little before giving up
    for (let i = 0; i < R.tries * 2; i++) { const a = rand() * TAU, d = Math.sqrt(rand()) * R.cluster.radius * (1 + i / R.tries * 0.6), x = wave.centre.x + Math.cos(a) * d, y = wave.centre.y + Math.sin(a) * d; if (valid(tier, x, y, p) && apart(tier, x, y)) return { x, y }; }
    return null;
  }
  const PLACE = { scatter, ring, line, cluster };

  return {
    wave, valid,
    /** A new wave starts: pick its formation (never the same as the last wave's, among those unlocked). */
    begin(n, total = 1, p = { x: 0, y: 0 }) {
      const pool = PATTERNS.filter(k => k === 'scatter' || n >= R.unlock[k]), pick = pool.filter(k => k !== wave.last), from = pick.length ? pick : pool;
      Object.assign(wave, { n, total, idx: 0, pattern: from[Math.floor(rand() * from.length)], centre: null, placed: [] }); wave.last = wave.pattern;
      wave.a0 = rand() * TAU; wave.edge = Math.floor(rand() * 4); wave.lineT = wave.edge < 2 ? R2(bd.minX + 8, bd.maxX - 8) : R2(bd.minY + 5, bd.maxY - 5);
      return wave.pattern;
    },
    /** One critter of this size arrives now. Returns an array (one Critter), placed by the wave's pattern, with the fairness rules applied. */
    spawn(tier, p) {
      let pos = PLACE[wave.pattern](tier, p) || (wave.pattern !== 'scatter' ? scatter(tier, p) : null);
      if (!pos) pos = { x: R2(bd.minX + R.edgeMargin, bd.maxX - R.edgeMargin), y: R2(bd.minY + R.edgeMargin, bd.maxY - R.edgeMargin) };   // nowhere valid at all (cannot happen in the real arena): the original last resort
      wave.idx++; wave.placed.push({ x: pos.x, y: pos.y, r: TIERS[tier].r });
      const drop = wave.n >= R.dropFromWave && rand() < R.dropChance;
      return [new Critter({ tier, x: pos.x, y: pos.y, warn: R.warn, rise: drop ? R.dropRise : 0.45, entrance: drop ? 'drop' : 'rise', rand })];
    },
  };
}
