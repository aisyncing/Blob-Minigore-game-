// Navigation for the critters: how to get round walls to the player. Pure (no DOM), unit tested.
//
// A grid over the arena (0.5 units a cell). Once per world we measure each cell's CLEARANCE (distance from its centre to the nearest
// obstacle or arena edge). A cell is walkable for a critter size when its clearance is at least that size's radius, so a giant only
// routes through gaps it really fits through. Then, per size, a FLOW FIELD: the walking distance from every cell to the player
// (Dial's shortest-path algorithm, 8 neighbours, no corner cutting), rebuilt lazily when the player has moved to another cell.
//
// Critters use it like this (see Critter.step): a few times a second each one asks clearPath(): can my whole body walk in a straight
// line to the player? If yes it chases directly, exactly as it always did. If not, it steers at waypoint(): a point a few cells down the
// flow field from where it stands, which leads round the walls by the shortest route.
import { segmentVsCircle, segmentVsBox } from './ballistics.js';
import { TIERS } from './critters.js';

const INF = 0x3fffffff, ORTHO = 2, DIAG = 3;                   // integer step costs (3/2 is close enough to the square root of 2)
const LOOKAHEAD = 3;                                           // waypoint = this many cells down the field: smooths the route
const MARGIN = 0.05;                                           // extra clearance a cell needs on top of the critter's radius
const RING = 128;                                              // bucket ring for Dial's queue: must exceed the largest spread of pending
                                                               // distances (seed costs reach 2 * 16 / 0.5 = 64; a step adds at most 3)

