# Iteration 6: power-ups, beast mode, scoring

Goal: the high moments. Built on the bold-rubin game (Iterations 1-4). Everything is shown **in the world**, because there is no in-game UI any more.

## Spawning now follows the hero (this came first)
- Critters no longer appear at random points of the map. They arrive in **spawn areas** 10.5-13 units from the hero, on a bearing picked when the wave starts, so the crowd always comes from where you are. (`src/game/spawn.js`, pattern `zones`.)
- Wave 1 has one area. From wave 2 there are several at once (2, then 3, up to 4), each from a different direction, which is the chaos. Wave 3+ can also use the **ring** (all the way round you) and wave 5+ the **cluster** (bursts from one area).
- **Halo:** a thin glowing ring round the hero with a bright arc pointing at every open spawn area (so you know where to look even when the area is off screen), plus a pulsing disc on the area itself. It fades in as the area opens and out as it closes; every critter also still has its own red warning marker (>= 1.1 s). (`src/hero/spawnHalo.js`.)
- Fairness is unchanged: never within 9.5 units of the hero, inside the arena, clear of walls, reachable, warned.

## Clovers and beast mode
- Killed critters drop clovers (big 75%, mid 35%, small 12%, and after 6 kills without a drop the next one always does). Walk over one to collect it. They fade after 14 s.
- The clovers you hold **circle the hero**: that ring is the meter. Collect 4 and you turn into a **beast** for 10 s: bigger, angrier, **cannot be hurt**, and every kill is worth **double**.
- The last 3 s are the warning, shown by the hero's own look (Marshmallow's flames sputter, Gumdrop goes frightened blue/white like a Pac-Man ghost, Sprout's canopy shivers and sheds leaves).
- Numbers live in `CLOVER` in `src/game/clovers.js`. Tuning is yours: say "4 clovers felt like too few".

## Scoring
- The existing kill chain (x1-x5) stays; beast mode doubles it. Nothing is on screen, so the result is shown on the home screen after a run ("Last run: wave N, kills, points, best").

## Not in this iteration
- Limited-ammo weapon pickups and dual-wield: this game has only the shotgun. Needs a second weapon (the supplied SMG model is in `src/assets/weapons/`) and your say on how pickups should work.

## Testing shortcut
- Add `?beast` to the page address: **B** (or controller **Y**) starts and stops beast mode by hand. On the hero-select screen it transforms all three heroes so you can compare them.

## You check
- Do the halo arcs tell you where the next crowd comes from? Is wave 1 gentle enough, wave 2 chaotic enough?
- Do clovers drop often enough? Is 4 the right number, 10 s the right length?
- Can you tell beast mode is about to end without any text?
