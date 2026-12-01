# Blob Minigore V2: handoff for the next AI

Everything needed to take over this project. Read this first, then `docs/iteration-plan.md` (the roadmap) and `docs/minigore-research.md` (research behind the design). **Then read `docs/roadmap-v2.md`: the owner's latest feedback and the current iteration order (5 feel fixes, 6 enemies, 7 weapons, 8 world, 9 pacing).**

- **Repo:** https://github.com/aisyncing/Blob-Minigore-game-  (work is on branch `claude/bold-rubin-qa5cd9`; `main` is the older V1 state until that branch is merged)
- **Owner's email for attribution only:** keep personal details out of any external service calls.
- **What it is:** a Minigore-style 3D top-down arena shooter for the web. Controller-first (PS5 DualSense especially), keyboard and mouse as standby. Friendly blob heroes (Gumdrop, Sprout, Marshmallow) with a double-barrel shotgun fight waves of brown Furry enemies.

## Run it
```bash
npm install
npm run build          # dist/hero.html (the game), dist/index.html (controller lab), dist/hero-artifact.html (fragment for embedding)
npm run serve          # http://localhost:8080/hero.html
npm test               # 297 unit tests (node:test), a few seconds
npm run test:browser   # Playwright tests with a simulated controller (slow; headless runs at only 4-10 fps)
npm run golden -- out/new out/ref   # golden master: record a scripted session, compare against an earlier recording
npm run bench          # simulation hot-path micro-benchmark (Node)
npm run perf           # JS cost per frame in the real page, wave-10 crowd
npm run bot            # headless survival bot: waves, hits, stuck critters, spawn distances (docs/iteration-4-plan.md); --aim perfect|auto|manual models the two Minigore aim modes (docs/iteration-5-plan.md)
npm run perf:crowd     # real page at 40/100/150 critters: JS per frame, draw calls, triangles
node tools/critter-lineup.mjs dist/hero.html out [poseFn]   # 6 critters (2 per size) in a fixed deterministic scene, for old-vs-new image diffs
node tools/critter-sheet.mjs dist/hero.html out walk|attack # contact sheets: a walk cycle or an attack, 8-12 frames per size, from a low side camera
```

**Refactoring safety net.** `tests/browser/golden.mjs` makes the page fully deterministic (seeded `Math.random`, fake clock, hand-stepped frames,
simulated controller), plays a scripted session (menu, turntable, survival fight with strafing + right-stick aim + rapid fire, manual reload,
bites to game over, practice range, keyboard + mouse, range reset, back to menu) and records gameplay state plus the WebGL image and the whole page
(HUD included) at 12 checkpoints. Record a reference from a known-good commit (e.g. in a `git worktree`), change code, record again with the
reference as the 2nd argument: it exits 1 on any difference. A pure refactor must come out identical. Anything that consumes `Math.random`
in a different order (new effects, reordered construction) legitimately changes the output; then compare the page screenshots by eye.
Known flaky: `haptics-feel.mjs` fails about 1 run in 3 on its reload-beat ordering check (timing; it does so on the original code too).
Players just double-click `dist/hero.html` in Chrome or Edge. It is one self-contained file. WebHID (PS5 adaptive triggers and motor rumble over HID) only works in that standalone file, NOT inside the published embedded Artifact (browsers block WebHID and the Gamepad API in frames).

Playwright is not in package.json; it lives at `/opt/node-tools/node_modules` in the original sandbox. Browser tests accept `?practice` in the URL to start in the training range (the test harness adds it automatically) and `?tutorial=off` to skip the first-run lesson (golden.mjs and game-run.mjs use it).

## The game as it stands
Flow: **Controller setup screen** (first thing on load) -> **Start** (A or click) -> **turntable hero select** (left stick / D-pad / LB RB or 1/2/3 spin the table, a small rumble tick per switch; names float over the heads; A, Enter or the big **Play Now** button confirms with a ~2 s fading buzz) -> **survival run**.

