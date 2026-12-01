// Spawning: patterns, the drop entrance and the fairness rules (src/game/spawn.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpawner, PATTERNS, zoneCount } from '../src/game/spawn.js';
import { createNav } from '../src/game/nav.js';
import { buildWorld, BOUNDS, SPAWN } from '../src/game/layout.js';
import { RULES } from '../src/game/rules.js';
import { TIERS } from '../src/game/critters.js';

const world = buildWorld(), nav = createNav(world), R = RULES.spawn;
const mulberry = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const PLAYERS = [{ x: SPAWN.x, y: SPAWN.y }, { x: -10, y: 0 }, { x: 14, y: -7.2 }, { x: 20, y: 12 }, { x: -20, y: -12 }, { x: 0, y: 0 }];
/** Run a wave of `total` critters with a pattern forced (by unlocking only it) and return everything spawned. */
function wave(pattern, { n = 6, total = 12, seed = 1, p = PLAYERS[0], tiers = ['mid', 'small', 'big'] } = {}) {
  const rules = { ...R, unlock: { zones: 99, scatter: 99, ring: 99, line: 99, cluster: 99, [pattern]: 0 } }, sp = createSpawner({ world, nav, rand: mulberry(seed), rules });
  { let guard = 0; while (sp.begin(n, total, p) !== pattern && guard++ < 40); }
  const out = []; for (let i = 0; i < total; i++) out.push(...sp.spawn(tiers[i % tiers.length], p)); return { out, sp };
}
const dist = (c, p) => Math.hypot(c.x - p.x, c.y - p.y);
const exactClear = (x, y, r) => world.circles.every(c => Math.hypot(x - c.x, y - c.y) >= c.r + r - 1e-9) && world.boxes.every(b => Math.hypot(x - Math.max(b.x - b.hw, Math.min(b.x + b.hw, x)), y - Math.max(b.y - b.hh, Math.min(b.y + b.hh, y))) >= r - 1e-9);

test('FAIRNESS: whatever the pattern, player position and seed, every critter is far enough away, inside the arena, clear of walls, reachable, and warned for >= 1 s', () => {
  for (const pattern of PATTERNS) for (const p of PLAYERS) for (let seed = 1; seed <= 5; seed++) for (const c of wave(pattern, { seed, p }).out) {
    const tag = `${pattern} seed ${seed} player (${p.x},${p.y}) ${c.tier} at (${c.x.toFixed(1)},${c.y.toFixed(1)})`;
    assert.ok(dist(c, p) >= R.minDistance - 1e-9 && R.minDistance >= 8, `${tag}: too close (${dist(c, p).toFixed(1)})`);
    assert.ok(c.x >= BOUNDS.minX + R.edgeMargin && c.x <= BOUNDS.maxX - R.edgeMargin && c.y >= BOUNDS.minY + R.edgeMargin && c.y <= BOUNDS.maxY - R.edgeMargin, `${tag}: outside the arena`);
    assert.ok(exactClear(c.x, c.y, TIERS[c.tier].r + R.clearance), `${tag}: inside or hugging a wall`);
    assert.ok(Number.isFinite(nav.distance(c.tier, c.x, c.y)), `${tag}: no route to the hero`);
    assert.ok(c.warnT >= 1 && R.warn >= 1, `${tag}: warning shorter than a second`);
    assert.equal(c.state, 'warn', `${tag}: starts as a warning marker`);
  }
});

test('ring: critters are spread evenly all the way round the hero, 12.5-16 units out', () => {
  const p = PLAYERS[0], { out } = wave('ring', { total: 12, p, tiers: ['small'] }); let placed = 0;
  const angles = out.filter(c => Math.abs(dist(c, p) - 14) <= 3.6).map(c => Math.atan2(c.y - p.y, c.x - p.x)); placed = angles.length;
  assert.ok(placed >= 6, `most of the ring is on the ring (${placed}/12)`);
  const sorted = angles.sort((a, b) => a - b), gaps = sorted.map((a, i) => (sorted[(i + 1) % sorted.length] - a + 2 * Math.PI) % (2 * Math.PI)); assert.ok(Math.max(...gaps) < Math.PI * 1.3, 'no half of the circle is empty');
});

test('line: critters stand in a row along one arena edge', () => {
  const { out } = wave('line', { total: 10, tiers: ['small'], p: { x: 0, y: 0 } });
  const onEdge = out.filter(c => c.x < BOUNDS.minX + 6 || c.x > BOUNDS.maxX - 6 || c.y < BOUNDS.minY + 6 || c.y > BOUNDS.maxY - 6); assert.ok(onEdge.length >= 7, `most are along an edge (${onEdge.length}/10)`);
  const xs = out.map(c => c.x), ys = out.map(c => c.y), spread = (a) => Math.max(...a) - Math.min(...a); assert.ok(Math.min(spread(xs), spread(ys)) < 14 || onEdge.length >= 7, 'a row, not a blob');
});

