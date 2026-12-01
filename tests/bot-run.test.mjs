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

test('difficulty: wave 1 is survivable by a player who never moves; a sloppy player gets well into the game; a good one is rarely hurt early', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) { const r = runBot({ seed, seconds: 45, skill: 'passive' }); assert.ok(r.waves[0].clearS !== null && r.waves[0].hits === 0, `seed ${seed}: a motionless player clears wave 1 untouched (${JSON.stringify(r.waves[0])})`); }
  for (const seed of [1, 2, 3]) { const r = runBot({ seed, seconds: 150, skill: 'sloppy' }); assert.ok(r.wave >= 5, `seed ${seed}: the sloppy player reaches wave ${r.wave}`); }
  for (const seed of [1, 2, 3]) { const r = runBot({ seed, seconds: 100, skill: 'good' }); assert.ok(r.waves.slice(0, 3).every(w => w.hits === 0) && r.waves.slice(0, 5).reduce((a, w) => a + w.hits, 0) <= 2, `seed ${seed}: the good player is untouched through wave 3 and bitten at most twice through wave 5 (spawns come from several sides now)`); }
});
