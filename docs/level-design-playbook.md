# Level design playbook (notes from The Level Design Book)

Source: *The Level Design Book*, https://book.leveldesignbook.com (text CC BY-NC-SA 4.0; these are my own condensed notes, attribution above).
Full text export used for this: https://book.leveldesignbook.com/llms-full.txt (about 1.1 MB, 94 pages; a page index is at /llms.txt).

**Coverage, honestly.** Read closely: How to make a level, Encounter, Enemy design, Map balance, Gates, Typology, Flow, Playtesting, Lighting for darkness, Wayfinding, Composition, Cover, plus the "To review" summary of Pre-production, Pacing, Research, Scope, Combat, Layout, Circulation, Verticality, Critical path, Blockout, Massing, Prospect-refuge, Metrics, Scripting, Lighting, Environment art, Texturing, Optimization, Release and the Classic Combat exercise. Not read in depth (only titled): the history/culture essays, the Dark Souls / Thief / Halo / Disneyland studies, Quake/Doom metrics, file formats, tools lists. Re-download the full text when one of those matters.

## 1. The process (use it in order, skip a step on purpose, not by accident)
1. **Pre-production**: core mechanics, experience goals ("pillars": what should the player feel, learn, understand), scope. Plans always change; small solo projects need small plans.
2. **Combat design** (combat games): enemy roster, weapons, how a fight reads, *before* levels.
3. **Layout**: top-down sketch. Order: parti (one-idea thumbnail) -> bubble diagram -> floor plan -> markup with flow and gameplay notes. Expect the final level to diverge.
4. **Blockout**: playable grey-box. Ground plane + scale figures + walls, **playtest immediately**, iterate. The most common error is scale.
5. **Scripting**: objectives, triggers, gates, AI behaviour. Small/short project: the fastest hack is fine; long project: systemic.
6. **Lighting**: a *lighting pass before the art pass*; it is gameplay (depth, readability, cover).
7. **Environment art**: only after layout and blockout are trusted. A premature art pass locks in design mistakes. Swap in the big common shapes first; bring many objects to 50% together, step back, then refine.
8. **Release**: screenshots of the main areas (no HUD), a 2-10 min normal-play video, written notes.

## 2. Rules that matter for a top-down arena shooter
- **Scope**: assume you are over-scoped; cut 50%, keep only pillars.
- **Flow = designed movement** (speed, direction changes, wayfinding, metrics). "Best flow" is whatever serves the experience goal; fast arcade games favour smooth wide turns with few interruptions. Use **desire lines**: imagine the ideal path, compare with the paths the layout allows. Less efficient is not automatically bad (it can slow, bait, or hide a shooter).
- **Typology** (named layout patterns): *Ring-around-the-rosie / combat bowl* (free-standing central cover, circle-strafing; a monument with kiting loops is exactly this), *Arena / POI* (open area, several lanes, cover in the middle, landmark; single-player arenas need gating so enemies can't be pulled into one choke), corridor, switchback, hub-and-spoke, three-lane, figure-8.
- **Gates**: hard (must finish), soft (can leave but usually won't), hidden exit; forward vs one-way. For an enemy-door arena: show the entrance before the fight, keep spawning visibly *outside* the playable floor.
- **Encounter** = a *sequence* of *systemic* challenges supporting *varied tactics*. Think "combat story": before (are they aware, does the player choose to engage), during (waves, scripted beats), after (how does the player know it is over). **Footholds**: let the player survey the arena before the fight (ambush, enemies-ambush-player, vista with one-way entrance). Players who never learn the layout fight from the doorway.
- **Enemy palette**: 1 type = lesson/rest, 2 = a relationship, 3 = complex, 4 = brawl, 5+ = chaos that players reduce to a subset anyway. Use few types at once.
- **Enemy roster**: roles (grunt, squad, leader, tank, swarm, sniper) in a matrix of speed / health / range / DPS; find gaps and redundant types. Principles: diversity, hierarchy, longevity (early enemies stay interesting), emergence (combinations beat single tactics), readable intelligence, consistency. **Silhouette readable at ~10+ m**, telegraphs for state/intent. Ranged enemies are what make level design matter (melee-only enemies ignore terrain).
- **Tuning**: make *big* changes first (100 -> 200 hp, not 115) to find the range, then bisect.
- **Cover**: shape (height, width, solidity, facing, corners, permanence) and placement. Free-standing cover = circling/last-stand play; directional cover = flanking. Round corners expose you more than sharp ones. Moving cover must be slow or huge.
- **Balance**: single-player/PvE is *deliberately* rigged for the player; "the AI's job is to lose in an interesting way". Avoid dominant strategies (e.g. standing in one spot) by giving counters: here that is the anti-camp rule and the always-open gate behind you.
- **Composition**: build a hierarchy with contrast (height, density, orientation, shape). A landmark only works if it is *useful* (the monument is the orientation point). Sightlines exist but players may not use or remember them. **Spatial composition matters more than a perfect screenshot.**
- **Wayfinding**: mental maps = paths, edges, districts, nodes, landmarks. Give information and tools; do not "trick" the player. In a top-down game, edges (walls) and one landmark do most of the work.
- **Verticality**: use with restraint; many arena games want flat floors.
- **Metrics**: build a metrics test map and walk it; tune scale by feel. Player speed vs enemy speed vs gap widths is the real metric set here (see MIN_GAP and nav clearances).
- **Lighting for darkness ("Hollywood darkness")**: make it *feel* dark without being dark. Cool blue moonlight key, dim blue fill with soft falloff, warm motivated point lights (torches) as contrast, rim light for silhouettes, keep some shadow reaching true black, **do not bake darkness into albedo textures** (let lights make it dark), avoid plain blue-orange by adding a third hue (purple/yellow). Contrast and specular sell night more than low brightness.
- **Readability in the art pass**: cluster detail, control value and colour, materials must read at a glance; shape/colour "psychology" is distrusted by the book.
- **Pacing**: a beat is one event; "pile of beats" then arrange as teach-test-twist; graph intensity over time; multiplayer/endless pacing emerges from layout + spawn rules.
- **Playtesting**: self-test daily; critique after each phase; blind public playtests for unknown unknowns. Prep a hypothesis, scope, focus, briefing, data, notes. *Watch behaviour more than you read feedback.*
- **Optimization**: profile, do not guess. CPU-bound: fewer active objects/NPCs. GPU-bound: fewer lights, no shadow casting where unneeded, batching/instancing.

## 3. Checklist to run before calling any level "done"
1. Pillars written (what should it feel like; what must the player learn)?
2. Parti sketch + floor plan with flow arrows and gate/cover notes?
3. Blockout playtested for scale before any art?
4. Every encounter: before / during / after, enemy palette <= 3 types at a time?
5. Can the player always find a landmark and an edge? Are all loops (kiting) wide enough for the biggest enemy?
6. Dominant strategies tested (camping, corner, doorway)?
7. Lighting pass before art; readable at night; torches motivated?
8. Performance profiled?
9. Screenshots and a normal-play clip for release?

## 4. How this applies to the courtyard (Iteration 22)
Parti: a walled courtyard, four pinwheel corner gates, a central monument. Typology: arena/POI with a combat bowl at the centre. Gates are hard gates for the enemy only (soft for the player: they are outside the floor). Next steps the book argues for, in order: playtest the blockout (done in tests, not yet by a human), a lighting pass, then the art pass (painted ground, castle wall, bushes at the view edges).
