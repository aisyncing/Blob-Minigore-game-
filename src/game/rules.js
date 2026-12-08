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
    corpseLinger: 0.5,      // a killed critter's body stays this long before it is removed (its death animation: DEATH_T in src/hero/critter.js)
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
    zone: { min: 10.5, max: 13, radius: 3, batch: 1.6 },
    gate: { radius: 2.6 },                          // gates (walled stages): the size of the halo on the pocket outside an open gate   // zones: where a spawn area sits relative to the hero (distance), how wide it is, how long one area keeps taking critters before a fresh one is picked
    unlock: { zones: 1, ring: 3, cluster: 5, line: 99, scatter: 99 },   // first wave each pattern can appear in. Zones and the ring follow the hero; the old edge line and random scatter are off (scatter is only the last-resort fallback)
  },
  ramp: {                   // how the game climbs (Iteration 7): every wave the critters are faster and tougher, some pounce, and the pauses shrink
    speed: { per: 0.025, max: 1.4 },       // critter speed x (1 + per * (wave - 1)), up to max
    hp: { per: 0.04, max: 1.6 },          // critter health, the same way
    lunge: { from: 3, base: 0.25, per: 0.07, max: 0.75, windup: 0.32, dash: 0.38, speed: 2.5, gap: [2.2, 3.8], near: 2.6, far: 5.4 },   // small and mid critters learn to POUNCE: a short crouch (the telegraph), then a fast dash at you
    overlap: { from: 4, base: 2, per: 0.5, max: 6 },   // from this wave the next one starts while a few critters are still alive, so there is no safe breather (the number left = base + per * wave, capped)
    rest: { first: 3.2, min: 1.2, per: 0.25 },         // seconds between waves: first.. shrinking per wave down to min
    horde: 5,                                          // every 5th wave is a horde wave (bigger, called out in the wave tag)
  },
  weapons: {                // the crate weapons (src/game/loadout.js), after Minigore: a shotgun and a grenade launcher. Picking up a crate while you hold nothing gives you
                            // one; a second crate puts one in the other hand (dual wield); crates after that UPGRADE (levels 1..10: more pellets, faster, tighter, more ammo)
    maxLevel: 10,
    shotgun: { ammo: 14, interval: 0.5, pellets: 6, spread: 15, damage: 11, range: 12, falloffStart: 4, minDamage: 0.25, speed: 40, recoil: 2.2,
      per: { pellets: 0.6, interval: -0.03, spread: -0.6, ammo: 3 } },        // degrees of half-angle; each upgrade: +0.6 pellets, 0.03 s faster, 0.6 degrees tighter, +3 shells
    launcher: { ammo: 6, interval: 1.0, damage: 48, radius: 2.7, range: 9.5, speed: 15, bounces: 3, recoil: 3,
      per: { damage: 6, interval: -0.045, radius: 0.12, ammo: 1 } },           // a lob that flies a FIXED distance and bursts there (it bounces off walls), so to hit something close you stand close
  },
  crate: {                  // airdrops (src/game/crates.js)
    firstWave: 2, every: 2,         // a crate comes with wave 2, then every 2nd wave ...
    kills: [18, 28], max: 2,        // ... and also after every 18-28 kills (a crate drops near the hero), never more than this many waiting at once
    swap: 5,                        // the weapon in a waiting crate changes every 5 seconds, as in Minigore: you get whatever it shows when you open it
    fall: 2.6,                      // seconds from the first warning to landing (the landing spot is marked the whole time)
    pickupRadius: 1.5, ttl: 35,     // how close to walk, how long it waits after landing
    near: 5, far: 9,                // lands this far from the hero: close enough to fetch, far enough to take a few steps
  },
  powers: {                 // what each beast does besides looking scary (src/game/powers.js)
    flame: { range: 7.5, half: 0.34, dps: 62, puffs: 75, burn: 1.0, burnDps: 12 },                       // Marshmallow: a flamethrower in place of the pistol
    chomp: { reach: 0.45, killHp: 30, bigDamage: 40, every: 0.28, speed: 1.22 },   // Gumdrop: eats what it touches, runs faster
    pulse: { radius: 5.4, damage: 24, every: 1.1 },                    // Sprout: roots burst out all round it
  },
  beastSurge: { every: 0.38 },        // while a beast is running, one extra critter arrives this often (so there is something to rampage through)
  aim: { rangePad: 3,       // aim help (stick / arrows) looks this much further than the gun reaches
    auto: { range: 7, moveOn: 1.5, grace: 0.3, swing: 9 },   // Auto-aim mode (Iteration 9): it only locks on critters this close, only while you are moving (grace: seconds it stays on after you stop), and swings between them at most swing rad/s
  },
  camp: {                   // standing still is punished (src/game/camp.js): after `after` seconds inside a circle of `radius` the crowd turns on you
    after: 2, radius: 3.5,
    hotEvery: 4, hotSpeed: 1.65,                // a fast "hot" critter (Minigore's Firefurry, which outruns you) joins this often while you camp
    spawn: { min: 7, max: 9.5, arc: 1.05 },      // new critters arrive this far away, within +-arc radians of straight behind where you face (the usual warning halo still shows 1 s before)
  },
  tutorial: {               // the first-run lesson: move, then aim, then shoot (src/game/tutorial.js), and a short grenade lesson later
    slowShoot: 0.35,        // the aiming and shooting steps are slower still, so a new player can see the enemy and line the gun up
    slow: 0.5,              // game speed while a lesson waits (1 = normal). 0.5 = exactly one 120 Hz step per frame on a 60 Hz screen, so it moves evenly; 0.4 hitches every 5th frame
    ease: 0.15,             // seconds to go between slow and normal speed
    moveMag: 0.5,           // the left stick must read at least this (after the deadzone) ...
    moveHold: 0.2,          // ... for this many real seconds in a row to count as "moved"
    gap: 1.0,               // real seconds of normal play between the move step and the lesson enemy
    engage: 8,              // the aim prompt waits until the lesson enemy is this close (world units; never more than the gun's full-damage distance)
    waitMax: 12,            // ... or this many real seconds, whichever is first (nothing to wait for if no enemy could be placed)
    aimTol: 0.22,           // the gun counts as lined up on the enemy within this angle (radians, about 13 degrees) ...
    aimHold: 0.25,          // ... for this many real seconds in a row
    lobSlow: 0.5,           // the grenade lesson slows the game this much while it is up
    lobRange: 14,           // it only starts when a live enemy is this close (world units)
    lobMove: 1.5,           // it ends once the landing ring has been moved this far (world units) ...
    lobMax: 8,              // ... or after this many real seconds, so it can never hold the player up
  },
  feedback: { numberDelay: 0.09, bigNumber: 60, hitSoundGap: 0.05 },
};
