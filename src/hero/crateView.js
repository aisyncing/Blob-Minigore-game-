// Airdrops in the world: the landing spot is marked on the ground from the moment the crate is announced, the crate comes down under a parachute,
// and once it has landed it stands there with a tall beam of light and the weapon it holds turning above it (the beam can be seen from far away).
import * as THREE from 'three';
import { toon } from '../engine/stage.js';
import { buildShotgun, buildLauncher } from './gunModels.js';

const wood = toon('#b8844a'), dark = toon('#6b4426'), gold = toon('#e8b84a'), white = toon('#f4ecd8'), red = toon('#d9463e');
function makeCrate() {
  const g = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.0, 1.15), wood); box.position.y = 0.5; box.castShadow = true; g.add(box);
  for (const [x, z, w, d] of [[0, 0.585, 1.2, 0.05], [0, -0.585, 1.2, 0.05], [0.585, 0, 0.05, 1.2], [-0.585, 0, 0.05, 1.2]]) { const s = new THREE.Mesh(new THREE.BoxGeometry(w, 1.02, d), dark); s.position.set(x, 0.5, z); g.add(s); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.04, 0.16), gold); c.position.set(sx * 0.57, 0.5, sz * 0.57); g.add(c); }
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 1.2), gold); lid.position.y = 1.0; g.add(lid);
  return g;
}
function makeChute() {
  const g = new THREE.Group(), canopy = new THREE.Mesh(new THREE.SphereGeometry(1.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon('#f4ecd8', { side: THREE.DoubleSide })); canopy.position.y = 3.2; canopy.scale.set(1, 0.7, 1); g.add(canopy);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, s = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.7, 1.5), i % 2 ? white : red); s.visible = false; g.add(s); }   // (stripes are painted by the canopy colour below)
  for (const [x, z] of [[0.55, 0.55], [-0.55, 0.55], [0.55, -0.55], [-0.55, -0.55]]) { const len = 2.4, l = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, len, 4), dark); l.position.set(x * 1.4, 2, z * 1.4); l.lookAt(x * 0.5, 1.1, z * 0.5); l.rotateX(Math.PI / 2); g.add(l); }
  return g;
}
const beamTex = (() => { const c = document.createElement('canvas'); c.width = 8; c.height = 128; const g = c.getContext('2d'), gr = g.createLinearGradient(0, 128, 0, 0); gr.addColorStop(0, 'rgba(255,220,120,.8)'); gr.addColorStop(1, 'rgba(255,220,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, 8, 128); return new THREE.CanvasTexture(c); })();

export function createCrateView(scene, rig = null) {
  const group = new THREE.Group(); scene.add(group); const views = new Map();
  function make(c) {
    const g = new THREE.Group(), crate = makeCrate(), chute = makeChute(); g.add(crate, chute);
    const marker = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.1, 40), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, depthWrite: false, side: THREE.DoubleSide })); marker.rotation.x = -Math.PI / 2; marker.position.y = 0.06; marker.renderOrder = 1;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, depthWrite: false, opacity: 0.18 })); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.05; disc.renderOrder = 1;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, 16, 16, 1, true), new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); beam.position.y = 8;
    // the weapon turning above a landed crate: both are built, and the one the crate holds right now is shown (it changes every few seconds)
    let icon = null, icons = null; if (rig) { icon = new THREE.Group(); icons = { shotgun: buildShotgun(rig.scene), launcher: buildLauncher(rig.launcher) }; for (const m of Object.values(icons)) { m.group.position.set(0, -0.66 * 0.8, -0.5 * 0.8); m.group.scale.setScalar(0.8); icon.add(m.group); } g.add(icon); }
    g.add(marker, disc, beam); group.add(g); g.position.set(c.x, 0, c.y); const v = { g, crate, chute, marker, disc, beam, icon, icons }; views.set(c.id, v); return v;
  }
  return {
    setVisible(vis) { group.visible = vis; },
    update(t, list) {
      const seen = new Set();
      for (const c of list) {
        seen.add(c.id); const v = views.get(c.id) || make(c), falling = c.state === 'falling', k = Math.min(1, c.t / c.fall);
        v.chute.visible = falling; v.crate.position.y = falling ? (1 - k) * (1 - k) * 26 : 0; v.chute.position.y = v.crate.position.y;
        v.chute.rotation.z = Math.sin(t * 3) * 0.06;
        const pulse = 0.7 + 0.3 * Math.sin(t * 8); v.marker.visible = v.disc.visible = falling; v.marker.scale.setScalar(1.7 - 0.5 * k); v.disc.scale.setScalar(1.7 - 0.5 * k); v.marker.material.opacity = pulse; v.disc.material.opacity = 0.12 + 0.14 * k;
        v.beam.visible = !falling; v.beam.material.opacity = 0.7 + 0.2 * Math.sin(t * 5);
        if (v.icons) { v.icons.shotgun.setVisible(c.contents === 'shotgun'); v.icons.launcher.setVisible(c.contents === 'launcher'); }
        if (v.icon) { v.icon.visible = !falling; v.icon.position.y = 2.0 + Math.sin(t * 3) * 0.12; v.icon.rotation.y = t * 1.4; }
        if (!falling && c.ttl) { /* a landed crate that is about to expire blinks */ }
      }
      for (const [id, v] of views) if (!seen.has(id)) { group.remove(v.g); views.delete(id); }
    },
    clear() { for (const [, v] of views) group.remove(v.g); views.clear(); },
  };
}
