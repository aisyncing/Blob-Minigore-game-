// The death-style preview build: every enemy size dies to every weapon through the real game code, without errors, and each style has its own name.
import assert from 'node:assert/strict';
import { openGame } from './harness.mjs';
const g = await openGame({ file: 'dist/death-lab.html', practice: false, hook: '__deathLab' }); const { page } = g;
await page.waitForTimeout(1500); await page.evaluate(() => __deathLab.stopAuto());
const names = new Set(); let n = 0;
for (const tier of ['small', 'mid', 'big', 'hot']) for (const killer of ['bullet', 'shotgun', 'grenade', 'flame', 'chomp', 'roots']) {
  const k0 = await page.evaluate(() => __hero.stats.kills);
  await page.evaluate(([t, k]) => { __deathLab.sel.t = t; __deathLab.sel.k = k; __deathLab.play(); __deathLab.stopAuto(); }, [tier, killer]);
  await page.waitForFunction(k0 => __hero.stats.kills > k0, k0, { timeout: 15000 }).catch(() => {});
  const r = await page.evaluate(k0 => ({ dead: __hero.stats.kills > k0, name: document.querySelector('#dname').textContent }), k0);
  assert.ok(r.dead, `${tier} killed by ${killer}: it died (${r.name})`); names.add(r.name); n++;
}
assert.ok(names.size >= 12, 'enemy and weapon both change the death: ' + names.size + ' distinct styles');
console.log('ok ' + n + ' combinations die through the real game, ' + names.size + ' distinct styles');
assert.deepEqual(g.errors, []); await g.close(); console.log('death-lab: all passed');
