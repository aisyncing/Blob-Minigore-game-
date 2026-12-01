// Headless survival bot: plays whole runs of the real game rules (director, critters, hearts, collisions) at 120 Hz with no rendering, many
// runs in seconds, and reports what a designer needs: how far a kiting shotgun bot gets, hits taken per wave, how long waves take to clear,
// critters that get STUCK (alive and chasing but not getting anywhere), and how close/fast spawns are to the player.
//   node tools/bot-run.mjs [--seeds 10] [--seconds 180] [--skill good|average|sloppy|passive] [--aim perfect|auto|manual] [--json]
// Aim models: perfect = always hits the nearest critter (the original benchmark); auto = the game's real auto-aim picker (threat first) with a perfect aim;
// manual = the nearest critter but with the player's own aim error (K.aimErr degrees, Gaussian): the blast only fully lands when the error is inside the critter's
// angular size, and fades out across the cone's edge.
// The bot is simple on purpose: it backs away from the crowd, keeps ~7 units off, and fires at the nearest critter it can see.
import { buildWorld, BOUNDS, SPAWN } from '../src/game/layout.js';
import { createDirector } from '../src/game/waves.js';
import { createHealth } from '../src/game/run.js';
import { RULES } from '../src/game/rules.js';
import { resolveWorld } from '../src/game/collide.js';
import { stepVelocity, MOVE_DEFAULTS } from '../src/game/movement.js';
import { hasLineOfSight } from '../src/game/ballistics.js';
import { createNav } from '../src/game/nav.js';
import { createSpawner } from '../src/game/spawn.js';
import { aimAuto } from '../src/game/assist.js';

// how the bot plays: flee = distance at which it backs away from critters, engage = distance it walks toward the crowd when nothing is near,
// gun = seconds between blasts, noise = size of its random wobble (a human is never a perfect kiter)
export const SKILLS = { good: { flee: 8, engage: 9, gun: 0.45, noise: 0, aimErr: 2.5 }, passive: { flee: 0, engage: 1e9, gun: 0.8, noise: 0, aimErr: 6 }, average: { flee: 5.5, engage: 7, gun: 0.6, noise: 0.6, aimErr: 5 }, sloppy: { flee: 3.5, engage: 6, gun: 0.8, noise: 1, aimErr: 8 } };
const STEP = 1 / RULES.sim.hz, PLAYER_R = 0.6;
const mulberry = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const live = c => c.state === 'chase' || c.state === 'windup' || c.state === 'recover';

