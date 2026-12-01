// Announcing where critters are about to arrive. Two cues, both on the ground, no text:
//   1. a glowing arc on a thin ring AROUND THE HERO, pointing at each open spawn area (so you know which way to look even when the area itself
//      is off screen), and for the ring pattern the whole ring lights up;
//   2. a soft red-orange disc with a pulsing rim over the spawn area itself.
// Both fade in as an area opens and out as it closes (src/game/spawn.js `halos`).
import * as THREE from 'three';

const AROUND = 2.15;       // radius of the ring round the hero

function discTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, 'rgba(255,70,50,0.10)'); gr.addColorStop(0.7, 'rgba(255,70,50,0.28)'); gr.addColorStop(1, 'rgba(255,70,50,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const flat = m => { m.rotation.x = -Math.PI / 2; m.renderOrder = 1; return m; };

export function createHaloView(scene, spawner, pool = 10) {
  const group = new THREE.Group(); group.visible = false; scene.add(group);
  const tex = discTexture(), discGeo = new THREE.CircleGeometry(1, 40), ringGeo = new THREE.RingGeometry(0.9, 1, 56), arcGeo = new THREE.RingGeometry(AROUND - 0.18, AROUND + 0.18, 24, 1, -0.45, 0.9), fullGeo = new THREE.RingGeometry(AROUND - 0.1, AROUND + 0.1, 64);
  const mat = (color, o = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, opacity: 0, side: THREE.DoubleSide, ...o });
  const base = flat(new THREE.Mesh(fullGeo, mat('#ff5a3c'))); base.visible = false; group.add(base);                 // the thin ring round the hero, there while anything is announced
  const slots = Array.from({ length: pool }, () => {
    const g = new THREE.Group(), disc = flat(new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0 }))), rim = flat(new THREE.Mesh(ringGeo, mat('#ff5a3c')));
    g.add(disc, rim); g.visible = false; group.add(g);
    const arcG = new THREE.Group(), arc = flat(new THREE.Mesh(arcGeo, mat('#ff7a4a'))); arcG.add(arc); arcG.visible = false; group.add(arcG);
    return { g, disc, rim, arcG, arc, halo: null };
  });
  return {
    setVisible(v) { group.visible = v; },
    update(player, now = spawner.wave.clock) {
      let ringOn = 0;
      for (const s of slots) if (s.halo && !spawner.halos.includes(s.halo)) { s.halo = null; s.g.visible = s.arcG.visible = false; }
      for (const h of spawner.halos) {
        let s = slots.find(q => q.halo === h); if (!s) { s = slots.find(q => !q.halo); if (!s) continue; s.halo = h; }
        const k = Math.min(1, (now - h.born) / 0.3) * Math.min(1, Math.max(0, (h.end - now) / 0.5)), pulse = 0.75 + 0.25 * Math.sin(now * 9);
        if (h.kind === 'ring') { ringOn = Math.max(ringOn, k); s.g.visible = s.arcG.visible = false; continue; }
        s.g.visible = true; s.g.position.set(h.x, 0.05, h.y); const grow = 0.9 + 0.1 * Math.min(1, (now - h.born) / 0.4); s.g.scale.set(h.r * grow, 1, h.r * grow);
        s.disc.material.opacity = k * pulse; s.rim.material.opacity = k * 0.75 * pulse;
        s.arcG.visible = true; s.arcG.position.set(player.x, 0.06, player.y); s.arcG.rotation.y = -Math.atan2(h.y - player.y, h.x - player.x); s.arc.material.opacity = k * (0.55 + 0.4 * pulse);
        ringOn = Math.max(ringOn, k * 0.22);
      }
      base.visible = ringOn > 0.01; base.position.set(player.x, 0.055, player.y); base.material.opacity = ringOn * (0.6 + 0.4 * Math.sin(now * 9));
    },
  };
}
