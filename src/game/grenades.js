// Grenades: a lob that flies a fixed distance, bounces off walls and bursts where it comes down. It passes over enemies on the way, so you
// have to stand the right distance from what you want to hit (as in Minigore). Pure, unit tested.
import { raycast } from './ballistics.js';

export class GrenadeSim {
  constructor() { this.list = []; }
  spawn(x, y, dx, dy, spec) { this.list.push({ x, y, dx, dy, speed: spec.speed, range: spec.range, traveled: 0, bounces: 0, maxBounces: spec.bounces ?? 3, damage: spec.damage, radius: spec.radius, age: 0 }); }
  clear() { this.list.length = 0; }
  /** onBlast(g) fires for each grenade that lands; onBounce(g, nx, ny) when one hits a wall. */
  step(dt, world, onBlast, onBounce) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const g = this.list[i]; g.age += dt;
      let left = Math.min(g.speed * dt, g.range - g.traveled), guard = 0;
      while (left > 1e-6 && guard++ < 4) {
        const bx = g.x + g.dx * left, by = g.y + g.dy * left, h = raycast(g.x, g.y, bx, by, world, []);
        if (!h) { g.x = bx; g.y = by; g.traveled += left; left = 0; break; }
        const run = left * h.t; g.traveled += run; g.x = h.x + h.nx * 0.05; g.y = h.y + h.ny * 0.05; left -= run;
        const d = g.dx * h.nx + g.dy * h.ny; g.dx -= 2 * d * h.nx; g.dy -= 2 * d * h.ny; g.speed *= 0.75; g.bounces++; onBounce?.(g, h.nx, h.ny);
        if (g.bounces > g.maxBounces) { g.traveled = g.range; break; }
        left *= 0.75;
      }
      if (g.traveled >= g.range - 1e-6) { this.list.splice(i, 1); onBlast?.(g); }
    }
  }
}

/** Damage of a burst on something `dist` from its centre (its own radius counts as inside): full at the middle, half at the edge, nothing beyond. */
export function blastDamage(dist, radius, damage, bodyR = 0) {
  const d = Math.max(0, dist - bodyR); if (d >= radius) return 0;
  return damage * (1 - 0.5 * d / radius);
}
