// Rumble in the real game, and NO adaptive trigger effect while playing (the trigger pulls freely), in the real game, with a simulated DualSense (fake WebHID device + fake rumble motors).
// Proves what the game TELLS the controller. Whether a real controller feels it is not provable here.
import assert from 'node:assert/strict';
import { openGame } from './harness.mjs';
const g = await openGame({ hid: true }); const { page } = g;
const hex = a => a.map(v => v.toString(16).padStart(2, '0')).join(' ');
const rBlock = r => hex(r.data.slice(10, 14));                                   // right trigger block (bytes after the report id)
const reports = () => page.evaluate(() => window.__hidLog);
const lastR = async () => (await reports()).at(-1);
// With the DualSense connected over WebHID the game drives the motors in the same reports as the triggers (flags 0x03, bytes 2 = light, 3 = heavy);
// the browser's own rumble is only the fallback. This reads both so each assertion works either way.
await page.evaluate(() => { window.__motors = () => [...(window.__rumble || []).map(r => ({ s: r.s, w: r.w })), ...(window.__hidLog || []).filter(r => (r.data[0] & 3) === 3 && (r.data[2] || r.data[3])).map(r => ({ s: r.data[3] / 255, w: r.data[2] / 255 }))]; });
const rumbles = () => page.evaluate(() => window.__motors());
const waitReport = (pred, ms = 10000) => page.waitForFunction(p => { const f = new Function('r', 'return ' + p); return window.__hidLog.some(r => f(r)); }, pred, { timeout: ms });   // any report in the log
const clearLog = () => page.evaluate(() => { window.__hidLog.length = 0; });
// pull the trigger and let go in the very next frame after the shot, so one pull is exactly one shot even at this slow headless frame rate
const pullOnce = () => page.evaluate(() => new Promise(res => { const n = __hero.stats.shots; window.__padSet({ buttons: { RT: 1 } }); const w = () => { if (__hero.stats.shots > n) { window.__padSet({ buttons: { RT: 0 } }); res(); } else requestAnimationFrame(w); }; requestAnimationFrame(w); }));
const find = async pred => (await reports()).find(pred);

await g.tap('A'); await g.tap('A');                                              // wake the title, enter play with Gumdrop
assert.equal(await page.evaluate(() => __hero.state().mode), 'play');
await page.evaluate(() => __hero.haptics.stop());                               // cancel the "design confirmed" buzz so it doesn't leak into the trigger-feel checks below
// connect (the page's button; the fake picker returns the simulated DualSense)
await page.evaluate(() => { document.querySelector('#feel').open = true; document.querySelector('#bDs').click(); });
await waitReport("r.id === 2 && r.data[0] === 0x0c");
assert.match(await page.evaluate(() => document.querySelector('#dsStatus').textContent), /accepted \(layout usb\)/);
await page.waitForTimeout(500);
assert.equal(rBlock(await lastR()), '05 00 00 00', 'in play the right trigger has no effect (it pulls freely)');
const rep0 = await lastR(); assert.equal(rep0.data.length, 62, 'USB report: 62 bytes after the id'); assert.equal(rep0.data[0] & 0x03, 0, 'motors are not touched by the trigger report');

// firing: the motors thump, the trigger itself gets no wall, no buzz and no lock (not after a shot, not while reloading)
await page.evaluate(() => { const H = __hero; H.tuning.set('fx.vibShoot', 10); H.targets.forEach(t => { t.alive = false; t.respawnT = 1e9; }); H.gun.reset(); window.__rumble = []; window.__hidLog.length = 0; for (const k of ['fx.vibAll', 'fx.vibReload', 'fx.vibWalk']) __hero.tuning.set(k, 10); });
await g.pad({ axes: [0, 0, 0, -1] }); await pullOnce();
await page.waitForFunction(() => window.__motors().length >= 1);
const first = (await rumbles())[0]; assert.ok(first.s >= 0.5, 'a shot thumps the motors: ' + JSON.stringify(first));
await page.waitForTimeout(800);
const trig = (await reports()).filter(r => r.data[10] !== undefined && r.data[10] !== 0x05 && r.data[10] !== 0x00); assert.equal(trig.length, 0, 'no adaptive trigger effect was sent while shooting: ' + JSON.stringify(trig.slice(0, 2).map(r => hex(r.data.slice(10, 14)))));

// rumble strength setting
await page.evaluate(() => { __hero.tuning.set('fx.vibAll', 5); window.__rumble = []; window.__hidLog.length = 0; });
await pullOnce(); await page.waitForTimeout(300);
await page.waitForFunction(() => window.__motors().length >= 1); assert.ok((await rumbles())[0].s <= 0.51, 'rumble strength 50% halves the thump'); await page.evaluate(() => __hero.tuning.set('fx.vibAll', 10));

// the test buttons still send an effect and hold it for a few seconds
await clearLog(); await page.evaluate(() => document.querySelector('[data-tt="locked"]').click()); await waitReport("r.data[10] === 0x21"); await page.waitForTimeout(1500);
assert.equal((await lastR()).data[10], 0x21, 'a test is not overwritten by the game (the last report is still the locked test)');
await clearLog(); await page.evaluate(() => document.querySelector('[data-tt="off"]').click()); await waitReport("r.data[10] === 0x05");

// closing the page puts the triggers back to normal
await page.waitForTimeout(7000); await clearLog(); await page.evaluate(() => dispatchEvent(new Event('pagehide'))); await waitReport("r.data[10] === 0x05 && r.data[21] === 0x05");
assert.deepEqual(g.errors, []); await g.close(); console.log('haptics-feel: all passed');
