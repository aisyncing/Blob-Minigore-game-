// How the critter simulation scales with crowd size (Node, no rendering): microseconds per 120 Hz step for N critters all chasing the hero.
//   node --expose-gc tools/bench-crowd.mjs
import { buildWorld } from '../src/game/layout.js';
import { Critter } from '../src/game/critters.js';
let seed = 7; const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const world = buildWorld(), STEP = 1 / 120, player = { x: 0, y: 7, r: 0.6 };
for (const N of [40, 100, 150, 300]) {
  seed = 7; const cs = Array.from({ length: N }, (_, i) => new Critter({ tier: ['big', 'mid', 'small', 'mid'][i % 4], x: -22 + (i % 20) * 2.2, y: -14 + Math.floor(i / 20) * 1.6, warn: 0, rise: 0, rand }));
  const ctx = { player, world, others: cs }; for (let i = 0; i < 600; i++) for (const c of cs) c.step(STEP, ctx);        // let the crowd close in and bunch up
  globalThis.gc?.(); const n = 1200, t0 = process.hrtime.bigint();
  for (let i = 0; i < n; i++) for (const c of cs) c.step(STEP, ctx);
  const us = Number(process.hrtime.bigint() - t0) / 1e3 / n;
  console.log(`${String(N).padStart(3)} critters: ${us.toFixed(0).padStart(6)} us per step  (${(us * 2 / 1000).toFixed(2)} ms per 60 fps frame at 2 steps)`);
}
