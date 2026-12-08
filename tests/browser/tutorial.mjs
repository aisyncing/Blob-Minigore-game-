// The first-run lesson in the real page, real time: slow motion + wave 1 held back, drift ignored, a real stick push moves the hero AND ends
// step 1; then an enemy walks in and the aim prompt waits until it is inside the shooting radius; the right stick must line the gun up on it (aiming
// away does nothing) before the shoot prompt; slow motion stays until the enemy is hit; wave 1 follows. Also: leaving mid-lesson restores normal speed;
// a finished lesson never repeats; and the short grenade lesson (L1 / R1) only shows with a launcher in hand AND an enemy about, once.
import assert from 'node:assert/strict';
import { openGame } from './harness.mjs';

const S = page => page.evaluate(() => { const H = __hero; return { stage: H.tutorial.state.stage, scale: H.tutorial.timeScale, wave: H.director.state.wave, dirT: H.director.state.t, shots: H.stats.shots, px: H.player.x, py: H.player.y, mode: H.state().mode, run: H.run.state }; });
const card = page => page.evaluate(() => { const el = document.querySelector('#tutorial'), r = el.querySelector('.card').getBoundingClientRect(), a = document.querySelector('#ammo').getBoundingClientRect();
  return { shown: getComputedStyle(el).visibility === 'visible' && +getComputedStyle(el).opacity > 0.9, step: el.dataset.step, dev: el.dataset.dev, cap: el.querySelector('.cap').textContent, inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, clearOfAmmo: r.bottom <= a.top || r.top >= a.bottom || r.right <= a.left || r.left >= a.right,
    animsRunning: document.getAnimations().filter(x => x.playState === 'running' && x.playbackRate === 1 && el.contains(x.effect.target)).length }; });
const faded = (page, on) => page.waitForFunction(on => { const o = +getComputedStyle(document.querySelector('#tutorial')).opacity; return on ? o > 0.9 : o < 0.05; }, on, { timeout: 5000 });   // CSS fades take longer in a slow headless browser
const stage = (page, st, ms = 12000) => page.waitForFunction(s => __hero.tutorial.state.stage === s, st, { timeout: ms });
async function start(opts) {
  const g = await openGame({ practice: false, ...opts }); const { page } = g;
  await page.click('#bStart'); await page.waitForTimeout(50);                    // leave the controller setup screen
  await page.click('#bPlayNow'); await page.waitForTimeout(300);
  return g;
}

