// The hero's pistol, from the supplied gun pack (src/assets/weapons/guns_low_poly.glb, the "MSR" pistol cut out by tools/extract-gun.py).
// It rides on the rig's gun bone exactly like the crate SMG does (torso space, see smgModel.js), held by both hands.
// In the file the gun is lying on its side: the slide runs along +z (muzzle at +z), the grip hangs toward +x, the thickness is y.
import * as THREE from 'three';
import { toon } from '../engine/stage.js';

export const PISTOL = {
  length: 1.0,                     // how long the gun is once scaled (the file is 1.7 units long)
  grip: { x: 0, y: 0.7, z: 0.48 }, // where the hands hold it, in torso space: the authored right hand sits here
};
const SUPPORT = { x: 0.13, y: -0.02, z: 0.1 };   // the free hand, relative to the gripping hand (+x is the character's left)

export function buildPistol(asset) {
  let src = null; asset.traverse(o => { if (o.isMesh && !src) src = o; });
  const geo = src.geometry.clone(); geo.rotateZ(-Math.PI / 2);              // grip down, slide up, muzzle still +z
  geo.computeBoundingBox(); const bb = geo.boundingBox, len = bb.max.z - bb.min.z, k = PISTOL.length / len;
  const body = new THREE.Mesh(geo, toon('#ffffff', { map: src.material.map, emissive: '#ffffff', emissiveMap: src.material.map, emissiveIntensity: 0.55 }));      // the gun's own colours come from its palette texture
  body.castShadow = true; body.scale.setScalar(k);
  const L = len * k, H = (bb.max.y - bb.min.y) * k;
  // the hand wraps the grip, which is the lower part of the back half: put that point on the authored hand
  const gx = 0, gy = bb.min.y * k + H * 0.36, gz = bb.min.z * k + L * 0.26;
  body.position.set(-gx, -gy, -gz);
  const slideTop = bb.max.y * k - gy, tip = bb.max.z * k - gz;
  const rock = new THREE.Group(), group = new THREE.Group(); rock.add(body); group.add(rock);       // rock: pitches the whole gun for the kick and the reload
  const hand = new THREE.Group(); hand.position.set(PISTOL.grip.x, PISTOL.grip.y, PISTOL.grip.z); hand.add(group);
  // a flash of light and a magazine that drops out during the reload
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.26, 0.17), toon('#2c343a', {})); mag.castShadow = true; mag.visible = false; rock.add(mag);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, slideTop - 0.075, tip); rock.add(muzzle);     // the bore sits just under the top of the slide; the muzzle rides the gun's kick
  const support = new THREE.Object3D(); support.position.set(SUPPORT.x, SUPPORT.y, SUPPORT.z); rock.add(support);      // where the free (left) hand wraps round the grip
  const state = { kick: 0, rl: -1 };
  return {
    group: hand, rock, mag, muzzle, muzzleReach: PISTOL.grip.z + tip, support, length: L, height: H,
    kick() { state.kick = 1; },
    setVisible(v) { hand.visible = v; },
    /** rl: reload progress 0..1 (or -1). The gun tips up, the magazine drops out of the grip and a fresh one is pushed in. */
    update(dt, rl) {
      state.kick = Math.max(0, state.kick - dt * 12); state.rl = rl;
      const up = rl < 0 ? 0 : Math.sin(Math.min(1, rl * 1.15) * Math.PI);
      rock.rotation.x = -state.kick * 0.28 - up * 0.7; rock.rotation.z = up * 0.35; rock.position.z = -state.kick * 0.06;
      mag.visible = rl > 0.12 && rl < 0.62;
      if (mag.visible) { const t = (rl - 0.12) / 0.5; mag.position.set(0, -0.35 - Math.max(0, 1 - Math.abs(t - 0.5) * 2.2) * 0.0 - t * 0.5, -0.05); mag.rotation.z = t * 1.6; }
    },
  };
}