/** One run. `hooks.nav === false` runs without the route map (the old straight-line chase). `hooks.spawn(tier, ctx)` returns new Critters (so later iterations can plug their own spawner in); the default is today's rule. */
export function runBot({ seed = 1, seconds = 180, skill = 'good', aim = 'perfect', hooks = {} } = {}) {
  const K = SKILLS[skill]; let wobX = 0, wobY = 0, wobT = 0;
  const rand = mulberry(seed), R2 = (a, b) => a + rand() * (b - a), world = buildWorld();
  const p = { x: SPAWN.x, y: SPAWN.y, r: PLAYER_R, v: { x: 0, y: 0 } }, health = createHealth(), director = hooks.director ? hooks.director(rand) : createDirector({ rand });
  const critters = [], nav = hooks.nav === false ? null : createNav(world);
  const spawner = createSpawner({ world, nav, rand });
  const spawn = hooks.spawn || ((tier, { p }) => spawner.spawn(tier, p));
  const m = { seed, skill, endedBy: 'time', t: 0, wave: 0, kills: 0, hits: 0, shots: 0, spawns: 0, minSpawnDist: Infinity, closeSpawns: 0, ambushHits: 0, stuck: [], waves: [], patterns: [], drops: 0, peakLive: 0 };
  let cur = null, gunT = 0, t = 0;
  const born = new Map(), anchor = new Map(), flagged = new Set();
  for (; t < seconds; t += STEP) {
    // ---- the bot: back away from the crowd, hold ~7 units from the nearest, shoot the nearest critter in sight
    let sx = 0, sy = 0, near = null, nd = Infinity;
    for (const c of critters) { if (!live(c)) continue; const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy) || 1e-6; if (d < nd) { nd = d; near = c; } if (d < K.flee) { const w = (K.flee - d) / K.flee * (c.tier === 'big' ? 1.4 : 1); sx += dx / d * w; sy += dy / d * w; } }
    if (near && nd > K.engage) { sx += (near.x - p.x) / nd * 0.35; sy += (near.y - p.y) / nd * 0.35; }              // engage when nothing is close
    if ((wobT -= STEP) <= 0) { wobT = 0.5; wobX = (rand() - 0.5) * 2 * K.noise; wobY = (rand() - 0.5) * 2 * K.noise; }
    sx += wobX; sy += wobY;
    const edge = 3.5; if (p.x < BOUNDS.minX + edge) sx += 0.6; if (p.x > BOUNDS.maxX - edge) sx -= 0.6; if (p.y < BOUNDS.minY + edge) sy += 0.6; if (p.y > BOUNDS.maxY - edge) sy -= 0.6;
    const sm = Math.hypot(sx, sy); stepVelocity(p.v, sm > 1e-6 ? { x: sx / sm, y: sy / sm, mag: Math.min(1, sm) } : { x: 0, y: 0, mag: 0 }, MOVE_DEFAULTS, STEP);
    p.x += p.v.x * STEP; p.y += p.v.y * STEP; resolveWorld(p, p.v, p.r, world);
    gunT -= STEP;
    let tgt = near, td = nd, f = 1;                                                      // which critter the blast goes at, how far, and how much of it lands
    if (aim === 'auto' && gunT <= 0) { const a = aimAuto(p, critters.filter(live), world, 13); tgt = a.target; td = tgt ? Math.hypot(tgt.x - p.x, tgt.y - p.y) : Infinity; }
    if (gunT <= 0 && tgt && td < 13 && hasLineOfSight(p.x, p.y, tgt.x, tgt.y, world)) {
      gunT = K.gun; m.shots++;
      if (aim === 'manual') {                                                         // the player's own aim: an error, against the critter's angular size and the cone's half-angle
        const g = Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(6.283185 * rand()), errDeg = Math.abs(g) * K.aimErr, sizeDeg = Math.atan(tgt.r / td) * 57.3, cone = 8;
        f = Math.max(0, Math.min(1, 1 - Math.max(0, errDeg - sizeDeg) / cone)); m.aimErrSum = (m.aimErrSum || 0) + errDeg;
      }
      m.landed = (m.landed || 0) + f;
      const dmg = f * Math.max(10, 70 * Math.min(1, 3.5 / td) * (1 - td / 16));       // a blast: heavy up close, thin at range
      if (f > 0 && tgt.damage(dmg).killed) { m.kills++; for (const k of tgt.splits(rand)) critters.push(k); }
    }
    // ---- the game
    health.update(STEP); let liveN = 0;
    nav?.update(p.x, p.y);
    const ctx = { player: { x: p.x, y: p.y, r: p.r }, world, others: critters, nav };
    for (const c of critters) {
      const res = c.step(STEP, ctx); if (c.state !== 'dead') liveN++;
      if (res === 'attack' && health.hit(1)) { m.hits++; if (cur) cur.hits++; if (t - (born.get(c) ?? -99) < 3) m.ambushHits++; }
      if (live(c)) {                                                                    // stuck: alive and chasing for 5 s without getting anywhere, while far from the hero
        const a = anchor.get(c) || { x: c.x, y: c.y, t }; anchor.set(c, a);
        if (Math.hypot(c.x - a.x, c.y - a.y) > 1.5) { a.x = c.x; a.y = c.y; a.t = t; }
        else if (t - a.t > 5 && !flagged.has(c) && Math.hypot(c.x - p.x, c.y - p.y) > 4) { flagged.add(c); hooks.onStuck?.(c, p, nav); m.stuck.push({ tier: c.tier, x: +c.x.toFixed(1), y: +c.y.toFixed(1), t: +t.toFixed(0), wave: director.state.wave }); }
      }
    }
    m.peakLive = Math.max(m.peakLive, liveN);
    for (let i = critters.length - 1; i >= 0; i--) if (critters[i].state === 'dead') { anchor.delete(critters[i]); born.delete(critters[i]); critters.splice(i, 1); }
    for (const e of director.step(STEP, liveN)) {
      if (e.type === 'wave') { spawner.begin(e.n, e.total, p); m.patterns.push(spawner.wave.pattern); cur = { n: e.n, total: e.total, start: t, hits: 0 }; m.wave = e.n; }
      else if (e.type === 'spawn') for (const c of spawn(e.tier, { p, rand, world, t })) { critters.push(c); born.set(c, t); m.spawns++; if (c.entrance === 'drop') m.drops++; const d = Math.hypot(c.x - p.x, c.y - p.y); m.minSpawnDist = Math.min(m.minSpawnDist, d); if (d < 8) m.closeSpawns++; }
      else if (e.type === 'clear' && cur) { m.waves.push({ n: cur.n, total: cur.total, clearS: +(t - cur.start).toFixed(1), hits: cur.hits }); cur = null; }
    }
    if (health.dead) { m.endedBy = 'dead'; break; }
  }
  m.t = +t.toFixed(1); if (cur) m.waves.push({ n: cur.n, total: cur.total, clearS: null, hits: cur.hits });          // a wave still running at the end
  return m;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? +process.argv[i + 1] : d; };
  const aim = process.argv.includes('--aim') ? process.argv[process.argv.indexOf('--aim') + 1] : 'perfect', skill = process.argv.includes('--skill') ? process.argv[process.argv.indexOf('--skill') + 1] : 'good', seeds = arg('seeds', 10), seconds = arg('seconds', 180), runs = Array.from({ length: seeds }, (_, i) => runBot({ seed: i + 1, seconds, skill, aim }));
  if (process.argv.includes('--json')) console.log(JSON.stringify(runs));
  else {
    console.log(`Bot report: ${seeds} runs of up to ${seconds} s each, ${skill} player, ${aim} aim\n`);
    for (const r of runs) console.log(`seed ${String(r.seed).padStart(2)}: ${r.endedBy === 'dead' ? 'DIED at ' + r.t + ' s' : 'survived  '} wave ${r.wave}  kills ${String(r.kills).padStart(3)}  hits ${r.hits}  stuck ${r.stuck.length}  peak live ${r.peakLive}  min spawn dist ${r.minSpawnDist.toFixed(1)}  ambush hits ${r.ambushHits}`);
    const sum = f => runs.reduce((s, r) => s + f(r), 0), perWave = {};
    for (const r of runs) for (const w of r.waves) { const a = perWave[w.n] ||= { n: 0, clear: [], hits: 0, unfinished: 0 }; a.n++; a.hits += w.hits; if (w.clearS == null) a.unfinished++; else a.clear.push(w.clearS); }
    console.log('\nPer wave (over all runs):  wave | runs reaching it | median clear time | avg hits taken | unfinished at the end');
    for (const [n, a] of Object.entries(perWave)) { const c = a.clear.sort((x, y) => x - y); console.log(`  ${String(n).padStart(2)} | ${String(a.n).padStart(2)} | ${c.length ? c[c.length >> 1].toFixed(1) + ' s' : '   -  '} | ${(a.hits / a.n).toFixed(2)} | ${a.unfinished}`); }
    const stuck = runs.flatMap(r => r.stuck.map(s => ({ seed: r.seed, ...s })));
    console.log(`\nDeaths: ${sum(r => r.endedBy === 'dead' ? 1 : 0)}/${seeds}.  Stuck critters: ${stuck.length} in ${runs.filter(r => r.stuck.length).length} runs.  Spawns: ${sum(r => r.spawns)} total (${sum(r => r.drops)} dropped in from above), ${sum(r => r.closeSpawns)} closer than 8 units, closest ${Math.min(...runs.map(r => r.minSpawnDist)).toFixed(1)}.  Hits on the player from critters that spawned < 3 s earlier: ${sum(r => r.ambushHits)}.`);
    for (const s of stuck.slice(0, 12)) console.log(`   stuck: seed ${s.seed} ${s.tier} at (${s.x}, ${s.y}) at ${s.t} s during wave ${s.wave}`);
  }
}
