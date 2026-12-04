// The crate weapons, ridden on the rig's gun bone like the machine gun (torso space, see smgModel.js): the double-barrelled shotgun that was authored with the
// hero's arms in Blender (cut out of the rig as a plain mesh so a second copy can be held in the other hand) and the grenade launcher from the supplied gun pack
// (src/assets/weapons/guns_low_poly.glb, cut out by tools/extract-gun.py). Both return the same shape as buildSmg: { group, muzzle, muzzleReach, kick, setVisible, update }.
import * as THREE from 'three';
import { toon } from '../engine/stage.js';

const GRIP = { y: 0.66, z: 0.49 };        // where the authored right hand holds the gun (the same point smgModel.js uses)

function wrap(rockChildren, muzzlePos, reach, kickBack = 0.1, kickTip = 0.1) {
  const group = new THREE.Group(), rock = new THREE.Group(); group.position.set(0, GRIP.y, GRIP.z); group.add(rock);
  for (const c of rockChildren) rock.add(c);
  const muzzle = new THREE.Object3D(); muzzle.position.copy(muzzlePos); rock.add(muzzle);
  let kick = 0;
  return {
    group, rock, muzzle, muzzleReach: reach,
    kick() { kick = 1; },
    setVisible(v) { group.visible = v; },
    update(dt) { kick = Math.max(0, kick - dt * 9); rock.position.z = -kick * kickBack; rock.rotation.x = -kick * kickTip; },
  };
}

/** The authored double-barrel, as rigid meshes in torso space. `scene` is the loaded rig file (not a hero's copy). */
export function buildShotgun(scene) {
  scene.updateMatrixWorld(true);
  const parts = [];
  scene.traverse(o => {
    if (!o.isMesh || !/^(gunBarrels|gunStock)/.test(o.name)) return;
    const m = new THREE.Mesh(o.geometry, toon(o.material.color.clone(), {})); m.castShadow = true; m.matrixAutoUpdate = false; m.matrix.copy(o.matrixWorld);
    const holder = new THREE.Group(); holder.position.set(0, -GRIP.y, -GRIP.z); holder.add(m); parts.push(holder);    // the mesh stays in torso space; the gun's origin is the hand
  });
  const mb = scene.getObjectByName('muzzle'); const p = mb.getWorldPosition(new THREE.Vector3());
  return wrap(parts, new THREE.Vector3(0, p.y - GRIP.y, p.z - GRIP.z), p.z, 0.12, 0.12);
}

const LAUNCHER = { length: 1.7, grip: { back: 0.34, down: 0.3 } };
/** The grenade launcher: a revolver drum with a long barrel. In the file the barrel points along -z; it is turned to face +z like every other gun here. */
export function buildLauncher(asset) {
  let src = null; asset.traverse(o => { if (o.isMesh && !src) src = o; });
  const geo = src.geometry.clone(); geo.rotateY(Math.PI); geo.computeBoundingBox(); const bb = geo.boundingBox, k = LAUNCHER.length / (bb.max.z - bb.min.z);
  const body = new THREE.Mesh(geo, toon('#ffffff', { map: src.material.map, emissive: '#ffffff', emissiveMap: src.material.map, emissiveIntensity: 0.55 })); body.castShadow = true; body.scale.setScalar(k);
  const gz = bb.min.z * k + LAUNCHER.length * LAUNCHER.grip.back, gy = (bb.min.y + bb.max.y) / 2 * k - LAUNCHER.grip.down * 0;
  body.position.set(0, -gy - 0.0, -gz);
  return wrap([body], new THREE.Vector3(0, 0, bb.max.z * k - gz), GRIP.z + bb.max.z * k - gz, 0.14, 0.18);
}

const FLAME_HOLD = { down: 0.24, back: 0.22, out: 0.22 };      // lower, and further out to the character's right (torso -x); the hands are solved onto the gun (hero.js #sideHold) so it is always in them
const FRONT_HAND = { y: 66, z: -60 };           // where the free hand holds it: under the barrel, ahead of the tank (file units)
const FLAMETHROWER = { length: 1.6, grip: { y: 45, z: 150 }, muzzle: { y: 100, z: -214 } };      // the file is ~484 units long with the muzzle toward -z; these are points in file units: where the hand holds the pistol grip, and the front of the barrel where the fire comes out
/** The supplied flamethrower (src/assets/weapons/flamethrower.glb): a pistol grip, a barrel with a perforated muzzle, and a red fuel tank slung under it. It is turned to face +z like the other guns. */
export function buildFlamethrower(asset) {
  asset.updateMatrixWorld(true);
  const k = FLAMETHROWER.length / 484, body = new THREE.Group();
  asset.traverse(o => { if (!o.isMesh) return; const m = new THREE.Mesh(o.geometry, toon(o.material.color.clone(), {})); m.castShadow = true; m.matrixAutoUpdate = false; m.matrix.copy(o.matrixWorld); body.add(m); });
  body.rotation.y = Math.PI; body.scale.setScalar(k); body.position.set(0, -FLAMETHROWER.grip.y * k, FLAMETHROWER.grip.z * k);      // the grip point sits on the hand
  const my = (FLAMETHROWER.muzzle.y - FLAMETHROWER.grip.y) * k, mz = (-FLAMETHROWER.muzzle.z + FLAMETHROWER.grip.z) * k;
  const g = wrap([body], new THREE.Vector3(0, my, mz), GRIP.z - FLAME_HOLD.back + mz, 0.08, 0.06);
  g.group.position.set(-FLAME_HOLD.out, GRIP.y - FLAME_HOLD.down, GRIP.z - FLAME_HOLD.back);
  const support = new THREE.Object3D(); support.position.set(0, (FRONT_HAND.y - FLAMETHROWER.grip.y) * k, (-FRONT_HAND.z + FLAMETHROWER.grip.z) * k); g.rock.add(support); g.support = support; g.handsOnGun = true;          // measured against the hero's right hand: the grip point of the model sits ON the hand (lower and a little further back than the other guns' grip)
  return g;
}
