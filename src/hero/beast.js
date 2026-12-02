// Beast mode looks: one transformation per hero, all driven by the same few inputs so hero.js stays generic.
//   Marshmallow  toasts, bursts into flames (the supplied fire sprite sheet) and puffs up: a marshmallow on fire, as marshmallows tend to end up.
//   Gumdrop      cycles through the Pac-Man ghost colours, then goes frightened blue and white as beast mode runs out.
//   Sprout       grows bark, roots and a leafy canopy: it becomes a tree.
// createBeast(design, fx, hero) returns { size, update(dt, t, b, warn, ctx) }:
//   b     0..1 transformation progress, springy (it can overshoot 1 for a pop), so everything below clamps what must not overshoot
//   warn  true for the last few seconds, so the look can tell you it is about to wear off
//   size  how much bigger the whole hero gets at b = 1 (scales the root, so the arms and gun grow with it)
import * as THREE from 'three';
import { toon, paintCanvas, shade, facet, R2, clamp } from '../engine/stage.js';
import fireUrl from '../assets/fx/fire_loop_8x4.webp';

const sat = v => clamp(v, 0, 1);
const ease = v => { v = sat(v); return v * v * (3 - 2 * v); };
/** a painted, self-lit material like the hero bodies use: the texture carries the shading */
const selfLit = (map, o = {}) => toon('#ffffff', { map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.5, ...o });
/** a shell mesh just over an existing one: fades in over it, so the transformation blends instead of snapping */
function overlay(src, material, grow = 1.012) {
  const m = new THREE.Mesh(src.geometry, material);
  m.position.copy(src.position); m.rotation.copy(src.rotation); m.scale.copy(src.scale).multiplyScalar(grow);
  material.transparent = true; material.opacity = 0; material.polygonOffset = true; material.polygonOffsetFactor = -2; material.polygonOffsetUnits = -2;
  m.visible = false; m.renderOrder = 2; src.parent.add(m); return m;
}
const world = (hero, x, y, z, out = {}) => { const s = hero.root.scale.x; out.x = hero.root.position.x + x * s; out.y = y * s; out.z = hero.root.position.z + z * s; return out; };

/* ---------------------------------------------------------------- Marshmallow: toasted and on fire */
let fireImg = null;
function fireTexture() {                       // every flame owns a texture (its own frame offset) but they all share one decoded image
  if (!fireImg) { fireImg = new Image(); fireImg.src = fireUrl; }
  const t = new THREE.Texture(fireImg); t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(1 / 8, 1 / 4);
  if (fireImg.complete && fireImg.naturalWidth) t.needsUpdate = true; else fireImg.addEventListener('load', () => { t.needsUpdate = true; });
  return t;
}
const toastTexture = () => paintCanvas(256, 256, (g, w, h) => {
  const gr = g.createLinearGradient(0, h, 0, 0);                // canvas top is the top of the cube: charred up there, golden toward the bottom
  gr.addColorStop(0, '#e8b05c'); gr.addColorStop(0.4, '#c9843a'); gr.addColorStop(0.75, '#7a431f'); gr.addColorStop(1, '#2b170d');
  g.fillStyle = gr; g.fillRect(0, h * 0, w, h); g.lineCap = 'round';
  for (let i = 0; i < 260; i++) { const x = R2(0, w), y = R2(0, h), len = R2(8, 22); g.lineWidth = R2(2.5, 6); g.strokeStyle = Math.random() < 0.5 ? 'rgba(255,220,150,.10)' : 'rgba(20,6,0,.16)'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + R2(-8, 8), y - len / 2, x + R2(-6, 6), y - len); g.stroke(); }
  for (let i = 0; i < 9; i++) { const x = R2(0, w), y = R2(0, h * 0.8), r = R2(10, 26), s = g.createRadialGradient(x, y, 1, x, y, r); s.addColorStop(0, 'rgba(15,6,2,.8)'); s.addColorStop(1, 'rgba(15,6,2,0)'); g.fillStyle = s; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
});
const glowTexture = () => paintCanvas(128, 128, (g, w, h) => { const s = g.createRadialGradient(64, 64, 2, 64, 64, 62); s.addColorStop(0, 'rgba(255,190,80,.95)'); s.addColorStop(0.5, 'rgba(255,110,30,.4)'); s.addColorStop(1, 'rgba(255,80,0,0)'); g.fillStyle = s; g.fillRect(0, 0, w, h); }, { repeat: false });