const enemy = page => page.evaluate(() => { const H = __hero, c = H.critters.find(c => c.state === 'chase'); if (!c) return null; const dx = c.x - H.player.x, dy = c.y - H.player.y, d = Math.hypot(dx, dy); return { d, ux: dx / d, uy: dy / d, x: c.x, y: c.y }; });
const aimAt = async (page, pad, e, away = false) => { const k = away ? -1 : 1; await pad({ axes: [0, 0, k * e.ux, k * e.uy] }); };
const prompt = page => page.evaluate(() => __hero.tutorial.prompt);
{ // controller
  const g = await start(); const { page, pad } = g; await pad({ axes: [0, 0, 0, 0] }); await page.waitForTimeout(200);   // the browser shows a pad once something is touched on it
  let s = await S(page);
  assert.equal(s.mode, 'play'); assert.equal(s.stage, 'move', 'the lesson starts with the stick'); assert.ok(s.scale <= 0.5, 'slow motion: ' + s.scale);
  await page.waitForTimeout(3000); s = await S(page);
  await faded(page, true); let c = await card(page); assert.ok(c.shown && c.step === 'move' && c.dev === 'pad' && c.cap === 'Move' && c.inView && c.clearOfAmmo, 'step 1 prompt: ' + JSON.stringify(c)); assert.ok(c.animsRunning >= 2, 'the prompt animates at normal speed even in slow motion: ' + c.animsRunning);
  assert.equal(s.wave, 0); assert.equal(s.dirT, 1.5, 'the wave director has not ticked at all while the lesson waits'); assert.equal(s.stage, 'move');
  const x0 = s.px, y0 = s.py;
  await pad({ axes: [0.1, 0.06, 0, 0] }); await page.waitForTimeout(700); s = await S(page);   // stick drift: under the deadzone
  assert.equal(s.stage, 'move', 'drift does not complete the lesson'); assert.equal(s.px, x0); assert.equal(s.py, y0);
  await pad({ buttons: { RT: 1 } }); await page.waitForTimeout(200); await pad({ buttons: { RT: 0 } }); await page.waitForTimeout(200);   // R2 in step 1 is a normal shot
  s = await S(page); assert.equal(s.stage, 'move', 'a shot during step 1 does not skip ahead'); assert.ok(s.shots >= 1);
  const shots0 = s.shots;
  await pad({ axes: [0.9, 0, 0, 0] }); await stage(page, 'gap'); await page.waitForTimeout(250); s = await S(page);
  assert.ok(s.px > x0 + 0.05, `the hero moves while the lesson ends (${x0.toFixed(2)} -> ${s.px.toFixed(2)})`); assert.ok(s.scale > 0.9, 'speed is coming back: ' + s.scale);
  await faded(page, false); c = await card(page); assert.equal(c.shown, false, 'the prompt has faded out between the steps');
  await pad({ axes: [0, 0, 0, 0] });
  await stage(page, 'wait'); assert.equal(await prompt(page), null, 'no prompt while the enemy is on its way'); s = await S(page); assert.ok(s.scale > 0.9, 'the walk-in is at normal speed: ' + s.scale);
  await stage(page, 'aim'); await faded(page, true); c = await card(page); assert.ok(c.shown && c.step === 'aim' && c.cap === 'Aim' && c.inView && c.clearOfAmmo, 'aim prompt: ' + JSON.stringify(c));
  let e = await enemy(page); assert.ok(e && e.d <= 8.5 && e.d >= 5.3, 'the aim prompt came once the enemy was inside the shooting radius: ' + JSON.stringify(e));
  assert.equal((await S(page)).dirT, 1.5, 'wave 1 still waits for the lesson');
  await page.waitForTimeout(400); s = await S(page); assert.ok(s.scale <= 0.36, 'slow motion for aiming: ' + s.scale);
  e = await enemy(page); await aimAt(page, pad, e, true); await page.waitForTimeout(900); assert.equal((await S(page)).stage, 'aim', 'pointing the other way does not count');
  await pad({ buttons: { RT: 1 } }); await page.waitForTimeout(60); await pad({ buttons: { RT: 0 } }); await page.waitForTimeout(300);
  assert.equal((await S(page)).stage, 'aim', 'a shot in the wrong direction does not skip the aim step'); assert.ok((await S(page)).shots > shots0);
  e = await enemy(page); await aimAt(page, pad, e); await stage(page, 'shoot'); await faded(page, true); c = await card(page);
  assert.ok(c.shown && c.step === 'shoot' && c.cap === 'Shoot' && c.inView && c.clearOfAmmo, 'shoot prompt once aimed: ' + JSON.stringify(c));
  await page.waitForTimeout(400); s = await S(page); assert.ok(s.scale <= 0.36, 'still in slow motion for the shot: ' + s.scale);
  await aimAt(page, pad, e, true); await page.waitForTimeout(100);                              // turn away so the tap misses
  const shots1 = (await S(page)).shots;
  await pad({ buttons: { RT: 1 } }); await page.waitForTimeout(60); await pad({ buttons: { RT: 0 } });     // a quick tap
  await page.waitForTimeout(300); s = await S(page); assert.equal(s.stage, 'shoot', 'one tap that misses does not end it: there is an enemy to hit'); assert.ok(s.scale <= 0.36, 'slow motion stays until it is hit'); assert.ok(s.shots > shots1);
  await page.evaluate(() => { __hero.damageAs(__hero.critters.find(c => c.state === 'chase'), 'bullet'); });
  await stage(page, 'done'); await faded(page, false); s = await S(page); assert.equal((await card(page)).shown, false, 'the prompt is gone once the enemy is hit');
  await page.waitForFunction(() => __hero.tutorial.timeScale === 1, null, { timeout: 4000 });
  await page.waitForFunction(() => __hero.director.state.wave === 1, null, { timeout: 6000 });
  await page.evaluate(() => __hero.startRun()); s = await S(page); assert.equal(s.stage, 'done', 'a retry does not repeat the lesson'); assert.equal(s.scale, 1);
  assert.deepEqual(g.errors, []); await g.close();
}

