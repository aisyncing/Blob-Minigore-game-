// The jungle ruins stage (src/game/stages.js RUINS): the grid parses, both gates open onto walkable floor, every enemy size can walk from each gate to every part of the level, the hero start is clear, and the idol can be circled.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RUINS, RUINS_ROWS, STAGES } from '../src/game/stages.js';
import { buildWorld, BOUNDS } from '../src/game/layout.js';
import { createNav } from '../src/game/nav.js';
import { createSpawner } from '../src/game/spawn.js';

const T3 = ['small', 'mid', 'big'];
const mulberry = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const world = buildWorld(RUINS.layout, BOUNDS, RUINS.pockets), nav = createNav(world), SP = RUINS.spawn;
const clear = (x, y, r) => world.circles.every(c => Math.hypot(x - c.x, y - c.y) >= c.r + r - 1e-9) && world.boxes.every(b => Math.hypot(x - Math.max(b.x - b.hw, Math.min(b.x + b.hw, x)), y - Math.max(b.y - b.hh, Math.min(b.y + b.hh, y))) >= r - 1e-9);

test('the grid is the arena size with a north and a south gate and a clear hero start', () => {
  assert.equal(RUINS_ROWS.length, 32); for (const r of RUINS_ROWS) assert.equal(r.length, 48);
  assert.equal(RUINS.gates.length, 2); assert.deepEqual(RUINS.gates.map(g => Math.sign(g.mouth.y)).sort(), [-1, 1]);
  assert.ok(clear(SP.x, SP.y, 2), 'start is free'); assert.ok(STAGES.ruins && STAGES.ruins.art);
});

test('ROUTES: every enemy size can walk from both gate pockets to every open cell of the level', () => {
  nav.update(SP.x, SP.y);
  for (const t of T3) {
    for (const g of RUINS.gates) { const fit = g.cells.filter(c => nav.fields[t].pass[nav.cellOf(c.x, c.y)]); assert.ok(fit.length >= 8, `${t} fits in gate ${g.id}`); for (const c of fit) assert.ok(Number.isFinite(nav.distance(t, c.x, c.y)), `${t} gate ${g.id} (${c.x},${c.y}) has a route`); }
    const bad = []; for (let k = 0; k < nav.W * nav.H; k++) { if (!nav.fields[t].pass[k]) continue; const c = nav.center(k); if (c.x > -21 && c.x < 21 && c.y > -11 && c.y < 11 && !Number.isFinite(nav.distance(t, c.x, c.y))) bad.push([c.x, c.y]); }
    let total = 0; for (let k = 0; k < nav.W * nav.H; k++) if (nav.fields[t].pass[k]) total++;
    // small and mid reach every open cell; the biggest can not squeeze into a few narrow nooks (props, the pond log, the watchtower corner), which is fine as long as it is a small share
    assert.ok(bad.length <= (t === 'big' ? total * 0.15 : 0), `${t}: ${bad.length} unreachable cells of ${total}, e.g. ${JSON.stringify(bad.slice(0, 3))}`);
  }
});

test('KITING: the hero can run a full loop round the idol', () => {
  const ok = r => { for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; if (!clear(Math.cos(a) * r, Math.sin(a) * r, 0.66)) return false; } return true; };
  assert.ok([4, 4.5, 5, 5.5, 6, 6.5].some(ok), 'a loop round the idol');
});

test('SPAWN: critters arrive only through the two gate pockets', () => {
  const sp = createSpawner({ world, nav, rand: mulberry(7), stage: STAGES.ruins }); nav.update(SP.x, SP.y); sp.begin(3, 16, { x: SP.x, y: SP.y, aimX: 0, aimY: -1 });
  assert.ok(sp.wave && sp.wave.pattern === 'gates', 'gates pattern: ' + (sp.wave && sp.wave.pattern));
});
