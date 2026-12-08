// Stages: a level is a grid of characters, one per 1 x 1 unit cell, turned into the same plain data the old test arena uses (LAYOUT in layout.js)
// so collision, pathing, spawning and drawing all come from one source and every stage can be unit tested.
//
//   .  floor            #  ring wall (low stone, crenellated)     B  outer block (tall buildings outside the wall)
//   S  tombstone cover (runs of S become one solid stretch)      M  monument (the big landmark)
//   o  rock             O  big rock     c  crate     T  tree     L  lamp     @  where the hero starts
//   F  wooden palisade   R  ruined temple stone   V  wrecked truck   H  tent   W  watchtower   g  fallen log      (jungle ruins level)
//   *  gate pocket: the floor outside a gate where critters queue and rise. Each connected patch of * is one gate.
//
// Row 0 is the north edge (y = -16), column 0 the west edge (x = -24); cell (c, r) is centred on x = c - 24 + 0.5, y = r - 16 + 0.5.
// Spawn points are not drawn anywhere else: the gates are the only way critters arrive (src/game/spawn.js, the 'gates' pattern).
import { LAYOUT, BOUNDS, SPAWN as RANGE_SPAWN } from './layout.js';

export const COURTYARD_ROWS = [
  '****BBBBBBBBBBBBBBBBBBBBBBBBBB******************',
  '****BBBBBBBBBBBBBBBBBBBBBBBBBB******************',
  '****BBBBBBBBBBBBBBBBBBBBBBBBBB******************',
  '****BBBBBBBBBBBBBBBBBBBBBBBBBB******************',
  '****##################################.....#BBBB',
  '****.......................................#BBBB',
  '****.......................................#BBBB',
  '****...............o....T.........S........#BBBB',
  '****..............................S........#BBBB',
  '****.......SSSSS..................S........#BBBB',
  '****#.............................S........#BBBB',
  '****#.............................S........#BBBB',
  '****#.........................c............#BBBB',
  '****#......................................#BBBB',
  '****#.................MMMM..........o......#****',
  '****#.................MMMM.................#****',
  '****#....O............MMMM.................#****',
  '****#.................MMMM.................#****',
  'BBBB#.................................o....#****',
  'BBBB#........S...c.........................#****',
  'BBBB#........S.............................#****',
  'BBBB#........S.............................#****',
  'BBBB#........S..........@......SSSSS........****',
  'BBBB#........S..............................****',
  'BBBB#.......................................****',
  'BBBB#.......................................****',
  'BBBB#.......................................****',
  'BBBB#.....##################################****',
  '******************BBBBBBBBBBBBBBBBBBBBBBBBBB****',
  '******************BBBBBBBBBBBBBBBBBBBBBBBBBB****',
  '******************BBBBBBBBBBBBBBBBBBBBBBBBBB****',
  '******************BBBBBBBBBBBBBBBBBBBBBBBBBB****'
];

const BOX_KIND = { '#': 'wall', B: 'block', S: 'stone', M: 'monument', F: 'fence', R: 'ruin', V: 'truck', H: 'tent', W: 'watch', g: 'log', P: 'water', Q: 'scarecrow' };

