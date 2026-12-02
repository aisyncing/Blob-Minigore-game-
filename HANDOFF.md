# Blob Minigore V2: handoff (short version)

Read this, then `docs/roadmap-v2.md` (the owner's feedback and the order of what is next). Deeper design notes only when a task touches them: `docs/critter-plan.md`, `docs/iteration-4-plan.md`, `docs/tutorial-plan.md`, `docs/minigore-research.md`.

- **Repo:** https://github.com/aisyncing/Blob-Minigore-game- , all work on branch `claude/bold-rubin-qa5cd9` (`main` is the old V1). Do not force-push; no pull request unless asked.
- **What it is:** a Minigore-style 3D top-down arena shooter (three.js, one self-contained `dist/hero.html`). Controller-first (PS5 DualSense), keyboard and mouse as standby. Blob heroes (Gumdrop, Sprout, Marshmallow) with a double-barrel shotgun fight waves of brown Furry critters.
- **Owner:** keep personal details out of external service calls. After a change, send `dist/hero.html` (SendUserFile). Wants short, honest status, minimal UI, the real game. Works in Sonnet 5.5 high and does not want to be asked for "go": state the model/effort per phase, tell them when they can test, then continue.

## Commands
```bash
npm install && npm run build   # dist/hero.html (game), index.html (controller lab), hero-artifact.html, game.html
npm test                       # 274 unit tests, seconds
npm run test:browser           # Playwright with a simulated pad; slow. Run single files: node tests/browser/<name>.mjs
npm run bot -- --skill good|average|sloppy|passive --seeds 20 --seconds 240   # headless survival bot (difficulty, fairness, stuck critters)
npm run bench:crowd / perf:crowd   # simulation cost and real-page triangles/draw calls at 40/100/150 critters
node tools/critter-lineup.mjs / critter-sheet.mjs   # image checks of critters
```
Playwright is at `/opt/node-tools/node_modules` (not in package.json). Browser tests accept `?practice` and `?tutorial=off`. **Run only the tests that touch what you changed; the whole browser suite once at the end.** `haptics-feel.mjs` is timing-flaky (about 1 run in 2-3, also on old code). WebHID (adaptive triggers) only works in the standalone file, not in the embedded Artifact.

Golden master (`npm run golden -- out/new out/ref`): scripted deterministic session; a pure refactor must come out identical. New objects shift three.js's UUID `Math.random` draws, so after adding objects judge visuals by eye or `tools/critter-lineup.mjs`.

## State of the game (end of Iteration 4)
- **Flow:** controller setup screen -> start (A/click) -> turntable hero select -> first-run tutorial (move, then shoot, 0.5x slow motion; `src/game/tutorial.js`) -> survival run. 5 hearts, ~1.1 s invulnerability after a bite, heart back every 3 waves, score chain x1-x5, best score in localStorage `blobshooter.best`.
- **Critters** (`src/game/critters.js` `TIERS`): big (r1.2, hp64, splits into 2 mids), mid (r0.7, hp26), small (r0.38, hp11). Mids/minis die for good. Attack = windup > recover with per-size `atk {windup, recover, reach}`; `step()` returns 'attack' / 'whiff' / null. Skinned 7-bone meshes, walk and attack poses in `src/hero/critter*.js`, LOD by distance.
- **Waves** (`src/game/waves.js`): hand table for waves 1-10 (wave 1 = 4 mids, bigs from wave 2, minis from wave 3), then a formula; on-screen cap 100. Spawner (`src/game/spawn.js`): patterns scatter/ring/line/cluster (unlock waves 1/3/4/5), drop-from-above entrance from wave 3 (30%); every spawn warns >= 1.1 s and lands >= 11 units from the hero. Pulsing red marker, 0.45 s rise.
- **Navigation** (`src/game/nav.js`): per-size flow-field route map; 0 stuck critters in bot runs.
- **Shotgun:** 9 pellets, 8 degrees, 12 dmg with falloff, 0.28 s between barrels, 0.7 s reload, recoil. Aim help setting: Manual / Assist (cone+strength) / Auto-aim in `src/game/assist.js`.
- **Vibration** (`src/input/haptics.js`, `dualsense.js`): per-barrel patterns, hit/kill/bump/footstep/reload/hurt; adaptive triggers over WebHID. Sliders on the setup screen. The owner has NOT reported the Strength-ramp calibration result.
- **Bot numbers (20 seeds x 240 s):** good 1 death, average 2, sloppy 20 (waves 7-9); a motionless player clears wave 1 untouched.
- **Performance:** sim ~0.35 ms/step at 100 critters; ~530k triangles at 100. Guard: `Critter` fields must be assigned directly in the constructor (never one big `Object.assign`); `tests/shapes.test.mjs` enforces it.

## Code map
`src/game/` pure simulation (no DOM/three): `rules.js` (fixed numbers), `critters.js`, `waves.js`, `spawn.js`, `nav.js`, `run.js`, `shotgun.js`, `blast.js`, `pellets.js`, `ballistics.js`, `assist.js`, `collide.js`, `movement.js`, `arena.js`, `layout.js`, `tutorial.js`.
`src/input/` devices -> one snapshot (`source.js`, `process.js`, `pad.js`, `menu.js`), rumble/triggers (`haptics.js`, `dualsense.js`).
`src/hero/` everything visible: `main.js` is the composition root (fixed 120 Hz `simStep`, run flow, modes, frame loop; `window.__hero` exposes internals for tests), plus `page.js` (markup), `hud.js`, `camera.js`, `shotViz.js`, `panel.js`, `hero.js` (player rig from `src/assets/hero_rig.glb`), `designs.js`, `critter.js` (+ `critterWalk.js`, `critterAttack.js`), `turntable.js`, `tutorialView.js`.
`src/engine/` stage, fx, audio (synthesised), spring, math. `src/tuning.js` player settings (localStorage `blobshooter.tuning.v1`).
Where things go: a player setting -> `DEFS` in `tuning.js` + `readTuning` in `main.js`; a fixed design number -> `rules.js` or the `TIERS` row; a new enemy -> logic class with the target interface (`x, y, r, alive, kind, damage(), update()`), a view class, then spawn/death wiring in `main.js`.
Tests: `tests/*.test.mjs` unit (28 files), `tests/browser/*.mjs` browser (13 files).

## Technical debt (left on purpose)
`shoot()` and enemy death effects live in `main.js` (pull them out when a second weapon or enemy type arrives; Iteration 6 should make enemy types data-driven first); targets carry presentation bookkeeping (`dmgAcc`, `dmgT`, `sndT`); `fx.js` gives each particle its own material; no sounds for wind-up/slam; critter faces/expressions and softer fur not done; `hero_rig.glb` was not regenerated (Blender export is not byte-deterministic).

## Open with the owner
Level reference images and a 3D model (a GLB, never received); Godot port decision; "remove the pistol" (no pistol exists in code, ask what they see); vibration calibration result; real-hardware playtest of tutorial timing, wind-up timing, slam feel and wave 1.

## History note
Iteration 5 (Minigore-style aiming where the right stick fires + auto-aim with threat priority, spawn ring + dirt burst + landing shake, hero flinch with claw slashes) was built, then **reverted at the owner's request** (revert commit 871990b; the work is still in git history, commits 3b30efe..08336ce, restorable with `git revert 871990b`). The roadmap in `docs/roadmap-v2.md` still lists those wishes; renumber when planning.

## Added after Iteration 4 (branch `claude/modest-wozniak-2q7wqc`, built on the bold-rubin code)
- **Gun carried at the character's right side** (`src/hero/hero.js` `#sideHold`, `SIDE_X` 0.52): the authored rig is shifted out and each arm is solved with two-bone IK so the hands still reach it; the gun comes back to centre for a reload. Shots leave the side muzzle and converge on the centre aim line 7 units ahead (`AIM_FOCUS` in `main.js`). `tests/browser/aim-and-shot.mjs` was adapted to the new muzzle position.
- **Beast mode, visuals only** (`src/hero/beast.js`, B key or controller Y, 12 s, last 3 s warns): Marshmallow toasts and burns (fire sheet), Gumdrop cycles the Pac-Man ghost colours then goes frightened blue/white, Sprout becomes a tree; every hero gets angry brows and gets 15-25% bigger. No invincibility, pickups or scoring yet (that is Iteration 6).
- **Supplied art** in `src/assets/fx` (fire, aura, explosion, impact sheets; `fx.sheet()` plays the 4x4 ones) and `src/assets/weapons` (`stylized_smg_mac10.glb`, `Guns.blend`: not used here, this branch has no SMG or pistol).
- **Iteration 6 (see `docs/iteration-6.md`):** all in-game UI is hidden (CSS `body.in-run`; the HUD, panel, banner, tutorial and game-over code is still there, just not shown; `?tutorial=on` brings the lesson back for its test). Spawning follows the hero (`zones` pattern, halo arcs round the hero, `src/hero/spawnHalo.js`). Clovers and beast mode are `src/game/clovers.js` (pure, tested) + `src/hero/cloverView.js`; the heroes' beast look is `src/hero/beast.js`. After a run you return to the home screen with a "Last run" line (`#runLine`). `?beast` enables the B / Y shortcut.
- **Iteration 6, second pass:** HUD is back in part (health bar, score, critter arrows and crate pins, SMG bar, first-run lesson; see `docs/iteration-6.md`). Beast powers `src/game/powers.js`; airdrops `src/game/crates.js` + `src/hero/crateView.js`; crate SMG `src/game/special.js` + `src/hero/smgModel.js` (hero.js `setWeapon`); beast surge `director.setSurge`.
- **Iteration 7 (see `docs/iteration-7.md`):** the shotgun became a **pistol** (supplied `guns_low_poly.glb`, `src/hero/pistolModel.js`, `tools/extract-gun.py`; tap fast / hold slower, bloom, 9-round magazine, tips-up reload); the flamethrower is drawn from the supplied fire sheet (`fx.tongue/flame/smokePuff/glow`); the run climbs (`RULES.ramp`: faster/tougher critters, pouncing, overlapping waves, horde every 5th wave) with a wave tag under the score. `src/game/shotgun.js` is the gun state machine (name kept); `tools/bot-run.mjs` models the pistol.

## Iteration 8 (Minigore weapons)
Machine gun (unlimited, auto) replaces the pistol; crates give a shotgun or grenade launcher, two crates dual-wield, more upgrade. See `docs/iteration-8.md`. Tests: `tests/powers.test.mjs` (loadout, grenades, crates), `tests/browser/weapons.mjs`. `reload.mjs` was removed (no reloads any more).

## Iteration 9 (anti-camping)
Auto-aim: 7 units, only while moving, limited swing. Camp meter (`src/game/camp.js`): standing 2 s brings spawns in behind you plus fast hot critters. One spawn area always behind from wave 2. See `docs/iteration-9.md`; tests in `tests/ramp.test.mjs` and `tests/browser/anti-camp.mjs`.

## Iteration 10 (portrait health bar + burning icon)
The old green pill is replaced by the hero's portrait in a rounded diamond, the name and a jelly bar (preview in `preview/health-bar.html`). While a beast is running during play the icon burns (CSS sprite of the supplied `fire_loop_8x4.webp`, `#hpbar .fl`). `src/hero/hud.js` (`hero`, `beast && playing`), `src/hero/hero.css`, portraits in `src/assets/portraits/` (rendered from the game's own models). Test: `tests/browser/health-bar.mjs`.
