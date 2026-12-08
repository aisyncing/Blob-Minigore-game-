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
- **Grenade distance is now the player's to set** (`lobDist`, `lobTarget`, `lobUpdate` in `src/hero/main.js`): the grenade comes down where an orange ring on the ground shows, and the ring is as big as the blast. Controller: **L1 shorter / R1 longer** (D-pad down / up work too). Keyboard: **Q / E**. Mouse: the cursor sets it. Default 6, from 2.5 up to the launcher's range (9.5). The HUD bar under the portrait shows `LAUNCHER · distance N (LB / RB)`. Test: `tests/browser/weapons.mjs`.

## Iteration 16: PS5 wording and graphics, and a real first-run lesson
- Every on-screen mention of Xbox-style buttons is now PS5: L1 / R1 (grenade distance), L2 / R2, ✕ (Cross) to start / play again, △ for the beast shortcut. The controller picture in the tutorial is a DualSense (touchpad, PS button, symmetrical sticks, △ ○ ✕ □).
- The lesson's shooting step (`RULES.tutorial.slowShoot` = 0.35 speed, slower than the 0.5 of the move step) now has an enemy: a small critter walks in from ~10 units, stops 5.5 units away and waits, with a gold ring pulsing round it. The step ends when it dies (`tutorial.expectKill / onEnemyDead`). The prompt says "Right stick aims at it, then pull R2".

## Iteration 17: run UI
- Loot-crate pins (and critter arrows) are now hidden unless a run is being played: never on the home screen, never on the game-over card.
- Wave number above the score, top centre, white with the game's outline style, always visible. No "N left" and no "N critters incoming" anywhere.
- "Wave N cleared" call-out in big centre-screen text for 1.8 s when a wave ends (the call-out was hidden in play before).
- Game over: the screen edge goes red like a hit and stays red; a card offers Play again / Main menu (mouse, arrow keys + Enter, pad left/right + ✕, ○ = main menu). No more automatic jump to the menu.
- Test: tests/browser/run-ui.mjs.

## Iteration 18: typography
Fonts are embedded in dist/hero.html (no network): SF Fedora by ShyFonts (titles, wave, score, banners, hero names; freeware for NONCOMMERCIAL use only, embedded unmodified, licence in src/assets/fonts/SF-Fedora-README.txt), Josefin Sans 700 (Kabel-like art deco headers, buttons, labels), Special Elite (typewriter: hints, clues, stats), Caveat 700 (pen: call-out subtitle, best score), Nunito Sans (body). Josefin, Special Elite, Caveat and Nunito are SIL OFL (via @fontsource). Canvas text (damage numbers, pattern board) uses SF Fedora. Roles are in the last block of src/hero/hero.css. If the game is ever sold, SF Fedora needs a licence from ShyFonts.

## Iteration 19: UI kit, second style (bright and chunky)
The brass/parchment style (Dead in Vinland) was tried and rejected; the kit in src/hero/ui.css now follows the Fall Guys menus (inspiration, not a copy): slanted white-rimmed buttons with a navy drop shadow (cyan default, pink primary, yellow danger), `.panel` cards (white rim, navy band with a wave pattern, cyan or `.pink` body), sticker text (white fill, navy outline), pink wave plate and navy score plate, full-width call-out banner, yellow loot medallions, a cyan lesson card with a white DualSense. Letters are unchanged: the five-font system in the hero.css typography block. tests/browser/fonts.mjs fails if any visible text on any screen (setup, menu, tuning panel, both lesson steps, banner, weapon bar, game over, last expedition) is not in SF Fedora, Josefin Sans, Special Elite, Caveat or Nunito Sans. Rule for new UI: build from these pieces. Not done: a bright home-screen backdrop behind the turntable (needs a transparent 3D canvas).

## Iteration 20: the HUD in style B (tickets and stamps), idols, final score card, two fonts
- Layout: three equal zones across the top, sized from one unit --u (src/hero/hud.css). Left: hero portrait ring + name + segmented health bar, the limited-time weapon gauge (ten ticks, blinks under 25%), the idol row (4 slots; clovers are called Idols in the UI; the 3D pickups are still clovers). Centre: wave ticket. Right: score ticket (quiet). Beast mode: a ring around the hero with the seconds left (red and blinking in the warning seconds). No compass: the camera never rotates and edge pointers already show crates.
- Next-wave announcement is a "Now entering" ticket. Final score card (game over and home screen "Last run"): the score first and biggest, then Wave / Kills / Best tiles, "New best!" stamp.
- Fonts cut to two: SF Fedora (titles, numbers) and Josefin Sans (everything else). tests/browser/fonts.mjs enforces it.
- Open: replace the 3D clover pickups with an idol model (needs an approved model); a bright home-screen backdrop.

