# Iteration 7: the pistol, a real flamethrower, and a run that climbs

Feedback that started it: the flamethrower "looks like smoke", the game is too easy ("I can just hold R2 and roam and kill them"), the progression doesn't feel set, and the shotgun should be a pistol.

## The pistol (replaces the shotgun)
- **Model:** the `MSR` pistol from the supplied `src/assets/weapons/guns_low_poly.glb`. `tools/extract-gun.py` cuts one gun out of a pack (baking its transform, keeping its colour palette) so the page only ships that gun (`pistol.glb`, 50 KB). The rest of the pack (MG1-5 rifles, grenade launcher, RPG, sniper, MSR... ) is kept in the repo, not bundled: it is the stock for more crate weapons.
- **Hold:** `src/hero/pistolModel.js` mounts it on the rig's gun bone like the SMG; the right hand takes the grip and the left hand is solved (two-bone IK in `hero.js #sideHold`) onto the front of the grip, so it is held with two hands at the character's right side.
- **Reload:** the old shotgun clip is not used. The gun tips up, the magazine drops out and a fresh one goes in (`pistolModel.update(dt, progress)`), driven by the gun's own state; the four reload sounds and haptic beats are unchanged.
- **Feel (`RULES.pistol`, tuning panel group "Pistol"):** 18 damage, 9-round magazine, 1.1 s reload, range 21. **Tapping** the trigger fires as fast as every 0.17 s; **holding** it repeats every 0.36 s (`gun.hold`, a new `hold` parameter in `src/game/shotgun.js`, which is still the gun state machine). The first shot is nearly dead accurate (0.8 degrees). Every shot adds 1.4 degrees of bloom (max 6, settles at 5.5 degrees/s once you ease off), and running adds up to 2.5 degrees. So holding and roaming is steady but slow, spraying loses its aim, and stopping to aim pays off.
- Aim help is a little weaker by default (cone 8 -> 5 degrees, strength 0.5 -> 0.35).

## The flamethrower, from your fire sheet
`src/engine/fx.js`: `tongue()` lays flat copies of the `fire_loop_8x4.webp` frames along the aim (hot base at the nozzle, wispy tip forward), `flame()` adds upright ones for height, `smokePuff()` dark smoke over the far end, `glow()` the white-hot start, `fireGlow()` a flickering orange light, plus embers. Marshmallow's nozzle now sits on the pistol's muzzle with the fuel tank on its back. Anything the stream touches keeps **burning** for 1 s (12 dps and a small fire on its back).

## A run that climbs (`RULES.ramp`, `src/game/waves.js`, `critters.js`)
- **Tougher and faster each wave:** critter health +4% and speed +2.5% per wave (capped at x1.6 / x1.4). Splitting giants hand the same strength to their mids.
- **Pounce:** from wave 3, some small and mid critters crouch (the telegraph is the existing wind-up pose) and then dash at 2.5x speed for 0.38 s. The share grows from 25% (wave 3) to 75%. Running away in a straight line no longer works.
- **No breather later:** from wave 4 the next wave starts while a few critters are still alive (2.5 + 0.5/wave, up to 6); the pause between waves shrinks from 3.2 s to 1.2 s.
- **Bigger waves, with horde waves:** a steeper table; every 5th wave is a **HORDE** (a visible jump in size; the wave tag turns red).
- **Wave tag under the score** ("WAVE 5 - HORDE - 20 LEFT"): the one small piece of UI added for this so the climb is visible.
- Spawn fix: a giant that cannot be placed by any pattern now falls back to the open spot furthest from the hero (it used to be able to appear 9.2 units away).

## Bot numbers (8 seeds, `node tools/bot-run.mjs`)
The bot now shoots a pistol (9-round magazine, reload, hit chance by distance and tapping speed). A good bot is untouched in waves 1-2 and dies around wave 5-6; average bot waves 5-7; sloppy wave 3-4; a motionless bot clears wave 1 only. The bot is cruder than a person, so real players should get further, helped by the crates, clovers and beast mode.

## Not done / next
- More crate weapons from the pack (a rifle, a shotgun, a launcher) and dual-wield: the model files are there; each needs a hold pose like the SMG's.
- No ammo counter is shown for the pistol (the reload is visible and audible); say if you want pips under the health bar.
- Critters could use a visible "pounce" stretch; right now the dash is read from the crouch.