/** Parse a stage grid. Returns { layout, spawn, gates, pockets, size }. Throws on a ragged grid, a missing or doubled hero start, or an unknown character. */
export function parseStage(rows, bounds = BOUNDS) {
  const H = rows.length, W = rows[0].length;
  if (W !== bounds.maxX - bounds.minX || H !== bounds.maxY - bounds.minY) throw new Error(`stage grid is ${W}x${H}, the arena is ${bounds.maxX - bounds.minX}x${bounds.maxY - bounds.minY}`);
  const at = (c, r) => (c < 0 || r < 0 || c >= W || r >= H ? ' ' : rows[r][c]), cx = c => bounds.minX + c + 0.5, cy = r => bounds.minY + r + 0.5;
  const L = { posts: [], pillars: [], rocks: [], walls: [], crates: [], trees: [], lamps: [] }; let spawn = null;
  for (let r = 0; r < H; r++) {
    if (rows[r].length !== W) throw new Error(`stage row ${r} is ${rows[r].length} wide, expected ${W}`);
    for (let c = 0; c < W; c++) {
      const ch = rows[r][c], x = cx(c), y = cy(r);
      if (ch === '.' || ch === '*' || BOX_KIND[ch]) continue;
      if (ch === 'o') L.rocks.push({ x, y, s: 1.0 }); else if (ch === 'O') L.rocks.push({ x, y, s: 1.4 }); else if (ch === 'c') L.crates.push({ x, y, s: 1.2 });
      else if (ch === 'T') L.trees.push([x, y]); else if (ch === 'L') L.lamps.push([x, y]);
      else if (ch === '@') { if (spawn) throw new Error('two hero starts'); spawn = { x, y }; }
      else throw new Error(`unknown stage character "${ch}" at column ${c}, row ${r}`);
    }
  }
  if (!spawn) throw new Error('no hero start (@)');
  // connected patches of one character (4-neighbour) -> a group name; solid stretches -> as few boxes as possible (merge equal runs on neighbouring rows)
  const label = new Map(), comp = (ch, c, r, id) => { const st = [[c, r]]; while (st.length) { const [a, b] = st.pop(), k = b * W + a; if (label.has(k) || at(a, b) !== ch) continue; label.set(k, id); st.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); } };
  let n = 0; for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (BOX_KIND[rows[r][c]] && !label.has(r * W + c)) comp(rows[r][c], c, r, ++n);
  const runs = [];       // { ch, c0, c1, r0, r1, id }
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const ch = rows[r][c]; if (!BOX_KIND[ch]) continue; const id = label.get(r * W + c); let c1 = c; while (c1 + 1 < W && rows[r][c1 + 1] === ch && label.get(r * W + c1 + 1) === id) c1++;
    const up = runs.find(q => q.ch === ch && q.id === id && q.c0 === c && q.c1 === c1 && q.r1 === r - 1);
    if (up) up.r1 = r; else runs.push({ ch, c0: c, c1, r0: r, r1: r, id }); c = c1;
  }
  for (const q of runs) L.walls.push({ x: (cx(q.c0) + cx(q.c1)) / 2, y: (cy(q.r0) + cy(q.r1)) / 2, hw: (q.c1 - q.c0 + 1) / 2, hh: (q.r1 - q.r0 + 1) / 2, group: BOX_KIND[q.ch] + q.id, kind: BOX_KIND[q.ch] });
  // gates: each connected patch of * is one gate pocket. Its mouth is the middle of the pocket cells that touch the courtyard floor.
  const gates = []; const seen = new Set();
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    if (rows[r][c] !== '*' || seen.has(r * W + c)) continue;
    const cells = [], st = [[c, r]]; while (st.length) { const [a, b] = st.pop(), k = b * W + a; if (seen.has(k) || at(a, b) !== '*') continue; seen.add(k); cells.push([a, b]); st.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]); }
    const edge = cells.filter(([a, b]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([da, db]) => at(a + da, b + db) === '.'));
    if (!edge.length) throw new Error(`gate pocket at column ${c}, row ${r} does not open onto the floor`);
    const mean = (xs, f) => xs.reduce((s, q) => s + f(q), 0) / xs.length, inside = edge.flatMap(([a, b]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([da, db]) => [a + da, b + db]).filter(([a, b]) => at(a, b) === '.'));
    const mouth = { x: mean(edge, q => cx(q[0])), y: mean(edge, q => cy(q[1])) }, into = { x: mean(inside, q => cx(q[0])), y: mean(inside, q => cy(q[1])) };
    const d = Math.hypot(into.x - mouth.x, into.y - mouth.y) || 1;
    const xs = cells.map(q => cx(q[0])), ys = cells.map(q => cy(q[1]));
    gates.push({ id: gates.length, cells: cells.map(([a, b]) => ({ x: cx(a), y: cy(b) })), mouth, dir: { x: (into.x - mouth.x) / d, y: (into.y - mouth.y) / d }, rect: { x0: Math.min(...xs) - 0.5, x1: Math.max(...xs) + 0.5, y0: Math.min(...ys) - 0.5, y1: Math.max(...ys) + 0.5 } });
  }
  return { layout: L, spawn, gates, pockets: gates.map(g => g.rect), size: { W, H } };
}

export const COURTYARD = parseStage(COURTYARD_ROWS);


/** The jungle ruins (the user's reference painting): two gates (north and south), the idol in the middle, a ruined temple, a watchtower and firing range, a fenced pen, a market of crates and tents, a pond and a creek.
 *  Paths, water and the little props that do not block anything are drawn only (grid coordinates in cell edges: (24, 16) is the middle of the arena). */
