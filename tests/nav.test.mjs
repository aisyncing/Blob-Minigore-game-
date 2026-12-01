// Critter navigation: the route map (src/game/nav.js) and critters using it (Critter.step with ctx.nav).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createNav } from '../src/game/nav.js';
import { buildWorld, SPAWN } from '../src/game/layout.js';
import { Critter, TIERS } from '../src/game/critters.js';
import { runBot } from '../tools/bot-run.mjs';

const world = buildWorld(), nav = createNav(world), T3 = ['small', 'mid', 'big'];
const SPOTS = [[SPAWN.x, SPAWN.y], [12, -7.2], [12, -3.2], [14, -12], [-18, -10], [20, 10], [5.2, -8.0], [-3, -7]];   // open ground, both maze lanes, north area, range, corners, tight spots

test('clearance: zero inside walls, the true distance in the open', () => {
  const at = (x, y) => nav.clearance[nav.cellOf(x, y)];
  assert.equal(at(4, -5), 0, 'inside the maze spine'); assert.equal(at(-1, -4.5), 0, 'inside the pillar');
  const c = at(0.25, 7.25); assert.ok(c > 2 && c < 9);
  assert.ok(Math.abs(at(23.75, 0.25) - 0.25) < 1e-6, 'next to the arena edge');
});

test('each size can only walk where it fits: the giant gets through the 2.8-unit maze lanes, but not hugging a wall', () => {
  const pass = (t, x, y) => nav.fields[t].pass[nav.cellOf(x, y)] === 1;
  for (const t of T3) assert.ok(pass(t, 12.25, -3.25) && pass(t, 12.25, -7.25), `${t} fits down the middle of both lanes`);
  assert.ok(pass('small', 5.25, -7.25) && !pass('big', 5.25, -7.25), 'a mini squeezes beside the spine; a giant does not');
  const n = t => nav.fields[t].pass.reduce((a, b) => a + b, 0); assert.ok(n('small') > n('mid') && n('mid') > n('big'));
});

test('from (almost) every walkable cell there is a route to the player, wherever the player stands, for every size', () => {
  for (const [px, py] of SPOTS) {
    nav.update(px, py);
    for (const t of T3) {
      const f = nav.fields[t]; nav.distance(t, px, py);
      let walk = 0, cut = 0; for (let k = 0; k < f.pass.length; k++) if (f.pass[k]) { walk++; if (f.dist[k] > 1e9) cut++; }
      assert.ok(cut / walk < 0.01, `${t}, player at (${px},${py}): ${cut} of ${walk} walkable cells have no route`);
    }
  }
});

test('regression: a giant far from any cell it fits in still gets a full route (the queue lost far-apart seeds once)', () => {
  nav.update(5.2, -8.0);                                          // tucked against the spine, where a giant cannot stand
  assert.ok(Number.isFinite(nav.distance('big', 4.43, 0.6)) && Number.isFinite(nav.distance('big', 20, 8)));
});

test('the route is rebuilt only when the player changes cell, and only for the sizes that ask', () => {
  const n0 = createNav(world); n0.update(0, 7); n0.distance('mid', 0, 0); const b = n0.builds;
  n0.update(0.1, 7.1); n0.distance('mid', 0, 0); assert.equal(n0.builds, b, 'same cell: no rebuild');
  n0.update(3, 7); n0.distance('mid', 0, 0); assert.equal(n0.builds, b + 1, 'new cell: one rebuild for the size asked');
});

test('clearPath: straight line in the open, blocked through walls, and blocked where the body would clip a corner the centre line clears', () => {
  assert.equal(nav.clearPath('big', -10, 4, 10, 4), true, 'open ground south of the maze');
  assert.equal(nav.clearPath('mid', 0, 0, 10, -7), false, 'through the maze');
  assert.equal(nav.clearPath('big', 2.9, -5, 2.9, 2), false, 'a giant whose centre passes 0.5 units from the spine clips it with its body');
  assert.equal(nav.clearPath('small', 2.9, -5, 2.9, 2), true, 'a mini on the same line slips past');
});

test('following the waypoints leads every size to the player from all over the arena', () => {
  let seed = 3; const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (const [px, py] of SPOTS.slice(0, 5)) {
    nav.update(px, py);
    for (const t of T3) for (let n = 0; n < 12; n++) {
      let x, y, tries = 0; do { x = -23 + rand() * 46; y = -15 + rand() * 30; } while (nav.fields[t].pass[nav.cellOf(x, y)] !== 1 && ++tries < 200);
      if (!Number.isFinite(nav.distance(t, x, y))) continue;
      const near = TIERS[t].r + 1.3;                             // close enough to start an attack
      let i = 0; for (; i < 400; i++) { if (Math.hypot(x - px, y - py) < near || nav.clearPath(t, x, y, px, py)) break; const w = nav.waypoint(t, x, y); if (!w) break; const d = Math.hypot(w.x - x, w.y - y) || 1; x += (w.x - x) / d * 0.25; y += (w.y - y) / d * 0.25; }
      assert.ok(Math.hypot(x - px, y - py) < near || nav.clearPath(t, x, y, px, py), `${t} from a random spot to (${px},${py}) ends at (${x.toFixed(1)},${y.toFixed(1)})`);
    }
  }
});

