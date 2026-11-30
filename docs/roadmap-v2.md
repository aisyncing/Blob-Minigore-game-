# Roadmap v2: owner playtest feedback after Iteration 4 (2026-11-30)

This file is the project's memory of the owner's big-picture feedback. Any session
should read it after `HANDOFF.md` and apply it whenever a task touches these areas.
It replaces the order of iterations 5-8 in `docs/iteration-plan.md` (their contents are
folded in below).

## 1. What the owner said (kept close to their words)

- "Most of it works." The rest is macro-level; not urgent, but apply it whenever it fits.
- **Repetitive / not exciting.** Waves progress, but after wave 1 every wave feels like the
  same difficulty. Not too easy, just flat. Unsure whether auto-aim is part of the cause.
- **Aim:** auto-aim makes shooting too easy; manual aim is very hard. They want a middle ground.
- **Guns:** wants variations of guns modelled on Minigore's arsenal, with similar mechanics
  and animation.
- **Enemies:** wants enemy variety like Minigore had.
- **Being hit:** the animation of critters damaging the hero does not use hands and is not
  detailed enough. (Read as: critter attacks should visibly hit with paws/claws, and the hero
  needs a proper hit reaction. Confirm when that work starts.)
- **Spawns:** "I can't tell when they spawn." Copy Minigore: highlight the spot first, then the
  critter appears by bursting up out of the ground; a subtle camera shake every time one lands.
- **Level design:** follow these principles (from Minigore / Minigore 2 references):
  - *Open arenas with choke points:* wide arenas with light obstacles (walls, trees, open
    graves) that break lines of sight and create choke points without trapping the player.
  - *Dynamic spawning and pacing:* randomized spawns from the map edges and from graves;
    difficulty per "night survived"; tougher colour-coded enemies (green, blue, purple);
    up to 150 on screen.
  - *High visual contrast:* chunky stylized 3D; muted, cohesive ground palettes (snow, dirt,
    forest floor) so bright enemies, explosive barrels and green soul chests pop.
  - Follow the owner's reference images, but enhanced (the originals are low-quality models).

Note: Minigore's source files are not public. Guns and enemies are designed from public
material (`docs/minigore-research.md`, the fandom wiki, gameplay videos): copy mechanics and
feel, never assets. The owner's level reference images were not received yet; only
`docs/reference/Minigore_2_Brown_Furry_Character_Sheets.pdf` is in the repo. Save new ones
to `docs/reference/levels/`.

## 2. Diagnosis: why it feels repetitive

1. **One weapon.** The shotgun is the only gun, so every wave is played the same way.
2. **One enemy behaviour in three sizes.** Mini, mid and giant all walk at you and hit; size
   changes HP, not tactics. Nothing forces you to change what you do.
3. **Flat intensity curve.** Waves grow by count and speed only. No peaks and breathers,
   no special waves, no boss, no "new thing" every few waves.
4. **Aim is binary.** Auto removes skill; manual is hard on a stick. A tuned assist mode
   already exists in code (`src/game/assist.js`, 8 degree cone, strength 0.5) but is too weak
   to notice and not presented as the default.
5. **One flat arena with weak readability.** Spawns are hard to read, and the ground does not
   push enemies and pickups forward visually.

Fixing 1-3 gives the most excitement per hour of work; 4 and the spawn fix are cheap and
remove friction; 5 is the biggest art job and needs the reference images.

## 3. Action plan (new iteration order)

Each iteration is planned first (doc in `docs/`), then built in phases with tests, a bot
check and a playable build, like Iteration 4. Model/effort is a recommendation per iteration.

### Iteration 5: Feel fixes (small, fast) — Sonnet, medium
- **Spawn telegraph, Minigore-style:** a bright ground marker (glowing ring and cracks) during
  the warning, then the critter bursts up out of the ground with a dirt spray; subtle camera
  shake per arrival, capped (several arrivals in one frame shake once; a max amplitude) so a
  100-critter wave is not a constant earthquake. Retire or tone down the drop-from-above
  entrance (decide while testing). Keep the fairness rules (>= 1.1 s warning, >= 11 units).
- **Aim middle ground:** make *assist* the default for controllers: wider cone that is stronger
  up close, "aim friction" (stick turns slower while on a target), a soft lock only while
  firing; an Aim Assist slider (Off / Low / Medium / High) in settings; auto-aim stays as an
  accessibility option. Measure with the bot (hit rate per mode) so Medium sits between.
- **Hit feedback:** critters swipe/punch with their paws (mini scratch, mid punch, giant slam);
  hero flinch, screen-edge red flash, short knockback. (Confirm the owner's meaning first.)

### Iteration 6: Enemy variety — Opus high to plan, Sonnet medium to build
- Colour-coded tiers like Minigore: green (base), blue (tougher, faster), purple (elite);
  colour must read instantly against the ground.
- New behaviours (from the old roadmap's iteration 7): runner (fast, low HP, charges in a
  line), exploder/bomb (chain reactions, damages critters too), lurker (hides in graves or
  bushes and ambushes), spitter (ranged, telegraphed projectile), and a boss every 5th night.
- Each new type unlocks on a set wave, so every few waves brings something new.

### Iteration 7: Weapons — Opus high to plan, Sonnet medium to build
- Weapon system (data-driven: fire rate, spread, pellets, damage, ammo, recoil, muzzle flash,
  shells, reload/animation per gun).
- Minigore-inspired set: machine gun (base, unlimited ammo, kick-back), double-barrelled
  shotgun (current, becomes a pickup), super shotgun, minigun (spin-up), grenade/sheep
  launcher (explosive), flamethrower or chainsaw/axe melee; dual-wield upgrade.
- Ammo/weapon pickups from crates that explode when shot (old roadmap iterations 5-6:
  crates, power-ups, clover beast mode).

### Iteration 8: The world / level design — Opus high, needs reference images
- Several open arenas (graveyard, forest, snow) built on the three principles: light
  obstacles, choke points, open graves that double as spawn points (ties into Iteration 5
  spawns and the lurker), explosive barrels, green soul chests.
- Muted, cohesive ground palette per arena; enemies, barrels and chests saturated.
- Enhanced versions of the reference props; performance budget kept for 150 critters.

### Iteration 9: Pacing and progression — Opus high
- "Nights" instead of plain waves: an intensity curve with peaks, breathers, special nights
  (swarm, giants only, darkness), boss nights; a score and a run summary.
- Long-term loop (old iteration 8): currency, upgrades between runs, unlocks.
- Re-tune difficulty with the bot so every night feels a step up.

### Always-on rules
- Every wave/night should add *something* new or different, not only more of the same.
- Readability first: the player must see what spawns, what hits them and what is dangerous.
- Keep performance at 100-150 critters (`npm run bench:crowd`, `npm run perf:crowd`).

## 4. Still open with the owner
- Level reference images (re-upload; save to `docs/reference/levels/`).
- Exact meaning of "damage animation not using hands" (critter attacks vs hero hit reaction).
- Godot port decision; the "pistol" question (there is no pistol in the game); vibration
  strength calibration; real-hardware playtest notes on performance past wave 7.
