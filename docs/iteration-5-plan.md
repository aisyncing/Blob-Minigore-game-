# Iteration 5: feel fixes (plan)

Source of truth: `docs/roadmap-v2.md` (owner feedback) and the owner's Minigore shooting
document (saved in the chat, summarised below). The owner asked for the shooting to copy
Minigore's mechanics; no aim-assist slider.

## Decisions
1. **Manual mode = Minigore twin-stick.** Pushing the right stick aims AND fires; releasing
   stops fire at once. Mouse: cursor aims, click or hold fires (as now). Full player control,
   no aim cone or pull.
2. **Auto-aim mode = Minigore's single-button mode.** Hold the fire button and the gun fires
   continuously at a target chosen automatically by proximity and threat priority:
   critters in a wind-up first, then giants, then mids, then minis; nearest breaks ties.
   Only targets in sight and in range count.
3. **Two modes, chosen in the menu (Manual / Auto-aim). No sliders.** The old "Assist"
   (cone + strength) is removed from the menu and from `src/game/assist.js`. The middle ground
   is the difficulty of the enemies and the spawn timing, measured with the bot per mode.
4. **Spawns copy Minigore:** a bright ground marker shows where a critter will land, then it
   drops in (or bursts up); each landing gives a small, capped camera shake.
5. **Hit feedback:** the hero reacts with hands and arms (flinch, hands up to the head), a red
   edge flash and a short shove; critters swipe with a paw at the moment they hit.
6. **Not in this iteration** (Iteration 7 "Guns" and later): the starting machine gun with
   unlimited single-target bullets, weapon crates that shrink and explode, dual wield, the
   grenade and sheep launchers, clover beast mode.

## Phases
| # | Phase | Model / effort | Test point |
|---|---|---|---|
| 1 | Shooting input: stick-fire in Manual, auto-aim button with threat priority, remove assist | Sonnet, medium | no |
| 2 | Spawn telegraph, drop, capped landing shake | Sonnet, medium | **yes: input + spawns (controller and mouse)** |
| 3 | Hero hit reaction with hands, critter paw swipes, red edge flash | Opus, medium (animation quality) | no |
| 4 | Bot tuning per mode, full regression, docs, build | Sonnet, medium | **yes: full game** |

### Phase 1 details
- `src/game/assist.js`: replace `assistAim` with `aimManual` (no help) and `aimAuto(origin, targets, world, range)` (proximity plus threat, LOS required).
- Input: right-stick magnitude past the deadzone sets `fire`; mode `auto` uses the fire button only.
- Menu: "Aim mode" select with Manual and Auto-aim; remove the assist tuning keys.
- Tests: target-priority unit tests (wind-up beats near, giant beats mid at equal range,
  no target through a wall, nothing when out of range); stick-fire on/off with deadzone and
  release; `e2e-controller` updated; bot run per mode (no stuck, no crashes).

### Phase 2 details
- Ground marker: bright ring with a dust puff at the start of the warning (>= 1.1 s, unchanged), bigger and brighter as the landing nears.
- Landing: the existing squash plus a camera shake (amplitude about 0.1 units, max one shake per 0.15 s, so 100 arrivals do not shake forever).
- Tests: shake cap, warning length unchanged, marker opacity and scale ramp, fairness rules (spawn spec test) still pass.

### Phase 3 details
- Hero: on hit, arms raise and the head dips for 0.35 s, then recovers. Red vignette at the screen edge, fades in 0.1 s.
- Critters: a paw swipe lands at the hit frame (ties into `critterAttack.js` poses).
- Tests: rig pose tests for the hit pose; timing test (hit pose ends within 0.4 s); the golden master is re-recorded and explained in the phase log.

### Phase 4 details
- Bot `--skill` levels run in both modes; target: manual and auto deaths in the same band as before Iteration 5 (sloppy about waves 7-9, good about 1 in 20).
- Full regression: unit tests, browser tests (`game-run`, `tutorial`, `e2e-controller`, `aim-and-shot`, `haptics-feel`), crowd bench.
- Docs: HANDOFF.md, this file (phase log), roadmap-v2.md marked done for Iteration 5.

## Open questions for the owner (answer at "go")
- Remove "Assist" completely (recommended, as in Minigore), or keep it hidden?
- Right stick fires by default on controller (recommended, as in Minigore)?
- Keep the drop-from-above spawn (recommended: you said "drop") or use pure rise?

## Phase log
- Phase 1 (done): shooting input copied from Minigore. `src/game/assist.js` rewritten: `aimAuto` (threat score = distance minus 5 for a critter in wind-up minus 3 / 1.5 / 0 for giant / mid / mini; line of sight and range required; ties keep list order), `wantsFire` (manual: the aim stick or arrows fire on their own and releasing stops; the cursor never fires by hovering; auto: only the fire button) and `chooseAim` (manual: your aim; auto: the auto-target first, then stick, then walking direction). The old cone and strength assist is gone, with its two sliders. One setting, `aim.mode`: Manual (stick aims and fires, default) or Auto-aim (hold fire). The mouse is always manual. RT still fires in manual mode too. Tutorial card: step 2 shows the right stick in Manual and R2 in Auto-aim.
  Tests: `tests/assist.test.mjs` (14, mutation-checked: stick-fire off, no wind-up priority, auto disabled, stick firing in auto all fail), `hotpath-equivalence` now compares `aimAuto` with a reference on 20000 random crowds, `blast.test` updated, `aim-and-shot` browser test adds twin-stick on/off, release stops, and auto-aim stick-does-not-fire. Unit 279/279; e2e-controller, aim-and-shot, tutorial, game-run, settings pass.