function marshmallow(d, fx, hero) {
  const cube = d.body.children[0], toast = overlay(cube, selfLit(toastTexture()), 1.014);
  const flames = [[0, 1.5, 0.12, 1, 0], [-0.42, 1.42, -0.3, 0.85, 9], [0.42, 1.42, -0.26, 0.9, 17], [-0.6, 1.0, 0.18, 0.7, 4], [0.6, 1.0, 0.2, 0.72, 22]].map(([x, y, z, k, f0]) => {
    const map = fireTexture(), sp = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 }));
    sp.center.set(0.5, 0.04); sp.position.set(x, y, z); sp.visible = false; sp.renderOrder = 3; d.body.add(sp); return { sp, map, k, f: f0, base: new THREE.Vector3(x, y, z) };
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.05; glow.visible = false; hero.root.add(glow);
  // the flamethrower: a nozzle on the end of the machine gun and a fuel tank on its back (the fire itself is main.js, from the muzzle)
  const nozzle = new THREE.Group(); nozzle.visible = false; nozzle.rotation.x = Math.PI / 2; hero.guns.mg.muzzle.add(nozzle);      // on the machine gun's muzzle (torso space: z is forward, the pipe points along its own y)
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.36, 10), toon('#3a3f48')); pipe.position.y = 0.1; const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 10), toon('#d9463e')); rim.position.y = 0.3;
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 10), new THREE.MeshBasicMaterial({ color: '#ffb347' })); tip.position.y = 0.34; nozzle.add(pipe, rim, tip);
  const tank = new THREE.Group(); tank.visible = false; tank.position.set(0, 0.95, -0.72); d.body.add(tank);
  const can = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.5, 6, 12), toon('#d9463e')); can.castShadow = true; const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 8), toon('#3a3f48')); cap.position.y = 0.5; tank.add(can, cap);
  const ant = d.accessory; let ember = 0, smoke = 0; const w = {};
  return {
    size: 1.25,
    update(dt, t, b, warn, ctx) {
      const bc = sat(b), live = bc > 0.02;
      toast.visible = live; toast.material.opacity = bc * (warn ? 0.7 + 0.3 * Math.sin(t * 16) : 1);
      d.body.scale.set(1 + 0.05 * bc * Math.sin(t * 7), 1 + 0.06 * bc * Math.sin(t * 7 + 1), 1 + 0.05 * bc * Math.sin(t * 7));       // puffing up, like it is cooking
      glow.visible = live; glow.material.opacity = bc * (warn ? 0.35 + 0.25 * Math.sin(t * 18) : 0.8 + 0.1 * Math.sin(t * 9)); glow.scale.setScalar(0.8 + 0.4 * ease(bc));
      for (const fl of flames) {
        fl.sp.visible = live;
        fl.f += dt * 24; const i = Math.floor(fl.f) % 32; fl.map.offset.set((i % 8) / 8, 1 - (Math.floor(i / 8) + 1) / 4);
        const flick = warn ? (0.25 + 0.75 * Math.abs(Math.sin(t * 15 + fl.k * 3))) * 0.55 : 1 + 0.08 * Math.sin(t * 11 + fl.k * 5);   // sputtering as it dies out
        const s = fl.k * 1.7 * ease(bc) * flick; fl.sp.scale.set(s * 0.62, s * 1.24, 1); fl.sp.material.opacity = sat(bc * 1.3);
        fl.sp.position.set(fl.base.x + Math.sin(t * 3 + fl.k) * 0.02, fl.base.y, fl.base.z);
      }
      nozzle.visible = bc > 0.4; tip.material.color.set(Math.sin(t * 25) > 0 ? '#ffb347' : '#fff2a8'); tank.visible = live; tank.scale.setScalar(ease(bc * 1.5));
      if (ant) ant.rotation.z += Math.sin(t * 20) * 0.02 * bc;                                   // the antenna shivers in the heat
      if (live) {
        ember -= dt; if (ember <= 0) { ember = warn ? 0.14 : 0.05; const a = R2(0, 6.28), r = R2(0.1, 0.6); world(hero, Math.cos(a) * r, R2(1.2, 1.7), Math.sin(a) * r, w);
          fx.emit(w.x, w.y, w.z, R2(-0.5, 0.5), R2(1.6, 3.2), R2(-0.5, 0.5), R2(0.5, 0.9), R2(0.035, 0.07), Math.random() < 0.5 ? '#ffb347' : '#ff7a2a', { g: -1, op: 1 }); }
        smoke -= dt; if (smoke <= 0) { smoke = 0.12; world(hero, R2(-0.3, 0.3), 1.8, R2(-0.3, 0.3), w); fx.emit(w.x, w.y, w.z, R2(-0.3, 0.3), R2(0.8, 1.4), R2(-0.3, 0.3), R2(0.9, 1.4), R2(0.14, 0.24), '#6d655f', { grow: 2.6, op: warn ? 0.55 : 0.28 }); }
      }
    },
  };
}

