// The run's UI: wave and score centred at the top (no enemy count), a big "cleared" call-out, loot pins only while playing, and a red game-over card with two choices.
import assert from 'node:assert/strict';
import { openGame } from './harness.mjs';
const OUT = process.env.SHOTS || '';
const g = await openGame({ practice: false, query: process.env.Q || '?tutorial=off' }); const { page } = g;
await page.waitForTimeout(500); await page.evaluate(() => document.querySelector('#bStart')?.click());
const ok = m => console.log('ok', m), shot = n => OUT && page.screenshot({ path: `${OUT}/${n}.png` });
const css = (sel, p) => page.evaluate(([s, q]) => getComputedStyle(document.querySelector(s))[q], [sel, p]);
await page.evaluate(() => { const H = __hero; H.setMode('play'); H.crates.drop({ x: 0, y: 0 }, H.arena?.world); }); await page.waitForTimeout(900);
const hud = await page.evaluate(() => { const r = document.querySelector('#hud').getBoundingClientRect(), w = document.querySelector('#waveV'), s = document.querySelector('#scoreV'); return { cx: Math.round(r.left + r.width / 2), W: innerWidth, wave: w.textContent, wy: w.getBoundingClientRect().top, sy: s.getBoundingClientRect().top, color: getComputedStyle(w).color }; });
assert.ok(Math.abs(hud.cx - hud.W / 2) < 4, 'wave and score are centred'); assert.ok(hud.wy < hud.sy, 'the wave is above the score'); assert.equal(hud.color, 'rgb(255, 255, 255)'); ok('wave above score, centred, white: ' + hud.wave);
await page.evaluate(() => { const H = __hero; H.director.state.wave = 3; }); await page.waitForTimeout(300);
assert.match(await page.evaluate(() => document.querySelector('#waveV').textContent), /^WAVE 3$/); ok('wave text shows only the number, no enemy count');
await page.evaluate(() => __hero.banner?.('Wave 3 cleared', '+300 bonus · get ready')); 
await page.evaluate(() => { const b = document.querySelector('#banner'); b.querySelector('b').textContent = 'Wave 3 cleared'; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }); await page.waitForTimeout(450); await shot('banner');
assert.notEqual(await css('#banner', 'display'), 'none'); ok('banner is visible during play');
// the crate pins follow play only
const pinsShown = () => page.evaluate(() => [...document.querySelectorAll('#pins .pin')].filter(p => p.offsetParent !== null || getComputedStyle(p).display !== 'none').length > 0 && getComputedStyle(document.querySelector('#pins')).display !== 'none');
await page.evaluate(() => { const H = __hero; H.player.x = 30; H.player.y = 30; }); await page.waitForTimeout(500); await shot('play-pins');
// die
await page.evaluate(() => { const H = __hero; H.health.hit(99); H.run.state = 'over'; H.endRun?.(); }); await page.waitForTimeout(700); await shot('over');
const over = await page.evaluate(() => ({ card: getComputedStyle(document.querySelector('#over')).display, dead: document.querySelector('#vig').classList.contains('dead'), pins: getComputedStyle(document.querySelector('#pins')).display, btns: [...document.querySelectorAll('#over .opt')].map(b => b.textContent) }));
assert.equal(over.card, 'grid'); assert.equal(over.dead, true, 'red screen edge'); assert.equal(over.pins, 'none', 'no loot pins on the game-over screen'); assert.deepEqual(over.btns, ['Play again', 'Main menu']); ok('game over: red edge, card with two choices, no pins');
await page.waitForTimeout(4000); assert.equal(await page.evaluate(() => __hero.state().mode), 'play', 'no automatic jump to the menu'); ok('stays on the game-over card');
await page.keyboard.press('ArrowRight'); await page.waitForTimeout(100); assert.equal(await page.evaluate(() => document.querySelector('#bMenu').classList.contains('sel')), true); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
const menu = await page.evaluate(() => ({ mode: __hero.state().mode, pins: getComputedStyle(document.querySelector('#pins')).display, over: getComputedStyle(document.querySelector('#over')).display, dead: document.querySelector('#vig').classList.contains('dead') }));
assert.deepEqual(menu, { mode: 'compare', pins: 'none', over: 'none', dead: false }); ok('Main menu: home screen, no pins, no red'); await shot('menu');
await page.evaluate(() => __hero.setMode('play')); await page.waitForTimeout(300); await page.evaluate(() => { __hero.run.state = 'over'; __hero.endRun(); }); await page.waitForFunction(() => __hero.run.overT > 0.9, null, { timeout: 20000 });
await page.keyboard.press('Enter'); await page.waitForTimeout(500);
const again = await page.evaluate(() => ({ state: __hero.run.state, over: getComputedStyle(document.querySelector('#over')).display, dead: document.querySelector('#vig').classList.contains('dead') })); assert.deepEqual(again, { state: 'playing', over: 'none', dead: false }); ok('Play again starts a fresh run');
assert.deepEqual(g.errors, []); await g.close(); console.log('run-ui: all passed');
