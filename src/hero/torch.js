// The hero's torch: a handle from the supplied torch.fbx (converted once into src/assets/torch.json: 668 triangles, normalised to 1 unit long, base at the origin, pointing up),
// a flickering flame of small glowing cubes, and the one warm light of the void stage. It rides on the hero's torso, held out on the side opposite the gun.
import * as THREE from 'three';
import TORCH from '../assets/torch.json';
import { toon, facet } from '../engine/stage.js';

const b64 = (x, T) => { const a = atob(x), u = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) u[i] = a.charCodeAt(i); return new T(u.buffer); };
const LEN = 1.15;                                    // handle length in world units (the hero is about 1.3 wide)

export function createTorch() {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(b64(TORCH.pos, Float32Array), 3));
  const group = new THREE.Group(), tilt = new THREE.Group(); group.add(tilt);
  const handle = new THREE.Mesh(facet(g), toon('#6b4a2e')); handle.scale.setScalar(LEN); handle.castShadow = true; tilt.add(handle);
  const flame = new THREE.Group(); flame.position.y = LEN; tilt.add(flame);
  const cube = new THREE.BoxGeometry(1, 1, 1), hot = new THREE.MeshBasicMaterial({ color: '#ffd27a' }), warm = new THREE.MeshBasicMaterial({ color: '#ff8a2a' });
  const bits = Array.from({ length: 9 }, (_, i) => { const m = new THREE.Mesh(cube, i < 4 ? hot : warm); m.userData = { ph: Math.random() * 6.28, sp: 1.6 + Math.random() * 1.8, r: 0.05 + Math.random() * 0.07, sz: 0.1 + Math.random() * 0.1 }; flame.add(m); return m; });
  const light = new THREE.PointLight('#ff9a3c', 170, 34, 1.4); light.position.y = LEN + 0.35; tilt.add(light);       // the only light in the void
  group.position.set(-0.66, 0.85, 0.3); tilt.rotation.set(0.35, 0, 0.18);                                         // out to the side, leaning a little forward
  group.visible = false;
  let t = 0, base = 170;
  return {
    group, light,
    setOn(on, strength = 170) { group.visible = on; base = strength; },
    update(dt) {
      if (!group.visible) return; t += dt;
      for (const m of bits) { const u = m.userData, k = (t * u.sp + u.ph) % 1; m.position.set(Math.sin(t * 7 + u.ph) * u.r * (1 - k), 0.06 + k * 0.5, Math.cos(t * 6 + u.ph) * u.r * (1 - k)); m.scale.setScalar(u.sz * (1 - k * 0.8)); m.rotation.set(k * 4, k * 3, 0); }
      light.intensity = base * (0.9 + Math.sin(t * 13) * 0.04 + Math.sin(t * 5.3 + 1) * 0.06 + Math.sin(t * 31) * 0.02);
    },
  };
}
