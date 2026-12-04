// The in-game HTML overlay: the health bar, the score and combo, the SMG ammo bar, the pointers at the screen edge for critters you cannot see and for
// airdrops (shells and reload bar, wave counter, wave banner and game-over card still exist but are hidden by the stylesheet). Reads game state; writes the DOM only when something changed.
import * as THREE from 'three';
import { $ } from './page.js';
import { PALETTE } from './critter.js';
import { isHorde } from '../game/waves.js';
import gumdropPic from '../assets/portraits/gumdrop.png';
import sproutPic from '../assets/portraits/sprout.png';
import marshmallowPic from '../assets/portraits/marshmallow.png';

const HEROES = { gumdrop: { name: 'Gumdrop', pic: gumdropPic }, sprout: { name: 'Sprout', pic: sproutPic }, marshmallow: { name: 'Marshmallow', pic: marshmallowPic } };

const HEART = '<svg viewBox="0 0 24 22" width="26" height="24"><path d="M12 21C5 15 1 11.5 1 7a5.5 5.5 0 0 1 11-1.2A5.5 5.5 0 0 1 23 7c0 4.500-4 8-11 14z"/></svg>';
const ARROWS = 14, PINS = 3;
const CRATE_ICON = '<svg viewBox="0 0 24 24"><path d="M3 7l9-4 9 4v10l-9 4-9-4zM5 8.3v7.4l6 2.7v-7.4zm14 0l-6 2.7v7.4l6-2.7z"/></svg>';

/** The result of a run as a small poster: wave, kills and points in big display type, then the best score in pen script. */
export function resultHtml({ wave, kills, points, best, isBest }) {
  const cell = (label, v, cls = '') => `<div class="rs-cell ${cls}"><small>${label}</small><span class="v">${v}</span></div>`;
  return `<div class="rs">${cell('Wave', wave)}${cell('Kills', kills.toLocaleString())}${cell('Points', points.toLocaleString(), 'big')}</div><div class="rs-best">${isBest ? 'A new best score!' : 'Best score ' + best.toLocaleString()}</div>`;
}

