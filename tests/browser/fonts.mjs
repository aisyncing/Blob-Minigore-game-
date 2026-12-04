// Every piece of visible text in the game uses one of the two chosen typefaces (SF Fedora, Josefin Sans), on every screen.
import assert from 'node:assert/strict';
import { openGame } from './harness.mjs';
const ALLOWED = new Set(['SF Fedora', 'Josefin Sans']);
const g = await openGame({ practice: false, query: '' }); const { page } = g; const bad = [], seen = new Set();
const audit = label => page.evaluate(label => {
  const out = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) {
    const t = n.textContent.trim(); const e = n.parentElement; if (!t || e.closest('script,style,textarea')) continue;
    let p = e, vis = true; while (p) { const c = getComputedStyle(p); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0) { vis = false; break; } p = p.parentElement; } if (!vis || !e.getBoundingClientRect().width) continue;
    out.push({ label, el: e.id ? '#' + e.id : e.tagName + '.' + String(e.className?.baseVal ?? e.className), font: getComputedStyle(e).fontFamily.split(',')[0].replace(/["']/g, '').trim(), t: t.slice(0, 30) });
  } return out; }, label);
const run = async label => { for (const r of await audit(label)) { seen.add(r.font); if (!ALLOWED.has(r.font)) bad.push(`${r.label} ${r.el} "${r.t}" -> ${r.font}`); } };
await page.waitForTimeout(800); await run('setup');
await page.evaluate(() => { document.querySelector('#bStart')?.click(); document.querySelector('#details')?.click(); document.querySelectorAll('#focus details').forEach(d => { d.open = true; }); }); await page.waitForTimeout(400); await run('setup-open');
await page.evaluate(() => { document.querySelectorAll('#focus details').forEach(d => { d.open = false; }); __hero.setMode('compare'); }); await page.waitForTimeout(500); await run('menu');
await page.evaluate(() => { document.querySelector('#focus').classList.add('off'); document.querySelector('#panel').classList.remove('collapsed'); document.querySelectorAll('#panel details').forEach(d => { d.open = true; }); }); await page.waitForTimeout(300); await run('tuning panel');
await page.evaluate(() => { document.querySelector('#panel').classList.add('collapsed'); __hero.setMode('play'); }); await page.waitForTimeout(2500); await run('lesson: move');
await page.evaluate(() => { __hero.tutorial.state.stage = 'aim'; __hero.tutorial.expectKill(); }); await page.waitForTimeout(1500); await run('lesson: aim');
await page.evaluate(() => { __hero.tutorial.state.stage = 'shoot'; }); await page.waitForTimeout(1500); await run('lesson: shoot');
await page.evaluate(() => { const H = __hero, p = H.player; H.tutorial.state.stage = 'done'; H.loadout.give('launcher'); H.spawner.begin(1, 8, p); const [c] = H.spawner.spawn('mid', p); H.addCritter(c); c.x = p.x + 9; c.y = p.y; c.state = 'chase'; c.alive = true; c.speed = 0; c.warnT = 0; c.hp = c.maxHp = 5000; }); await page.waitForFunction(() => __hero.tutorial.prompt === 'lob', null, { timeout: 5000 }); await page.waitForTimeout(800); await run('lesson: grenades');
await page.evaluate(() => { __hero.tutorial.cancel?.(); __hero.loadout.give(['shotgun']); __hero.director.state.wave = 4; const b = document.querySelector('#banner'); b.querySelector('b').textContent = 'Wave 3 cleared'; b.querySelector('small').textContent = '+300 bonus'; b.classList.add('show'); }); await page.waitForTimeout(500); await run('play: banner and weapon bar');
await page.evaluate(() => { __hero.endRun(); }); await page.waitForTimeout(900); await run('game over');
await page.evaluate(() => __hero.setMode('compare')); await page.waitForTimeout(600); await run('last expedition');
assert.deepEqual(bad, [], 'text outside the chosen typefaces:\n' + bad.join('\n'));
assert.ok(await page.evaluate(() => ['SF Fedora', 'Josefin Sans'].every(f => document.fonts.check(`16px "${f}"`))), 'all five fonts are loaded');
for (const f of ALLOWED) assert.ok(seen.has(f), f + ' is actually used somewhere');
assert.deepEqual(g.errors, []); await g.close(); console.log('fonts: all text on every screen uses the two chosen typefaces');
