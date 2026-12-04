# Realistic flamethrower: research and options (NOT implemented)

All flame visuals were removed (the flamethrower stream, burning critters, the fiery "hot" critters' trails, Marshmallow's beast flames, and the fire on the health-bar icon). What is left is the flamethrower's damage (Marshmallow's beast still hurts what is in front of it, invisibly), the nozzle and fuel tank on the model, and the "whoosh" sound.

## Why the last version looked like smoke
The supplied `fire_loop_8x4.webp` is 32 frames of one thin burning column (about 40 px wide in a 128 x 256 cell, with a wisp of smoke at the top). Laying many of them along a direction makes a spray of thin streaks, not a fat jet of fire. A flamethrower is a stream of puffs that start small and white-hot at the nozzle and swell into big, turbulent, orange fireballs, with black smoke above them.

## What artists do (sources below)
- **Layers:** core glow at the nozzle, flame body, smoke, embers/sparks, a flickering light, heat haze, and a scorch mark / burning on what it hits.
- **Motion:** "lots of smaller explosions" that grow outward; gravity at first, then buoyancy lifts them (George Hulm). Particles are bound to the nozzle at birth so the stream follows the gun.
- **Colour:** a black-body ramp over each puff's life (white-yellow, orange, deep red, then soot); this removes the obvious repetition of flipbooks.
- **Count:** about 25-50 sprites is enough; hundreds saturate to a white column (realtimevfx, Shane Brumback). Additive blending is cheapest but saturates and mixes badly with smoke; alpha blending gives better colour and smoke (NVIDIA GPU Gems).
- **Repetition:** vary start frame, size, rotation and flip; blend two or more flipbooks.

## Options
**A. Procedural shader flames (no textures).** Each puff is a quad with a noise shader (domain-warped fbm, scrolling upward) and a black-body colour ramp over its life; smoke as soft alpha sprites; embers as points; flickering point light; optional heat haze. Pros: no assets, no repetition, looks like real turbulent fire, WebGL1/2 only. Cons: needs careful tuning; costs fill-rate (kept in check by ~30-50 quads).
**B. Baked flipbooks from a real fluid simulation** (Blender Mantaflow / Houdini, then a 8x8 sheet of fat flame puffs and one of smoke). Pros: the most photographic. Cons: needs those tools run here (Blender/Houdini are not installed in this environment; you offered to give access) and it is a generated asset, which you have said you do not like. Alternatively you supply a proper flamethrower flipbook.
**C. Real-time 2D fluid simulation** (Navier-Stokes on the GPU, MIT-licensed WebGL examples exist) drawn on the ground along your aim. Pros: genuinely fluid, swirling smoke. Cons: the heaviest, hardest to light and to keep inside a top-down 3D scene.
**D. (my recommendation) A + light extras:** procedural flame puffs that grow and rise, alpha smoke, embers, a flickering orange light and a short scorch mark on the ground, and burning critters get a charred tint with small flames on their backs. Verified at 60 fps on the game's own frame budget before you see it.
Not suitable: WebGPU volumetric fire (three.js `webgpu_volume_fire`, Fire Pro) needs WebGPU only and heavy GPUs; ray-marched fire shaders are too heavy at this fill-rate with many enemies on screen.

## Sources
- realtimevfx: Flamethrower (UE5): https://realtimevfx.com/t/flamethrower-unreal-engine-5/30985
- George Hulm, Flamethrower Effect: https://georgehulmblog.wordpress.com/2016/12/30/flamethrower-effect/
- 80.lv, Flamethrower in UE4 & Houdini: https://80.lv/articles/creating-a-flamethrower-visual-effect-in-unreal-engine-4-houdini
- 80.lv, Fire Lightning Spell breakdown: https://80.lv/articles/vfx-breakdown-fire-lightning-spell-in-ue4
- NVIDIA GPU Gems ch. 6, Fire in the "Vulcan" demo: https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-6-fire-in-the-vulcan-demo
- three.js webgpu volumetric fire: https://threejs.org/examples/webgpu_volume_fire.html
- Shane Brumback, three.js campfire (flipbook particles, light flicker): https://www.shanebrumback.com/tutorials/threejs-campfire-grok-bot.html
- threejsdemos.com, volumetric fire shader (blackbody ramp, domain warping): https://threejsdemos.com/demos/shaders/fire