export function createHud(camera) {
  const el = { ammo: $('#ammo'), shells: $('#shells'), reload: $('#reloadBar i'), hud: $('#hud'), arrows: $('#arrows'), hearts: $('#hearts'), score: $('#scoreV'), combo: $('#comboV'), wave: $('#waveV'),
    banner: $('#banner'), over: $('#over'), overStats: $('#overStats'),
    opts: [$('#bRetry'), $('#bMenu')], vig: $('#vig'), hpbar: $('#hpbar'), hpName: $('#hpbar .name'), hpPic: $('#hpbar .pic img'), hpFill: $('#hpbar .fill'), hpTrail: $('#hpbar .trail'), smg: $('#smgBar'), smgFill: $('#smgBar i'), pins: $('#pins'), scoreBox: $('#scoreBox') };
  const pinEls = Array.from({ length: PINS }, () => { const p = document.createElement('div'); p.className = 'pin'; p.innerHTML = CRATE_ICON + '<small></small>'; el.pins.appendChild(p); return { p, label: p.querySelector('small') }; });
  let shown = 0, hpPrev = null;                          // the score on screen (it rolls up to the real one), the last health seen
  const arrowEls = Array.from({ length: ARROWS }, () => { const a = document.createElement('i'); el.arrows.appendChild(a); return { a, shown: false, color: '' }; });
  const last = {};                                        // what is on screen now, so unchanged values are not written again
  const put = (k, v, write) => { if (last[k] !== v) { last[k] = v; write(v); } };
  const _pv = new THREE.Vector3();

  function arrows(critters, player) {
    // arrows at the screen edge point to critters you cannot see yet, nearest first
    const W = innerWidth, H = innerHeight, off = [];
    for (const c of critters) { if (c.state === 'dead') continue; _pv.set(c.x, 0.6, c.y).project(camera); const sx = (_pv.x * 0.5 + 0.5) * W, sy = (-_pv.y * 0.5 + 0.5) * H; if (_pv.z > 1 || sx < -10 || sx > W + 10 || sy < -10 || sy > H + 10) off.push({ c, d: Math.hypot(c.x - player.x, c.y - player.y), sx: _pv.z > 1 ? W - sx : sx, sy: _pv.z > 1 ? H - sy : sy }); }
    off.sort((a, b) => a.d - b.d);
    arrowEls.forEach((s, i) => {
      const o = off[i]; if (!o) { if (s.shown) { s.shown = false; s.a.style.display = 'none'; } return; }
      const cx = W / 2, cy = H / 2, dx = o.sx - cx, dy = o.sy - cy, k = Math.min((W / 2 - 26) / Math.abs(dx || 1e-6), (H / 2 - 26) / Math.abs(dy || 1e-6));
      if (!s.shown) { s.shown = true; s.a.style.display = 'block'; }
      s.a.style.transform = `translate(${cx + dx * k}px,${cy + dy * k}px) rotate(${Math.atan2(dy, dx)}rad)`; s.a.style.opacity = o.c.state === 'chase' ? String(Math.max(0.35, 1 - o.d / 40)) : '0.35';
      const col = PALETTE[o.c.tier].body; if (s.color !== col) { s.color = col; s.a.style.background = col; }
    });
  }

  /** Pin each crate that is off screen to the edge of the screen, in its direction. */
  function crates(list, player) {
    const W = innerWidth, H = innerHeight;
    pinEls.forEach((pe, i) => {
      const c = list[i]; if (!c) { if (pe.shown) { pe.shown = false; pe.p.style.display = 'none'; } return; }
      _pv.set(c.x, 0.5, c.y).project(camera); const sx = (_pv.x * 0.5 + 0.5) * W, sy = (-_pv.y * 0.5 + 0.5) * H, behind = _pv.z > 1, margin = 34;
      const inView = !behind && sx > margin && sx < W - margin && sy > margin + 40 && sy < H - margin;
      if (inView) { if (pe.shown) { pe.shown = false; pe.p.style.display = 'none'; } return; }
      const cx = W / 2, cy = H / 2; let dx = sx - cx, dy = sy - cy; if (behind) { dx = -dx; dy = -dy; }
      const k = Math.min((W / 2 - margin - 6) / Math.abs(dx || 1e-6), (H / 2 - margin - 6) / Math.abs(dy || 1e-6));
      if (!pe.shown) { pe.shown = true; pe.p.style.display = 'block'; }
      pe.p.style.transform = `translate(${cx + dx * k}px,${cy + dy * k}px)`; pe.p.style.setProperty('--a', Math.atan2(dy, dx) + 'rad');
      pe.p.classList.toggle('fall', c.state === 'falling'); const m = Math.round(Math.hypot(c.x - player.x, c.y - player.y)) + 'm'; if (pe.label.textContent !== m) pe.label.textContent = m;
    });
  }
  return {
    setVisible(v) { el.ammo.style.display = v ? 'flex' : 'none'; },
    /** Forget what is on screen (a new run): every value is written again on the next update. */
    reset() { el.banner.classList.remove('show'); for (const k of Object.keys(last)) if (k !== 'shellCap') delete last[k]; shown = 0; hpPrev = null; },
    ammo(gun, capacity) {
      put('shellCap', capacity, cap => { el.shells.innerHTML = '<i></i>'.repeat(cap); delete last.ammoN; });
      put('ammoN', gun.state.ammo, n => { [...el.shells.children].forEach((s, i) => s.classList.toggle('on', i < n)); });
      put('reloadW', gun.reloading ? gun.progress * 100 + '%' : '0%', w => { el.reload.style.width = w; });
      put('reloading', gun.reloading, r => { el.ammo.classList.toggle('reloading', r); });
    },
    /** inRun: survival (the practice range has no hearts or score). playing: not on the game-over screen. */
    update({ inRun, playing, health, score, director, critters, player, crateList = [], special = null, beast = null, hero = 'gumdrop', dt = 0.016 }) {
      put('hudShown', inRun, v => { el.hud.style.display = v ? 'flex' : 'none'; });
      put('arrowsShown', inRun && playing, v => { el.arrows.style.display = v ? 'block' : 'none'; el.pins.style.display = v ? 'block' : 'none'; });      // edge pointers (critters and loot crates) only exist while a run is being played
      if (!inRun) return;
      const hp = health.state.hp, f = Math.max(0, hp / health.state.max);
      put('hp', hp, () => {                                                   // the bar: fills to the new value, the pale trail catches up later, it shakes on a hit
        el.hpFill.style.transform = `scaleX(${f})`; el.hpTrail.style.transform = `scaleX(${hpPrev === null || hp > hpPrev ? f : Math.max(f, 0)})`;
        el.hpbar.style.setProperty('--c', f > 0.6 ? '#5fe28a' : f > 0.35 ? '#ffd23f' : '#ff5d5d'); el.hpbar.classList.toggle('low', hp > 0 && hp <= 1);
        if (hpPrev !== null && hp < hpPrev) { el.hpbar.classList.remove('hit'); void el.hpbar.offsetWidth; el.hpbar.classList.add('hit'); }
        hpPrev = hp; if (hp >= health.state.max) el.hpTrail.style.transform = 'scaleX(1)';
      });
      put('hero', hero, k => { const h = HEROES[k] || HEROES.gumdrop; el.hpbar.dataset.hero = k; el.hpName.textContent = h.name; el.hpPic.src = h.pic; });
      put('dead', !playing, on => { el.hpbar.classList.toggle('dead', on); });
      put('beast', !!beast?.active && playing, on => { el.hpbar.classList.toggle('beast', on); });      // the icon burns for as long as the beast lasts, and only while a run is being played
      put('smgShown', !!special?.id, on => { el.smg.style.display = on ? 'block' : 'none'; });
      if (special?.id) { put('smgName', special.id + (special.id.includes('launcher') ? ' ' + special.lob + ' ' + special.hint : ''), n => { el.smg.querySelector('span').textContent = n.replace('shotgun', 'SHOTGUN').replace('launcher', 'LAUNCHER').replace('+', ' + ').replace(/ (\d+) (.*)$/, (m, d, hint) => ' · distance ' + d + ' (' + hint + ')'); }); put('smgAmmo', Math.round(special.frac * 100), v => { el.smgFill.style.width = v + '%'; }); }
      const target = score.state.points; shown += (target - shown) * Math.min(1, dt * 12); if (Math.abs(target - shown) < 1) shown = target;      // the number rolls up to the real score
      put('points', Math.round(shown), p => { el.score.textContent = p.toLocaleString(); if (p > 0) { el.scoreBox.classList.add('pop'); setTimeout(() => el.scoreBox.classList.remove('pop'), 120); } });
      put('combo', score.state.chain >= 2 ? `x${score.mult} · ${score.state.chain} chain` : '', c => { el.combo.textContent = c; });
      const w = director.state.wave;      // the wave number only: how many critters are left is never shown
      put('wave', w ? `WAVE ${w}${isHorde(w) ? ' · HORDE' : ''}` : 'GET READY', t => { el.wave.textContent = t; el.wave.classList.toggle('horde', /HORDE/.test(t)); });
      arrows(critters, player); crates(crateList, player);
    },
    banner(title, sub = '') { const b = el.banner; b.querySelector('b').textContent = title; b.querySelector('small').textContent = sub; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); },
    /** The game-over card: the screen edge goes red (the same red as a hit, but it stays) and two choices appear. */
    showOver(result) { el.overStats.innerHTML = resultHtml(result); el.over.classList.add('show'); el.vig.classList.add('dead'); el.banner.classList.remove('show'); this.overSelect(0); },
    hideOver() { el.over.classList.remove('show'); el.vig.classList.remove('dead'); },
    /** Highlight one of the two game-over choices (0 = Play again, 1 = Main menu). */
    overSelect(i) { el.opts.forEach((b, k) => { b.classList.toggle('sel', k === i); b.classList.toggle('primary', k === i); }); },
  };
}
