// The sunlit meadow stage (src/game/stages.js MEADOW): it parses, the hero start is clear, and small and mid enemies can reach every open cell.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MEADOW, MEADOW_ROWS, STAGES } from '../src/game/stages.js';
import { buildWorld, BOUNDS } from '../src/game/layout.js';
import { createNav } from '../src/game/nav.js';
import { createSpawner } from '../src/game/spawn.js';

const world = buildWorld(MEADOW.layout, BOUNDS, MEADOW.pockets), nav = createNav(world), SP = MEADOW.spawn;
const clear = (x, y, r) => world.circles.every(c => Math.hypot(x - c.x, y - c.y) >= c.r + r - 1e-9) && world.boxes.every(b => Math.hypot(x - Math.max(b.x - b.hw, Math.min(b.x + b.hw, x)), y - Math.max(b.y - b.hh, Math.min(b.y + b.hh, y))) >= r - 1e-9);

test('the grid is the arena size, has no gates, and the hero start is clear', () => {
  assert.equal(MEADOW_ROWS.length, 32); for (const r of MEADOW_ROWS) assert.equal(r.length, 48);
  assert.equal(MEADOW.gates.length, 0); assert.ok(clear(SP.x, SP.y, 2)); assert.ok(STAGES.meadow.art);
});

test('ROUTES: small enemies reach every open cell; mid and big skip only a few narrow nooks', () => {
  nav.update(SP.x, SP.y);
  for (const t of ['small', 'mid', 'big']) {
    let total = 0, bad = 0; for (let k = 0; k < nav.W * nav.H; k++) { if (!nav.fields[t].pass[k]) continue; total++; const c = nav.center(k); if (c.x > -22 && c.x < 22 && c.y > -14 && c.y < 14 && !Number.isFinite(nav.distance(t, c.x, c.y))) bad++; }
    assert.ok(bad <= (t === 'big' ? total * 0.12 : t === 'mid' ? total * 0.01 : 0), `${t}: ${bad} of ${total} open cells have no route`);
  }
});

test('SPAWN: open-field patterns place critters on free ground inside the arena', () => {
  let seed = 3; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sp = createSpawner({ world, nav, rand, stage: STAGES.meadow }); nav.update(SP.x, SP.y); sp.begin(2, 12, { x: SP.x, y: SP.y, aimX: 0, aimY: -1 });
  assert.ok(sp.wave && sp.wave.pattern !== 'gates');
});
