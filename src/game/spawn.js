// Where and how critters arrive. Pure (no DOM), unit tested. Owns every spawn decision so waves can be designed as data.
//
// The director (waves.js) says "a mid spawns now"; this module decides WHERE, HOW (rising from the ground or dropping in from above) and in
// what FORMATION. Each wave picks one pattern, so a wave has a recognisable shape:
//   zones    spawn areas a fixed distance from the hero (10.5-13 units), on a bearing that is picked when the wave starts, so the crowd comes from
//            where YOU are, not from random corners of the map. Wave 1 has one area; from wave 2 there are several at once (up to four) from
//            different directions. Each area is announced by a halo on the ground for as long as it is taking critters   from wave 1
//   ring     evenly spaced around the hero, 12.5-16 units out, with a halo ring round the hero                          from wave 3
//   cluster  bursts of a few critters from one zone                                                                      from wave 5
//   gates    the walled stages (stages.js): critters queue in the pocket outside a gate, rise there (with the usual halo on the pocket) and walk in
//            through the gate. Wave 1 opens one gate, later waves up to four; from wave 2 one open gate is always the one BEHIND where you face. Used
//            for every wave of a stage that has gates; the zones / ring / cluster patterns are for the open practice arena.
//   (scatter, random spots anywhere, and line, a row along an arena edge, still exist but are switched off in rules.unlock)
// FAIRNESS RULES, enforced on every position whatever the pattern: at least `minDistance` from the hero (never an ambush at your feet);
// inside the arena and not within `clearance` of any wall or prop; reachable by that size (when a route map is given); and every critter
// gets a visible warning of at least one second before it appears (`warn`). A pattern that cannot place a critter falls back to scatter.
import { RULES } from './rules.js';
import { Critter, TIERS, rampAt, lungeChance } from './critters.js';

export const PATTERNS = ['zones', 'scatter', 'ring', 'line', 'cluster'];      // (the 'gates' pattern is chosen by the stage, not by wave number)
/** How many spawn areas are open at once in wave n: one in wave 1, then more every other wave, up to four. */
export const zoneCount = n => (n <= 1 ? 1 : Math.min(4, 1 + Math.ceil(n / 2)));

