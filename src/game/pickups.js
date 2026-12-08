// Little pickups that lie on the ground: for now a heart that a broken crate sometimes leaves behind. Logic only (src/hero/pickupView.js draws them).
export const PICKUP_RULES = { dropChance: 0.3, radius: 1.1, life: 25 };

export function createPickups({ rand = Math.random, rules = PICKUP_RULES } = {}) {
  const list = []; let nextId = 1;
  return {
    list, rules,
    /** Maybe leave a heart where a crate was. Returns the pickup or null. */
    drop(x, y) { if (rand() >= rules.dropChance) return null; const p = { id: nextId++, kind: 'heart', x, y, age: 0 }; list.push(p); return p; },
    /** Age the pickups; a heart is taken (and returned as an event) when the player walks over it while hurt. Old ones fade away. */
    step(dt, player, canHeal) {
      const out = [];
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i]; p.age += dt;
        if (p.age >= rules.life) { list.splice(i, 1); continue; }
        if (canHeal && Math.hypot(p.x - player.x, p.y - player.y) <= rules.radius) { list.splice(i, 1); out.push({ type: 'take', kind: p.kind, x: p.x, y: p.y }); }
      }
      return out;
    },
    reset() { list.length = 0; },
  };
}