- **Survival run:** waves of Furries climb out of the ground at pulsing red markers (1.1 s warning, 0.45 s rise, untouchable until out). 5 hearts, about 1.1 s invulnerability after a bite, a heart back every 3 cleared waves. Score with a kill chain multiplier (x1 to x5, +1 per 4 kills, drops after 2.5 s) and a 50 x wave bonus. Best score in localStorage `blobshooter.best`. Game over panel: A/Enter/click to retry (after 0.8 s).
- **Enemies (from `docs/reference/Minigore_2_Brown_Furry_Character_Sheets.pdf`):** tiers `big` (Giant Furry), `mid` (Furry), `small` (Mini Furry) in `src/game/critters.js`. Only the big one splits: big -> 2 mids; mids and smalls die for good. Stats: big r1.2 hp64 speed2.5, mid r0.7 hp26 speed3.5, small r0.38 hp11 speed4.7. Chase with limited turn rate, separate from neighbours, slide round walls with a short detour, bite on contact (0.9 s cooldown), knockback from pellets (lighter = further).
- **Waves (`src/game/waves.js`):** wave n = big floor(0.6+0.55n), mid 2+n, small (n-2)*2 from wave 3. Spawn interval shrinks with n; concurrent cap 40. Rest 3.2 s between waves.
- **Edge arrows** point to off-screen critters (nearest 14). **Practice range** button toggles the old training dummies (north-west corner) and turns waves off.
- **Shotgun:** double barrel, 9 pellets, 8 degree spread, 12 damage/pellet with range falloff, 0.28 s between barrels, **0.7 s reload** (was 0.95), recoil shove, camera kick. Auto-aim assist on by default.
- Balance is a first guess: an idle hero dies in about 8 s. Not tuned against real play yet.

## Controller and vibration
- Gamepad API for input (standard mapping). `src/input/menu.js`: edge-triggered; on the setup screen ONLY A starts the game, any other press just wakes the pad.
- **DualSense over WebHID (`src/input/dualsense.js`):** adaptive triggers (weapon wall + click, locked when empty/reloading, kick buzz) AND the two rumble motors are sent in the same output report (flags 0x03 for motors, 0x04/0x08 triggers, body[2]=light motor, body[3]=heavy, body[38]|=0x04). One send path (`queue/flush`) so triggers and motors cannot overwrite each other. Falls back to Gamepad API rumble when WebHID is not connected. **The owner confirmed adaptive triggers and body rumble work over Bluetooth in Chrome.** Bluetooth layouts A/B and USB are selectable.
- **Smart vibration (`src/input/haptics.js`, pure + unit tested):** per-barrel patterns, hit thud scaled by pellets landed, pop on kills, wall bumps, one light patter per footfall of the walk animation (hero.js `onStep`), reload clicks, a `hurt` pattern when bitten. Groups: shoot / reload / walk.
- **Settings (0-10 sliders on the setup screen):** Overall 10, Shooting 6.5, Reloading 3, Walking 5, plus switches for rumble, smart vibration, adaptive triggers. Effective strength = (slider/10)^1.5. The owner reported the motors feel nearly on/off across the slider range. A **Strength ramp** test button (setup screen, "Try the feel") plays 5%..100% so the real response curve can be calibrated; the owner has NOT yet reported its result. If it is flat, calibrate a curve or duty-cycle low values.
- Astro Bot-style walking haptics are voice-coil haptics and cannot be driven from a browser; the footstep patter is the closest approximation.

