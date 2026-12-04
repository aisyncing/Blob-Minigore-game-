// A realistic flamethrower, built from code only (no images): Iteration 11, option "D" of docs/flamethrower-research.md.
//
//   flame puffs   one draw call. Each puff is a camera-facing quad whose fragment shader draws a turbulent flame (domain-warped fbm noise scrolling upward) coloured by a
//                 black-body ramp over its life: white-yellow at the nozzle, orange, deep red, then soot. The jet is a stream of puffs that start small and hot and swell as they fly.
//   smoke         soft dark alpha puffs that peel off the tail of the stream and rise
//   embers        a few glowing points thrown out of the stream
//   light         one flickering orange point light riding on the stream
//   scorch        dark burn marks (with a short orange glow) left on the ground where the stream lands, fading over several seconds
//   burning       small flames and smoke on anything that is alight (the game calls `burning` for each burning critter)
// Pure presentation: no game rules in here. About 100 flame quads, 60 smoke quads and 60 points at most; all pooled, nothing allocated per frame.
import * as THREE from 'three';
import { R2 } from './stage.js';

const NOISE = /* glsl */`
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 3; i++) { v += a*noise(p); p = p*2.03 + vec2(1.7, 9.2); a *= 0.5; } return v; }
`;
const VERT = /* glsl */`
attribute vec3 iPos; attribute vec4 iData;       // iData: x age 0..1, y size, z seed, w heat
varying vec2 vP; varying vec4 vD;
void main(){
  vP = position.xy*2.0; vD = iData;
  vec4 mv = viewMatrix*vec4(iPos, 1.0); mv.xy += position.xy*iData.y;
  gl_Position = projectionMatrix*mv;
}`;
const FLAME_FRAG = /* glsl */`
varying vec2 vP; varying vec4 vD; uniform float uTime;
${NOISE}
vec3 ramp(float t){                                   // black-body colours: deep red, orange, yellow, white-yellow
  vec3 c = mix(vec3(0.09, 0.0, 0.0), vec3(0.72, 0.07, 0.01), smoothstep(0.0, 0.25, t));
  c = mix(c, vec3(1.0, 0.36, 0.04), smoothstep(0.2, 0.5, t));
  c = mix(c, vec3(1.0, 0.76, 0.22), smoothstep(0.45, 0.78, t));
  return mix(c, vec3(1.0, 0.96, 0.82), smoothstep(0.75, 1.0, t));
}
void main(){
  float age = vD.x, seed = vD.z, heat0 = vD.w, life = 1.0 - age;
  vec2 p = vP;
  if (length(vec2(p.x, p.y*0.8 - 0.1)) > 1.35) discard;                      // the corners of the quad are never flame: skip the noise there
  vec2 q = p*vec2(1.05, 0.8) + vec2(seed*31.0, -uTime*(1.1 + seed*0.6));          // the noise scrolls so the flame licks upward
  float w1 = fbm(q), w2 = fbm(q*1.7 + vec2(5.2, 1.3) + w1*1.5);
  float n = fbm(q + vec2(w1, w2)*1.2);                                          // domain-warped: curls and folds like turbulent gas
  vec2 s = vec2(p.x*(1.0 + 0.35*p.y), p.y*0.8 - 0.1);                           // narrower toward the top
  float dens = clamp((1.0 - smoothstep(0.0, 1.0, length(s)*0.95 + (0.5 - n)*0.65 + age*0.3))*1.3, 0.0, 1.0);
  float heat = clamp(dens*(0.35 + 0.9*life*life)*heat0 + (n - 0.5)*0.2 - age*0.25, 0.0, 1.0);
  float a = clamp(dens*life*1.6, 0.0, 1.0)*smoothstep(0.0, 0.12, dens);
  gl_FragColor = vec4(ramp(heat)*a*(0.9 + heat*1.4), a*(1.0 - 0.8*heat));       // hot parts ADD light, cool parts cover what is behind them
}`;
const SMOKE_FRAG = /* glsl */`
varying vec2 vP; varying vec4 vD; uniform float uTime;
${NOISE}
void main(){
  float age = vD.x, seed = vD.z;
  float n = fbm(vP*1.8 + seed*17.0 + vec2(0.0, -uTime*0.25));
  float dens = 1.0 - smoothstep(0.15, 1.0, length(vP) + (n - 0.5)*0.9);
  float a = dens*smoothstep(0.0, 0.15, age)*(1.0 - age)*0.55;
  gl_FragColor = vec4(vec3(0.07 + 0.1*(1.0 - age)), a);
}`;
const EMBER_VERT = /* glsl */`
attribute float aSize; attribute float aAge; varying float vA; uniform float uPx;
void main(){ vA = 1.0 - aAge; vec4 mv = viewMatrix*vec4(position, 1.0); gl_Position = projectionMatrix*mv; gl_PointSize = max(1.0, aSize*uPx/max(0.1, -mv.z)); }`;
const EMBER_FRAG = /* glsl */`
varying float vA;
void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d)*2.0; float a = (1.0 - smoothstep(0.2, 1.0, r))*vA;
  gl_FragColor = vec4(mix(vec3(1.0, 0.25, 0.03), vec3(1.0, 0.85, 0.4), vA)*a*1.6, a); }`;