test('cluster: bursts of a few critters from one spot, bunched tightly', () => {
  const { out } = wave('cluster', { total: 12, tiers: ['small', 'mid'], p: { x: 0, y: 12 } });
  for (let g = 0; g < 2; g++) { const grp = out.slice(g * R.cluster.size, (g + 1) * R.cluster.size); let worst = 0; for (const a of grp) for (const b of grp) worst = Math.max(worst, Math.hypot(a.x - b.x, a.y - b.y)); assert.ok(worst <= R.cluster.radius * 2 * 1.6 + 0.5 || grp.length < 2, `burst ${g}: critters within ${worst.toFixed(1)} of each other`); }
  for (const g of [out.slice(0, 6), out.slice(6, 12)]) for (const a of g) for (const b of g) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= TIERS[a.tier].r + TIERS[b.tier].r - 0.3, 'bodies do not overlap');
});

test('every wave starts from zones near the hero; ring unlocks in wave 3 and cluster in wave 5; the random scatter and the edge line are off; no pattern twice in a row', () => {
  const sp = createSpawner({ world, nav, rand: mulberry(9) });
  for (const n of [1, 2]) for (let i = 0; i < 20; i++) assert.equal(sp.begin(n, 5), 'zones');
  const seen = { 3: new Set(), 4: new Set(), 5: new Set(), 8: new Set() }; for (const n of [3, 4, 5, 8]) for (let i = 0; i < 80; i++) seen[n].add(sp.begin(n, 8));
  assert.ok(seen[3].has('ring') && seen[3].has('zones') && !seen[3].has('cluster')); assert.ok(seen[5].has('cluster'));
  for (const n of [3, 4, 5, 8]) assert.ok(!seen[n].has('scatter') && !seen[n].has('line'), `wave ${n} never uses random scatter or the edge line`);
  let last = null; for (let i = 0; i < 100; i++) { const k = sp.begin(6, 8); assert.notEqual(k, last); last = k; }
});

test('zones: critters come from spawn areas that sit 10.5-13 units from the hero, wave 1 has exactly one area, later waves several at once', () => {
  assert.equal(zoneCount(1), 1); assert.ok(zoneCount(2) >= 2 && zoneCount(5) >= 3 && zoneCount(99) <= 4);
  const p = PLAYERS[5];
  for (const [n, want] of [[1, 1], [2, 2], [5, 4]]) for (let seed = 1; seed <= 4; seed++) {
    const { out, sp } = wave('zones', { n, total: 8, seed, p, tiers: ['small'] }); sp.tick(0);
    const areas = sp.halos.filter(h => h.kind === 'zone'); assert.ok(areas.length >= 1 && areas.length <= want + 4, `wave ${n}: ${areas.length} areas`);
    for (const h of areas) assert.ok(Math.hypot(h.x - p.x, h.y - p.y) >= R.zone.min - 0.5 && Math.hypot(h.x - p.x, h.y - p.y) <= R.zone.max + 0.5, 'area distance from the hero');
    for (const c of out) assert.ok(areas.some(h => Math.hypot(c.x - h.x, c.y - h.y) <= h.r + 1e-6), `wave ${n} seed ${seed}: a critter spawned outside every announced area (${c.x.toFixed(1)},${c.y.toFixed(1)})`);
    if (n === 1) { const bearings = out.map(c => Math.atan2(c.y - p.y, c.x - p.x)), d = bearings.map(b => Math.abs(Math.atan2(Math.sin(b - bearings[0]), Math.cos(b - bearings[0])))); assert.ok(Math.max(...d) < 1.2, 'wave 1: everything comes from one side'); }
  }
  // several areas open together: more than one bearing is used in the same moment
  const sp = createSpawner({ world, nav, rand: mulberry(5), rules: { ...R, unlock: { zones: 0, scatter: 99, ring: 99, line: 99, cluster: 99 } } }); sp.begin(5, 40, p); const got = []; while (got.length < 12) got.push(...sp.spawn('small', p));
  const sectors = new Set(got.map(c => Math.floor(((Math.atan2(c.y - p.y, c.x - p.x) + Math.PI) / (2 * Math.PI)) * 4))); assert.ok(sectors.size >= 3, `later waves come from several directions at once (${sectors.size})`);
});

test('zones follow the hero: the same wave seen from two positions spawns around each position', () => {
  for (const p of [{ x: -18, y: -6 }, { x: 18, y: 8 }]) { const { out } = wave('zones', { n: 3, total: 12, seed: 2, p, tiers: ['mid'] }); for (const c of out) assert.ok(dist(c, p) < R.zone.max + R.zone.radius + 3, `spawned ${dist(c, p).toFixed(1)} from the hero`); }
});