{ // leaving mid-lesson, then coming back
  const g = await start(); const { page, pad } = g;
  assert.equal((await S(page)).stage, 'move');
  await pad({ buttons: { B: 1 } }); await page.waitForTimeout(100); await pad({ buttons: { B: 0 } }); await page.waitForTimeout(200);
  let s = await S(page); assert.equal(s.mode, 'compare', 'B goes back to the designs'); assert.equal(s.scale, 1, 'normal speed again'); assert.equal(s.stage, 'off');
  await page.click('#bPlayNow'); await page.waitForTimeout(300); s = await S(page); assert.equal(s.mode, 'play'); assert.equal(s.stage, 'move', 'the lesson starts over'); assert.ok(s.scale <= 0.5);
  await page.evaluate(() => { __hero.run.mode = 'practice'; __hero.startRun(); }); s = await S(page); assert.equal(s.stage, 'off', 'no lesson on the practice range'); assert.equal(s.scale, 1);
  assert.deepEqual(g.errors, []); await g.close();
}

{ // keyboard and mouse: WASD, then the mouse onto the enemy, then a click
  const g = await start(); const { page } = g;
  assert.equal((await S(page)).stage, 'move'); await faded(page, true); let c = await card(page); assert.ok(c.shown && c.dev === 'kb', 'keyboard players see keys: ' + JSON.stringify(c));
  await page.keyboard.down('KeyD'); await stage(page, 'gap'); await page.keyboard.up('KeyD');
  await stage(page, 'aim'); await faded(page, true); c = await card(page); assert.ok(c.shown && c.dev === 'kb' && c.step === 'aim' && c.cap === 'Aim', 'mouse players are asked to aim first: ' + JSON.stringify(c));
  const scr = (page, away) => page.evaluate(away => { const H = __hero, c = H.critters.find(c => c.state === 'chase'), k = away ? -1 : 1, p = H.player, V = H.stage.camera.position.constructor;
    const v = new V(p.x + k * (c.x - p.x), 0, p.y + k * (c.y - p.y)).project(H.stage.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, d: Math.hypot(c.x - p.x, c.y - p.y) }; }, away);
  let m = await scr(page, true); await page.mouse.move(m.x, m.y); await page.waitForTimeout(900); assert.equal((await S(page)).stage, 'aim', 'the cursor on the far side does not count');
  const shots0 = (await S(page)).shots;
  m = await scr(page, false); await page.mouse.move(m.x, m.y); await stage(page, 'shoot'); await faded(page, true); c = await card(page); assert.ok(c.shown && c.step === 'shoot' && c.dev === 'kb', 'cursor on the enemy: now shoot: ' + JSON.stringify(c));
  m = await scr(page, true); await page.mouse.move(m.x, m.y); await page.waitForTimeout(150);
  await page.mouse.down(); await page.waitForTimeout(60); await page.mouse.up();
  assert.equal((await S(page)).stage, 'shoot', 'a click that misses does not end the lesson: there is an enemy to hit');
  const en = await page.evaluate(() => { const c = __hero.critters.find(c => c.state === 'chase'); return { d: Math.hypot(c.x - __hero.player.x, c.y - __hero.player.y), tier: c.tier }; }); assert.ok(en.d > 4.5 && en.tier === 'small', 'a small enemy stands off at a distance: ' + JSON.stringify(en));
  await page.evaluate(() => { __hero.damageAs(__hero.critters.find(c => c.state === 'chase'), 'bullet'); });
  await stage(page, 'done'); const s = await S(page); assert.ok(s.shots >= shots0 + 1, 'the click fired a shot');
  assert.deepEqual(g.errors, []); await g.close();
}

{ // a phone-sized screen: the prompts stay on screen and clear of the ammo display
  const g = await start({ viewport: { width: 390, height: 844 } }); const { page, pad } = g; await pad({ axes: [0, 0, 0, 0] }); await page.waitForTimeout(200);
  await faded(page, true); let c = await card(page); assert.ok(c.shown && c.inView && c.clearOfAmmo, 'phone step 1: ' + JSON.stringify(c));
  await pad({ axes: [0.9, 0, 0, 0] }); await stage(page, 'aim'); await pad({ axes: [0, 0, 0, 0] }); await faded(page, true); c = await card(page); assert.ok(c.shown && c.step === 'aim' && c.inView && c.clearOfAmmo, 'phone aim step: ' + JSON.stringify(c));
  const e = await enemy(page); await aimAt(page, pad, e); await stage(page, 'shoot'); await faded(page, true); c = await card(page); assert.ok(c.shown && c.step === 'shoot' && c.inView && c.clearOfAmmo, 'phone shoot step: ' + JSON.stringify(c));
  assert.deepEqual(g.errors, []); await g.close();
}

