// The hero's reaction to being hit: a quick snap, then it settles. Pure numbers, unit tested; hero.js applies them to the body and arms.
//   w      overall strength: snaps in over HIT.rise, eases out until HIT.dur
//   guard  the free (left) hand comes up in front of the face, a beat later than the snap, held, then drops
//   kick   the gun and arms jerk up and back with the hit (same shape as w, so it is sharp)
export const HIT = { dur: 0.55, rise: 0.06, guardIn: 0.09, guardHold: 0.3, guardOut: 0.55 };

const clamp01 = v => Math.min(1, Math.max(0, v));
const smooth = v => { v = clamp01(v); return v * v * (3 - 2 * v); };

/** @param t seconds since the hit (negative, Infinity or NaN: no hit) */
export function hitPose(t) {
  if (!(t >= 0) || t >= HIT.dur) return { w: 0, guard: 0, kick: 0 };
  const w = t < HIT.rise ? 1 - (1 - t / HIT.rise) ** 2 : 1 - smooth((t - HIT.rise) / (HIT.dur - HIT.rise));
  const guard = smooth(t / HIT.guardIn) * (1 - smooth((t - HIT.guardHold) / (HIT.guardOut - HIT.guardHold)));
  return { w, guard: t >= HIT.guardOut ? 0 : guard, kick: w * w };
}