export const RUINS_ROWS = [
  'BBBBBBBBBBBBBBBBBBBBB******BBBBBBBBBBBBBBBBBBBBB',
  'BBBBBBBBBBBBBBBBBBBBB******BBBBBBBBBBBBBBBBBBBBB',
  'BBBBBBBBBBBBBBBBBBBBB******BBBBBBBBBBBBBBBBBBBBB',
  'BBBBBBBBBBBBBBBBBBBBB******BBBBBBBBBBBBBBBBBBBBB',
  'BBFFFFFFFFFFFFFFFFFFF......FFFFFFFFFFFFFFFFFFFBB',
  'BB............................................BB',
  'BB..o.......WW..................RRRRRRR...RRR.BB',
  'BB..........WW..................RRRRRRR...RRR.BB',
  'BB.....T........L...o...........RRRRRRR...RRR.BB',
  'BB............................o.RRRRRRR.......BB',
  'BB.O....VVVV...............L..................BB',
  'BB......VVVV..................................BB',
  'BB..............T.............................BB',
  'BB...............................T............BB',
  'BB....gg..............MMMM.........FFF..FFF...BB',
  'BB....................MMMM.........F......F...BB',
  'BB....................MMMM.........Fc...c.F...BB',
  'BB....................MMMM....................BB',
  'BB.T...............L...........o..........F...BB',
  'BB...........c.o..................LF....c.F...BB',
  'BB.................................FF..FFFF...BB',
  'BB.......c.....HH.T...........T...............BB',
  'BB...O....HHcc.HH.......@....T................BB',
  'BB......c.HHc......................ggg........BB',
  'BB............c...............o.............O.BB',
  'BB......T.....................................BB',
  'BB............................................BB',
  'BBFFFFFFFFFFFFFFFFFFF......FFFFFFFFFFFFFFFFFFFBB',
  'BBBBBBBBBBBBBBBBBBBBB******BBBBBBBBBBBBBBBBBBBBB',
  'BBBBBBBBBBBBBBBBBBBBB******BBBBBBBBBBBBBBBBBBBBB',
  'BBBBBBBBBBBBBBBBBBBBB******BBBBBBBBBBBBBBBBBBBBB',
  'BBBBBBBBBBBBBBBBBBBBB******BBBBBBBBBBBBBBBBBBBBB'
];
export const RUINS = parseStage(RUINS_ROWS);
export const RUINS_ART = {
  paths: [
    { w: 4.2, pts: [[24, 4], [24, 12], [24, 16], [24, 28]] }, { w: 3.2, pts: [[22, 16], [16, 14], [10, 15], [6, 19], [4, 24]] },
    { w: 3.2, pts: [[26, 16], [31, 14], [34, 11.5], [36, 10]] }, { w: 2.6, pts: [[26, 18], [31, 19.5], [34, 17]] }, { w: 2.6, pts: [[18, 9], [20, 12], [23, 14]] }, { w: 2.4, pts: [[24, 21], [20, 24], [14, 25]] },
  ],
  plaza: { x: 24, y: 16, r: 5.2 },
  water: [{ x: 35.5, y: 23.5, rx: 5.2, ry: 2.6 }, { x: 4, y: 13, rx: 1.4, ry: 5.5, rot: -0.2 }],
  creek: [[4, 6], [6, 10], [7, 14], [6, 18], [3, 23]],
  bridge: { x: 6.7, y: 17.3, rot: 0.5 }, boat: { x: 36, y: 23.6 },
  barrels: [[17, 24], [18.2, 24.6], [8.3, 24.8], [39.5, 15.5], [41, 18.8], [33.5, 17.2]],
  dummies: [[14, 9.2], [16.4, 6.6]], board: { x: 18.4, y: 6.2 },
};

/** The sunlit meadow (the user's Minigore reference screenshots): cliff walls round the edge, two grassy plateaus, a pond with a fence, a scarecrow, tree clusters. No gates: enemies come in from the edges.
 *  P = pond (solid, nothing walks on water), Q = scarecrow. Flowers, bushes, grass tufts, lily pads and the painted ground detail are drawn only (cell-edge coordinates: (24, 16) is the middle). */
