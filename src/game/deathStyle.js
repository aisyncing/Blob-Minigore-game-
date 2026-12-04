// How a critter dies: one style per (enemy size x what killed it). Pure data, so the look is tuned here without touching the animation code.
//   BASE[tier]   the way that size of critter dies when shot with the machine gun
//   MOD[killer]  what the killer changes (multipliers on the base, or a different way of dying)
// Fields (all optional in a modifier):
//   T seconds the death lasts     pop inflate before bursting (0 = none)   popAt/goneAt when it vanishes (fractions of T)
//   fling units flung along the shot (negative = pulled toward the hero)    hop height   spinX / spinY / spinZ turns   lean radians tipped over along the shot
//   flat 0..1 how flat it ends   stagger shake amplitude   sink units pulled into the ground   char 0..1 darkens ("burnt")
//   chunks multiplier on the number of pieces, kind 'fur' | 'dirt' | 'ash' | 'none', splat size multiplier (0 = none), splatColor, flash / ring size multipliers
//   embers sparks rising, sparkle rainbow sparkles, shake / stop camera shake and hit-stop multipliers
export const KILLERS = ['bullet', 'shotgun', 'grenade', 'flame', 'chomp', 'roots'];
export const KILLER_NAMES = { bullet: 'Machine gun', shotgun: 'Shotgun', grenade: 'Grenade', flame: 'Flamethrower', chomp: 'Chomp (Gumdrop)', roots: 'Roots (Sprout)' };

/** Today's single way of dying, used until the new styles are approved. */
export const DEFAULT_STYLE = { name: 'plain', T: 0.5, pop: 0, popAt: 1, goneAt: 0.55, fling: 1.4, hop: 0.55, spinX: 0, spinY: 0.36, spinZ: 0, lean: 0.6, flat: 1, stagger: 0, sink: 0, char: 0, chunks: 1, kind: 'fur', splat: 1, splatColor: '#6e2a18', flash: 1, ring: 1, embers: 0, sparkle: 0, shake: 1, stop: 1 };

const BASE = {
  small: { name: 'pop', T: 0.3, pop: 0.55, popAt: 0.55, goneAt: 0.6, fling: 0.6, hop: 0.35, spinY: 1.2, lean: 0.2, flat: 0.3, chunks: 0.8, splat: 0.8, flash: 1.1, shake: 0.6, stop: 0 },                          // bursts like a balloon
  mid:   { name: 'tumble', T: 0.62, fling: 2.4, hop: 1.0, spinX: 1.5, spinY: 0.3, lean: 0.4, flat: 0.8, chunks: 1.2, shake: 1, stop: 1 },                                                                    // thrown back, rolling end over end
  big:   { name: 'collapse', T: 1.0, fling: 0.35, hop: 0.12, spinZ: 0.22, lean: 1.3, flat: 0.45, stagger: 0.14, goneAt: 0.7, chunks: 1.3, splat: 1.4, flash: 0.9, ring: 1.5, shake: 1.5, stop: 2 },     // staggers, then topples with a thud
};
const MOD = {
  bullet:  s => s,
  shotgun: s => ({ ...s, name: s.name + ' + blasted', fling: s.fling * 2.4 + 0.8, hop: s.hop * 1.8 + 0.2, spinX: s.spinX + 1, spinY: s.spinY * 2, chunks: s.chunks * 2.2, splat: s.splat * 1.2, shake: s.shake * 1.7, stop: s.stop + 0.5, T: s.T + 0.1, pop: s.pop * 0.6, stagger: 0 }),
  grenade: s => ({ ...s, name: s.name + ' + blown up', fling: s.fling * 1.5 + 1.5, hop: 2.4, spinX: 2.5, spinZ: s.spinZ + 1, spinY: 1.5, chunks: s.chunks * 2.6, flash: s.flash * 1.8, ring: s.ring * 1.6, char: 0.5, embers: 6, shake: s.shake * 1.4, T: s.T + 0.35, pop: 0, stagger: 0, flat: s.flat * 0.5 }),
  flame:   s => ({ ...s, name: 'burn', T: s.T + 0.55, pop: 0, popAt: 1, fling: 0.1, hop: 0, spinX: 0, spinY: 0.15, spinZ: 0, lean: 0.25, stagger: 0.12, flat: 0.55, goneAt: 0.5, char: 1, chunks: 0, kind: 'none', splat: 0.9, splatColor: '#2d2723', embers: 10, flash: 0.5, ring: 0.6, shake: 0.4, stop: 0 }),
  chomp:   s => ({ ...s, name: 'eaten', T: 0.36, pop: 0, fling: -1.1, hop: 0.2, spinY: 3, spinX: 0, spinZ: 0, lean: 0, flat: 0, stagger: 0, goneAt: 0.1, chunks: 0, kind: 'none', splat: 0, sparkle: 14, flash: 0.5, ring: 0.8, shake: 0.2, stop: 0 }),
  roots:   s => ({ ...s, name: 'dragged under', T: 0.55, pop: 0, fling: 0.2, hop: 0, spinX: 0, spinY: 0.4, spinZ: 0, lean: 0, flat: 0, stagger: 0.07, sink: 1.2 + (s.name === 'collapse' ? 0.6 : 0), goneAt: 0.35, chunks: 1.4, kind: 'dirt', splat: 0.8, splatColor: '#4a3320', flash: 0.4, ring: 1, shake: s.shake, stop: s.stop }),
};
/** The style for a critter of this size killed by this. `fiery` (a "hot" critter) bursts into embers whatever killed it. enabled=false gives today's single style. */
export function deathStyle(tier, killer = 'bullet', { fiery = false, enabled = true } = {}) {
  if (!enabled) return DEFAULT_STYLE;
  const b = { ...DEFAULT_STYLE, ...(BASE[tier] || BASE.mid) }, s = { ...DEFAULT_STYLE, ...(MOD[killer] || MOD.bullet)(b) };
  if (fiery && killer !== 'flame') { s.embers += 8; s.char = Math.max(s.char, 0.6); s.name += ' (fiery)'; }
  return s;
}
