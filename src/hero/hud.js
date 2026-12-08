// The in-game HTML overlay: the health bar, the score and combo, the SMG ammo bar, the pointers at the screen edge for critters you cannot see and for
// airdrops (shells and reload bar, wave counter, wave banner and game-over card still exist but are hidden by the stylesheet). Reads game state; writes the DOM only when something changed.
import * as THREE from 'three';
import { $ } from './page.js';
import { PALETTE } from './critter.js';
import { CLOVER } from '../game/clovers.js';
import gumdropPic from '../assets/portraits/gumdrop.png';
import sproutPic from '../assets/portraits/sprout.png';
import marshmallowPic from '../assets/portraits/marshmallow.png';

const HEROES = { gumdrop: { name: 'Gumdrop', pic: gumdropPic }, sprout: { name: 'Sprout', pic: sproutPic }, marshmallow: { name: 'Marshmallow', pic: marshmallowPic } };

const HEART = '<svg viewBox="0 0 24 22" width="26" height="24"><path d="M12 21C5 15 1 11.5 1 7a5.5 5.5 0 0 1 11-1.2A5.5 5.5 0 0 1 23 7c0 4.500-4 8-11 14z"/></svg>';
const ARROWS = 14, PINS = 3;
const CRATE_ICON = '<svg viewBox="0 0 24 24"><path d="M3 7l9-4 9 4v10l-9 4-9-4zM5 8.3v7.4l6 2.7v-7.4zm14 0l-6 2.7v7.4l6-2.7z"/></svg>';

const IDOL = '<svg viewBox="0 0 24 24"><circle cx="12" cy="6" r="4.2"/><path d="M5 22l2-11h10l2 11z"/><rect class="cut" x="9" y="12" width="6" height="3"/></svg>';

/** The final score card: what you came for (the score) first and biggest, then three labelled tiles, readable in one second. */
export function resultHtml({ title = '', wave, kills, points, best, isBest }) {
  const tile = (label, v, cls = '') => `<div class="fs-tile ${cls}"><small>${label}</small><span class="v">${v}</span></div>`;
  return `${title ? `<div class="fs-title">${title}</div>` : ''}<div class="fs"><div class="fs-top">Final score</div><div class="fs-big">${points.toLocaleString('en-US')}</div>${isBest ? '<div class="fs-new">New best!</div>' : ''}<div class="fs-row">${tile('Wave', wave)}${tile('Kills', kills.toLocaleString('en-US'))}${tile('Best', best.toLocaleString('en-US'), isBest ? 'gold' : '')}</div></div>`;
}

/** Shrink any number on the result card that is wider than the box it sits in, so a long score never spills over or touches the border. Call once the card is on screen. */
export function fitNumbers(root) {
  for (const n of root.querySelectorAll('.fs-big, .fs-tile .v')) {
    n.style.fontSize = ''; n.style.width = 'max-content'; const box = n.parentElement; if (!box.clientWidth) { n.style.width = ''; continue; } const avail = box.clientWidth - (n.classList.contains('v') ? 20 : 24); let px = parseFloat(getComputedStyle(n).fontSize);
    for (let i = 0; i < 40 && n.getBoundingClientRect().width > avail && px > 12; i++) { px -= 2; n.style.fontSize = px + 'px'; }
    n.style.width = '';
  }
}