## Critters: animation and attacks
Design, decisions and phase log: `docs/critter-plan.md`. Only the giant splits (into 2 mids); mids and minis die for good.
- **Look and skeleton (`src/hero/critter.js`):** each size is ONE `SkinnedMesh` (one draw call) with rigid skinning on a 7-bone skeleton `BONE = { root, body, head, armL, armR, footL, footR }` (exported; each view makes its own bones, `dispose()` frees the skeleton). At rest it is exactly the old static shape. The mini has no separate torso: its `head` bone is the whole body, so the view drives `head` as its torso.
- **Walk (`src/hero/critterWalk.js`, pure):** stride phase follows the distance the critter really covers (no foot skate, a blocked critter stands still); per-size tuning in `WALK` (stride, reach, lift, arm swing, sway, bounce, landing thump, arm spring stiffness). Mini scurry, furry stomp, giant lumber. Meshes have two detail levels (`buildFurry(kind, 'high'|'low')`, `LOD_FAR` distances) chosen per critter by distance to the hero; triangle budgets are enforced by tests.
- **Attack logic (`src/game/critters.js`):** per-size `TIERS[...].atk = { windup, recover, reach }`. States `chase > windup > recover > chase`; plants its feet while winding up; the strike lands only if the player is within `reach` at that instant; `step()` returns `'attack'` (landed), `'whiff'` (dodged) or null; bite rate unchanged (`ATTACK_COOLDOWN` 0.9 s from the start of one wind-up to the next). A dead critter can never strike.
- **Attack animation (`src/hero/critterAttack.js`, pure):** per-size WIND and STRIKE poses blended over the walk. Mini crouch + lunge-bite, furry rear back + claw swipe, giant both fists up + ground slam. `main.js` `strikeFx` adds the slam ring, dust and camera thump (giant) or dust (others) on every strike result.
- **Tuning knobs:** difficulty of dodging = `atk.reach` (smaller = easier) and `atk.windup`; look = `WALK` / `ATTACK`. No sounds exist yet for the wind-up or the slam (an easy follow-up in `src/engine/audio.js`).
- Tests: `tests/critter-rig.test.mjs`, `critter-walk.test.mjs`, `critter-attack.test.mjs`, `critter-attack-pose.test.mjs`. Pitfall when testing: three.js draws 4 `Math.random()` values for every object it creates (UUIDs), so adding objects shifts the golden test's seeded random sequence; judge visual identity with `tools/critter-lineup.mjs`, not golden pixels.