export function createNav(world, { cell = 0.5, sizes = TIERS } = {}) {
  const bd = world.bounds, W = Math.ceil((bd.maxX - bd.minX) / cell), H = Math.ceil((bd.maxY - bd.minY) / cell), N = W * H;
  const cxOf = k => bd.minX + ((k % W) + 0.5) * cell, cyOf = k => bd.minY + (Math.floor(k / W) + 0.5) * cell;
  const cellOf = (x, y) => { const i = Math.min(W - 1, Math.max(0, Math.floor((x - bd.minX) / cell))), j = Math.min(H - 1, Math.max(0, Math.floor((y - bd.minY) / cell))); return j * W + i; };

  // clearance of every cell centre (recomputed by rebuild() when a prop is destroyed)
  const clearance = new Float32Array(N), fields = {};
  const compute = () => {
    for (let k = 0; k < N; k++) {
      const x = cxOf(k), y = cyOf(k); let d = Math.min(x - bd.minX, bd.maxX - x, y - bd.minY, bd.maxY - y);
      for (const c of world.circles) d = Math.min(d, Math.hypot(x - c.x, y - c.y) - c.r);
      for (const b of world.boxes) { const qx = Math.max(b.x - b.hw, Math.min(b.x + b.hw, x)), qy = Math.max(b.y - b.hh, Math.min(b.y + b.hh, y)); d = Math.min(d, Math.hypot(x - qx, y - qy)); if (qx === x && qy === y) d = 0; }
      clearance[k] = Math.max(0, d);                           // 0 anywhere inside an obstacle
    }
    // one field per size: walkable cells, the obstacles grown by the radius (for the straight-line test), and the distance field
    for (const [tier, def] of Object.entries(sizes)) {
      const r = def.r, f = fields[tier] ||= { r, pass: new Uint8Array(N), dist: new Int32Array(N), version: -1 };
      for (let k = 0; k < N; k++) f.pass[k] = clearance[k] >= r + MARGIN ? 1 : 0;
      f.dist.fill(INF); f.version = -1; f.circles = world.circles.map(c => ({ x: c.x, y: c.y, r: c.r + r })); f.boxes = world.boxes.map(b => ({ x: b.x, y: b.y, hw: b.hw + r, hh: b.hh + r }));
    }
  };
  compute();

  let goalX = 0, goalY = 0, goalCell = -1, version = 0, builds = 0;
  const buckets = Array.from({ length: RING }, () => []);
  const NB = [[1, 0, ORTHO], [-1, 0, ORTHO], [0, 1, ORTHO], [0, -1, ORTHO], [1, 1, DIAG], [1, -1, DIAG], [-1, 1, DIAG], [-1, -1, DIAG]];
  /** Can a walker step from cell k by (di, dj)? Diagonals need both side cells free, so routes never clip a wall corner. */
  const step = (f, k, di, dj) => {
    const i = k % W, j = (k - i) / W, ni = i + di, nj = j + dj;
    if (ni < 0 || nj < 0 || ni >= W || nj >= H) return -1;
    const n = nj * W + ni; if (!f.pass[n]) return -1;
    if (di && dj && (!f.pass[j * W + ni] || !f.pass[nj * W + i])) return -1;
    return n;
  };

  function build(f) {                                          // Dial's algorithm: a bucket queue, since every step costs 2 or 3
    builds++; const dist = f.dist; dist.fill(INF); let pending = 0;
    for (let rad = 1; rad <= 16 && pending === 0; rad *= 2) {  // seed: walkable cells near the player (it may stand where a giant cannot)
      const lo = cellOf(goalX - rad, goalY - rad), hi = cellOf(goalX + rad, goalY + rad), i0 = lo % W, i1 = hi % W, j0 = Math.floor(lo / W), j1 = Math.floor(hi / W);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * W + i; if (!f.pass[k]) continue;
        const d = Math.hypot(cxOf(k) - goalX, cyOf(k) - goalY); if (d > rad) continue;
        const c = Math.round(d / cell * ORTHO); if (c < dist[k]) { dist[k] = c; buckets[c % RING].push(k); pending++; }
      }
    }
    let d = 0;
    while (pending > 0) {
      const bk = buckets[d % RING];
      while (bk.length) {
        const k = bk.pop(); pending--; if (dist[k] !== d) continue;
        for (const [di, dj, cost] of NB) { const n = step(f, k, di, dj); if (n < 0) continue; const nd = d + cost; if (nd < dist[n]) { dist[n] = nd; buckets[nd % RING].push(n); pending++; } }
      }
      d++;
    }
    f.version = version;
  }
  const field = tier => { const f = fields[tier]; if (f.version !== version) build(f); return f; };

  return {
    W, H, cell, clearance, fields,
    get builds() { return builds; },
    /** A prop was destroyed (world.boxes changed): recompute where critters can walk. */
    rebuild() { compute(); version++; },
    cellOf, center: k => ({ x: cxOf(k), y: cyOf(k) }),
    /** Tell the map where the player is. Fields are only rebuilt (lazily, per size) once the player has moved to another cell. */
    update(x, y) { goalX = x; goalY = y; const c = cellOf(x, y); if (c !== goalCell) { goalCell = c; version++; } },
    /** Can a critter of this size walk in a straight line from (ax,ay) to (bx,by) without its body touching a wall or prop? */
    clearPath(tier, ax, ay, bx, by) {
      const f = fields[tier];
      for (const b of f.boxes) if (segmentVsBox(ax, ay, bx, by, b)) return false;
      for (const c of f.circles) if (segmentVsCircle(ax, ay, bx, by, c) !== null) return false;
      return true;
    },
    /** Walking distance (in cells, roughly) from (x,y) to the player for this size; Infinity when there is no way through. */
    distance(tier, x, y) { const d = field(tier).dist[cellOf(x, y)]; return d >= INF ? Infinity : d / ORTHO; },
    /** Where to head next to get round the walls: a point a few cells down the flow field, or null (no route, or already at the player). */
    waypoint(tier, x, y, out = {}) {
      const f = field(tier), dist = f.dist; let k = cellOf(x, y), stepIn = false;
      if (!f.pass[k] || dist[k] >= INF) {
        // pressed against a wall (its own cell is too tight for it): step into the NEAREST free cell, which is on its own side of the wall.
        // (Picking the lowest-distance cell nearby instead could pick one across a thin wall.)
        let best = -1, bd2 = Infinity;
        for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
          const i = (k % W) + di, j = Math.floor(k / W) + dj; if (i < 0 || j < 0 || i >= W || j >= H) continue;
          const n = j * W + i; if (!f.pass[n] || dist[n] >= INF) continue;
          const d2 = (cxOf(n) - x) ** 2 + (cyOf(n) - y) ** 2; if (d2 < bd2 - 1e-9 || (Math.abs(d2 - bd2) <= 1e-9 && dist[n] < dist[best])) { best = n; bd2 = d2; }
        }
        if (best < 0) return null; k = best; stepIn = true;
      }
      const start = k;
      for (let s = 0; s < LOOKAHEAD; s++) { let next = -1; for (const [di, dj] of NB) { const n = step(f, k, di, dj); if (n >= 0 && dist[n] < dist[k] && (next < 0 || dist[n] < dist[next])) next = n; } if (next < 0) break; k = next; }
      if (k === start && dist[k] <= ORTHO && !stepIn) return null;   // already beside the player
      out.x = cxOf(k); out.y = cyOf(k); return out;
    },
  };
}
