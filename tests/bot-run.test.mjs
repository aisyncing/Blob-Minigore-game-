// The headless bot (tools/bot-run.mjs) is a measuring instrument: it has to be deterministic and report sane numbers, or its reports mean nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runBot } from '../tools/bot-run.mjs';

test('the same seed gives the same run, a different seed a different one', () => {
  const a = runBot({ seed: 3, seconds: 25 }), b = runBot({ seed: 3, seconds: 25 }), c = runBot({ seed: 4, seconds: 25 });
  assert.deepEqual(a, b); assert.notDeepEqual(a.waves.concat(a.kills), c.waves.concat(c.kills));
});

test('a run reports what it should: waves start, critters spawn at a safe distance, kills happen, time is bounded', () => {
  const r = runBot({ seed: 1, seconds: 40 });
  assert.ok(r.wave >= 1 && r.spawns >= 4 && r.kills >= 1 && r.t <= 40.01);
  assert.ok(r.minSpawnDist >= 9.5 - 1e-9, 'spawn rule: at least spawnMinDistance from the hero');
  assert.ok(r.waves.length >= 1 && r.waves[0].n === 1);
});

test('a hook can replace the spawner (so later iterations are measured with the same bot)', () => {
  let calls = 0; const r = runBot({ seed: 1, seconds: 20, hooks: { spawn: (tier, { p }) => { calls++; return []; } } });
  assert.ok(calls >= 1 && r.spawns === 0 && r.kills === 0);
});

test('difficulty: standing still does not work (Auto-aim cannot fire, a stick-aiming camper is overrun early); early waves are easy for a good player; the run climbs until it bites', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) { const r = runBot({ seed, seconds: 90, skill: 'passive' }); assert.equal(r.endedBy, 'dead', `seed ${seed}: a player who only holds R2 with Auto-aim on and never moves dies`); assert.ok(r.wave <= 1 && r.kills === 0, `seed ${seed}: in wave ${r.wave} with ${r.kills} kills`); }
  for (const seed of [1, 2, 3, 4, 5, 6]) { const r = runBot({ seed, seconds: 150, skill: 'camper' }); assert.equal(r.endedBy, 'dead', `seed ${seed}: a camper dies`); assert.ok(r.wave <= 4, `seed ${seed}: a camper is overrun by wave ${r.wave}`); }
  for (const seed of [1, 2, 3]) { const r = runBot({ seed, seconds: 150, skill: 'sloppy' }); assert.ok(r.wave >= 3, `seed ${seed}: the sloppy player reaches wave ${r.wave}`); }
  const early = [], late = [];
  for (const seed of [1, 2, 3, 4]) { const r = runBot({ seed, seconds: 300, skill: 'good' }); early.push(r.waves.slice(0, 3).reduce((a, w) => a + w.hits, 0)); late.push(r.waves.slice(3, 7).reduce((a, w) => a + w.hits, 0)); assert.ok(r.waves.slice(0, 2).every(w => w.hits === 0), `seed ${seed}: waves 1 and 2 never touch a good player`); }
  const sum = a => a.reduce((x, y) => x + y, 0);
  assert.ok(sum(early) <= 4, `a good player is rarely bitten through wave 3 (${early})`);
  assert.ok(sum(late) > sum(early), `waves 4-7 hurt more than waves 1-3: ${late} vs ${early}: the run has a climb`);
});
