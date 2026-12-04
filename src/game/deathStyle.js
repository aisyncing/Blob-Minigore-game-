// How a critter dies. After the ORIGINAL Minigore's enemies; three animation systems cover them:
//   Minifurry (small) and Firefurry (small + fire)  quick impact and disappearance: squashed, knocked back, gone. The fire lags behind the body and dies out.
//   Furry (mid)             repeated hits each shed a Minifurry (critters.js hitSpawn); the last hit is a strong recoil, it drops and is gone
//   Giant Furry (big)       a heavy jolt, then it SPLITS IN HALF (two clipped halves slide apart and tip outward) and three Furries leap out of the opening on their own arcs
// (The Giant FLAMING Furry of a later original update does not exist in this game yet.)
// Fields: T seconds; lean tipped back along the shot; fling units knocked back; hop; spinY turns; flat 0..1 how flat it ends; sink units dropped; goneAt when it disappears (fraction of T);
//   squash 0..1 sudden squash at the impact; split / splitAt / spread / tilt: the Giant's halves; fireLag: flames that stay behind and die out;
//   chunks, kind, splat, splatColor, flash, ring, embers, sparkle, shake, stop: the effects (src/hero/main.js deathFx).
export const KILLERS = ['bullet', 'shotgun', 'grenade', 'flame', 'chomp', 'roots'];
export const KILLER_NAMES = { bullet: 'Machine gun', shotgun: 'Shotgun', grenade: 'Grenade', flame: 'Flamethrower', chomp: 'Chomp (Gumdrop)', roots: 'Roots (Sprout)' };

/** Today's single way of dying, used until the new styles are approved. */
export const DEFAULT_STYLE = { name: 'plain', T: 0.5, pop: 0, popAt: 1, goneAt: 0.55, fling: 1.4, hop: 0.55, spinX: 0, spinY: 0.36, spinZ: 0, lean: 0.6, flat: 1, stagger: 0, sink: 0, char: 0, squash: 0, split: false, splitAt: 0.25, spread: 0, tilt: 0, fireLag: false, chunks: 1, kind: 'fur', splat: 1, splatColor: '#6e2a18', flash: 1, ring: 1, embers: 0, sparkle: 0, shake: 1, stop: 1 };

const STYLES = {
  small: { name: 'Minifurry: squashed and popped away', T: 0.26, squash: 0.55, lean: 0.55, fling: 0.8, hop: 0.06, spinY: 0.2, flat: 0.2, goneAt: 0.5, chunks: 0.7, splat: 0.7, flash: 1.0, shake: 0.5, stop: 0 },
  hot:   { name: 'Firefurry: knocked back, the flame lags behind and dies out', T: 0.36, squash: 0.5, lean: 0.6, fling: 1.1, hop: 0.08, spinY: 0.25, flat: 0.2, goneAt: 0.6, chunks: 0.5, splat: 0.5, splatColor: '#2d2723', embers: 8, fireLag: true, flash: 0.9, shake: 0.5, stop: 0 },
  mid:   { name: 'Furry: a strong recoil, it drops and is gone', T: 0.5, squash: 0.75, lean: 1.0, fling: 1.5, hop: 0.15, spinY: 0.18, flat: 0.9, sink: 0.35, goneAt: 0.55, chunks: 1.0, splat: 1, shake: 1, stop: 1 },
  big:   { name: 'Giant Furry: jolts, splits in half, three Furries leap out', T: 1.2, split: true, splitAt: 0.24, spread: 1.4, tilt: 0.55, squash: 0.35, lean: 0.5, fling: 0.45, hop: 0.1, flat: 0.1, goneAt: 0.8, chunks: 1.4, splat: 1.5, ring: 1.6, flash: 0.9, shake: 1.7, stop: 2 },
};
/** The style for a critter of this size. `fiery` (a "hot" critter, the Firefurry) uses the flame version. enabled=false gives today's single style. The killer is accepted but does not change the style. */
export function deathStyle(tier, killer = 'bullet', { fiery = false, enabled = true } = {}) {
  if (!enabled) return DEFAULT_STYLE;
  return { ...DEFAULT_STYLE, ...(fiery && tier === 'small' ? STYLES.hot : STYLES[tier] || STYLES.mid) };
}