test('real critters (with collisions) climb out of the old stuck spots and reach the player', () => {
  for (const [tier, x, y, px, py] of [['big', 5.8, -7.4, 0, 7], ['big', 9.5, -3.4, 13.9, -10.5], ['mid', 23.3, -6.5, 0, 7], ['big', 2.2, -3.7, 0, 7], ['small', 23.4, -4.2, -15, 10]]) {
    const c = new Critter({ tier, x, y, warn: 0, rise: 0, rand: () => 0.5 }), player = { x: px, y: py, r: 0.6 };
    // walk until it starts an attack on the player
    let t = 0; for (; t < 40 && c.state === 'chase'; t += 1 / 120) { nav.update(px, py); c.step(1 / 120, { player, world, others: [c], nav }); }
    assert.ok(t < 40, `${tier} from (${x},${y}) to (${px},${py}) reached in ${t.toFixed(1)} s`);
  }
});

test('in open ground nothing changes: with or without the route map a critter takes exactly the same path', () => {
  const open = { bounds: world.bounds, circles: [], boxes: [] }, openNav = createNav(open);
  const a = new Critter({ tier: 'mid', x: -15, y: -10, warn: 0, rise: 0, rand: () => 0.3 }), b = new Critter({ tier: 'mid', x: -15, y: -10, warn: 0, rise: 0, rand: () => 0.3 }), player = { x: 10, y: 8, r: 0.6 };
  for (let i = 0; i < 600; i++) { player.x = 10 + Math.sin(i / 50) * 4; openNav.update(player.x, player.y); a.step(1 / 120, { player, world: open, others: [a] }); b.step(1 / 120, { player, world: open, others: [b], nav: openNav }); }
  assert.equal(a.x, b.x); assert.equal(a.y, b.y);
});

test('whole runs with the bot: no critter gets stuck and no wave stalls', () => {
  for (const seed of [1, 2, 3, 4]) {
    const r = runBot({ seed, seconds: 120 });
    assert.equal(r.stuck.length, 0, `seed ${seed}: stuck ${JSON.stringify(r.stuck)}`);
    assert.ok(r.waves.slice(0, -1).every(w => w.clearS !== null && w.clearS < 60), `seed ${seed}: every wave before the last clears in under a minute`);
    assert.ok(r.wave >= 4, `seed ${seed} gets to wave ${r.wave}`);
  }
});

test('routes never slip diagonally between two walls that only touch at a corner', () => {
  // wall A covers x 5..6, y 0..5 and wall B covers x 6..7, y 5..10: together they seal the arena; the only "gap" is the touching corner
  const w = { bounds: { minX: 0, maxX: 10, minY: 0, maxY: 10 }, circles: [], boxes: [{ x: 5.5, y: 2.5, hw: 0.5, hh: 2.5 }, { x: 6.5, y: 7.5, hw: 0.5, hh: 2.5 }] };
  const n = createNav(w, { cell: 1, sizes: { tiny: { r: 0.1 } } }); n.update(9, 5);
  assert.equal(n.distance('tiny', 2, 5), Infinity, 'sealed: no route through the corner');
  assert.ok(Number.isFinite(n.distance('tiny', 8, 2)), 'the near side still has routes');
});

test('a critter squeezed against a thin wall steps out on its OWN side, never "through" the wall toward the player', () => {
  // a thin wall x 5..5.6 from y 0 to 9 (gap at the top); the player is just across it
  const w = { bounds: { minX: 0, maxX: 10, minY: 0, maxY: 12 }, circles: [], boxes: [{ x: 5.3, y: 4.5, hw: 0.3, hh: 4.5 }] };
  const n = createNav(w, { cell: 1, sizes: { tiny: { r: 0.6 } } }); n.update(6.5, 5.5);
  assert.equal(n.fields.tiny.pass[n.cellOf(4.9, 5.5)], 0, 'its own cell is too tight for it');
  const wp = n.waypoint('tiny', 4.9, 5.5); assert.ok(wp && wp.x < 5, `heads off on its own side (${JSON.stringify(wp)}), round the top of the wall`);
});
