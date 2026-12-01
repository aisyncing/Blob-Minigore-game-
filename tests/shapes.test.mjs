// Object layout guard. V8 silently switches an object to slow "dictionary mode" when it grows too many fields in the wrong way (one big Object.assign, fields
// added later). That once made every critter, and so the whole crowd, about 3x slower with no visible change. This asks V8 itself, in a child process,
// whether the hot objects are still in their fast layout after the usual life of a critter.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

test('critters and their views keep V8 fast-properties layout through a normal life', () => {
  const code = `
    import * as THREE from 'three';
    import { Critter } from './src/game/critters.js';
    import { CritterView } from './src/hero/critter.js';
    const out = [];
    for (const tier of ['small', 'mid', 'big']) {
      const c = new Critter({ tier, x: 0, y: 0, warn: 1.1, rise: 0.4, entrance: tier === 'big' ? 'drop' : 'rise' }), v = new CritterView(new THREE.Group(), c);
      c.goneAt = 3; c.dmgAcc = 5; c.dmgT = 0.1; c.sndT = 0.05; c.dmgKill = true; c.knock(1, 0, 12); c.detour = 0.4;                    // what the game does to a critter
      const pl = { x: 0, y: 5, r: 0.6 }, w = { bounds: { minX: -9, maxX: 9, minY: -9, maxY: 9 }, circles: [], boxes: [] };
      for (let i = 0; i < 400; i++) { c.step(1 / 120, { player: pl, world: w }); v.update(1 / 60, 0, i % 50); }
      c.state = 'windup'; c.actDur = 0.3; c.t = 0.1; v.update(1 / 60, 0, 3); c.state = 'recover'; v.update(1 / 60, 0, 30); v.hit(1, 0, 10);
      out.push([tier, %HasFastProperties(c), %HasFastProperties(v)]);
    }
    console.log(JSON.stringify(out));`;
  const r = spawnSync(process.execPath, ['--allow-natives-syntax', '--input-type=module', '-e', code], { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  for (const [tier, critter, view] of JSON.parse(r.stdout.trim().split('\n').pop())) { assert.equal(critter, true, `${tier}: Critter object fell into slow dictionary mode`); assert.equal(view, true, `${tier}: CritterView object fell into slow dictionary mode`); }
});
