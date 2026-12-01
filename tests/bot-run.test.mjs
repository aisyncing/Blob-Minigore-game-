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
  assert.ok(r.minSpawnDist >= 11 - 1e-9, 'spawn rule: at least spawnMinDistance from the hero');
  assert.ok(r.waves.length >= 1 && r.waves[0].n === 1);
});

test('a hook can replace the spawner (so later iterations are measured with the same bot)', () => {
  let calls = 0; const r = runBot({ seed: 1, seconds: 20, hooks: { spawn: (tier, { p }) => { calls++; return []; } } });
  assert.ok(calls >= 1 && r.spawns === 0 && r.kills === 0);
});

test('difficulty: wave 1 is survivable by a player who never moves; a sloppy player gets well into the game; a good one is rarely hurt early', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) { const r = runBot({ seed, seconds: 45, skill: 'passive' }); assert.ok(r.waves[0].clearS !== null && r.waves[0].hits === 0, `seed ${seed}: a motionless player clears wave 1 untouched (${JSON.stringify(r.waves[0])})`); }
  for (const seed of [1, 2, 3]) { const r = runBot({ seed, seconds: 150, skill: 'sloppy' }); assert.ok(r.wave >= 5, `seed ${seed}: the sloppy player reaches wave ${r.wave}`); }
  for (const seed of [1, 2, 3]) { const r = runBot({ seed, seconds: 100, skill: 'good' }); assert.ok(r.waves.slice(0, 5).every(w => w.hits === 0), `seed ${seed}: the good player is untouched through wave 5`); }
});

test('aim models: auto uses the real picker, manual has an aim error that loses some of the blast; both are deterministic and never stick', () => {
  for (const aim of ['auto', 'manual']) {
    const a = runBot({ seed: 2, seconds: 60, skill: 'average', aim }), b = runBot({ seed: 2, seconds: 60, skill: 'average', aim });
    assert.deepEqual(a, b, `${aim}: same seed, same run`); assert.equal(a.stuck.length, 0, `${aim}: nothing stuck`); assert.ok(a.kills >= 5 && a.wave >= 2, `${aim}: it plays (${a.kills} kills, wave ${a.wave})`);
  }
  const perfect = runBot({ seed: 2, seconds: 60, skill: 'sloppy', aim: 'perfect' }), manual = runBot({ seed: 2, seconds: 60, skill: 'sloppy', aim: 'manual' });
  assert.ok(manual.landed < manual.shots - 1, `a sloppy manual aim loses part of its blasts (${manual.landed.toFixed(1)} of ${manual.shots})`);
  assert.equal(perfect.landed, perfect.shots, 'perfect aim lands every blast');
  const steady = runBot({ seed: 2, seconds: 60, skill: 'good', aim: 'manual' }), loose = runBot({ seed: 2, seconds: 60, skill: 'sloppy', aim: 'manual' });
  assert.ok(steady.landed / steady.shots > loose.landed / loose.shots, 'a steadier aim lands more of its blasts than a sloppier one');
});
