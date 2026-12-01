// What each beast can DO (Iteration 6). Pure: these only decide who is hit and by how much; main.js applies it and draws it.
//   flame  Marshmallow: a cone of fire in front of the hero, damage over time, unlimited while the beast lasts
//   chomp  Gumdrop:     eats whatever it touches (small and mid critters at once, a hard bite out of a giant), and runs faster
//   pulse  Sprout:      every so often roots burst out all round the hero, damaging and throwing back everything near
import { RULES } from './rules.js';

const alive = t => t.alive && t.state !== 'dead';

/** Targets inside the flame cone, with the damage they take over `dt` seconds. aim must be a unit vector. */
export function flameHits(p, aim, targets, dt, cfg = RULES.powers.flame) {
  const out = [];
  for (const t of targets) {
    if (!alive(t)) continue;
    const dx = t.x - p.x, dy = t.y - p.y, d = Math.hypot(dx, dy); if (d > cfg.range + t.r) continue;
    // widen the cone by the target's own size, so a big critter close up is not missed by a narrow angle
    const ang = Math.abs(Math.atan2(aim.x * dy - aim.y * dx, aim.x * dx + aim.y * dy)), slack = d > 1e-6 ? Math.asin(Math.min(1, t.r / d)) : Math.PI;
    if (ang > cfg.half + slack) continue;
    out.push({ t, amount: cfg.dps * dt, dx: d > 1e-6 ? dx / d : aim.x, dy: d > 1e-6 ? dy / d : aim.y });
  }
  return out;
}

/** Targets the hero is touching (radius `rad`). Weak ones are eaten outright; big ones take a bite, at most once per `every` seconds each (t.chompT). */
export function chompHits(p, rad, targets, dt, cfg = RULES.powers.chomp) {
  const out = [];
  for (const t of targets) {
    if (!alive(t) || t.kind === 'dummy') continue;
    if (t.chompT > 0) { t.chompT -= dt; if (t.chompT > 0) continue; }
    const dx = t.x - p.x, dy = t.y - p.y, d = Math.hypot(dx, dy); if (d > rad + t.r + cfg.reach) continue;
    t.chompT = cfg.every; out.push({ t, amount: t.hp <= cfg.killHp ? t.hp + 1 : cfg.bigDamage, dx: d > 1e-6 ? dx / d : 0, dy: d > 1e-6 ? dy / d : 1, eaten: t.hp <= cfg.killHp });
  }
  return out;
}

/** The roots: a timer, and who is in range when it goes off. state: { t }. Returns null (not yet) or the list of hits. */
export function pulseHits(state, dt, p, targets, cfg = RULES.powers.pulse) {
  state.t = (state.t ?? cfg.every * 0.5) - dt; if (state.t > 0) return null;
  state.t += cfg.every; const out = [];
  for (const t of targets) {
    if (!alive(t)) continue;
    const dx = t.x - p.x, dy = t.y - p.y, d = Math.hypot(dx, dy); if (d > cfg.radius + t.r) continue;
    out.push({ t, amount: cfg.damage * (1 - 0.35 * d / (cfg.radius + t.r)), dx: d > 1e-6 ? dx / d : 0, dy: d > 1e-6 ? dy / d : 1 });   // a little less at the edge
  }
  return out;
}