const scorchTexture = (core) => {                      // a burn mark: noisy dark blot (or, for the glow layer, an orange one)
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * 6.28, d = Math.random() * 34, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, r = 20 + Math.random() * 26, gr = g.createRadialGradient(x, y, 0, x, y, r);
    if (core) { gr.addColorStop(0, 'rgba(255,150,40,.55)'); gr.addColorStop(1, 'rgba(255,80,10,0)'); } else { gr.addColorStop(0, 'rgba(20,14,10,.55)'); gr.addColorStop(0.6, 'rgba(26,18,12,.3)'); gr.addColorStop(1, 'rgba(26,18,12,0)'); }
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
};

export function createFlame(scene, camera, { flames: NF = 140, smokes: NS = 60, embers: NE = 60, scorches: NC = 28 } = {}) {
  const quad = new THREE.PlaneGeometry(1, 1);
  function instanced(n) {
    const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.getAttribute('position'));
    const pos = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage), dat = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', pos); g.setAttribute('iData', dat); g.instanceCount = n; return { g, pos, dat };
  }
  const U = { uTime: { value: 0 } };
  const fl = instanced(NF), sm = instanced(NS);
  const flameMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: FLAME_FRAG, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, fog: false });
  const smokeMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: SMOKE_FRAG, transparent: true, depthWrite: false, fog: false });
  const flameMesh = new THREE.Mesh(fl.g, flameMat), smokeMesh = new THREE.Mesh(sm.g, smokeMat);
  for (const m of [flameMesh, smokeMesh]) { m.frustumCulled = false; scene.add(m); } smokeMesh.renderOrder = 7; flameMesh.renderOrder = 8;
  const puffs = Array.from({ length: NF }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 0.3, s1: 1.5, seed: 0, heat: 1, drag: 1.4, buoy: 1.5, small: false }));
  const smokes = Array.from({ length: NS }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 0.6, s1: 2, seed: 0 }));
  // embers
  const eg = new THREE.BufferGeometry(), ePos = new THREE.BufferAttribute(new Float32Array(NE * 3), 3).setUsage(THREE.DynamicDrawUsage), eSize = new THREE.BufferAttribute(new Float32Array(NE), 1), eAge = new THREE.BufferAttribute(new Float32Array(NE), 1).setUsage(THREE.DynamicDrawUsage);
  eg.setAttribute('position', ePos); eg.setAttribute('aSize', eSize); eg.setAttribute('aAge', eAge);
  const EU = { uPx: { value: 600 } };
  const emberPts = new THREE.Points(eg, new THREE.ShaderMaterial({ uniforms: EU, vertexShader: EMBER_VERT, fragmentShader: EMBER_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); emberPts.frustumCulled = false; emberPts.renderOrder = 9; scene.add(emberPts);
  const embers = Array.from({ length: NE }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }));
  // light
  const light = new THREE.PointLight('#ff7a22', 0, 14, 2); scene.add(light); let lightOn = 0, lx = 0, lz = 0, flick = 0;
  // scorch marks on the ground
  const soot = scorchTexture(false), glowTex = scorchTexture(true), sg = new THREE.PlaneGeometry(1, 1);
  const scorches = Array.from({ length: NC }, () => {
    const a = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: soot, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })), b = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    for (const m of [a, b]) { m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 1; scene.add(m); }
    return { a, b, life: 0, max: 7, size: 1 };
  });
  let spawnAcc = 0, smokeAcc = 0, emberAcc = 0, burnAcc = 0, burnSmokeAcc = 0, scorchT = 0, ci = 0, time = 0, nPuff = 0, nSmoke = 0;

  const free = (pool) => { for (let i = 0; i < pool.length; i++) if (pool[i].life <= 0) return pool[i]; return null; };
  function puff(x, y, z, vx, vy, vz, life, s0, s1, { heat = 1, drag = 1.4, buoy = 1.5, small = false } = {}) {
    const p = free(puffs); if (!p) return; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.life = p.max = life; p.s0 = s0; p.s1 = s1; p.seed = Math.random(); p.heat = heat; p.drag = drag; p.buoy = buoy; p.small = small;
  }
  function smoke(x, y, z, vx, vy, vz, life, s0, s1) { const p = free(smokes); if (!p) return; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.life = p.max = life; p.s0 = s0; p.s1 = s1; p.seed = Math.random(); }
  function ember(x, y, z, vx, vy, vz, life) { const p = free(embers); if (!p) return; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.life = p.max = life; }

  return {
    /** The jet. Call once per simulation step while the trigger is held. (x, z) is the nozzle on the ground plane, (dx, dz) the unit aim, h the step in seconds. */
    fire(x, z, dx, dz, h, { range = 7.5, half = 0.34, rate = 105 } = {}) {
      lightOn = 1; lx = x + dx * range * 0.4; lz = z + dz * range * 0.4;
      spawnAcc += h * rate;
      while (spawnAcc >= 1) {                                         // flames: small and hot at the nozzle, they swell and cool as they fly
        spawnAcc--; const a = (R2(-1, 1) + R2(-1, 1)) * 0.5 * half, c = Math.cos(a), s = Math.sin(a), ux = dx * c - dz * s, uz = dx * s + dz * c, sp = range * 2.2 * R2(0.82, 1.18), size1 = R2(2.1, 3.1);
        puff(x + ux * 0.45, 0.62, z + uz * 0.45, ux * sp, R2(0, 0.6), uz * sp, R2(0.5, 0.75), 0.4, size1, { heat: R2(0.85, 1), drag: 1.35, buoy: 1.4 });
      }
      smokeAcc += h * 24; while (smokeAcc >= 1) { smokeAcc--; const d = R2(range * 0.55, range * 1.0), a = R2(-1, 1) * half * 0.9, c = Math.cos(a), s = Math.sin(a); smoke(x + (dx * c - dz * s) * d, R2(1.0, 1.5), z + (dx * s + dz * c) * d, R2(-0.4, 0.4), R2(0.7, 1.3), R2(-0.4, 0.4), R2(1.2, 1.8), R2(0.8, 1.2), R2(2.2, 3.2)); }
      emberAcc += h * 38; while (emberAcc >= 1) { emberAcc--; const a = R2(-1, 1) * half * 1.5, c = Math.cos(a), s = Math.sin(a), sp = R2(5, 12), d = R2(0.5, range * 0.7); ember(x + (dx * c - dz * s) * d, R2(0.5, 1.1), z + (dx * s + dz * c) * d, (dx * c - dz * s) * sp, R2(1.5, 4), (dx * s + dz * c) * sp, R2(0.5, 1.1)); }
      scorchT -= h; if (scorchT <= 0) {                               // a burn mark where the stream lands
        scorchT = 0.09; const sc = scorches[ci++ % NC], d = range * R2(0.5, 1.0), a = R2(-1, 1) * half * 0.8, c = Math.cos(a), s = Math.sin(a);
        sc.life = sc.max = R2(5.5, 8); sc.size = R2(1.3, 2.6); for (const m of [sc.a, sc.b]) { m.position.set(x + (dx * c - dz * s) * d, 0.03 + (m === sc.b ? 0.005 : 0), z + (dx * s + dz * c) * d); m.rotation.z = R2(0, 6.28); m.scale.setScalar(sc.size); m.visible = true; }
      }
    },
    /** Something is on fire: small flames and a little smoke on its back. (x, z) its centre, r its radius, h seconds. Call every simulation step while it burns. */
    burning(x, z, r, h) {
      burnAcc += h * 20;
      while (burnAcc >= 1) { burnAcc--; const ox = R2(-0.45, 0.45) * r, oz = R2(-0.45, 0.45) * r; puff(x + ox, 0.45 + r * 0.9, z + oz, R2(-0.3, 0.3), R2(1.0, 2.0), R2(-0.3, 0.3), R2(0.35, 0.55), r * 0.35, r * R2(1.0, 1.5), { heat: 0.9, drag: 1.0, buoy: 1.2, small: true }); }
      burnSmokeAcc += h * 5; while (burnSmokeAcc >= 1) { burnSmokeAcc--; smoke(x + R2(-0.3, 0.3) * r, 0.9 + r, z + R2(-0.3, 0.3) * r, R2(-0.2, 0.2), R2(0.8, 1.2), R2(-0.2, 0.2), R2(0.9, 1.4), r * 0.7, r * 1.9); }
    },
    /** Advance and draw. Call once per rendered frame. `dt` real seconds. */
    update(dt, pxPerUnit = 600) {
      time += dt; U.uTime.value = time; EU.uPx.value = pxPerUnit;
      nPuff = 0;
      for (let i = 0; i < NF; i++) {
        const p = puffs[i]; const k = i * 3, d = i * 4;
        if (p.life <= 0) { fl.dat.array[d + 1] = 0; continue; }
        p.life -= dt; if (p.life <= 0) { fl.dat.array[d + 1] = 0; continue; }
        const age = 1 - p.life / p.max; nPuff++;
        const dr = Math.exp(-p.drag * dt); p.vx *= dr; p.vz *= dr; p.vy = p.vy * dr + (p.buoy + age * 2.2) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const size = p.s0 + (p.s1 - p.s0) * Math.pow(age, 0.5);
        fl.pos.array[k] = p.x; fl.pos.array[k + 1] = p.y + size * 0.3; fl.pos.array[k + 2] = p.z; fl.dat.array[d] = age; fl.dat.array[d + 1] = size; fl.dat.array[d + 2] = p.seed; fl.dat.array[d + 3] = p.heat;
      }
      nSmoke = 0;
      for (let i = 0; i < NS; i++) {
        const p = smokes[i], k = i * 3, d = i * 4;
        if (p.life <= 0) { sm.dat.array[d + 1] = 0; continue; }
        p.life -= dt; if (p.life <= 0) { sm.dat.array[d + 1] = 0; continue; }
        const age = 1 - p.life / p.max; nSmoke++; const dr = Math.exp(-0.9 * dt); p.vx *= dr; p.vz *= dr; p.vy += 0.5 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        sm.pos.array[k] = p.x; sm.pos.array[k + 1] = p.y; sm.pos.array[k + 2] = p.z; sm.dat.array[d] = age; sm.dat.array[d + 1] = p.s0 + (p.s1 - p.s0) * Math.sqrt(age); sm.dat.array[d + 2] = p.seed; sm.dat.array[d + 3] = 1;
      }
      for (let i = 0; i < NE; i++) {
        const p = embers[i], k = i * 3;
        if (p.life <= 0) { eSize.array[i] = 0; eAge.array[i] = 1; continue; }
        p.life -= dt; if (p.life <= 0) { eSize.array[i] = 0; continue; }
        p.vy -= 6 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.05) { p.y = 0.05; p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
        ePos.array[k] = p.x; ePos.array[k + 1] = p.y; ePos.array[k + 2] = p.z; eSize.array[i] = 0.07; eAge.array[i] = 1 - p.life / p.max;
      }
      fl.pos.needsUpdate = fl.dat.needsUpdate = sm.pos.needsUpdate = sm.dat.needsUpdate = ePos.needsUpdate = eAge.needsUpdate = eSize.needsUpdate = true;
      for (const sc of scorches) {
        if (sc.life <= 0) continue; sc.life -= dt; if (sc.life <= 0) { sc.a.visible = sc.b.visible = false; continue; }
        const t = 1 - sc.life / sc.max; sc.a.material.opacity = Math.min(1, t * 12) * Math.min(1, sc.life / 2.5) * 0.85; sc.b.material.opacity = Math.max(0, 1 - t * 5) * Math.min(1, t * 15) * 0.9;
        if (t > 0.2) sc.b.visible = false;
      }
      flick = 0.75 + 0.15 * Math.sin(time * 13) + 0.1 * Math.sin(time * 27.3) + Math.random() * 0.08;
      light.position.set(lx, 1.4, lz); light.intensity += ((lightOn ? 18 * flick : 0) - light.intensity) * Math.min(1, dt * 14); lightOn = 0;
    },
    /** Total on-screen area, in pixels, of the live flame and smoke quads (what the GPU has to shade, before the shader throws the corners away): for the performance check. */
    coverage(cam, pxPerUnit) {
      const v = new THREE.Vector3(); let f = 0, m = 0; cam.updateMatrixWorld(); const inv = cam.matrixWorldInverse;
      for (const [pool, arrs, isFlame] of [[puffs, fl, true], [smokes, sm, false]]) pool.forEach((p, i) => { if (p.life <= 0) return; v.set(arrs.pos.array[i * 3], arrs.pos.array[i * 3 + 1], arrs.pos.array[i * 3 + 2]).applyMatrix4(inv); const side = arrs.dat.array[i * 4 + 1] * pxPerUnit / Math.max(0.5, -v.z); if (isFlame) f += side * side; else m += side * side; });
      return { flamePx: Math.round(f), smokePx: Math.round(m) };
    },
    /** How many puffs and smoke quads are alive (for the performance check). */
    get counts() { return { flames: nPuff, smoke: nSmoke }; },
    clear() { for (const p of puffs) p.life = 0; for (const p of smokes) p.life = 0; for (const p of embers) p.life = 0; for (const s of scorches) { s.life = 0; s.a.visible = s.b.visible = false; } lightOn = 0; },
  };
}
