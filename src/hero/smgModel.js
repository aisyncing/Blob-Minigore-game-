// The crate SMG, from the supplied model (src/assets/weapons/stylized_smg_mac10.glb). It rides on the rig's gun bone in place of the shotgun, so the
// arms keep their hold and the authored fire kick still moves it. Modelled in the hero's torso space (x left, y up, z forward, origin under the torso),
// scaled so the authored hands land on its grip and handguard. Only a slide that jumps back on every shot: no reload, the gun just runs dry.
import * as THREE from 'three';

const SCALE = 1.1, GRIP = { y: 0.66, z: 0.49 };      // the file is ~1.4 long with +x forward; the grip sits where the authored right hand is

/**
 * The matrix that carries torso-space coordinates into the local space of the authored `gunRoot` bone, whose axes were measured from the rig:
 * local x = -torso x, local y = torso z (forward), local z = torso y (up), origin at the bone's rest position (0, 0.712, 0.62).
 */
export function torsoToGunRoot() {
  const m = new THREE.Matrix4().set(-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1);
  return m.multiply(new THREE.Matrix4().makeTranslation(0, -0.712, -0.62));
}

export function buildSmg(asset) {
  asset.updateMatrixWorld(true);
  const group = new THREE.Group(), body = new THREE.Group(); group.add(body);
  const holder = name => {
    const g = new THREE.Group(); g.position.set(0, GRIP.y, GRIP.z); body.add(g);
    const src = asset.getObjectByName(name), part = src.clone(true); part.matrixAutoUpdate = false; part.matrix.copy(src.matrixWorld);   // the file keeps its own scale on parent nodes
    const m = new THREE.Group(); m.rotation.set(0, -Math.PI / 2, 0); m.scale.setScalar(SCALE); m.add(part); m.traverse(o => { if (o.isMesh) o.castShadow = true; }); g.add(m); return g;
  };
  holder('Base_Material_0'); holder('Trigger_Material_0'); holder('Mag_Material_0');       // the folded wire stock is left out: it would poke through the body
  const slide = holder('Bolt_Material_0');
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, GRIP.y + 0.19, GRIP.z + 0.65 * SCALE); body.add(muzzle);
  let kick = 0;
  return {
    group, muzzle, muzzleReach: muzzle.position.z,
    kick() { kick = 1; },
    setVisible(v) { group.visible = v; },
    update(dt) { kick = Math.max(0, kick - dt * 24); slide.position.z = GRIP.z - 0.045 * kick; },
  };
}
