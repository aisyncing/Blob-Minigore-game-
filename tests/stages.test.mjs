// The walled courtyard stage (src/game/stages.js): the parser, the layout's safety rules, routes through every gate for every enemy size, and gate arrival (src/game/spawn.js 'gates').
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseStage, COURTYARD, COURTYARD_ROWS, STAGES } from '../src/game/stages.js';
import { buildWorld, BOUNDS } from '../src/game/layout.js';
import { createNav } from '../src/game/nav.js';
import { createSpawner, zoneCount } from '../src/game/spawn.js';
import { createCrates } from '../src/game/crates.js';
import { TIERS } from '../src/game/critters.js';
import { RULES } from '../src/game/rules.js';

const R = RULES.spawn, T3 = ['small', 'mid', 'big'], HERO = 0.66, MIN_GAP = 1.32 + 0.2;
const mulberry = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const world = buildWorld(COURTYARD.layout, BOUNDS, COURTYARD.pockets), nav = createNav(world), SP = COURTYARD.spawn;
const exactClear = (x, y, r) => world.circles.every(c => Math.hypot(x - c.x, y - c.y) >= c.r + r - 1e-9) && world.boxes.every(b => Math.hypot(x - Math.max(b.x - b.hw, Math.min(b.x + b.hw, x)), y - Math.max(b.y - b.hh, Math.min(b.y + b.hh, y))) >= r - 1e-9);
const inPocket = (g, x, y) => x >= g.rect.x0 && x <= g.rect.x1 && y >= g.rect.y0 && y <= g.rect.y1;

test('the grid is exactly the arena, with one hero start and a gate pocket at each of the four corners', () => {
  assert.equal(COURTYARD_ROWS.length, BOUNDS.maxY - BOUNDS.minY); for (const r of COURTYARD_ROWS) assert.equal(r.length, BOUNDS.maxX - BOUNDS.minX);
  assert.equal(COURTYARD.gates.length, 4);
  const corners = COURTYARD.gates.map(g => (g.mouth.x < 0 ? 'W' : 'E') + (g.mouth.y < 0 ? 'N' : 'S')).sort(); assert.deepEqual(corners, ['EN', 'ES', 'WN', 'WS'], 'one gate in each corner');
  assert.deepEqual(STAGES.range.gates, [], 'the practice range has no gates');
});

test('the parser rejects a ragged grid, an unknown character, and a missing or doubled hero start', () => {
  const ok = COURTYARD_ROWS.slice();
  assert.throws(() => parseStage(ok.slice(1)), /grid is/);
  assert.throws(() => parseStage(ok.map((r, i) => (i === 5 ? r.slice(1) : r))), /wide|grid is/);
  assert.throws(() => parseStage(ok.map(r => r.replace('@', '.'))), /no hero start/);
  assert.throws(() => parseStage(ok.map(r => r.replace('@', 'Z'))), /unknown stage character/);
  assert.throws(() => parseStage(ok.map((r, i) => (i === 5 ? r.slice(0, 10) + '@' + r.slice(11) : r))), /two hero starts/);
  assert.equal(parseStage(ok.map(r => r.replace(/\*/g, '.'))).gates.length, 0, 'a grid without pockets still parses, it just has no gates');
});

test('solid cells merge into few boxes and each box remembers its kind', () => {
  const kinds = new Set(COURTYARD.layout.walls.map(w => w.kind)); assert.deepEqual([...kinds].sort(), ['block', 'monument', 'stone', 'wall']);
  assert.ok(COURTYARD.layout.walls.length <= 16, 'merged: ' + COURTYARD.layout.walls.length);
  const cells = COURTYARD_ROWS.join('').split('').filter(c => '#BSM'.includes(c)).length, area = COURTYARD.layout.walls.reduce((s, w) => s + w.hw * w.hh * 4, 0); assert.equal(area, cells, 'the boxes cover exactly the solid cells');
});

test('every gate opening is at least 5 wide (the biggest enemy is 2.4 across), and the pocket outside it is 4 wide', () => {
  const at = (x, y) => COURTYARD_ROWS[Math.floor(y - BOUNDS.minY)][Math.floor(x - BOUNDS.minX)];
  for (const g of COURTYARD.gates) {
    const open = g.cells.filter(c => at(c.x + g.dir.x, c.y + g.dir.y) === '.');
    assert.equal(open.length, 5, `gate ${g.id} opening`);
    const w = Math.min(g.rect.x1 - g.rect.x0, g.rect.y1 - g.rect.y0); assert.equal(w, 4, `gate ${g.id} pocket width`);
  }
});

