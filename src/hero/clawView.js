// Claw marks flashing across the hero when a critter lands a hit: three slashes at the hero's screen position, turned the way the hit came from.
// The animation is CSS; this only places and restarts it.
import * as THREE from 'three';
import { $ } from './page.js';

export function createClawView(camera) {
  const el = $('#claw'), _v = new THREE.Vector3(); let flip = 1;
  return {
    /** player: {x, y} on the ground; dx, dz: the direction the hit pushed the hero (away from the critter) */
    slash(player, dx, dz) {
      _v.set(player.x, 0.9, player.y).project(camera);
      const x = Math.round((_v.x * 0.5 + 0.5) * innerWidth), y = Math.round((-_v.y * 0.5 + 0.5) * innerHeight);
      const deg = Math.round(Math.atan2(dx, -dz) * 180 / Math.PI * 0.35) + 20 * flip; flip = -flip;      // a slash across the body, tilted a little with the hit
      el.style.transform = `translate(${x}px,${y}px) rotate(${deg}deg)`;
      el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    },
  };
}
