# Iteration 9: no more standing still

Problem: with Auto-aim on, holding R2 and not moving cleared 5-7 waves (a standing test bot reproduced it: waves 5-7).

## What changed
- **A. Auto-aim only up close** (`RULES.aim.auto.range`, 7 units). Beyond that it does not lock; the gun fires where you aim with the stick (or in your walking direction while you fire).
- **B. Auto-aim only while moving** (`createAutoGate` in `src/game/assist.js`): on when your speed is above 1.5 u/s, and for 0.3 s after you stop. Standing still means aiming with the stick yourself. Auto-aim also *swings* between targets at most 9 rad/s (`limitSwing`) instead of flicking instantly. The stick "Assist" mode and the mouse are unchanged.
- **C. Standing still is punished** (`src/game/camp.js`, `RULES.camp`): after 2 s inside a circle of 3.5 units the camp is active (an alarm, and a red ring pulses round the hero). While it is active, critters (not giants) arrive 7-9.5 units away, within about 60 degrees of straight behind where you face (the usual 1.1 s warning halo still shows), and a fast "hot" critter (a small one, 1.65x speed, trailing fire; Minigore's Firefurry) joins every 4 s. Moving out of the circle resets it.
- **D. A spawn area is always behind you** from wave 2 (`wave.a0` in `src/game/spawn.js`). Several spawn areas at once already existed (2 in wave 2, 3 in wave 3, up to 4); now one of them is always on the side opposite to where you face when the wave starts.

## Numbers (tools/bot-run.mjs, 10 seeds)
- Holds R2 with Auto-aim and never moves (`passive`): dies in wave 1 (~11 s), zero kills. Was waves 5-7.
- Stands still but aims with the stick (`camper`, accuracy 0.55): dies in waves 2-3.
- Good moving player: waves 5-8 as before.
The camp spawns can come closer than the usual 9.5-unit rule (6.5 minimum, with the warning), the only exception; the bot counts them separately.

## Not done / watch
- The numbers are first guesses. A real player who aims well with the stick while standing still is hurt less than the bot (the bot aims slowly).
- No on-screen explanation of the camp beyond the ring and the alarm.