export const MEADOW_ROWS = [
  'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
  'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
  'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
  'BB..................T...........T.............BB',
  'BB....T.......T.............T............T....BB',
  'BB..................................BBBBB.....BB',
  'BB...T............................BBBBBBBB....BB',
  'BB.................................BBBBBBB....BB',
  'BB........o..o.......................BBBB.....BB',
  'BB.........o..................................BB',
  'BB..T......................................T..BB',
  'BB.....o......................c...............BB',
  'BB...............c............................BB',
  'BB..O.....................T.........T.........BB',
  'BB............................................BB',
  'BB......................@...................T.BB',
  'BB.T..........................................BB',
  'BB.............T..............................BB',
  'BB............................................BB',
  'BB...T......................F.............T...BB',
  'BB......BBBBB...............F...PPPP..........BB',
  'BB....BBBBBBBB..............F..PPPPPP.........BB',
  'BB....BBBBBBBB......c.......F.PPPPPPPP........BB',
  'BB.....BBBBBB...............F.PPPPPPPP.Q......BB',
  'BB......BBBB................F..PPPPPP.........BB',
  'BB.T........................F...PPPP........T.BB',
  'BB............................................BB',
  'BB...T..........T.............T.........T.....BB',
  'BB....................T.......................BB',
  'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
  'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
  'BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB'
];
export const MEADOW = parseStage(MEADOW_ROWS);
export const MEADOW_ART = {
  sun: [[8, 14, 7, 2.6], [15, 16.5, 6, 2.2], [30, 12.5, 7, 2.6], [24, 26, 8, 3.6], [40, 15, 5, 2.4], [16, 7, 5, 2.2], [27, 5.5, 6, 2.5]],
  bushes: [[5, 8, 5, 2.2], [12, 5, 4, 2.0], [7, 17.5, 4, 1.8], [18, 19.5, 4, 1.8], [24, 4, 5, 3.0], [31, 8.5, 4, 2.0], [43, 7, 4, 1.8], [42, 22, 4, 2.0], [27, 23, 3, 1.5], [14, 27, 5, 2.2], [37, 27, 4, 2.0], [4, 22, 3, 1.5]],
  tufts: [[9.5, 18, 10, 1.6], [34.5, 16.5, 9, 1.5], [22, 8, 8, 1.4], [27, 20, 7, 1.4], [44, 12, 7, 1.4], [14, 24.5, 8, 1.6]],
  pond: { x: 34, y: 23, rx: 4.6, ry: 3.3 }, pads: [[33.2, 22.5], [35.6, 24], [32.6, 24.6], [36.4, 22.2]],
  slabs: { x: 29, y: 12, w: 9, h: 6 },
  stones: [[20, 16.6], [21.4, 17.5], [23.2, 17.1], [14, 21], [15.5, 21.7], [13, 12], [26.5, 8.8], [27.8, 9.6], [18.5, 25.5]],
};

/** Every stage the game can load. `range` is the old test arena with its training range (the practice mode); it has no gates. */
/** The void: nothing but a huge black floor (the user's call: no level art, no props, no gates; the game itself is unchanged). Critters use the open-arena spawn patterns. */
export const VOID_BOUNDS = { minX: -45, maxX: 45, minY: -45, maxY: 45 };
export const STAGES = {
  field: { name: 'Open field', layout: { posts: [], pillars: [], rocks: [], walls: [], crates: [], trees: [], lamps: [] }, spawn: RANGE_SPAWN, gates: [], pockets: [], theme: 'field' },
  void: { name: 'Void', layout: { posts: [], pillars: [], rocks: [], walls: [], crates: [], trees: [], lamps: [] }, spawn: { x: 0, y: 0 }, gates: [], pockets: [], bounds: VOID_BOUNDS, theme: 'void' },
  meadow: { name: 'Sunlit meadow', layout: MEADOW.layout, spawn: MEADOW.spawn, gates: [], pockets: [], theme: 'meadow', art: MEADOW_ART },
  ruins: { name: 'Jungle ruins', layout: RUINS.layout, spawn: RUINS.spawn, gates: RUINS.gates, pockets: RUINS.pockets, theme: 'ruins', art: RUINS_ART },
  courtyard: { name: 'Courtyard', layout: COURTYARD.layout, spawn: COURTYARD.spawn, gates: COURTYARD.gates, pockets: COURTYARD.pockets, theme: 'courtyard' },
  range: { name: 'Practice range', layout: LAYOUT, spawn: RANGE_SPAWN, gates: [], pockets: [], theme: 'range' },
};