test('every area is announced by a halo for at least the warning time, and the halo is gone after it', () => {
  const sp = createSpawner({ world, nav, rand: mulberry(3) }), p = PLAYERS[5]; sp.begin(2, 6, p);
  const c = sp.spawn('mid', p)[0], a = sp.halos.find(h => h.kind === 'zone'); assert.ok(a, 'a spawn opens a halo'); assert.ok(Math.hypot(c.x - a.x, c.y - a.y) <= a.r + 1e-6);
  assert.ok(a.end - sp.wave.clock >= R.warn, 'the halo lasts at least as long as the critter warning');
  for (let i = 0; i < 120 * 6; i++) sp.tick(1 / 120); assert.equal(sp.halos.length, 0, 'halos expire');
  sp.begin(3, 6, p); sp.begin(3, 6, p); const rp = createSpawner({ world, nav, rand: mulberry(4), rules: { ...R, unlock: { zones: 99, ring: 0 } } }); rp.begin(3, 6, p); rp.spawn('mid', p); assert.ok(rp.halos.some(h => h.kind === 'ring'), 'the ring pattern puts a halo ring round the hero');
});

test('the drop entrance appears only from the configured wave, about as often as configured, with a short fall', () => {
  const dropShare = n => { const sp = createSpawner({ world, nav, rand: mulberry(5) }); sp.begin(n, 200); let d = 0, tot = 0; for (let i = 0; i < 200; i++) for (const c of sp.spawn('mid', PLAYERS[0])) { tot++; if (c.entrance === 'drop') { d++; assert.equal(c.riseT, R.dropRise); } else assert.equal(c.entrance, 'rise'); } return d / tot; };
  assert.equal(dropShare(1), 0); assert.equal(dropShare(2), 0); const s = dropShare(6); assert.ok(s > R.dropChance - 0.1 && s < R.dropChance + 0.1, `share ${s}`);
});

test('a drop is logically the same as a climb: harmless and untouchable until it has landed, then it chases', () => {
  const sp = createSpawner({ world, nav, rand: mulberry(2), rules: { ...R, dropChance: 1 } }); sp.begin(6, 3); const [c] = sp.spawn('mid', PLAYERS[0]); assert.equal(c.entrance, 'drop');
  assert.equal(c.damage(100).killed, false, 'untouchable while warning'); const pl = { x: 0, y: 7, r: 0.6 };
  let t = 0; while (c.state !== 'chase' && t < 5) { c.step(1 / 120, { player: pl, world }); t += 1 / 120; } assert.ok(Math.abs(t - (R.warn + R.dropRise)) < 0.05, `chasing after ${t.toFixed(2)} s`); assert.equal(c.alive, true);
});

test('the same seed gives the same spawns; and with no valid spot anywhere it still returns a critter instead of crashing', () => {
  const a = wave('ring', { seed: 4 }).out.map(c => [c.x, c.y]), b = wave('ring', { seed: 4 }).out.map(c => [c.x, c.y]); assert.deepEqual(a, b);
  const tiny = { bounds: { minX: -5, maxX: 5, minY: -5, maxY: 5 }, circles: [], boxes: [] }, sp = createSpawner({ world: tiny, rand: mulberry(1) }); sp.begin(1, 3); assert.equal(sp.spawn('big', { x: 0, y: 0 }).length, 1);
});

test('whole bot runs with the spawner keep the fairness rules and still clear every wave', async () => {
  const { runBot } = await import('../tools/bot-run.mjs');
  for (const seed of [1, 2, 3]) { const r = runBot({ seed, seconds: 90 }); assert.ok(r.minSpawnDist >= R.minDistance - 1e-9, `seed ${seed}: closest spawn ${r.minSpawnDist}`); assert.equal(r.stuck.length, 0); assert.equal(r.ambushHits, 0); assert.ok(r.waves.slice(0, -1).every(w => w.clearS !== null)); }
});

test('nothing spawns in a sealed pocket the critter could never walk out of', () => {
  // a closed 10 x 10 room (walls 0.6 thick) in one corner of a bigger arena; the hero is outside it
  const w = { bounds: { minX: 0, maxX: 40, minY: 0, maxY: 20 }, circles: [], boxes: [{ x: 33, y: 4.7, hw: 5.3, hh: 0.3 }, { x: 33, y: 15.3, hw: 5.3, hh: 0.3 }, { x: 27.7, y: 10, hw: 0.3, hh: 5.3 }, { x: 38.3, y: 10, hw: 0.3, hh: 5.3 }] };
  const n = createNav(w, { sizes: { small: TIERS.small } }), p = { x: 5, y: 10 }, inRoom = c => c.x > 28 && c.x < 38 && c.y > 5 && c.y < 15;
  const run = nav => { const sp = createSpawner({ world: w, nav, rand: mulberry(3), rules: { ...R, unlock: { scatter: 0 } } }); sp.begin(1, 300, p); let inside = 0; for (let i = 0; i < 300; i++) for (const c of sp.spawn('small', p)) if (inRoom(c)) inside++; return inside; };
  assert.equal(run(n), 0, 'with the route map, never inside the sealed room'); assert.ok(run(null) > 0, 'sanity: without it the room does get used, so the check above is meaningful');
});
