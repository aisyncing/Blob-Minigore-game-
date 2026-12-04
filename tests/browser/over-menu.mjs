// The game-over card with the controller: Main menu really goes to the home screen and stays there (it used to start a new run in the same frame).
import assert from 'node:assert/strict';
import { openGame } from './harness.mjs';
const g = await openGame({ practice: false, query: '?tutorial=off' }); const { page } = g;
await g.pad({ axes: [0, 0, 0, 0] }); await page.waitForTimeout(200);
await page.click('#bStart'); await page.evaluate(() => __hero.setMode('play')); await page.waitForTimeout(500);
const die = async () => { await page.evaluate(() => { __hero.health.hit(99); __hero.endRun(); }); await page.waitForFunction(() => __hero.run.overT > 1, null, { timeout: 30000 }); };
const st = () => page.evaluate(() => ({ mode: __hero.state().mode, run: __hero.run.state }));
await die(); await g.tap('RB'); await page.waitForTimeout(100);
assert.equal(await page.evaluate(() => document.querySelector('#bMenu').classList.contains('sel')), true, 'RB moves to Main menu');
await g.tap('A'); await page.waitForTimeout(700); assert.deepEqual(await st(), { mode: 'compare', run: 'idle' }); console.log('ok cross on Main menu: home screen, and it stays');
await page.evaluate(() => __hero.setMode('play')); await page.waitForTimeout(400); await die(); await g.tap('B'); await page.waitForTimeout(700); assert.deepEqual(await st(), { mode: 'compare', run: 'idle' }); console.log('ok circle: home screen');
await page.evaluate(() => __hero.setMode('play')); await page.waitForTimeout(400); await die(); await g.tap('A'); await page.waitForTimeout(700); assert.equal((await st()).run, 'playing'); console.log('ok cross on Play again: new run');
await page.evaluate(() => __hero.setMode('compare')); await page.waitForTimeout(300); await page.evaluate(() => __hero.setMode('play')); await page.waitForTimeout(300); await die(); await page.click('#bMenu'); await page.waitForTimeout(600); assert.equal((await st()).mode, 'compare'); console.log('ok mouse click on Main menu');
assert.deepEqual(g.errors, []); await g.close(); console.log('over-menu: all passed');
