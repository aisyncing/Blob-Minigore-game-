# Iteration 14: death animations after the ORIGINAL Minigore (preview build)

Spec followed: the user's "Original Minigore - Furry Death Animations". No Blender was needed: the split is done in code.

| Enemy (game name) | Death |
|---|---|
| Minifurry (small) | squashed by the impact, knocked back and tipped, gone almost at once |
| Furry (mid) | every hit sheds a Minifurry (`Critter.hitSpawn`, up to 2); the last hit is a strong recoil, it drops and is gone |
| Giant Furry (big) | heavy jolt back, then it splits in half: two clipped copies of the body slide apart and tip outward, with a red cut face (`CritterView.#splitDeath`); then three Furries leap out of the opening on their own arcs (`entrance: 'launch'`) and the halves shrink away. A Giant now splits into THREE Furries (was 2) |
| Firefurry (hot small) | on fire while alive; when hit it is knocked back, the flame stays where it was and dies out (`fireDeaths` in main.js) |
Not built: the Giant Flaming Furry (the game has no such enemy yet).

Also: `deathStyle.js` is now these four styles (weapon no longer changes them); a critter with no route out of a wall pocket now heads for the middle of the arena (found by the bot); camp spawns no longer count as ambushes in the bot's stats.
Preview only: `dist/death-lab.html` (`__DEATH_STYLES__`); the normal game keeps the old single death until approved. Tests: `tests/browser/death-lab.mjs`.

## Revision (feedback: Giant too graphic; deaths should depend on the weapon)
- **Giant, much gentler:** no red anywhere. The two halves show soft cream "stuffing" faces, the split puffs out fur tufts instead of red chunks, and the ground marks are dark neutral dust instead of red-brown.
- **Weapons (`MOD` in `src/game/deathStyle.js`; styles are preview-only, the RULES below are in the normal game):**
  - Machine gun: the normal death for that enemy.
  - Shotgun: one blast, one kill, whatever it hits (`src === 'shotgun'` in `onHit`, even a Giant); blasted far back, chunkier.
  - Grenade launcher: everything inside the blast radius dies (`grenadeBlast`), not only what it lands on; they are blown away from the centre, spinning high, a little scorched.
  - Flamethrower: the body turns black, sways, then crumbles from the top down into sand (a clipping plane sinks through it, grains fall, a sand pile is left).
  - Chomp (Gumdrop) and roots (Sprout) keep their own: eaten / dragged under.
- Lab: the grenade replay puts a ring of other critters round the blast (those inside die, one far out survives).

## Approved and in the game (Iteration 15)
- The new death styles are ON in the normal build (`__DEATH_STYLES__` is true in `tools/build.mjs`); the death-lab build, its UI code and its test were removed.
- **Grenade distance is now the player's to set** (`lobDist`, `lobTarget`, `lobUpdate` in `src/hero/main.js`): the grenade comes down where an orange ring on the ground shows, and the ring is as big as the blast. Controller: **LB shorter / RB longer** (D-pad down / up work too). Keyboard: **Q / E**. Mouse: the cursor sets it. Default 6, from 2.5 up to the launcher's range (9.5). The HUD bar under the portrait shows `LAUNCHER · distance N (LB / RB)`. Test: `tests/browser/weapons.mjs`.
