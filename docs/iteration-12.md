# Iteration 12: flamethrower in his hands, and enemy deaths with more punch

## Flamethrower lower, in his hands
Measured against the hero's right hand: the model's grip point was 0.24 units in front of the hand and slightly high. It now sits 0.1 lower and 0.22 further back (`FLAME_HOLD` in `src/hero/gunModels.js`), so the hand is on the handle (grip within about 0.07 of the hand).

## Enemy deaths
Everything is scaled by the critter's size (small / mid / big):
- **Death animation** (`CritterView.#death`, `DEATH_T` = 0.5 s; the body now stays that long, `RULES.run.corpseLinger`): pop and white flash, a hop and pirouette while it is flung back along the shot, then it flattens and shrinks away. Before, it vanished instantly.
- **Chunks** (`fx.chunk`): 5 / 8 / 14 pieces of fur and dark bits flung mostly along the shot, tumbling and bouncing, then shrinking.
- **Splat** (`fx.splat`): a blot with droplets on the ground (a few more small drops along the shot), fading after 5-8 s.
- **Flash and shockwave:** the impact burst and two rings; tufts of fur as before.
- **Weight:** camera shake 0.03 / 0.09 / 0.32; a short hit-stop on mids and bigs (bigs twice as long as before).
- **Audio:** `sfx.pop(tier, chain)`: mids add a wet squelch and thump, bigs a boom and rumble; the pitch climbs a little with each kill in a row.
Test: `tests/browser/death-fx.mjs`.

## Not done
No separate rigid-body break-apart of the real critter mesh (the chunks are separate small cubes); no per-critter gore variety by weapon.