/* ---------------------------------------------------------------- Gumdrop: the Pac-Man ghost palette */
const GHOSTS = ['#ff3b30', '#ff8fd0', '#35e6ff', '#ffa233'].map(c => new THREE.Color(c));      // Blinky, Pinky, Inky, Clyde
const FRIGHT = new THREE.Color('#2336ff'), WHITE = new THREE.Color('#ffffff');
const neutralBlob = () => paintCanvas(256, 256, (g, w, h) => {      // same fuzz as the pink body but nearly white, so the colour set on the material shows true
  const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, '#d9d9d9'); gr.addColorStop(0.5, '#f4f4f4'); gr.addColorStop(1, '#ffffff'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.lineCap = 'round';
  for (let i = 0; i < 360; i++) { const x = R2(0, w), y = R2(0, h), len = R2(8, 20); g.lineWidth = R2(2.5, 5); g.strokeStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.35)' : 'rgba(40,40,70,.09)'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + R2(-8, 8), y - len / 2, x + R2(-6, 6), y - len); g.stroke(); }
});

function gumdrop(d, fx, hero) {
  const dome = d.body.children[0], mat = selfLit(neutralBlob()), shell = overlay(dome, mat, 1.012), tint = new THREE.Color(), feetMats = d.feet.map(f => f.material);
  const feetBase = feetMats.map(m => m.color.clone()); let sparkle = 0; const w = {};
  return {
    size: 1.15,
    update(dt, t, b, warn) {
      const bc = sat(b), live = bc > 0.02;
      shell.visible = live; mat.opacity = bc;
      if (warn) tint.copy(Math.sin(t * 14) > 0 ? FRIGHT : WHITE);                                // frightened ghost: blue, flashing white as it wears off
      else { const p = (t * 1.1) % GHOSTS.length, i = Math.floor(p), k = p - i; tint.copy(GHOSTS[i]).lerp(GHOSTS[(i + 1) % GHOSTS.length], ease(k * 1.6 - 0.6)); }   // hold each ghost colour, then slide to the next
      mat.color.copy(tint); mat.emissive.copy(tint);
      feetMats.forEach((m, i) => m.color.copy(feetBase[i]).lerp(tint, bc * 0.85));
      d.body.scale.set(1 - 0.03 * bc * Math.sin(t * 6), 1 + 0.045 * bc * Math.sin(t * 6), 1 - 0.03 * bc * Math.sin(t * 6));       // an eager little bounce
      if (live) { sparkle -= dt; if (sparkle <= 0) { sparkle = 0.045; const a = R2(0, 6.28); world(hero, Math.cos(a) * 0.65, R2(0.3, 1.5), Math.sin(a) * 0.65, w); fx.emit(w.x, w.y, w.z, Math.cos(a) * 0.5, R2(0.2, 1), Math.sin(a) * 0.5, R2(0.35, 0.6), R2(0.04, 0.08), '#' + tint.getHexString(), { op: 0.9 }); } }
    },
  };
}

/* ---------------------------------------------------------------- Sprout: becomes a tree */
const barkTexture = () => paintCanvas(256, 256, (g, w, h) => {
  g.fillStyle = '#8a5a32'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
  for (let i = 0; i < 70; i++) { const x = R2(0, w), y = R2(-20, h), len = R2(40, 120); g.lineWidth = R2(3, 8); g.strokeStyle = Math.random() < 0.55 ? 'rgba(52,28,12,.45)' : 'rgba(200,150,90,.28)'; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + R2(-10, 10), y + len / 2, x + R2(-8, 8), y + len); g.stroke(); }
  for (let i = 0; i < 4; i++) { const x = R2(30, w - 30), y = R2(30, h - 30); g.fillStyle = 'rgba(40,20,8,.55)'; g.beginPath(); g.ellipse(x, y, R2(8, 14), R2(12, 20), 0, 0, 7); g.fill(); }
});

