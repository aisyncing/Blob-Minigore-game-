// What the hero holds besides the machine gun, after Minigore: crates give a shotgun or a grenade launcher with limited rounds. Pure.
//   - the machine gun (unlimited, in main.js) is in hand whenever both hands here are empty
//   - a crate fills the first empty hand; with both hands full it UPGRADES that weapon instead (levels 1..10)
//   - two guns = dual wield: each hand fires on its own timer, offset by half a shot so they alternate
//   - a hand that runs out of rounds drops its gun; the other hand moves over if it was the second one
import { RULES } from './rules.js';

/** The numbers for one weapon at one upgrade level. */
export function weaponStats(kind, level = 1, rules = RULES.weapons) {
  const W = rules[kind], k = Math.max(0, Math.min(rules.maxLevel, level) - 1), P = W.per;
  if (kind === 'shotgun') return { ...W, pellets: Math.round(W.pellets + P.pellets * k), interval: Math.max(0.18, W.interval + P.interval * k), spread: Math.max(5, W.spread + P.spread * k) * Math.PI / 180, ammo: W.ammo + P.ammo * k };
  return { ...W, damage: W.damage + P.damage * k, interval: Math.max(0.4, W.interval + P.interval * k), radius: W.radius + P.radius * k, ammo: W.ammo + P.ammo * k };
}

export function createLoadout(rules = RULES.weapons) {
  const hands = [null, null], level = { shotgun: 1, launcher: 1 }, st = { hands, level };
  const compact = () => { if (!hands[0] && hands[1]) { hands[0] = hands[1]; hands[1] = null; } };
  return {
    state: st,
    get kinds() { return hands.filter(Boolean).map(h => h.kind); },
    get active() { return !!(hands[0] || hands[1]); },
    get dual() { return !!(hands[0] && hands[1]); },
    /** The share of ammo left across both hands, 0..1 (for the HUD bar). */
    get fraction() { let have = 0, max = 0; for (const h of hands) if (h) { have += h.ammo; max += weaponStats(h.kind, level[h.kind], rules).ammo; } return max ? have / max : 0; },
    /** @returns 'new' | 'dual' | 'upgrade' */
    give(kind) {
      const empty = hands.findIndex(h => !h);
      if (empty >= 0) {
        const s = weaponStats(kind, level[kind], rules); hands[empty] = { kind, ammo: s.ammo, t: empty === 1 ? s.interval / 2 : 0 };
        return empty === 0 ? 'new' : 'dual';
      }
      level[kind] = Math.min(rules.maxLevel, level[kind] + 1);                       // both hands full: the pickup makes this kind stronger and tops up its rounds
      let target = hands.find(h => h.kind === kind); if (!target) { target = hands[1]; target.kind = kind; }
      target.ammo = weaponStats(kind, level[kind], rules).ammo; return 'upgrade';
    },
    /** @returns the shots that left this step: { hand (0 right | 1 left), kind, stats } */
    update(dt, fire) {
      const out = [];
      for (let i = 0; i < 2; i++) {
        const h = hands[i]; if (!h) continue; h.t = Math.max(0, h.t - dt);
        if (!fire || h.t > 0 || h.ammo <= 0) continue;
        const stats = weaponStats(h.kind, level[h.kind], rules); h.ammo--; h.t = stats.interval; out.push({ hand: i, kind: h.kind, stats });
      }
      for (let i = 0; i < 2; i++) if (hands[i] && hands[i].ammo <= 0) hands[i] = null;
      compact(); return out;
    },
    reset() { hands[0] = hands[1] = null; level.shotgun = 1; level.launcher = 1; },
  };
}