## First-run tutorial
Before Wave 1 of the first survival run after each page load: step 1 "MOVE" (left stick / WASD), then step 2 "SHOOT" (R2 / click / Space), each in 0.5x slow motion with an animated card under the hero. Full design, decisions and phase log: `docs/tutorial-plan.md`.
- `src/game/tutorial.js` (pure state machine `off > move > gap > shoot > done`, `timeScale`, `active`) with numbers in `RULES.tutorial` (`slow`, `ease`, `moveMag`, `moveHold`, `gap`); tests in `tests/tutorial.test.mjs`.
- `src/hero/main.js` hooks: `frame()` scales dt by `tutorial.timeScale` (input, menus, camera, haptics and the card stay on real time) and calls `tutorial.update`; `simStep` holds the wave director while `tutorial.active` and calls `tutorial.onShot()` next to `shoot()` (so the lesson's shot is the real gun firing, never a fake); `startRun` / `setMode('compare')` cancel it (speed returns to exactly 1); a finished lesson is not repeated on retry.
- `src/hero/tutorialView.js` + `#tutorial` in `page.js` + the end of `hero.css`: the card (inline SVG gamepad, keyboard variant, CSS animations).
- Movement counts only at stick magnitude >= 0.5 after the deadzone for 0.2 real seconds, so drift and flicks do not complete it. To show it on every page load nothing changes; to remember completion across loads add a localStorage flag where `tutorial.begin()` is called in `startRun`.
- Wave 1 balance is untouched (still `waveSpec(1)` and the director's timings); the lesson only delays the director, so a later difficulty change does not interact with it.
- Tests: `tests/browser/tutorial.mjs` (real time: slow motion, wave director untouched, drift ignored, one tap = one shot, prompt visibility and layout at desktop and phone size, leave and return, keyboard flow).

## UI
- `#focus` is the controller setup screen (connection light, vibration sliders, adaptive-trigger connect, "Try the feel", stick deadzones, Start). The **Controller** top-bar button reopens it.
- Game tuning panel (the **Tuning** button, hidden by default) shows only impactful settings; everything else is in `HIDDEN_IN_GAME` in `src/tuning.js` and keeps its default. An "Advanced" fold holds copy settings, presets, last shot, diagnostics.
- Owner preference: simple UI, no clutter, sliders must visibly change something.

## Code map
Three layers. `src/game/` is the simulation: pure, no DOM, no three.js, unit tested. `src/input/` turns devices into one snapshot and drives
rumble / triggers. `src/hero/` is everything you see, plus `main.js`, which wires it all together.
- `src/hero/main.js` composition root: builds the pieces, owns the fixed 120 Hz `simStep` (movement, aim, gun, pellets, critters, waves), the run flow (`startRun/endRun/hurtPlayer/critterDied/dummyDied/spawnCritter/onWaveEvent`), modes (`choose/setMode`), menus and the frame loop. `P` holds the live tuning values (refreshed on change, not per frame). `window.__hero` exposes internals for tests.
- `src/hero/` views: `page.js` (markup), `turntable.js` (character select stage, name labels, demo motion), `tutorialView.js` (first-run prompt card), `hud.js` (shells, reload bar, hearts, score, wave, banner, game over, edge arrows; writes the DOM only on change), `shotViz.js` (aim cone, crosshair, pellet tracers), `camera.js` (turntable shot, chase cam, kick, shake), `panel.js` (tuning sliders, setup-screen vibration/trigger controls and tests, diagnostics), `hero.js` player rig (Blender-authored arms/shotgun in `src/assets/hero_rig.glb`), `designs.js` the three blobs, `critter.js` procedural Furry geometry and `CritterView`, `dummy.js`, `reload.js`, `gun.js`, `rigAsset.js`.
- `src/game/`: `rules.js` (fixed gameplay rules: shove, wave bonus, heal cadence, spawn distance, retry delay...), `critters.js` (`TIERS` = enemy stats), `waves.js`, `run.js` (health, score), `shotgun.js` (state machine), `blast.js`, `pellets.js`, `ballistics.js`, `assist.js`, `collide.js`, `movement.js`, `arena.js`, `layout.js`, `targets.js`.
- `src/input/`: `source.js`, `process.js`, `pad.js`, `menu.js`, `haptics.js`, `dualsense.js`. `src/engine/`: `stage.js`, `fx.js`, `audio.js` (synthesised sounds), `spring.js` (+ `springProp`), `math.js` (`clamp`, `wrapAngle`), `dom.js`. `src/tuning.js` the player-facing settings registry (localStorage `blobshooter.tuning.v1`, merge writes).
- Where things go: a player setting -> `DEFS` in `src/tuning.js` and read it in `readTuning`. A fixed design number -> `src/game/rules.js` (or the enemy's `TIERS` row). A new enemy: logic class with the target interface (`x, y, r, alive, kind, damage(), update()`, optional `knock()`), a view class, then spawn/death wiring in `main.js`. A new weapon: the shot itself is `shoot()` in `main.js` over `launchBlast` + `PelletSim`; the fire/reload state machine is `shotgun.js`.
- `src/lab/` the separate controller lab page (`dist/index.html`). `blender/` bpy scripts (`build_and_export.py`, reach check; needs `PYTHONPATH=/home/user/bl-libs` in the original sandbox). `tools/build.mjs` esbuild single-file builds; `tools/bench.mjs`, `tools/perf-browser.mjs` performance. `tests/*.test.mjs` unit (`hotpath-equivalence.test.mjs` pins the optimised ray/aim code to the original implementations), `tests/browser/*.mjs` browser (`game-run.mjs` survival loop, `golden.mjs` golden master).

## Owner's working preferences
- After ANY change, send the playable link: publish `dist/hero-artifact.html` as an Artifact (https://claude.ai/artifact/M8wSucndZUgpH9AwEN9UBz) and send standalone `dist/hero.html`.
- Prefer quick checks (build, load once, no errors) over long test runs. No ZIP unless asked.
- Wants the real game (waves, furries, health), not a training round. Wants minimal UI and a controller-tuning screen first on load.
- Short, honest status. Do not claim hardware behaviour you could not test.

## Known gaps / next steps
1. Playtest and tune wave balance, enemy stats, hearts; get the owner's feel numbers. Wave 1 (reported too hard for first-timers) is now 4 mids and a motionless player clears it untouched (30/30 bot runs); the ramp is a table in `waveSpec` (`src/game/waves.js`), tuned with `npm run bot -- --skill sloppy`, but still needs a human's feel. Never verified by hand: the critter animation timing and the slam feel on real hardware.
2. Calibrate vibration with the Strength ramp result.
3. Unresolved from the owner: "bring back the shotgun and remove the pistol". No pistol exists in code; the hero already has a double-barrel shotgun. Ask what they see.
4. Roadmap (`docs/iteration-plan.md`): 4 horde polish (spawn patterns, crowd steering at 100+ critters, performance), 5 the world (painted arena, crates dropping pickups, readability), 6 power-ups/beast mode/dual wield, 7 more enemy types (runner, chain-reacting bomb, lurker, boss) and a full run, 8 long-term loop and polish. Furry expressions from the sheet (neutral/attack/hurt) and softer fur are not done.
5. Never verified on hardware beyond the owner's DualSense; the combined browser suite is slow.
6. The shipped `hero_rig.glb` was not regenerated; Blender export is not byte-deterministic.
7. FIXED (Iteration 4, phase 2): critters used to wedge on maze walls and stall waves (19 stuck in 10/10 bot runs). They now follow a per-size route map (`src/game/nav.js`, see `docs/iteration-4-plan.md`); 0 stuck in 20 bot runs.
8. Performance guard: critters must keep V8 fast properties (assign fields directly in the `Critter` constructor, never one big `Object.assign`); `tests/shapes.test.mjs` fails if they fall into dictionary mode (it cost 3x crowd speed once).
9. Technical debt left on purpose: the shot itself (`shoot`) and enemy death effects still live in `main.js` (a second weapon or enemy type is the moment to pull them into their own modules, not before); targets carry presentation bookkeeping (`dmgAcc`, `dmgT`, `sndT`) set by `main.js`; `fx.js` gives every particle its own material (simple, but ~160 potential draw calls; instancing would change blending/sorting slightly, so it needs a visual check); `reloadPose()` still returns barrel/hand poses that only the tests read (the Blender clip animates the reload now). The frame is render-bound (~220-255 draw calls incl. the shadow pass); the simulation is ~0.1 ms per step.

## Git
Branch `claude/bold-rubin-qa5cd9` holds all work (commits end with a Claude co-author trailer). Do not force-push; merge `main` into it if it diverges. Do not open a pull request unless the owner asks.

## Iteration 5 (feel fixes) in short
Plan and phase log: `docs/iteration-5-plan.md`; owner feedback and the order of what is next: `docs/roadmap-v2.md`.
- Aiming copies Minigore: **Manual** (default; the right stick aims AND fires, release stops; RT also fires; the mouse is always manual) or **Auto-aim** (hold fire; a target is picked by threat first: wind-up beats giant beats mid beats mini, nearest breaks ties). One setting, `aim.mode`. The old cone/strength "assist" and its sliders are gone (`src/game/assist.js`: `aimAuto`, `wantsFire`, `chooseAim`). Tests that hold the aim stick and pull the trigger for ONE shot must use Auto-aim or release the stick (haptics-feel and range do).
- Spawns: a bright ring closes in on the landing spot with a glowing fill (>= 1.1 s warning), then dirt bursts (climb) or the critter drops and lands with a ring, dust and a small capped camera shake (`src/hero/arrival.js`).
- Being hit: the hero flinches (body lean, gun jerk, the free hand flung up and out; `src/hero/hitReaction.js` + `Hero.#hitReaction`), claw slashes flash on the hero (`clawView.js`), the screen edge goes red.
- Not done (Iteration 7 and later): machine gun with unlimited ammo, weapon crates, dual wield, launchers, clover beast mode; enemy variety (Iteration 6); new arenas (8); nights, bosses and the long-term loop (9).
