// The enemy: a round furry critter. Logic only (the look is in hero/critter.js).
// Three sizes: shoot a big one and it breaks into two mids. Mids and smalls die for good (no further splitting).
// A critter implements the same small interface as a training Target (x, y, r, alive, damage()), so pellets and aim help treat it alike.
//
// Attacks are readable: when it gets close it plants its feet and WINDS UP (the telegraph you can see and dodge), then STRIKES (damage lands
// only if you are still within its reach at that instant), then RECOVERS before it moves on again. States: chase -> windup -> recover -> chase.
import { resolveWorld } from './collide.js';
import { wrapAngle as wrap } from '../engine/math.js';
import { RULES } from './rules.js';

/** What wave n does to every critter: faster and tougher as the run goes on. */
export const rampAt = (n, R = RULES.ramp) => ({ speed: Math.min(R.speed.max, 1 + R.speed.per * Math.max(0, n - 1)), hp: Math.min(R.hp.max, 1 + R.hp.per * Math.max(0, n - 1)) });
/** The chance that a spawned small or mid critter knows how to pounce in wave n. */
export const lungeChance = (n, R = RULES.ramp.lunge) => (n < R.from ? 0 : Math.min(R.max, R.base + R.per * (n - R.from)));

export const TIERS = {
  big:   { r: 1.2,  hp: 64, speed: 2.5, score: 30, split: 'mid',   splitN: 3, mass: 3.0, atk: { windup: 0.5,  recover: 0.45, reach: 0.9 } },      // slow, heavy slam
  mid:   { r: 0.7,  hp: 26, speed: 3.5, score: 15, split: null,    splitN: 0, mass: 1.6, atk: { windup: 0.3,  recover: 0.35, reach: 0.5 } },      // rears back, claw swipe
  small: { r: 0.38, hp: 11, speed: 4.7, score: 8,  split: null,    splitN: 0, mass: 0.8, atk: { windup: 0.15, recover: 0.25, reach: 0.55 } },     // quick crouch, lunge-bite
};
// atk.windup / recover: seconds of telegraph and of recovery; atk.reach: how far past touching (hero radius + critter radius) the strike still lands.
// It starts winding up at 3/4 of its reach, so the player has the whole wind-up to step out of range.
export const ATTACK_COOLDOWN = 0.9;
const NAV_RECHECK = 0.25;                                    // seconds between "can I walk straight to the player?" checks (staggered per critter)
const _wp = { x: 0, y: 0 };                          // seconds from the start of one wind-up to the start of the next

export class Critter {
  /** warn: seconds the spawn marker shows; rise: seconds it takes to climb out (harmless and untouchable until then).
   *  entrance: 'rise' (out of the ground) or 'drop' (falls in from above; a shadow grows during the warning). Logic is identical, only the look differs. */
  constructor({ tier = 'mid', x, y, warn = 1.1, rise = 0.45, kbx = 0, kby = 0, entrance = 'rise', speedK = 1, hpK = 1, lunge = false, hot = false, rand = Math.random }) {
    const d = TIERS[tier], hp = Math.round(d.hp * hpK);
    // Every field is assigned right here, one by one, on purpose: V8 sizes the object from these assignments and keeps it in its fast layout.
    // Building it with one big Object.assign (or adding fields later) pushed it into slow dictionary mode, which made the whole crowd about 3x slower.
    this.kind = 'critter'; this.tier = tier; this.def = d; this.r = d.r; this.maxHp = hp; this.hp = hp; this.speedK = speedK; this.hpK = hpK; this.lunge = lunge; this.hot = hot; this.spawned = 0; this.spawnCd = 0; this.lungeCd = 1.2 + rand() * 1.6; this.dashT = 0; this.lunging = false; this.burnT = 0; this.burnFx = 0; this.x = x; this.y = y; this.alive = false;
    this.state = warn > 0 ? 'warn' : rise > 0 ? 'rise' : 'chase'; this.t = warn > 0 ? warn : rise; this.warnT = warn; this.riseT = rise;
    this.kb = { x: kbx, y: kby }; this.actDur = 0; this.heading = 0; this.speed = d.speed * speedK * (0.88 + rand() * 0.24); this.attackCd = 0.4;
    this.detour = 0; this.detourSide = rand() < 0.5 ? -1 : 1; this.sndT = 0; this.dmgAcc = 0; this.dmgT = 0; this.dmgKill = false; this.spin = rand() * 10;
    this.direct = true; this.entrance = entrance; this.navT = 0; this.goneAt = undefined;                // goneAt: set by the game when the corpse is removed
    this.navT = (this.spin % 1) * NAV_RECHECK;                  // stagger the path checks without drawing another random number
    if (this.state === 'chase') this.alive = true;
  }
  get active() { return this.state !== 'dead'; }
  update() { return null; }                                         // the shared target loop calls this; critters are stepped by step()