/** @param stage an object whose `gates` (src/game/stages.js) may change when the game switches stage; no gates means the open-arena patterns */
export function createSpawner({ world, nav = null, rand = Math.random, rules = RULES.spawn, stage = null } = {}) {
  const R = rules, bd = new Proxy({}, { get: (_, k) => world.bounds[k] }), TAU = Math.PI * 2, R2 = (a, b) => a + rand() * (b - a);
  const wave = { n: 0, total: 1, idx: 0, pattern: 'zones', last: null, a0: 0, edge: 0, lineT: 0, centre: null, placed: [], clock: 0, zones: 1, inst: [], gates: [] };
  const gateList = () => (stage && stage.gates) || [];
  const halos = [];          // spawn areas being announced right now: { kind: 'zone'|'ring', x, y, r, born, end } in spawner time (wave.clock); the view draws them

  const clearSpot = (x, y, r) => {
    for (const c of world.circles) if (Math.hypot(x - c.x, y - c.y) < c.r + r) return false;
    for (const b of world.boxes) { const qx = Math.max(b.x - b.hw, Math.min(b.x + b.hw, x)), qy = Math.max(b.y - b.hh, Math.min(b.y + b.hh, y)); if (Math.hypot(x - qx, y - qy) < r) return false; }
    return true;
  };
  /** The fairness rules for one position. */
  function valid(tier, x, y, p, minD = R.minDistance) {
    const r = TIERS[tier].r;
    if (x < bd.minX + R.edgeMargin || x > bd.maxX - R.edgeMargin || y < bd.minY + R.edgeMargin || y > bd.maxY - R.edgeMargin) return false;
    if (Math.hypot(x - p.x, y - p.y) < minD) return false;
    if (!clearSpot(x, y, r + R.clearance)) return false;
    if (nav && !Number.isFinite(nav.distance(tier, x, y))) return false;
    return true;
  }
  const apart = (tier, x, y) => { const r = TIERS[tier].r; for (const q of wave.placed) if (q.t > wave.clock - 3 && Math.hypot(x - q.x, y - q.y) < r + q.r + 0.1) return false; return true; };

  function scatter(tier, p) {
    for (let i = 0; i < R.tries; i++) { const x = R2(bd.minX + R.edgeMargin, bd.maxX - R.edgeMargin), y = R2(bd.minY + R.edgeMargin, bd.maxY - R.edgeMargin); if (valid(tier, x, y, p)) return { x, y }; }
    return null;
  }
  /** The live spawn area k: a disc a fixed distance from the hero, on wave.a0 + k's share of the circle. Picked now and then kept for `batch` seconds. */
  function zoneInst(k, p) {
    const z0 = wave.inst[k]; if (z0 && wave.clock < z0.until) return z0;
    const base = wave.a0 + k * TAU / wave.zones;
    for (let i = 0; i < R.tries; i++) {
      const a = base + (i === 0 ? R2(-0.35, 0.35) : (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.45), d = R2(R.zone.min, R.zone.max), x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
      if (x < bd.minX + R.edgeMargin + 1 || x > bd.maxX - R.edgeMargin - 1 || y < bd.minY + R.edgeMargin + 1 || y > bd.maxY - R.edgeMargin - 1 || !clearSpot(x, y, 1)) continue;
      const z = { kind: 'zone', x, y, r: R.zone.radius, misses: 0, born: wave.clock, until: wave.clock + R.zone.batch, end: wave.clock + R.zone.batch + R.warn + 0.5 };
      wave.inst[k] = z; halos.push(z); return z;
    }
    return null;
  }
  function zones(tier, p) {
    for (let i = 0; i < R.tries; i++) {
      const k = Math.floor(rand() * wave.zones), z = zoneInst(k, p); if (!z) continue;
      const a = rand() * TAU, d = Math.sqrt(rand()) * z.r, x = z.x + Math.cos(a) * d, y = z.y + Math.sin(a) * d;
      if (valid(tier, x, y, p) && apart(tier, x, y)) return { x, y };
      if (++z.misses > 6) wave.inst[k] = null;                      // this area is full or mostly walls: open a fresh one instead of leaving the hero's side
    }
    return null;
  }
  function ring(tier, p) {
    let h = halos.find(q => q.kind === 'ring'); if (!h) { h = { kind: 'ring', r: (R.ring.min + R.ring.max) / 2, born: wave.clock }; halos.push(h); } h.end = wave.clock + R.warn + 0.8;   // a ring round the hero while the wave closes in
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
    if (!wave.centre || wave.idx % R.cluster.size === 0) { wave.centre = null; wave.placed.length = 0; for (let i = 0; i < R.tries * 2 && !wave.centre; i++) { const z = zoneInst(Math.floor(rand() * wave.zones), p); if (z) { wave.centre = { x: z.x, y: z.y }; z.until = wave.clock + R.warn + 2; z.end = z.until + R.warn + 0.5; } } }
    if (!wave.centre) return null;
    // a crowded burst widens a little before giving up
    for (let i = 0; i < R.tries * 2; i++) { const a = rand() * TAU, d = Math.sqrt(rand()) * R.cluster.radius * (1 + i / R.tries * 0.6), x = wave.centre.x + Math.cos(a) * d, y = wave.centre.y + Math.sin(a) * d; if (valid(tier, x, y, p) && apart(tier, x, y)) return { x, y }; }
    return null;
  }
  /* ---- gates: the pocket outside each gate ---- */
  const GATE_CLEAR = 0.1;                       // the pockets are only 3 wide: a giant (radius 1.2) fits with a hand's width to spare, so the usual 0.6 clearance does not apply there
  function validGate(tier, x, y, p, minD = R.minDistance) {
    const r = TIERS[tier].r;
    if (x < bd.minX + r || x > bd.maxX - r || y < bd.minY + r || y > bd.maxY - r) return false;
    if (Math.hypot(x - p.x, y - p.y) < minD) return false;
    if (!clearSpot(x, y, r + GATE_CLEAR)) return false;
    return !(nav && !Number.isFinite(nav.distance(tier, x, y)));
  }
  /** Which gates are open in wave n: 1, then more every other wave. From wave 2 the one most behind the hero's aim is always among them. */
  function pickGates(n, p) {
    const all = gateList().slice(), k = Math.min(all.length, zoneCount(n)), out = [];
    for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
    if (n >= 2 && (p.aimX || p.aimY)) {
      const bx = -(p.aimX || 0), by = -(p.aimY || 0), bl = Math.hypot(bx, by) || 1, score = g => ((g.mouth.x - p.x) * bx / bl + (g.mouth.y - p.y) * by / bl) / (Math.hypot(g.mouth.x - p.x, g.mouth.y - p.y) || 1);
      all.sort((a, b) => score(b) - score(a)); out.push(all.shift());
    }
    while (out.length < k && all.length) out.push(all.shift());
    return out;
  }
  /** The halo on a gate's pocket stays up while the gate is taking critters (like a zone's halo). */
  function announce(g) {
    if (g.halo && halos.includes(g.halo) && g.halo.end > wave.clock + 0.2) { g.halo.end = Math.max(g.halo.end, wave.clock + R.warn + 0.5); return; }
    g.halo = { kind: 'zone', x: g.mouth.x - g.dir.x * 1.2, y: g.mouth.y - g.dir.y * 1.2, r: R.gate.radius, gate: g.id, misses: 0, born: wave.clock, until: wave.clock, end: wave.clock + R.zone.batch + R.warn + 0.5 }; halos.push(g.halo);
  }
  function gates(tier, p) {
    const open = wave.gates; if (!open.length) return null;
    for (const crowded of [false, true]) {          // a busy pocket is better than a spot inside the courtyard: the second pass lets spawns overlap a little (critters push each other apart)
      for (let i = 0; i < R.tries; i++) {
        const g = open[Math.floor(rand() * open.length)], cell = g.cells[Math.floor(rand() * g.cells.length)];
        let x = cell.x + R2(-0.45, 0.45), y = cell.y + R2(-0.45, 0.45);
        if (TIERS[tier].r > 0.9) { const w = g.rect.x1 - g.rect.x0, h = g.rect.y1 - g.rect.y0; if (w < h) x = (g.rect.x0 + g.rect.x1) / 2 + R2(-0.1, 0.1); else y = (g.rect.y0 + g.rect.y1) / 2 + R2(-0.1, 0.1); }       // a giant only just fits the pocket: down the middle
        if (validGate(tier, x, y, p) && (crowded || apart(tier, x, y))) { announce(g); return { x, y }; }
      }
    }
    return null;
  }
  const PLACE = { zones, scatter, ring, line, cluster, gates };
  /** Camping: a spot close behind where the hero faces (opts.camp = { min, max, arc }, p.aimX / p.aimY). A halo marks it for the usual warning. */
  function behind(tier, p, C) {
    const base = Math.atan2(-(p.aimY || 0), -(p.aimX || 0)) || 0;
    for (let i = 0; i < R.tries * 2; i++) {
      const a = base + R2(-C.arc, C.arc) * (1 + i / R.tries * 0.6), d = R2(C.min, C.max) + (i > R.tries ? i * 0.1 : 0), x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
      if (valid(tier, x, y, p, C.min - 0.5) && apart(tier, x, y)) { halos.push({ kind: 'zone', x, y, r: 1.8, born: wave.clock, until: wave.clock, end: wave.clock + R.warn + 0.5 }); return { x, y }; }
    }
    return null;
  }

  return {
    wave, valid, halos,
    /** A spot in the pocket outside a gate, for the lesson's enemy: off to one side of the hero's aim (at least `off` radians), the nearest such gate first. null on a stage with no gates. */
    gateSpot(tier, p, { aimX = 0, aimY = -1, off = 0.9 } = {}) {
      const ba = Math.atan2(aimY, aimX), list = gateList().map(g => ({ g, d: Math.hypot(g.mouth.x - p.x, g.mouth.y - p.y), a: Math.abs(Math.atan2(Math.sin(Math.atan2(g.mouth.y - p.y, g.mouth.x - p.x) - ba), Math.cos(Math.atan2(g.mouth.y - p.y, g.mouth.x - p.x) - ba))) })).sort((u, v) => u.d - v.d);
      for (const { g, a } of [...list.filter(q => q.a >= off), ...list.filter(q => q.a < off)].map(q => ({ g: q.g, a: q.a }))) {
        for (let i = 0; i < R.tries; i++) { const cell = g.cells[Math.floor(rand() * g.cells.length)], x = cell.x + R2(-0.4, 0.4), y = cell.y + R2(-0.4, 0.4); if (validGate(tier, x, y, p)) return { x, y, gate: g.id, angle: a }; }
      }
      return null;
    },
    /** Advance the spawner's own clock (the halos and zone timing run on it). Call once per simulation step. */
    tick(dt) { wave.clock += dt; for (let i = halos.length - 1; i >= 0; i--) if (halos[i].end < wave.clock) halos.splice(i, 1); },
    /** A new wave starts: pick its formation (never the same as the last wave's, among those unlocked). */
    begin(n, total = 1, p = { x: 0, y: 0 }) {
      const open = PATTERNS.filter(k => n >= (R.unlock[k] ?? 99)), pool = open.length ? open : ['zones'], pick = pool.filter(k => k !== wave.last), from = pick.length ? pick : pool;
      Object.assign(wave, { n, total, idx: 0, pattern: from[Math.floor(rand() * from.length)], centre: null, placed: [], zones: zoneCount(n), inst: [] }); wave.last = wave.pattern; halos.length = 0;
      if (gateList().length) { wave.pattern = 'gates'; wave.gates = pickGates(n, p); } else wave.gates = [];
      wave.a0 = wave.zones >= 2 ? Math.atan2(-(p.aimY || 0), -(p.aimX || 0)) - TAU / wave.zones + R2(-0.3, 0.3) : rand() * TAU; wave.edge = Math.floor(rand() * 4); wave.lineT = wave.edge < 2 ? R2(bd.minX + 8, bd.maxX - 8) : R2(bd.minY + 5, bd.maxY - 5);
      return wave.pattern;       // (from wave 2 one spawn area is always BEHIND where you face, so standing and shooting one way is not enough)
    },
    /** One critter of this size arrives now. Returns an array (one Critter), placed by the wave's pattern, with the fairness rules applied. */
    spawn(tier, p, opts = {}) {
      let pos = (opts.camp && tier !== 'big' ? behind(tier, p, opts.camp) : null) || PLACE[wave.pattern](tier, p) || (wave.pattern !== 'zones' ? zones(tier, p) : null) || ring(tier, p) || scatter(tier, p);      // anything that cannot be placed falls back to a zone near the hero, then the ring, and only then to random
      if (!pos) {                                                    // nothing passed every rule (a giant near a wall, say): any open spot at least minDistance away, else the open spot furthest from the hero
        let bestD = -1; for (let i = 0; i < 80; i++) { const x = R2(bd.minX + R.edgeMargin, bd.maxX - R.edgeMargin), y = R2(bd.minY + R.edgeMargin, bd.maxY - R.edgeMargin); if (!clearSpot(x, y, TIERS[tier].r)) continue; const d = Math.hypot(x - p.x, y - p.y); if (d > bestD) { bestD = d; pos = { x, y }; if (d >= R.minDistance) break; } }
        if (!pos) pos = { x: R2(bd.minX + R.edgeMargin, bd.maxX - R.edgeMargin), y: R2(bd.minY + R.edgeMargin, bd.maxY - R.edgeMargin) };       // nowhere open at all (cannot happen in the real arena)
      }
      wave.idx++; wave.placed.push({ x: pos.x, y: pos.y, r: TIERS[tier].r, t: wave.clock });
      const drop = wave.n >= R.dropFromWave && rand() < R.dropChance;
      const k = rampAt(wave.n), lunge = tier !== 'big' && rand() < lungeChance(wave.n);       // later waves: faster, tougher, and some of them pounce
      return [new Critter({ tier, x: pos.x, y: pos.y, warn: R.warn, rise: drop ? R.dropRise : 0.45, entrance: drop ? 'drop' : 'rise', speedK: k.speed, hpK: k.hp, lunge, rand })];
    },
    /** A fast "hot" critter for a camper: a small one, behind the hero, at `speed` times the wave's pace. */
    hot(p, camp, speed = 1.65) {
      const pos = behind('small', p, camp) || scatter('small', p); if (!pos) return [];
      const k = rampAt(Math.max(1, wave.n));
      return [new Critter({ tier: 'small', x: pos.x, y: pos.y, warn: R.warn, rise: 0.45, speedK: k.speed * speed, hpK: k.hp, lunge: false, hot: true, rand })];
    },
  };
}
