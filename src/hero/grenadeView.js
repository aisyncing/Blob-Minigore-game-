// The grenades in flight: a dark green ball that arcs up and comes down where it will burst, with a small smoke trail.
import * as THREE from 'three';
import { toon } from '../engine/stage.js';

export function createGrenadeView(scene) {
  const group = new THREE.Group(); scene.add(group); const pool = [];
  const geo = new THREE.SphereGeometry(0.2, 10, 8), mat = toon('#4f6b3a'), pin = toon('#d9463e');
  const get = i => { if (!pool[i]) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; const c = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), pin); c.position.y = 0.2; m.add(c); group.add(m); pool[i] = m; } return pool[i]; };
  return {
    /** list: GrenadeSim.list. Height follows how far along its flight each grenade is. */
    update(list, t) {
      list.forEach((g, i) => { const m = get(i), k = Math.min(1, g.traveled / g.range); m.visible = true; m.position.set(g.x, 0.5 + Math.sin(k * Math.PI) * 1.6, g.y); m.rotation.set(t * 9, t * 6, 0); });
      for (let i = list.length; i < pool.length; i++) pool[i].visible = false;
    },
    clear() { for (const m of pool) m.visible = false; },
  };
}