export function createHud(camera) {
  const el = { ammo: $('#ammo'), shells: $('#shells'), reload: $('#reloadBar i'), hud: $('#hudTop'), ring: $('#beastRing'), ringArc: $('#beastRing .a'), ringNum: $('#beastRing b'), idols: $('#idols'), slots: $('#idols .slots'), smgName: $('#smgBar .lab span'), smgHint: $('#smgBar .lab em'), arrows: $('#arrows'), hearts: $('#hearts'), score: $('#scoreV'), combo: $('#comboV'), wave: $('#waveV'),
    banner: $('#banner'), over: $('#over'), overStats: $('#overStats'),
    opts: [$('#bRetry'), $('#bMenu')], vig: $('#vig'), hpbar: $('#hpbar'), hpName: $('#hpbar .name'), hpPic: $('#hpbar .pic img'), hpFill: $('#hpbar .fill'), hpTrail: $('#hpbar .trail'), smg: $('#smgBar'), smgFill: $('#smgBar .gauge i'), pins: $('#pins'), scoreBox: $('#scoreBox') };
  const pinEls = Array.from({ length: PINS }, () => { const p = document.createElement('div'); p.className = 'pin'; p.innerHTML = CRATE_ICON + '<small></small>'; el.pins.appendChild(p); return { p, label: p.querySelector('small') }; });
  const slotEls = Array.from({ length: CLOVER.needed }, () => { const d = document.createElement('i'); d.innerHTML = IDOL; el.slots.appendChild(d); return d; });
  const _ring = new THREE.Vector3(), RING_C = 2 * Math.PI * 48; let ringShown = false;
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
      put('hudShown', inRun, v => { el.hud.style.display = v ? 'grid' : 'none'; });
      put('arrowsShown', inRun && playing, v => { el.arrows.style.display = v ? 'block' : 'none'; el.pins.style.display = v ? 'block' : 'none'; });      // edge pointers (critters and loot crates) only exist while a run is being played
      if (!inRun) return;
      put('hpmax', health.state.max, m => el.hpbar.style.setProperty('--n', m));
      const hp = health.state.hp, f = Math.max(0, hp / health.state.max);
      put('hp', hp, () => {                                                   // the bar: fills to the new value, the pale trail catches up later, it shakes on a hit
        el.hpFill.style.transform = `scaleX(${f})`; el.hpTrail.style.transform = `scaleX(${hpPrev === null || hp > hpPrev ? f : Math.max(f, 0)})`;
        el.hpbar.style.setProperty('--c', f > 0.6 ? '#3be37d' : f > 0.35 ? '#ffc21a' : '#ff3b5c'); el.hpbar.classList.toggle('low', hp > 0 && hp <= 1);
        if (hpPrev !== null && hp < hpPrev) { el.hpbar.classList.remove('hit'); void el.hpbar.offsetWidth; el.hpbar.classList.add('hit'); }
        hpPrev = hp; if (hp >= health.state.max) el.hpTrail.style.transform = 'scaleX(1)';
      });
      put('hero', hero, k => { const h = HEROES[k] || HEROES.gumdrop; el.hpbar.dataset.hero = k; el.hpName.textContent = h.name; el.hpPic.src = h.pic; });
      put('dead', !playing, on => { el.hpbar.classList.toggle('dead', on); });
      put('beast', !!beast?.active && playing, on => { el.hpbar.classList.toggle('beast', on); el.idols.classList.toggle('beast', on); });      // the bar and the idol row glow gold for as long as the beast lasts, and only while a run is being played
      const held = beast?.active ? CLOVER.needed : (beast?.meter ?? 0);                              // idols: one slot per idol carried; all of them while the beast lasts
      put('idols', held + ':' + (beast?.active ? 1 : 0), () => { slotEls.forEach((d, i) => { const on = i < held; if (on && !d.classList.contains('on')) { d.classList.remove('pop'); void d.offsetWidth; d.classList.add('pop'); } d.classList.toggle('on', on); }); });
      const ringOn = !!beast?.active && !beast.forever && playing;                                    // the beast ring around the hero: how many seconds are left
      if (ringOn) {
        _ring.set(player.x, 0.5, player.y).project(camera); const cx = (_ring.x * 0.5 + 0.5) * innerWidth, cy = (-_ring.y * 0.5 + 0.5) * innerHeight;
        _ring.set(player.x + 1.5, 0.5, player.y).project(camera); const r = Math.max(24, Math.abs((_ring.x * 0.5 + 0.5) * innerWidth - cx));
        el.ring.style.left = cx + 'px'; el.ring.style.top = cy + 'px'; el.ring.style.setProperty('--r', r + 'px');
        el.ringArc.style.strokeDashoffset = String(RING_C * (1 - Math.max(0, Math.min(1, beast.left / CLOVER.seconds)))); el.ringNum.textContent = Math.ceil(Math.max(0, beast.left)) + 's';
        el.ring.classList.toggle('warn', beast.left <= CLOVER.warn);
      }
      if (ringOn !== ringShown) { ringShown = ringOn; el.ring.style.display = ringOn ? 'block' : 'none'; }
      put('smgShown', !!special?.id, on => { el.smg.style.display = on ? 'flex' : 'none'; });
      if (special?.id) {
        put('smgName', special.id, n => { el.smgName.textContent = n.replace(/\+/g, ' + '); });
        put('smgHint', special.id.includes('launcher') ? `distance ${special.lob} · ${special.hint}` : '', t => { el.smgHint.textContent = t; });
        put('smgAmmo', Math.round(special.frac * 100), v => { el.smgFill.style.width = v + '%'; el.smg.classList.toggle('low', v <= 25); });
      }
      const target = score.state.points; shown += (target - shown) * Math.min(1, dt * 12); if (Math.abs(target - shown) < 1) shown = target;      // the number rolls up to the real score
      put('points', Math.round(shown), p => { el.score.textContent = p.toLocaleString(); if (p > 0) { el.scoreBox.classList.add('pop'); setTimeout(() => el.scoreBox.classList.remove('pop'), 120); } });
      put('combo', score.state.chain >= 2 ? `x${score.mult} · ${score.state.chain} chain` : '', c => { el.combo.textContent = c; });
      const w = director.state.wave;      // the wave number only: how many critters are left is never shown
      put('wave', w ? `WAVE ${w}` : 'GET READY', t => { el.wave.textContent = t;  });
      arrows(critters, player); crates(crateList, player);
    },
    banner(title, sub = '') { const b = el.banner; b.querySelector('b').textContent = title; b.querySelector('small').textContent = sub; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); },
    /** The game-over card: the screen edge goes red (the same red as a hit, but it stays) and two choices appear. */
    showOver(result) { el.overStats.innerHTML = resultHtml(result); el.over.classList.add('show'); fitNumbers(el.overStats); el.vig.classList.add('dead'); el.banner.classList.remove('show'); this.overSelect(0); },
    hideOver() { el.over.classList.remove('show'); el.vig.classList.remove('dead'); },
    /** Highlight one of the two game-over choices (0 = Play again, 1 = Main menu). */
    overSelect(i) { el.opts.forEach((b, k) => { b.classList.toggle('sel', k === i); }); },
  };
}