  /** Returns { killed, dealt }, same as Target. */
  damage(amount) {
    if (!this.alive || amount <= 0) return { killed: false, dealt: 0 };
    const dealt = Math.min(this.hp, amount); this.hp -= amount;
    if (this.hp <= 1e-6) { this.hp = 0; this.alive = false; this.state = 'dead'; return { killed: true, dealt }; }
    return { killed: false, dealt };
  }
  /** A hit shoves it back along the pellets' direction; lighter critters fly further. */
  knock(dx, dy, dmg) { const k = Math.min(5, dmg * 0.32) / this.def.mass; this.kb.x += dx * k; this.kb.y += dy * k; }

  /**
   * @param ctx { player: {x,y,r}, world, others: [critters], nav } (nav: src/game/nav.js; without it a critter chases in a straight line)
   * @returns 'attack' on the step a strike lands on the player, 'whiff' on the step a strike misses (the player stepped out of reach), else null.
   * While winding up or recovering, `t` counts down the time left in that state out of `actDur` (the view animates from these).
   */
  step(dt, { player, world, others = [], nav = null }) {
    if (this.state === 'warn') { this.t -= dt; if (this.t <= 0) { this.state = 'rise'; this.t = this.riseT; } return null; }
    if (this.state === 'rise') { this.t -= dt; if (this.t <= 0) { this.state = 'chase'; this.alive = true; } return null; }
    if (this.state !== 'chase' && this.state !== 'windup' && this.state !== 'recover') return null;
    const A = this.def.atk, acting = this.state !== 'chase', go = this.state === 'chase' ? 1 : this.state === 'recover' ? 0.3 : 0;      // planted while winding up
    const dx = player.x - this.x, dy = player.y - this.y, dist = Math.hypot(dx, dy) || 1e-6;
    // turn toward the player at a limited rate so a pack swings round instead of snapping
    let want = Math.atan2(dx, dy);
    if (nav) {                                                                           // walls in the way: follow the flow field round them
      if ((this.navT -= dt) <= 0) { this.navT = NAV_RECHECK; this.direct = nav.clearPath(this.tier, this.x, this.y, player.x, player.y); }
      if (!this.direct) { const w = nav.waypoint(this.tier, this.x, this.y, _wp); if (w) want = Math.atan2(w.x - this.x, w.y - this.y); else want = Math.atan2(-this.x, -this.y); }      // no route from here (pushed into a pocket against a wall): head for the middle of the arena, which is always open
    }
    if (this.detour > 0) { this.detour -= dt; if (!nav || this.direct) want += this.detourSide * 1.25; }
    const LG = RULES.ramp.lunge, dashing = this.dashT > 0; if (dashing) this.dashT -= dt;
    this.heading += wrap(want - this.heading) * Math.min(1, dt * (dashing ? 1.2 : acting ? 2.8 : 7));         // keeps eyes on the player, but slowly, while attacking; a dash cannot steer
    const run = this.speed * (dashing ? LG.speed : 1);
    let vx = Math.sin(this.heading) * run * go, vy = Math.cos(this.heading) * run * go;
    // keep apart from neighbours so a swarm spreads into a crowd, not one stack
    for (const o of others) {
      if (o === this || !o.alive) continue;
      const ox = this.x - o.x, oy = this.y - o.y, min = this.r + o.r + 0.05, d2 = ox * ox + oy * oy;
      if (d2 < min * min && d2 > 1e-9) { const d = Math.sqrt(d2), push = (min - d) / min * 5; vx += ox / d * push; vy += oy / d * push; }
    }
    const kd = Math.exp(-7 * dt); this.kb.x *= kd; this.kb.y *= kd;
    const v = { x: vx + this.kb.x, y: vy + this.kb.y };
    this.x += v.x * dt; this.y += v.y * dt;
    const impact = resolveWorld(this, v, this.r, world);
    if (impact > 0.01 && this.detour <= 0 && dist > this.r + player.r + 0.6) this.detour = 0.45;       // stuck on a wall: slide round it
    const ax = player.x - this.x, ay = player.y - this.y, ad = Math.hypot(ax, ay) || 1e-6, min = this.r + player.r;
    if (ad < min) { this.x -= ax / ad * (min - ad); this.y -= ay / ad * (min - ad); }          // never inside the hero: crowd round, do not overlap
    this.attackCd -= dt; this.lungeCd -= dt; if (this.spawnCd > 0) this.spawnCd -= dt;
    if (this.state === 'chase') {
      if (ad <= min + A.reach * 0.75 && this.attackCd <= 0) { this.state = 'windup'; this.t = this.actDur = A.windup; this.attackCd = ATTACK_COOLDOWN; this.lunging = false; }
      else if (this.lunge && !dashing && this.lungeCd <= 0 && this.direct && ad > LG.near && ad < LG.far) {       // a pounce: crouch where it stands (the warning), then dash
        this.state = 'windup'; this.t = this.actDur = LG.windup; this.lunging = true; this.lungeCd = LG.gap[0] + (this.spin % 1) * (LG.gap[1] - LG.gap[0]); this.spin += 0.37;
      }
    } else if (this.state === 'windup') {
      this.t -= dt;
      if (this.t <= 0 && this.lunging) { this.lunging = false; this.state = 'chase'; this.dashT = LG.dash; this.attackCd = Math.max(this.attackCd, 0.2); }
      else if (this.t <= 0) {                                                                 // the strike: lands only if the player is still in reach right now
        const hit = ad <= min + A.reach;
        this.state = 'recover'; this.t = this.actDur = A.recover;
        if (hit) { this.kb.x -= ax / ad * 3.5; this.kb.y -= ay / ad * 3.5; }                // a landed bite throws the critter back a little
        return hit ? 'attack' : 'whiff';
      }
    } else {
      this.t -= dt; if (this.t <= 0) this.state = 'chase';
    }
    return null;
  }

