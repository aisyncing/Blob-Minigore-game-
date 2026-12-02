# Iteration 8: Minigore's machine gun, shotgun and grenade launcher

Request: the starting gun should be a 1-to-1 copy of Minigore's. Research first (done, approved), then this.

## What the research found (public sources only)
- The starting weapon in Minigore is an **automatic machine gun with unlimited ammo**, fired by holding the right stick; no magazine, no reload. Recoil and ejected shells came in update 3.8. Bullets are slowish, and it can hit things off screen.
- Crates give a **shotgun** (double-barrel) or a **grenade launcher**; the weapon in a waiting crate changes every 5 seconds; two crates = dual wield (faster, stronger); more crates upgrade the weapon (10 levels: bullets per shot, fire rate, spread, ammo).
- No source gives exact rate of fire, damage or spread numbers, so these are tuned by feel, not copied.

## What changed
- **Machine gun replaces the pistol** (`RULES`/tuning group "Machine gun"): 9 damage, ~10 shots/s, 2.2 degree spread (the same on every bullet), slowish bullets (44 u/s), range 19, unlimited, no reload, no bloom. The pistol code, model and tests are gone. Model: the supplied MAC-10 as a stand-in (see below).
- **Crate weapons** (`src/game/loadout.js`): shotgun (14 shells, 6 pellets, 15 degree arc) and grenade launcher (6 grenades, 48 damage, radius 2.7). A crate fills the first free hand, the second crate the other hand (dual wield, each hand on its own timer so they alternate), crates after that upgrade (`weaponStats`, levels 1-10). A hand that runs dry drops its gun; both empty = machine gun again. The HUD ammo bar shows the total.
- **Grenades** (`src/game/grenades.js`): fixed range lob (they fly over what is in front), bounce off walls, burst with splash damage that is strongest in the middle.
- **Crates** (`src/game/crates.js`): from wave 2 and every 2nd wave (was 4 / 3), plus one after every 18-28 kills, at most 2 waiting; the weapon inside swaps every 5 s and the icon above the crate follows.
- **Models**: `src/hero/gunModels.js`: the shotgun is the double-barrel authored with the arms (cut out as a plain mesh so a second copy can sit in the other hand); the launcher is `GL1` from `guns_low_poly.glb` (`tools/extract-gun.py`, `src/assets/weapons/launcher.glb`). Dual wield: the hero builds a second set of guns mirrored to the left side and the left arm's IK target is the left gun's grip.
- Aiming: unchanged ("how the game decides aiming": the assist/auto-aim settings).

## Not copied 1-to-1 (be honest)
- **Gun models and the gun animation are not Minigore's.** I have no screenshots or assets of the real game's guns and did not extract them from the game. Tell me what the gun looks like (or give me screenshots / video frames) and I will match the model and the kick.
- No crate explosion ring (shooting a crate), no booby trap, no beast-mode interaction with crates.
- Exact numbers are tuned by feel. The bot (`node tools/bot-run.mjs`, machine gun, no crate help) now dies around waves 5-9 instead of 5-6 because an unlimited gun is stronger than the pistol was.
