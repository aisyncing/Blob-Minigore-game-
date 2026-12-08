// Draws the ground pickups (hearts): a little red heart that spins, bobs and blinks before it goes.
import * as THREE from 'three';
import { toon } from '../engine/stage.js';

const heartGeo = (() => {
  const s = new THREE.Shape(); s.moveTo(0, -0.5); s.bezierCurveTo(-0.9, 0.1, -0.5, 0.75, 0, 0.35); s.bezierCurveTo(0.5, 0.75, 0.9, 0.1, 0, -0.5);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.28, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 10 }); g.translate(0, 0, -0.14); return g;
})();
const heartMat = toon('#ff3b4e', { emissive: new THREE.Color('#7a0a18') });

export function createPickupView(scene) {
  const group = new THREE.Group(); scene.add(group); const views = new Map();
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ff8a96', transparent: true, opacity: 0.55, side: THREE.DoubleSide });
  return {
    clear() { for (const v of views.values()) group.remove(v.g); views.clear(); },
    update(list, t, life = 25) {
      const seen = new Set();
      for (const p of list) {
        seen.add(p.id); let v = views.get(p.id);
        if (!v) { const g = new THREE.Group(), m = new THREE.Mesh(heartGeo, heartMat); m.scale.setScalar(0.9); m.castShadow = true; const r = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 28), ringMat); r.rotation.x = -Math.PI / 2; r.position.y = 0.04; g.add(m, r); g.userData.m = m; group.add(g); v = { g, m }; views.set(p.id, v); }
        v.g.position.set(p.x, 0, p.y); v.m.position.y = 0.95 + Math.sin(t * 3 + p.id) * 0.12; v.m.rotation.y = t * 2.2 + p.id;
        v.g.visible = p.age < life - 5 || Math.floor(t * 8) % 2 === 0;            // blinks for the last five seconds
      }
      for (const [id, v] of views) if (!seen.has(id)) { group.remove(v.g); views.delete(id); }
    },
  };
}