  /** A Furry (mid) sheds a Minifurry every time it is hit (up to 2), as in the original Minigore. Returns the new critter or null. */
  hitSpawn(rand = Math.random) {
    if (this.tier !== 'mid' || this.spawned >= 2 || this.spawnCd > 0 || !this.alive) return null;
    this.spawned++; this.spawnCd = 0.2; const a = rand() * Math.PI * 2;
    return new Critter({ tier: 'small', speedK: this.speedK, hpK: this.hpK, lunge: false, x: this.x + Math.sin(a) * this.r * 0.6, y: this.y + Math.cos(a) * this.r * 0.6, warn: 0, rise: 0.4, entrance: 'launch', kbx: Math.sin(a) * 4.5, kby: Math.cos(a) * 4.5, rand });
  }
  /** The pieces left behind when this one dies (none for the smallest). They burst outward and climb out at once. */
  splits(rand = Math.random) {
    if (!this.def.split) return [];
    const out = [], base = rand() * Math.PI * 2;
    for (let i = 0; i < this.def.splitN; i++) {
      const a = base + i * (Math.PI * 2 / this.def.splitN) + (rand() - 0.5) * 0.5;
      out.push(new Critter({ tier: this.def.split, speedK: this.speedK, hpK: this.hpK, lunge: this.lunge, x: this.x + Math.sin(a) * this.r * 0.4, y: this.y + Math.cos(a) * this.r * 0.4, warn: 0, rise: 0.5, entrance: 'launch', kbx: Math.sin(a) * 5.5, kby: Math.cos(a) * 5.5, rand }));
    }
    return out;
  }
}