- Phase 2 (done): spawn telegraph and arrival feel. New pure module `src/hero/arrival.js`: `markRadius` (never under 0.9 units, so a mini's spot reads), `markerAt` (an outer ring closes from 2.2x to exactly 1x while a glowing additive fill grows and brightens, the pulse beating faster as the arrival nears; same for climb and drop), `arrivalShake` (mini 0.05 / mid 0.1 / giant 0.25 at the critter, a drop full and a climb half, fading to 0 at 22 units; the camera keeps the largest shake asked for, so 100 arrivals never add up). `CritterView` takes hooks: `burst` once when a critter breaks the ground (dirt spray plus a ring) and `land(c, 'drop'|'rise')` once when it arrives (ring and dust for a drop, plus the camera shake). The old marker was tiny for minis (0.57 units) which is why spawns were hard to see; the new ring is bright orange on the green ground (checked in a real-page screenshot). Warning time and fairness rules unchanged (>= 1.1 s, >= 11 units).
  Tests: `tests/arrival.test.mjs` (7), 4 view tests in `tests/critter-rig.test.mjs` (hooks fire once and in the right order, markers large and end on the spot, no hooks without a spawn animation); mutation-checked (small marker, no distance falloff, opening ring, missing burst, missing landing all fail). Unit 290/290; game-run, tutorial, e2e-controller, aim-and-shot pass; bot: 0 stuck, spawns >= 11 units, 0 ambush hits.
- Phase 3 (done): hit feedback. New pure `src/hero/hitReaction.js` (`hitPose(t)`: a flinch that snaps in over 0.06 s and is over by 0.55 s; `guard` = the free hand comes up a beat later, is held, then drops; `kick` sharper than the snap). `Hero` applies it on top of the Blender clips (they rewrite the bones every frame): body leans along the shove, gun and arms jerk, and the free (left) arm is flung up and out beside the body (upper arm 0.5/0/1.1, forearm -0.5, tuned by looking at renders of 12 + 6 + 6 candidate poses on the real rig, since the camera looks from above and a hand raised in front of the face hides behind the hat). New `clawView.js`: three glowing claw slashes at the hero's screen position, tilted with the hit, drawn in 0.12 s and faded by 0.5 s (CSS), and a slightly stronger red screen edge. The critters' paw swipe was already there (Critter P5 attack poses: the strike lands on the hit frame); the hit now answers it on the hero.
  Bug caught by the browser test: the gun kick was added to `rig.rotation.x` every frame and never reset, so the gun tilted more with each hit; it is now set afresh every frame. `haptics-feel` set the aim stick and pulled the trigger once; in Manual the stick fires by itself, so that test now uses Auto-aim (fire button only).
  Tests: `tests/hit-reaction.test.mjs` (6: zero when there is no hit, snap shape, monotone ease-out to exactly 0, bounds, guard timing, under 0.6 s) and `tests/browser/hit-reaction.mjs` (a real critter hit on the real page: hand moves > 0.25 in the torso frame, body leans, claws and red edge shown, hand back to its idle loop afterwards, no page errors; added to `npm run test:browser`). Unit 296/296.
- Phase 4 (done): bot per aim mode, regression, docs. `tools/bot-run.mjs --aim perfect|auto|manual`: perfect = the old benchmark (always hits the nearest critter); auto = the game's real `aimAuto` picker (threat first) with a perfect aim; manual = the nearest critter with the player's own aim error (per skill 2.5 / 5 / 8 degrees Gaussian against the critter's angular size, fading across the 8 degree cone). 20 seeds x 240 s:
  | skill | perfect | auto | manual |
  |---|---|---|---|
  | good | 1 death, wave 10, 1.2 hits/run | 6 deaths, wave 10, 2.5 | 3 deaths, wave 10, 1.1, 99% of blasts land |
  | average | 2 deaths, wave 10, 1.3 | 3 deaths, wave 10, 1.9 | 2 deaths, wave 10, 1.3, 93% land |
  | sloppy | 20 deaths, wave 7, 5.0 | 20 deaths, wave 8, 5.0 | 20 deaths, wave 7, 5.0, 85% land |
  What it says: the difficulty band is the same as before Iteration 5 (sloppy dies around waves 7-8, average rarely, good almost never), in both modes. Auto-aim is NOT an easier mode for the bot: its threat-first picker walks the aim to giants and attackers, so it clears the nearest nuisance critters later and takes more hits (this is Minigore's "auto can be overwhelmed by crowds"). So the felt "auto is too easy" is the missing skill of aiming, not survival; the bot cannot judge how hard it is for a human to track a moving critter with a thumb in manual (the bot's aim error is a model, not a measurement), so that stays a playtest question. If auto still feels too generous after playing: reduce its range (`RULES.aim.rangePad`), or slow its target switching, before touching wave difficulty.
  Tests: `tests/bot-run.test.mjs` (aim models deterministic, no stuck critters, manual loses blasts, steadier aim lands more). Full suite: unit 297/297 and all browser tests (see HANDOFF) pass.
