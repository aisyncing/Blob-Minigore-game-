// The arms, hands (the shotgun and shells are still in the file but no longer shown), authored in Blender (blender/*.py) and exported as one .glb that is embedded in the page.
import glb from '../assets/hero_rig.glb';
import meta from '../assets/hero_rig.json';
import smgGlb from '../assets/weapons/stylized_smg_mac10.glb';
import launcherGlb from '../assets/weapons/launcher.glb';
import flamethrowerGlb from '../assets/weapons/flamethrower.glb';
import bonfireGlb from '../assets/fx/bonfire_flames.glb';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { toon } from '../engine/stage.js';

export { meta };

export async function loadRig() {
  const buf = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength);
  const gltf = await new GLTFLoader().parseAsync(buf, '');
  let smg = null; try { smg = (await new GLTFLoader().parseAsync(smgGlb.buffer.slice(smgGlb.byteOffset, smgGlb.byteOffset + smgGlb.byteLength), '')).scene; } catch (e) { console.warn('SMG model not loaded', e); }
  const launcher = (await new GLTFLoader().parseAsync(launcherGlb.buffer.slice(launcherGlb.byteOffset, launcherGlb.byteOffset + launcherGlb.byteLength), '')).scene;      // the crate grenade launcher, from the supplied pack
  const flamethrower = (await new GLTFLoader().parseAsync(flamethrowerGlb.buffer.slice(flamethrowerGlb.byteOffset, flamethrowerGlb.byteOffset + flamethrowerGlb.byteLength), '')).scene;      // Marshmallow's beast weapon, supplied
  const bonfire = (await new GLTFLoader().parseAsync(bonfireGlb.buffer.slice(bonfireGlb.byteOffset, bonfireGlb.byteOffset + bonfireGlb.byteLength), '')).scene;      // the flames of the supplied bonfire model (tools/prune-glb.py): Marshmallow's beast mode sets him on fire with them
  return { scene: gltf.scene, clips: Object.fromEntries(gltf.animations.map(a => [a.name, a])), meta, smg, launcher, flamethrower, bonfire };
}

/** One independent copy of the rig for a hero. The sleeve takes the design's colour; everything else keeps the authored colours. */
export function cloneRig(rig, sleeveColor) {
  const root = SkeletonUtils.clone(rig.scene);
  root.traverse(o => {
    if (!o.isMesh) return;
    const src = o.material, m = toon(src.color.clone(), {}); m.name = src.name;
    if (src.name === 'sleeve') m.color.set(sleeveColor);
    o.material = m; o.castShadow = true; o.frustumCulled = false;
  });
  return root;
}
