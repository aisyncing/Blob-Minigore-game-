import { openGame } from './harness.mjs';
const g = await openGame({ practice: false, query: '' }); const { page } = g;
const audit = label => page.evaluate(label => {
  const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) { const t = n.textContent.trim(); if (!t) continue; const e = n.parentElement; if (e.closest('script,style,option,textarea')) continue; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') continue; let p = e, vis = true; while (p) { if (getComputedStyle(p).display === 'none') { vis = false; break; } p = p.parentElement; } if (!vis) continue; const r = e.getBoundingClientRect(); if (!r.width) continue;
    out.push(`${label} | ${(e.id ? '#' + e.id : e.className ? '.' + String(e.className.baseVal ?? e.className).split(' ')[0] : e.tagName)} | ${cs.fontFamily.split(',')[0]} ${cs.fontSize} ${cs.fontWeight} | ${t.slice(0, 40)}`); }
  return out; }, label);
const all = []; const add = async l => all.push(...await audit(l));
await page.waitForTimeout(800); await add('setup');
await page.evaluate(() => document.querySelector('#bStart')?.click()); await page.waitForTimeout(500); await add('menu');
await page.evaluate(() => __hero.setMode('play')); await page.waitForTimeout(2500); await add('tut-move');
await page.evaluate(() => { __hero.tutorial.cancel?.(); __hero.loadout.give?.(['shotgun']); }); await page.waitForTimeout(600); await add('play+shotgun');
await page.evaluate(() => { document.querySelector('#panel').classList.remove('collapsed'); document.body.classList.remove('in-run'); }); await page.waitForTimeout(300); await add('panel');
console.log([...new Set(all)].join('\n')); await g.close();
