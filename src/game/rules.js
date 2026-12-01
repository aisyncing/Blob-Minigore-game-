// Fixed gameplay rules for the survival run and the hero's body. These are design decisions, not player settings: the live sliders
// live in src/tuning.js, the enemy stats in src/game/critters.js (TIERS) and the wave sizes in src/game/waves.js.
export const RULES = {
  sim: { hz: 120 },
  hero: {
    shoveDecay: 9,          // recoil / bite shove fades at exp(-9 t)
    maxShove: 12,           // rapid fire cannot stack a shove beyond this (u/s)
    bumpImpact: 2.5,        // hitting a wall faster than this (u/s) kicks dust and shakes the camera
    skid: { minSpeed: 3, minStick: 0.4, against: -0.3, every: 0.05 },   // pulling against your own momentum kicks up dust
  },
  run: {
    hurtShove: 6,           // a bite shoves the hero this hard (u/s)
    waveBonus: 50,          // clearing wave n is worth waveBonus * n points
    healEvery: 3,           // every 3rd wave cleared gives a heart back
    retryAfter: 0.8,        // seconds the game-over screen ignores A / Enter, so a held fire button cannot skip it
    retryClickAfter: 0.4,
    corpseLinger: 0.25,     // a killed critter's body stays this long before it is removed
  },
  spawn: {                  // where and how critters arrive (src/game/spawn.js)
    warn: 1.1,              // seconds of visible warning before a critter appears: never less than 1 (fairness rule)
    minDistance: 9.5,       // never closer than this to the hero (fairness rule asks for >= 8)
    edgeMargin: 2,          // ... nor this close to the arena edge
    clearance: 0.6,         // extra room around a critter's body that must be free of walls and props
    tries: 24,              // attempts to find a valid spot before falling back to plain scatter
    ring: { min: 12.5, max: 16 },                  // ring pattern: distance from the hero
    line: { spacing: 1.8, inset: 2.5 },            // line pattern: gap between critters, distance from the arena edge
    cluster: { size: 6, radius: 2.4 },             // cluster pattern: critters per burst, how tightly they bunch
    dropFromWave: 3, dropChance: 0.3, dropRise: 0.35,   // drop-from-above entrance: from this wave, this share of spawns, seconds of falling
    zone: { min: 10.5, max: 13, radius: 3, batch: 1.6 },   // zones: where a spawn area sits relative to the hero (distance), how wide it is, how long one area keeps taking critters before a fresh one is picked
    unlock: { zones: 1, ring: 3, cluster: 5, line: 99, scatter: 99 },   // first wave each pattern can appear in. Zones and the ring follow the hero; the old edge line and random scatter are off (scatter is only the last-resort fallback)
  },
  aim: { rangePad: 3 },     // aim help looks this much further than the gun reaches
  tutorial: {               // the two-step first-run lesson (src/game/tutorial.js)
    slow: 0.5,              // game speed while a lesson waits (1 = normal). 0.5 = exactly one 120 Hz step per frame on a 60 Hz screen, so it moves evenly; 0.4 hitches every 5th frame
    ease: 0.15,             // seconds to go between slow and normal speed
    moveMag: 0.5,           // the left stick must read at least this (after the deadzone) ...
    moveHold: 0.2,          // ... for this many real seconds in a row to count as "moved"
    gap: 1.0,               // real seconds of normal play between the two lessons
  },
  feedback: { numberDelay: 0.09, bigNumber: 60, hitSoundGap: 0.05 },
};
