// The grenades in flight: a dark green ball that arcs up and comes down where it will burst, with a small smoke trail.
import * as THREE from 'three';
import { toon } from '../engine/stage.js';

export function createGrenadeView(scene) {
  const group = new THREE.Group(); scene.add(group); const pool = [];
  const geo = new THREE.SphereGeometry(0.2, 10, 8), mat = toon('#4f6b3a'), pin = toon('#d9463e');
  const get = i => { if (!pool[i]) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; const c = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), pin); c.position.y = 0.2; m.add(c); group.add(m); pool[i] = m; } return pool[i]; };
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48), new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, depthWrite: false, side: THREE.DoubleSide })), disc = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: '#ff8a2a', transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }));
  for (const m of [ring, disc]) { m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 2; group.add(m); }
  return {
    /** list: GrenadeSim.list. Height follows how far along its flight each grenade is. */
    update(list, t) {
      list.forEach((g, i) => { const m = get(i), k = Math.min(1, g.traveled / g.range); m.visible = true; m.position.set(g.x, 0.5 + Math.sin(k * Math.PI) * 1.6, g.y); m.rotation.set(t * 9, t * 6, 0); });
      for (let i = list.length; i < pool.length; i++) pool[i].visible = false;
    },
    /** The landing ring: where the grenade will come down, as big as the blast (radius 0 hides it). */
    marker(x, z, radius, t) {
      if (radius <= 0) { ring.visible = disc.visible = false; return; }
      ring.visible = disc.visible = true; ring.position.set(x, 0.07, z); disc.position.set(x, 0.065, z); const k = 1 + 0.04 * Math.sin(t * 8); ring.scale.setScalar(radius * k); disc.scale.setScalar(radius); ring.material.opacity = 0.85 + 0.15 * Math.sin(t * 8);
    },
    clear() { for (const m of pool) m.visible = false; ring.visible = disc.visible = false; },
  };
}