test('no props leave a pocket the hero could wedge into (solid stretches excepted)', () => {
  const all = [...world.circles, ...world.boxes], isC = s => s.r !== undefined, bx = s => (isC(s) ? { x: s.x, y: s.y, hw: s.r, hh: s.r } : s);
  const gap = (a, b) => { if (isC(a) && isC(b)) return Math.max(0, Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r); if (isC(a) || isC(b)) { const [c, r] = isC(a) ? [a, b] : [b, a], qx = Math.max(r.x - r.hw, Math.min(r.x + r.hw, c.x)), qy = Math.max(r.y - r.hh, Math.min(r.y + r.hh, c.y)); return Math.max(0, Math.hypot(c.x - qx, c.y - qy) - c.r); } return Math.hypot(Math.max(0, Math.abs(a.x - b.x) - a.hw - b.hw), Math.max(0, Math.abs(a.y - b.y) - a.hh - b.hh)); };
  const bad = []; for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j]; if (a.group && a.group === b.group) continue; const g = gap(a, b);
    if (g > 0 && g < MIN_GAP && !(a.group?.startsWith('wall') && b.group?.startsWith('block')) && !(a.group?.startsWith('block') && b.group?.startsWith('wall'))) bad.push([bx(a), bx(b), +g.toFixed(2)]);
  }
  assert.deepEqual(bad, [], 'tight gaps: ' + JSON.stringify(bad));
});

test('the hero start is clear and inside the courtyard, away from every gate', () => {
  assert.ok(exactClear(SP.x, SP.y, 2), 'free'); for (const g of COURTYARD.gates) assert.ok(Math.hypot(SP.x - g.mouth.x, SP.y - g.mouth.y) > R.minDistance + 2, `gate ${g.id} is far from the start`);
  for (const [x, y] of [[SP.x, SP.y]]) assert.ok(x > -19 && x < 19 && y > -11 && y < 11);
});

test('ROUTES: from every gate pocket to the middle of the courtyard, all three enemy sizes can walk (and the biggest fits down the middle of every pocket)', () => {
  for (const [px, py] of [[SP.x, SP.y], [0, -5.5], [-16, -5], [15, -1], [0, 4.5], [-16, -8], [16, 8]]) {
    nav.update(px, py); assert.ok(exactClear(px, py, 0.7), `test spot (${px},${py}) is open`);
    for (const t of T3) for (const g of COURTYARD.gates) {
      const fit = g.cells.filter(c => nav.fields[t].pass[nav.cellOf(c.x, c.y)]); assert.ok(fit.length >= (t === 'big' ? 8 : 20), `${t} fits somewhere in gate ${g.id}'s pocket (${fit.length} cells)`);
      for (const c of fit) assert.ok(Number.isFinite(nav.distance(t, c.x, c.y)), `${t} in gate ${g.id} at (${c.x},${c.y}) has no route to (${px},${py})`);
    }
  }
});

test('ROUTES: the walkable floor is all one piece (no walled-off corners, no dead-end pockets inside the courtyard)', () => {
  nav.update(SP.x, SP.y);
  for (const t of T3) {
    const bad = []; for (let k = 0; k < nav.W * nav.H; k++) { const f = nav.fields[t]; if (!f.pass[k]) continue; const c = nav.center(k); if (c.x > -18.5 && c.x < 18.5 && c.y > -10.5 && c.y < 10.5 && !Number.isFinite(nav.distance(t, c.x, c.y))) bad.push([c.x, c.y]); }
    assert.equal(bad.length, 0, `${t}: ${bad.length} cells with no route, e.g. ${JSON.stringify(bad.slice(0, 3))}`);
  }
});

test('KITING: the hero can run a full loop round the monument and round every tombstone row without touching anything', () => {
  nav.update(SP.x, SP.y);
  const ringOk = (cx, cy, r) => { for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r; if (!exactClear(x, y, HERO)) return false; } return true; };
  assert.ok(ringOk(0, 0, 5.5) || ringOk(0, 0, 6.5) || ringOk(0, 0, 7.5), 'a loop round the monument');
  for (const w of COURTYARD.layout.walls.filter(w => w.kind === 'stone')) {
    const q = 1.0, around = [[w.x - w.hw - q, w.y - w.hh - q], [w.x + w.hw + q, w.y - w.hh - q], [w.x + w.hw + q, w.y + w.hh + q], [w.x - w.hw - q, w.y + w.hh + q]];
    for (const [x, y] of around) assert.ok(exactClear(x, y, HERO), `a stone row's corner (${x},${y}) is open`);
  }
});