## Iteration 21: the lesson is now move, aim, shoot, plus a short grenade lesson
- Flow (src/game/tutorial.js): move (left stick, slow motion) -> breather -> one small enemy walks in at normal speed with no card up -> **aim** once it is inside the shooting radius (`RULES.tutorial.engage` 8, never more than the gun's full-damage distance) -> **shoot** once the player has lined the gun up -> done when the enemy is hit, and the speed eases back to normal only then.
- The enemy now enters off to one side of where the hero faces (about 45 to 130 degrees), so the right stick really has to be used. "Lined up" means the angle between the gun and the enemy is within `aimTol` (0.22 rad) for `aimHold` (0.25 s), and only counts while the player aims by hand (stick, arrows or mouse): auto-aim alone does not advance the step. A shot in the wrong direction does nothing; killing the enemy at any point ends the lesson. If no enemy can be placed, the wait gives up after `waitMax` and the old "shoot anything" step is used.
- Grenade lesson (after the first lesson only): when a launcher is in hand and a live enemy is within `lobRange` (14), a card shows R1 farther / L1 nearer (keyboard: E / Q) with mild slow motion (`lobSlow` 0.5). It ends as soon as the landing ring has moved `lobMove` (1.5), or after `lobMax` (8 s), and shows once. Waves keep running during it. It is not shown on the practice range, with `?tutorial=off`, or after a skip.
- Card art: the DualSense now has L1 / R1 bumpers; the aim step lights the right stick (the knob circles) and shows a swaying mouse for keyboard players; the grenade step lights L1 and R1 (keys Q and E on keyboard).
- Tests: tests/tutorial.test.mjs (aim, wait, speed, grenade lesson; 317 unit tests) and tests/browser/tutorial.mjs (walk-in, prompts per step, aiming away, keyboard, phone, grenade lesson on pad and keyboard).

## Iteration 22: the walled courtyard (layout D) and gate arrival
- Survival is now played in a **walled courtyard** (src/game/stages.js): a 48 x 32 grid of characters, one per cell, parsed into the same plain data the old arena used, so collision, pathing, spawning and drawing share one source. Ring wall with crenellations, four pinwheel corner gates, a central monument with the golden idol on top, four tombstone clusters, rocks and crates, tall outer blocks beyond the wall. The hero starts south of the monument.
- **Enemies arrive through the four gates** (spawner pattern `gates`, src/game/spawn.js): wave 1 opens one gate, then one more every other wave up to four. From wave 2 the gate most behind the way the hero faces is always open. Each open gate shows its halo (arc round the hero plus a disc on the gate floor) and critters rise on the gate's cobbled pocket (4 wide, so even giants fit) and walk in. Gate spawns still obey the fairness rules (distance, edge margin ignored in the pocket, spacing). The camp ("behind") spawns and hot critters stay inside the courtyard.
- The lesson's enemy also walks in through a gate (`spawner.gateSpot`), off to one side of where the gun points.
- Practice mode keeps the old open range with the training board: two stages, swapped at runtime (`arena.setStage`, one navigation map per stage, `showStage` in main.js). Crates never land on gate pockets.
- Debug panel outlines now show the active stage's colliders and the gate pockets (blue).
- Art is still the placeholder pass (toon materials, stone and cobble textures painted at start-up). A painted-ground / castle art pass comes next and needs approval first.
- Tests: tests/stages.test.mjs (parser, every gate reachable by every size, props don't block gates, spawner arrival at each gate). 332 unit tests.

## Iteration 23: art pass 1, pieces from the supplied model
- Credit: "Isometric Game Level Low Poly" by Karthik Naidu (https://sketchfab.com/3d-models/isometric-game-level-low-poly-ff26ac263bc746ceab92382ab267199b), CC-BY-4.0, supplied by the user. `tools/extract-kit.py` splits its merged meshes into single objects and writes `src/assets/kit.json` (tower, two gate pillars, pine shapes, flat rock slabs; about 120 KB). Re-run it with the .glb path to regenerate.
- The courtyard now uses them: the ruined tower is the central monument (golden idol and a warm light above its open top), pillars with torches flank every gate, pines crowd the view edges outside the wall (kept small on the south side, because the camera looks north and tall trees there would loom over the hero), rock slabs lie broken over the plaza and gate floors. Collision is unchanged (still the grid); these are visuals only.
- Mood: kept dark and moody (user's call). Still to do: lighting pass, painted cobble ground, tombstone and candle detail from the references (graveyard, torches, glowing gate arches), dead trees.
- The model's own trunks are long poles that stick out of the foliage, so the game adds short trunks.

## Iteration 24: the void
- User's call: remove all level art. Survival now runs on the `void` stage (src/game/stages.js): a 90 x 90 m world with nothing in it but a black, unlit floor (no walls, props, gates, lamps, textures, torches). Spawning uses the open-arena patterns (zones, ring, line...). The courtyard and its kit are still in the code, `?stage=courtyard`; the practice range is unchanged.
- Camera default distance 24 -> 30 (zoom: mouse wheel, - / +, or the Distance slider, now 9 to 56).
- The spawner reads `world.bounds` live, since the bounds change with the stage.

## Iteration 25 — Black floor, one light: the hero's torch
- The void stage now has no lights except a **torch** the hero holds on the side opposite the gun (`src/hero/torch.js`). Handle mesh from the user-supplied `torch.fbx` (credit: supplied by user), converted once to `src/assets/torch.json` (668 tris, non-indexed); the flame is small emissive cubes; one flickering warm point light.
- Torch is on only in the void run; off in range/courtyard/compare. It is attached to the torso (turns with aim), not solved to a hand bone.

## Iteration 26 — Jungle ruins level (from the user's reference painting)
- New stage `ruins` (src/game/stages.js `RUINS_ROWS` + `RUINS_ART`, drawn in arena.js): north and south gates, the idol tower in the middle, ruined temple and shrine (R), watchtower (W), truck (V), fenced pen and palisades (F), tents (H), logs (g), crates, rocks, pines, four campfires. Paths, pond, creek, bridge, boat, barrels, dummies and target are drawn only.
- Painted ground texture generated from the stage data. Dark, moody: ambient cut to 55%, warm campfire and gate lights, the hero's torch at 55 (void keeps 170).
- Survival now starts here by default; `?stage=void`, `?stage=courtyard`, `?stage=range` still work. Props are simple primitives plus kit pieces (no new assets supplied for truck, tents, boat).
- Tests: tests/ruins.test.mjs (336 unit tests pass).

## Iteration 27 — Back to the original map
- On the user's request the default survival stage is the original arena again (`range`, as before the courtyard) with the original camera distance (24; zoom keys/wheel kept). The courtyard, void and jungle ruins remain behind `?stage=courtyard`, `?stage=void`, `?stage=ruins`.

## Iteration 28 — Open field, no torch
- Survival now runs on `field`: the original grass and bounds with no props, walls, crates, posts, rocks, trees or water, and no colliders. The hero's torch (torch.js, torch.json) is removed. Practice keeps the range with its board; `?stage=range|ruins|void|courtyard` still load the other stages.

## Iteration 29 — Result numbers fit their boxes
- Thinner outlines on the big score and tile numbers; numbers never wrap; `fitNumbers()` (hud.js) shrinks any number wider than its box (game over card, home "Last run" card); thousands separators fixed to commas (en-US); top-right score box spacing fixed so the label no longer touches the digits.

## Iteration 31 — Sunlit meadow (from the user's Minigore reference screenshots)
- New stage `meadow` (stages.js MEADOW_ROWS/MEADOW_ART, arena.js): painted ground (warm yellow-green, soft light pools, leaf-vein swirls, carved slab/spiral patches, stepping stones, edge shading), earth cliffs with grass caps round the edge and two grassy plateaus, teardrop trees with bare branches, cloud bushes, sunflowers, spiky grass tufts, a pond with lily pads and a wooden fence, a scarecrow, rocks and crates. Scene lights unchanged; the ground gets a mild emissive so it keeps its baked warmth. All props are primitive shapes (no copied game art). Survival default; `?stage=field|range|ruins|void|courtyard` still work.
- Tests: tests/meadow.test.mjs.

## Iteration 32 — Life in the meadow
- Trees, shrubs and grass are now the user's Low Poly Nature Pack (`tools/extract-nature.py` -> `src/assets/nature.json`, 21 vertex-coloured pieces: oak, sakura and spruce trees, azalea/boxwood/juniper shrubs, meadow/dry grass). Their upper parts sway in a vertex-shader wind (`windMat` in arena.js; slow lean plus quick leaf shiver, phase by position, trunks and roots stay still).
- Wooden crate props break: each pellet hit shakes it, 7 hits (or any grenade blast in range) smash it, its collider goes, nav is rebuilt (`nav.rebuild()`), splinters fly, and 30% of the time it leaves a heart (`src/game/pickups.js`, `src/hero/pickupView.js`) that heals one when walked over while hurt (stays 25 s). A new run restores every crate.
- Tests: tests/pickups.test.mjs, tests/browser/crates-break.mjs.

## Iteration 33 — Nature-pack rocks
- The painted stepping stones are gone from the ground texture. Boulders (granite, sandstone, river) and flat river stones now come from the supplied Nature Pack (`kind: rock` / `flat` in nature.json) and replace the old rock props in the meadow; flat stones lie at `MEADOW_ART.stones`.
