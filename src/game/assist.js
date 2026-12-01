// Aiming, the way Minigore does it. Pure, unit tested.
//   manual: the player's own aim, untouched (right stick / cursor / arrows). No help of any kind.
//   auto:   the single-button mode. While the fire button is held the gun snaps to a target picked by proximity and threat.
import { hasLineOfSight } from './ballistics.js';

// How much a target's "danger" shortens its distance when picking. Lower score = shot first.
//   a critter in its wind-up is about to hit: it jumps the queue; bigger critters hit harder.
export const THREAT = { windup: 5, tier: { big: 3, mid: 1.5, small: 0 } };

/** The score used to pick a target: distance minus threat. Lowest wins. */
export function threatScore(t, d) {
  return d - (t.state === 'windup' ? THREAT.windup : 0) - (THREAT.tier[t.tier] || 0);
}

/**
 * Auto-aim: the best visible target in range.
 * Threat comes first (wind-up beats size beats distance, folded into one score), nearest breaks the rest, ties go to the first in the list.
 * Line of sight (a ray through every wall) is the costly part, so it is only checked for the candidates in score order.
 * @returns { x, y, aiming, target }  aiming=false: nothing to shoot at
 */
export function aimAuto(origin, targets, world, range = 18) {
  const near = [];
  for (const t of targets) {
    if (t.alive === false) continue;
    const dx = t.x - origin.x, dy = t.y - origin.y, d = Math.hypot(dx, dy);
    if (d >= 0.01 && d <= range) near.push({ t, dx, dy, s: threatScore(t, d) });
  }
  near.sort((a, b) => a.s - b.s);                                  // stable: equal scores keep list order
  for (const n of near) {
    if (!hasLineOfSight(origin.x, origin.y, n.t.x, n.t.y, world)) continue;
    const bearing = Math.atan2(n.dx, n.dy);                       // same yaw convention as the hero: atan2(x, y)
    return { x: Math.sin(bearing), y: Math.cos(bearing), aiming: true, target: n.t };
  }
  return { x: 0, y: 0, aiming: false, target: null };
}

/**
 * Does the player want to fire? Manual: pushing the aim stick (or arrows) fires, letting go stops, as in Minigore's twin-stick.
 * The cursor never fires by hovering (a click does). Auto: only the fire button.
 * @param s { fire, aimMag, mouseAim }   mode 'manual' | 'auto'
 */
export function wantsFire({ fire, aimMag, mouseAim }, mode) {
  return !!fire || (mode !== 'auto' && !mouseAim && aimMag > 0.02);
}

/**
 * Who decides where the gun points. Priority:
 *   manual: the player's explicit aim > the walking direction while firing > nothing
 *   auto:   an auto-target > the explicit aim > the walking direction while firing > nothing
 * @param explicit {x,y} unit vector or (0,0) when the player is not aiming themselves; walk {x,y,mag}
 * @returns { x, y, aiming, target, source: 'explicit'|'auto'|'walk'|'none' }
 */
export function chooseAim(origin, explicit, walk, fire, targets, world, { mode = 'manual', range = 18 } = {}) {
  const has = Math.hypot(explicit.x, explicit.y) > 1e-6;
  if (mode === 'auto') {
    const a = aimAuto(origin, targets, world, range);
    if (a.aiming) return { ...a, source: 'auto' };
  }
  if (has) return { x: explicit.x, y: explicit.y, aiming: true, target: null, source: 'explicit' };
  if (fire && walk.mag > 0.2) return { x: walk.x / walk.mag, y: walk.y / walk.mag, aiming: true, target: null, source: 'walk' };
  return { x: explicit.x, y: explicit.y, aiming: false, target: null, source: 'none' };
}