test('GATE ARRIVAL: every critter of every wave appears in the pocket of an open gate, far from the hero, in clear space, with a route in and a warning', () => {
  const spots = [SP, { x: 0, y: -5.5 }, { x: -15, y: 3 }, { x: 15, y: -2 }, { x: 0, y: 0 }];
  for (const p of spots) for (let seed = 1; seed <= 4; seed++) for (const n of [1, 2, 3, 5, 8, 12]) {
    const sp = createSpawner({ world, nav, rand: mulberry(seed * 31 + n), stage: STAGES.courtyard }); nav.update(p.x, p.y);
    assert.equal(sp.begin(n, 20, { ...p, aimX: 0, aimY: -1 }), 'gates'); const open = sp.wave.gates; assert.equal(open.length, Math.min(4, zoneCount(n)), `wave ${n} opens ${zoneCount(n)} gates`);
    for (let i = 0; i < 20; i++) for (const c of (sp.tick(0.4), sp.spawn(T3[i % 3], { ...p, aimX: 0, aimY: -1 }))) {       // one every 0.4 s, like a wave in play
      const tag = `wave ${n} seed ${seed} hero (${p.x},${p.y}) ${c.tier} at (${c.x.toFixed(1)},${c.y.toFixed(1)})`;
      if (open.some(g => inPocket(g, c.x, c.y))) {
        assert.ok(Math.hypot(c.x - p.x, c.y - p.y) >= R.minDistance - 1e-9, `${tag}: too close`); assert.ok(exactClear(c.x, c.y, TIERS[c.tier].r + 0.1 - 1e-6), `${tag}: touching a wall`);
        assert.ok(Number.isFinite(nav.distance(c.tier, c.x, c.y)), `${tag}: no route`); assert.ok(c.warnT >= 1, `${tag}: warning too short`);
      } else assert.fail(`${tag}: not in an open gate's pocket`);
    }
  }
});

test('GATE ARRIVAL: with the hero standing in a gate mouth nothing appears on top of them (the fairness rules still hold, even if the pocket is too close to use)', () => {
  for (const p of [{ x: 17, y: -10.5 }, { x: 18, y: 8.5 }, { x: -17, y: 10.5 }, { x: -18, y: -8.5 }]) for (let seed = 1; seed <= 3; seed++) {
    const sp = createSpawner({ world, nav, rand: mulberry(seed), stage: STAGES.courtyard }); nav.update(p.x, p.y); sp.begin(4, 20, { ...p, aimX: 0, aimY: -1 });
    for (let i = 0; i < 20; i++) for (const c of (sp.tick(0.4), sp.spawn(T3[i % 3], p))) { const tag = `hero (${p.x},${p.y}) ${c.tier} at (${c.x.toFixed(1)},${c.y.toFixed(1)})`; assert.ok(Math.hypot(c.x - p.x, c.y - p.y) >= R.minDistance - 1e-9, tag + ' too close'); assert.ok(exactClear(c.x, c.y, TIERS[c.tier].r), tag + ' in a wall'); assert.ok(Number.isFinite(nav.distance(c.tier, c.x, c.y)), tag + ' no route'); }
  }
});

test('GATE ARRIVAL: from wave 2 the gate behind where the hero faces is always one of the open ones; each open gate shows a halo on its pocket', () => {
  const p = { x: 0, y: 0, aimX: 0, aimY: -1 };        // facing north: the south gates are behind
  for (let seed = 1; seed <= 12; seed++) {
    const sp = createSpawner({ world, nav, rand: mulberry(seed), stage: STAGES.courtyard }); sp.begin(2, 10, p);
    assert.ok(sp.wave.gates.some(g => g.mouth.y > 0), 'a south gate is open (seed ' + seed + ')');
    for (let i = 0; i < 6; i++) sp.spawn('small', p); assert.ok(sp.halos.filter(h => h.gate !== undefined).length >= 1, 'a halo is up');
    for (const h of sp.halos) assert.ok(sp.wave.gates.some(g => g.id === h.gate && inPocket(g, h.x, h.y)), 'each halo sits in an open gate pocket');
  }
});

test('GATE ARRIVAL: the practice range (no gates) still uses the old patterns', () => {
  const rw = buildWorld(STAGES.range.layout), sp = createSpawner({ world: rw, nav: createNav(rw), rand: mulberry(3), stage: STAGES.range });
  assert.notEqual(sp.begin(1, 5, { x: 0, y: 7 }), 'gates');
});

test('the lesson enemy comes from a gate off to the side of the hero\'s aim, nearest first', () => {
  const sp = createSpawner({ world, nav, rand: mulberry(5), stage: STAGES.courtyard }), p = { x: SP.x, y: SP.y };
  for (const [ax, ay] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) { const s = sp.gateSpot('small', p, { aimX: ax, aimY: ay }); assert.ok(s, 'found a spot'); assert.ok(s.angle >= 0.9, 'off to the side: ' + s.angle.toFixed(2)); assert.ok(Math.hypot(s.x - p.x, s.y - p.y) >= R.minDistance); assert.ok(COURTYARD.gates.some(g => inPocket(g, s.x, s.y))); }
  assert.equal(createSpawner({ world: buildWorld(), rand: mulberry(1), stage: STAGES.range }).gateSpot('small', p), null);
});

test('airdrops never land in a gate pocket', () => {
  const cr = createCrates({ rand: mulberry(9) }), near = { x: 18, y: -9 };       // right beside the north-east gate
  for (let i = 0; i < 60; i++) { cr.reset(); const c = cr.drop(near, world); if (c) assert.ok(!COURTYARD.gates.some(g => inPocket(g, c.x, c.y)), `crate in a pocket at (${c.x.toFixed(1)},${c.y.toFixed(1)})`); }
});
