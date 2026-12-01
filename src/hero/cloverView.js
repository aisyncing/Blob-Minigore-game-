// What clovers look like: pickups lying on the ground (bobbing, spinning, with a soft glow, blinking before they fade), and the clovers you
// are carrying, which circle the hero. That ring IS the beast-mode meter: there is no on-screen counter.
import * as THREE from 'three';
import { toon } from '../engine/stage.js';

const LEAF = new THREE.SphereGeometry(0.22, 12, 8), STEM = new THREE.CylinderGeometry(0.025, 0.035, 0.34, 6);
const GREEN = toon('#3fbf62'), LIGHT = toon('#8cf0a0'), STEMM = toon('#2f8a48');
function makeClover() {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4, leaf = new THREE.Mesh(LEAF, i === 0 ? LIGHT : GREEN); leaf.scale.set(1, 0.32, 0.8); leaf.position.set(Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2); leaf.rotation.y = -a; leaf.castShadow = true; g.add(leaf);
  }
  const stem = new THREE.Mesh(STEM, STEMM); stem.position.set(0.12, -0.12, 0.2); stem.rotation.z = 0.5; g.add(stem);
  return g;
}
function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  gr.addColorStop(0, 'rgba(160,255,170,.75)'); gr.addColorStop(1, 'rgba(120,255,150,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}

export function createCloverView(scene, maxHeld = 8) {
  const group = new THREE.Group(); scene.add(group);
  const glowTex = glowTexture(), pickups = new Map(), held = Array.from({ length: maxHeld }, () => { const m = makeClover(); m.visible = false; group.add(m); return m; });
  let prevMeter = 0, pulse = 0;
  return {
    setVisible(v) { group.visible = v; },
    /** list: dropped clovers; beast: the meter state; hero: { x, y } */
    update(dt, t, hero, list, beast) {
      const seen = new Set();
      for (const c of list) {
        seen.add(c.id); let p = pickups.get(c.id);
        if (!p) {
          const g = new THREE.Group(), body = makeClover(), glow = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
          glow.rotation.x = -Math.PI / 2; glow.position.y = 0.05; body.position.y = 0.55; g.add(glow, body); g.position.set(c.x, 0, c.y); group.add(g); p = { g, body, glow }; pickups.set(c.id, p);
        }
        const left = c.ttl - c.age, fade = Math.min(1, left / 1.5), blink = left < 3 && Math.floor(t * 8) % 2 === 0 ? 0.35 : 1;
        p.body.position.y = 0.55 + Math.sin(t * 3 + c.id) * 0.1; p.body.rotation.y = t * 1.6 + c.id; p.body.scale.setScalar(Math.max(0.01, fade) * (1 + 0.5 * Math.min(1, c.age / 0.25) ** 0 * 0)); p.body.visible = blink === 1 || fade > 0.05;
        p.glow.material.opacity = fade * blink * (0.7 + 0.3 * Math.sin(t * 4 + c.id)); p.glow.scale.setScalar(0.9 + 0.1 * Math.sin(t * 4 + c.id));
      }
      for (const [id, p] of pickups) if (!seen.has(id)) { group.remove(p.g); p.glow.material.dispose(); pickups.delete(id); }
      // the carried ones circle the hero
      if (beast.meter > prevMeter) pulse = 1; prevMeter = beast.meter; pulse = Math.max(0, pulse - dt * 3);
      const n = beast.active ? 0 : beast.meter;
      held.forEach((m, i) => {
        m.visible = i < n; if (!m.visible) return;
        const a = t * 2.4 + i * (Math.PI * 2 / Math.max(3, n));
        m.position.set(hero.x + Math.cos(a) * 1.25, 1.35 + Math.sin(t * 3 + i) * 0.08, hero.y + Math.sin(a) * 1.25); m.rotation.y = t * 3 + i; m.scale.setScalar(0.55 * (1 + pulse * 0.7));
      });
    },
    clear() { for (const [, p] of pickups) group.remove(p.g); pickups.clear(); },
  };
}
