// How a critter's arrival looks and feels. Pure numbers, unit tested.
// Minigore: the spot lights up first, then the critter drops in (or bursts out), and each arrival gives the camera a small thump.

/** Radius of the ground marker. Never smaller than 0.9 so even a mini's spot reads from across the arena. */
export const markRadius = r => Math.max(0.9, r * 1.6);

/**
 * The marker over the warning: an outer ring that closes in on the spot while the fill grows and brightens.
 * k = 0..1 across the warning; age drives a small pulse so the marker never looks static.
 * @returns { ring: scale multiplier of markRadius, ringOpacity, fillScale, fillOpacity }
 */
export function markerAt(k, age = 0) {
  k = Math.min(1, Math.max(0, k));
  const pulse = 0.5 + 0.5 * Math.sin(age * (10 + 14 * k));            // beats faster as the arrival gets close
  return {
    ring: 2.2 - 1.2 * k,                                             // starts wide, ends exactly on the spot
    ringOpacity: 0.55 + 0.45 * k,
    fillScale: 0.55 + 0.45 * k,
    fillOpacity: 0.16 + 0.3 * k + 0.1 * pulse * k,
  };
}

// Camera shake on an arrival. The camera keeps the LARGEST shake asked for (they never add up), so a hundred arrivals in a wave
// cannot stack into an earthquake; these numbers are the ceiling for one arrival.
export const ARRIVAL_SHAKE = { small: 0.05, mid: 0.1, big: 0.25 };
export const ARRIVAL_FAR = 22;                                       // beyond this many units from the hero nothing shakes
/** @param how 'drop' (lands from above, full thump) | 'rise' (climbs out, half) */
export function arrivalShake(tier, how, dist) {
  const base = ARRIVAL_SHAKE[tier] ?? 0, near = Math.min(1, Math.max(0, 1 - dist / ARRIVAL_FAR));
  return base * (how === 'drop' ? 1 : 0.5) * near;
}
