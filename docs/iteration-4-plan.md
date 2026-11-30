# Iteration 4: horde and spawning. Plan and phase log

Goal: dangerous crowds without cheap deaths. Decisions (owner approved defaults): wave 1 = 4 mids, bigs from wave 2; on-screen cap 100; add a drop-from-above entrance next to rising from the ground; fairness rule: every spawn gets >= 1 s visible warning and lands >= 8 units from the hero.

Method: measure first (bot + crowd perf tools), then fix only what the numbers show.
Tools: `npm run bot` (`tools/bot-run.mjs`, headless runs of the real rules at 120 Hz; `runBot({seed, seconds, hooks:{spawn, director}})` so later phases are measured with the same bot), `npm run bench:crowd` (Node, sim cost vs crowd size), `npm run perf:crowd` (real page, JS/frame + draw calls + triangles at 40/100/150 critters).

## Phases
1. Baseline measurements. DONE
2. Navigation map + steering (fix stuck critters). Opus.
3. Spawn patterns (scatter, ring, line, cluster) + drop entrance + fairness rules.
4. Difficulty table (waves 1-10), gentler wave 1, cap 100. Needs a sloppier bot (the perfect kiter is never hit).
5. Performance at 100+ critters (triangles first).
6. Regression, docs, send build.

## Baseline (before any Iteration 4 change)
- Bot (10 seeds x 180 s, kiting shotgun bot): 0 deaths, 0 hits taken, **19 stuck critters in 10/10 runs** (they wedge on the east maze walls and at (2.2,-3.7)..(2.7,-7.6), (15,-11), (23.3,-6.5)); 9 of 14 wave attempts never finished (stalled), so most runs ended at waves 1-4. Median clear time when a wave does finish: wave 1 10 s, wave 2 14 s, wave 3 19 s. Spawns: 118, none closer than 8 units, closest 11.1; 0 ambush hits. So the stuck bug is much worse than the single case we knew about, and difficulty cannot be measured until it is fixed.
- Sim cost (Node, `bench:crowd`): 40 critters 129 us/step, 100: 240, 150: 408, 300: 1111 (mildly quadratic from crowd separation; fine up to 150).
- Real page (`perf:crowd`): JS 0.81 ms/frame at 40 critters, 1.2 ms at 100, 1.74 ms at 150 (p95 2.3); draw calls 316 / 463 / 608; **triangles 406k / 989k / 1567k (about 10k triangles per critter)**; heap growth 4-14 MB per 300 frames (allocation churn). So the JS budget is fine; the GPU triangle load (and the shadow pass on top of it) is the thing to fix in Phase 5, not the simulation.

## Phase log
- Phase 1: added `tools/bot-run.mjs`, `tools/bench-crowd.mjs`, `tools/perf-crowd.mjs`, npm scripts `bot`, `bench:crowd`, `perf:crowd`, `tests/bot-run.test.mjs` (determinism, report sanity, spawner hook). Numbers above. No game code changed.