function sprout(d, fx, hero) {
  const bean = d.body.children[0], bark = overlay(bean, selfLit(barkTexture()), 1.014), sprig = d.accessory;
  const canopy = new THREE.Group(); canopy.position.set(0, 1.95, 0); canopy.visible = false; d.body.add(canopy);
  const greens = ['#3f9a52', '#4fc46a', '#6bd47a', '#2f8a48'], blobs = [[0, 0.78, 0, 0.78], [-0.52, 0.42, 0.12, 0.6], [0.5, 0.45, -0.05, 0.62], [0.05, 0.38, -0.5, 0.58], [-0.1, 0.4, 0.5, 0.5], [0.25, 1.22, 0.1, 0.5]].map(([x, y, z, r], i) => {
    const m = new THREE.Mesh(facet(new THREE.IcosahedronGeometry(1, 1)), toon(greens[i % 4])); m.castShadow = true; m.position.set(x, y, z); m.userData = { r, x, y, z, i }; canopy.add(m); return m;
  });
  const rootMat = toon('#7a4a26'), roots = [0, 1, 2, 3, 4].map(i => {
    const a = i / 5 * Math.PI * 2 + 0.5, m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), rootMat); m.scale.set(1.6, 0.4, 0.7); m.castShadow = true;
    m.userData = { a, r: 0.62 }; m.position.set(Math.cos(a) * 0.62, 0.05, Math.sin(a) * 0.62); m.rotation.y = -a; m.visible = false; d.body.add(m); return m;
  });
  let leaf = 0; const w = {};
  return {
    size: 1.2,
    update(dt, t, b, warn, ctx) {
      const bc = sat(b), live = bc > 0.02;
      bark.visible = live; bark.material.opacity = ease(bc * 1.5);
      if (sprig) { sprig.visible = bc < 0.3; sprig.scale.setScalar(1 - ease(bc * 3.5)); }               // the sprout seeds the tree and is gone
      canopy.visible = bc > 0.12;
      const grow = ease((b - 0.15) / 0.85), shiver = warn ? Math.sin(t * 26) * 0.05 : 0;
      canopy.position.y = 1.95 + 0.05 * Math.sin(t * 2.2) * bc; canopy.rotation.z = (ctx.lx ?? 0) * -0.02 + shiver; canopy.rotation.x = (ctx.lz ?? 0) * 0.02;
      for (const m of canopy.children) {                                // each blob pops in a beat after the last, so the crown billows out
        const u = m.userData, k = clamp((b - 0.15 - u.i * 0.05) / 0.5, 0, 1.25), pop = k < 1 ? ease(k) : 1 + Math.sin((k - 1) * 12) * 0.04;
        const s = u.r * pop * (warn ? 0.85 + 0.1 * Math.sin(t * 12 + u.i) : 1); m.scale.setScalar(Math.max(0.0001, s)); m.position.set(u.x * pop, u.y * (0.4 + 0.6 * pop), u.z * pop);
      }
      roots.forEach(r => { r.visible = live; r.scale.set(1.6 * ease(bc * 1.4), 0.4 * ease(bc * 1.4), 0.7 * ease(bc * 1.4)); });
      if (grow > 0.3) {
        leaf -= dt; if (leaf <= 0) { leaf = warn ? 0.06 : 0.22; world(hero, R2(-0.9, 0.9), 2.4 + R2(0, 0.7), R2(-0.9, 0.9), w);
          fx.emit(w.x, w.y, w.z, R2(-0.4, 0.4), R2(-0.2, 0.3), R2(-0.4, 0.4), R2(0.9, 1.5), R2(0.05, 0.09), Math.random() < 0.5 ? '#6bd47a' : '#3f9a52', { g: 1.6, op: 0.95 }); }   // leaves drift down; many more as it wears off
      }
    },
  };
}

/* ---------------------------------------------------------------- angrier, for every hero: slanted brows, narrowed eyes, a little shudder */
function angry(d) {
  const brows = d.blink.map(eye => {
    const r = (eye.geometry.parameters?.radius ?? 0.15) * Math.max(eye.scale.x, eye.scale.y) * 1.0, side = Math.sign(eye.position.x) || 1;
    const m = new THREE.Mesh(new THREE.BoxGeometry(r * 2.6, r * 0.55, r * 0.5), new THREE.MeshBasicMaterial({ color: '#2a1020' }));
    m.position.set(eye.position.x, eye.position.y + r * 1.55, eye.position.z + r * 0.25); m.rotation.z = side * 0.5; m.visible = false; eye.parent.add(m);
    return { m, eye, side, r };
  });
  return (t, b) => {
    const bc = sat(b), a = ease(bc * 1.4);
    for (const { m, eye, side, r } of brows) {
      m.visible = bc > 0.04; m.scale.set(a, a * (1 + 0.15 * Math.sin(t * 9 + side)), 1); m.rotation.z = side * (0.5 + 0.08 * Math.sin(t * 9));
      m.position.y = eye.position.y + r * (1.55 - 0.25 * a);                                  // the brows drop down into a frown
      eye.userData.base ??= eye.userData.sy ?? eye.scale.y; eye.userData.sy = eye.userData.base * (1 - 0.3 * a);   // narrowed eyes (hero.js reads sy for blinking)
    }
    d.body.position.x = Math.sin(t * 38) * 0.012 * a;                                         // a seething tremble
  };
}

const MAKERS = { gumdrop, sprout, marshmallow };
export function createBeast(design, fx, hero) {
  const base = (MAKERS[design.key] ?? (() => ({ size: 1.2, update() {} })))(hero.d, fx, hero), mad = angry(hero.d);
  return { size: base.size, update(dt, t, b, warn, ctx) { base.update(dt, t, b, warn, ctx); mad(t, b); } };
}