{ // the grenade lesson (controller): only with a launcher in hand AND an enemy about, once, short
  const g = await start(); const { page, pad } = g; await pad({ axes: [0, 0, 0, 0] }); await page.waitForTimeout(200);
  await page.evaluate(() => { const H = __hero; H.tutorial.state.stage = 'done'; H.loadout.give('launcher'); H.critters.length = 0; });     // the first lesson is over; an airdrop just gave a launcher
  await page.waitForTimeout(500); assert.equal(await prompt(page), null, 'a launcher but no enemy: no card');
  await page.evaluate(() => { const H = __hero, p = H.player; H.spawner.begin(1, 8, p); const [c] = H.spawner.spawn('mid', p); H.addCritter(c); c.x = p.x + 9; c.y = p.y; c.state = 'chase'; c.alive = true; c.speed = 0; c.warnT = 0; c.hp = c.maxHp = 5000; });
  await page.waitForFunction(() => __hero.tutorial.prompt === 'lob', null, { timeout: 5000 }); await faded(page, true);
  let c = await card(page); assert.ok(c.shown && c.step === 'lob' && c.dev === 'pad' && c.cap === 'Grenades' && c.inView && c.clearOfAmmo, 'grenade prompt: ' + JSON.stringify(c));
  assert.match(await page.evaluate(() => document.querySelector('#tutorial .sub').textContent), /R1.*L1/, 'it names the two bumpers');
  assert.ok((await page.evaluate(() => document.querySelector('#tutorial').classList.contains('show'))), 'visible');
  await page.waitForTimeout(500); let s = await S(page); assert.ok(s.scale <= 0.55 && s.scale >= 0.45, 'mild slow motion while it shows: ' + s.scale); assert.equal(s.stage, 'done');
  assert.ok(await page.evaluate(() => __hero.director.state.wave >= 0), 'waves are not held back');
  const lob0 = await page.evaluate(() => __hero.getLob()); await pad({ buttons: { RB: 1 } });                   // R1: farther
  await page.waitForFunction(() => __hero.tutorial.prompt !== 'lob', null, { timeout: 12000 }); await pad({ buttons: { RB: 0 } });
  const lob1 = await page.evaluate(() => __hero.getLob()); assert.ok(lob1 > lob0 + 1, `R1 sent the landing ring farther (${lob0.toFixed(1)} -> ${lob1.toFixed(1)})`);
  await faded(page, false); await page.waitForFunction(() => __hero.tutorial.timeScale === 1, null, { timeout: 4000 });
  await page.evaluate(() => { __hero.loadout.reset(); __hero.loadout.give('launcher'); }); await page.waitForTimeout(700); assert.equal(await prompt(page), null, 'shown once only');
  assert.deepEqual(g.errors, []); await g.close();
}

{ // the grenade lesson (keyboard): Q / E, and it never shows during the first lesson or without a launcher
  const g = await start(); const { page } = g;
  await page.evaluate(() => { const H = __hero, p = H.player; H.loadout.give('launcher'); H.spawner.begin(1, 8, p); const [c] = H.spawner.spawn('mid', p); H.addCritter(c); c.x = p.x + 9; c.y = p.y; c.state = 'chase'; c.alive = true; c.speed = 0; c.warnT = 0; c.hp = c.maxHp = 5000; });
  await page.waitForTimeout(600); assert.equal(await prompt(page), 'move', 'the first lesson is still going: no grenade card yet');
  await page.evaluate(() => { __hero.tutorial.state.stage = 'done'; __hero.loadout.reset(); }); await page.waitForTimeout(500); assert.equal(await prompt(page), null, 'no launcher: no card');
  await page.evaluate(() => __hero.loadout.give('launcher')); await page.waitForFunction(() => __hero.tutorial.prompt === 'lob', null, { timeout: 5000 }); await faded(page, true);
  const c = await card(page); assert.ok(c.shown && c.dev === 'kb' && c.step === 'lob', 'keyboard players see Q and E: ' + JSON.stringify(c));
  assert.match(await page.evaluate(() => document.querySelector('#tutorial .sub').textContent), /Q.*E|E.*Q/);
  await page.keyboard.down('KeyQ'); await page.waitForFunction(() => __hero.tutorial.prompt !== 'lob', null, { timeout: 12000 }); await page.keyboard.up('KeyQ');
  assert.deepEqual(g.errors, []); await g.close();
}
console.log('tutorial: all passed (controller flow with enemy walk-in, aim and shoot steps, leave and return, keyboard flow, phone layout, grenade lesson on pad and keyboard)');
