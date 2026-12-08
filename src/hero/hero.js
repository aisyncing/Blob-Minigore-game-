// The shared hero rig. Any design from designs.js plugs into this, so they all move identically.
//
//   legs  : face the way you walk, feet swing from distance travelled
//   torso : faces the way you aim (twin-stick), carries the body and the authored arms/gun rig
//   pivot : inside the torso, leans into motion and squashes/stretches on acceleration
//   rig   : arms, hands, shotgun and shells from Blender; three clips (hold, fire, reload) are scrubbed each frame
import * as THREE from 'three';
import { angDiff, smooth } from '../game/movement.js';
import { buildShell } from './gun.js';
import { cloneRig } from './rigAsset.js';
import { reloadPose, crossed } from './reload.js';
import { toon, clamp, R2 } from '../engine/stage.js';
import { createBeast } from './beast.js';
import { buildSmg, torsoToGunRoot } from './smgModel.js';
import { createTorch } from './torch.js';
import { buildShotgun, buildLauncher, buildFlamethrower } from './gunModels.js';

const _v = new THREE.Vector3();
const SIDE_X = 0.52;     // the gun is carried at the character's right side, this far out from the middle (it used to point straight at the face)
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3();

export class Hero {
  constructor(design, stage, fx, rig) {
    this.d = design.build(); this.key = design.key; this.assets = rig; this.fx = fx; this.meta = rig.meta;
    this.root = new THREE.Group(); stage.scene.add(this.root);
    this.legs = new THREE.Group(); this.root.add(this.legs); for (const f of this.d.feet) this.legs.add(f);
    this.torso = new THREE.Group(); this.root.add(this.torso);
    this.torch = createTorch(); this.torso.add(this.torch.group);              // the void stage's one light, held in the free hand (off elsewhere)
    this.pivot = new THREE.Group(); this.torso.add(this.pivot); this.pivot.add(this.d.body);
    // authored arms + shotgun + shells; the three clips are scrubbed by hand so they stay locked to the gun's real state
    this.rig = cloneRig(rig, this.d.armColor); this.torso.add(this.rig);
    this.mixer = new THREE.AnimationMixer(this.rig); this.act = {};
    for (const name of ['hold', 'fire', 'reload']) { const a = this.mixer.clipAction(rig.clips[name]); a.play(); a.paused = true; a.setEffectiveWeight(name === 'hold' ? 1 : 0); this.act[name] = a; }
    this.dur = { hold: rig.clips.hold.duration, fire: rig.clips.fire.duration, reload: rig.clips.reload.duration };
    this.muzzleBone = this.rig.getObjectByName('muzzle'); this.chamberBones = [this.rig.getObjectByName('chamberL'), this.rig.getObjectByName('chamberR')];
    this.bones = { root: this.rig.getObjectByName('root'), arms: ['L', 'R'].map(k => ['upperArm', 'foreArm', 'hand'].map(n => this.rig.getObjectByName(n + k))) };
    this.sideG = 1;                                                         // 1 = gun carried at the side, 0 = in the middle (the gun comes across to reload)
    // the guns ride on the rig's gun bone in torso space. Two sets, one per hand: the right-hand set sits where the authored right hand is, the left-hand set is the same
    // spot mirrored to the character's other side (only used when two crate weapons are held at once: dual wield). The machine gun (the supplied MAC-10 model) is in hand
    // whenever no crate weapon is.
    const makeSet = () => ({ mg: buildSmg(rig.smg), shotgun: buildShotgun(rig.scene), launcher: buildLauncher(rig.launcher), flamethrower: buildFlamethrower(rig.flamethrower) });
    this.set = [makeSet(), makeSet()]; this.hands = ['mg', null]; this.weapon = 'mg'; this.fireT = 99; this.wReload = 0;
    const gunRoot = this.rig.getObjectByName('gunRoot');
    this.set.forEach((gs, side) => Object.values(gs).forEach(g => {
      const mount = new THREE.Group(); mount.matrixAutoUpdate = false;
      mount.matrix.copy(torsoToGunRoot()).multiply(new THREE.Matrix4().makeTranslation(side ? 2 * SIDE_X : 0, 0, 0)); gunRoot.add(mount); mount.add(g.group); g.setVisible(false);
    }));
    this.guns = this.set[0]; this.muzzleReach = this.guns.mg.muzzleReach; this.set[0].mg.setVisible(true);
    this.shotgunParts = []; this.rig.traverse(o => { if (o.isMesh && /^(gunBarrels|gunStock)/.test(o.name)) { this.shotgunParts.push(o); o.visible = false; } });
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.85, 24), new THREE.MeshBasicMaterial({ color: '#050a08', transparent: true, opacity: 0.35, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.y = 0.03; this.root.add(this.shadow);
    // belt of spare shells around the waist; the free hand fetches from the left-front slots during a reload
    this.belt = new THREE.Group(); this.belt.position.y = this.d.belt.y; this.pivot.add(this.belt); this.belt.visible = false;    // (the shotgun's shell belt: kept for the rig, not shown)
    const strap = new THREE.Mesh(new THREE.TorusGeometry(this.d.belt.r, 0.045, 6, 30), toon('#6b4426')); strap.rotation.x = Math.PI / 2; strap.castShadow = true; this.belt.add(strap);
    this.beltShells = [];
    for (let i = 0; i < 8; i++) { const a = (-105 + i * 30) * Math.PI / 180, sh = buildShell(0.8); sh.position.set(Math.sin(a) * (this.d.belt.r + 0.03), -0.06, Math.cos(a) * (this.d.belt.r + 0.03)); sh.rotation.set(0, 0, 0); this.belt.add(sh); this.beltShells.push({ sh, a }); }
    this.beltGrabAngle = this.meta.belt_grab_angle;                              // left-front: where the authored hand reaches
    this.beltShells.forEach(b => { b.near = Math.abs(b.a - this.beltGrabAngle); });
    this.beltByReach = [...this.beltShells].sort((a, b) => a.near - b.near);        // the free hand takes shells from the front of this list
    // the two carried shells in the rig: A goes to chamber 0 (L), B to chamber 1 (R); only the ones this reload needs are drawn
    this.carried = [null, null]; this.rig.traverse(o => { if (o.isBone) return; const m = /^shell([AB])(_\d+)?$/.exec(o.name); if (m) this.carried[m[1] === 'A' ? 0 : 1] = o; });   // the loader renames the meshes' parent groups (shellA_1)
    if (!this.carried[0] || !this.carried[1]) throw new Error('hero rig: carried shells not found');
    this.reloadPrev = -1; this.reloadDone = false; this.onReloadStage = null;
    // animation state
    this.legYaw = Math.PI; this.aimYaw = Math.PI; this.phase = 0; this.stepN = 0; this.t = Math.random() * 10;
    this.s = 0; this.sv = 0; this.prevSpeed = 0; this.accSm = 0; this.lag = { x: 0, z: 0, vx: 0, vz: 0 };
    this.blinkT = 2; this.blinkHold = 0; this.onStep = null;
    // beast mode: b is a springy 0..1 transformation progress (it overshoots a little for a pop)
    this.beast = createBeast({ key: this.key }, fx, this); this.bOn = false; this.bWarn = false; this.b = 0; this.bv = 0;
    this.setVisible(false);
  }
  setVisible(v) { this.root.visible = v; }
  /** What is in each hand: kinds = [] is the machine gun; ['shotgun'] one crate gun; ['shotgun', 'launcher'] one in each hand (dual wield). */
  setLoadout(kinds) {
    const h = [kinds[0] ?? 'mg', kinds[1] ?? null];
    if (h[0] === this.hands[0] && h[1] === this.hands[1]) return;
    this.hands = h; this.weapon = h[0];
    this.set.forEach((gs, side) => { for (const [k, g] of Object.entries(gs)) g.setVisible(h[side] === k); });
    this.muzzleReach = this.set[0][h[0]].muzzleReach;
  }
  get dual() { return !!this.hands[1]; }
  #gun(hand) { const k = this.hands[hand]; return k ? this.set[hand][k] : null; }
  /** Turn beast mode on or off. warn: it is about to wear off. */
  setBeast(on, warn = false) {
    if (on && !this.bOn && this.root.visible) {                              // the moment it changes: a burst from the supplied sprite sheets
      const x = this.root.position.x, z = this.root.position.z;
      if (this.key === 'marshmallow') this.fx?.sheet('explosion', x, 1.3, z, 4.2, 0.7); else this.fx?.sheet('aura', x, 1.1, z, 4.6, 0.8);
    }
    this.bOn = on; this.bWarn = on && warn;
  }
  get radius() { return this.d.radius; }

  /**
   * s: { x, y, vx, vy, speed, aimYaw|null }, p: tuning (maxSpeed, aimFollow, legsFollow, squash, lean, bob, stepLen)
   * Positions are world X and world Z (called y in the 2D sim).
   */
  update(dt, s, p) {
    this.torch.update(dt);
    this.t += dt;
    const moving = s.speed > 0.6, moveYaw = Math.atan2(s.vx, s.vy);
    if (moving) this.legYaw += angDiff(this.legYaw, moveYaw) * smooth(p.legsFollow, dt);
    const aimTarget = s.aimYaw ?? (moving ? moveYaw : this.aimYaw);
    this.aimYaw += angDiff(this.aimYaw, aimTarget) * smooth(p.aimFollow, dt);

    // squash and stretch from acceleration, an underdamped spring so it wobbles back like jelly
    const speedF = clamp(s.speed / p.maxSpeed, 0, 1);
    const acc = dt > 0 ? (s.speed - this.prevSpeed) / dt : 0; this.prevSpeed = s.speed;
    this.accSm += (acc - this.accSm) * smooth(14, dt);
    const target = -this.accSm * 0.0022 * p.squash;
    this.sv += (220 * (target - this.s) - 11 * this.sv) * dt; this.s = clamp(this.s + this.sv * dt, -0.3, 0.3);
    // velocity lag: where the body "wants" to lean, with overshoot
    const L = this.lag; L.vx += (170 * (s.vx - L.x) - 8.5 * L.vx) * dt; L.x += L.vx * dt; L.vz += (170 * (s.vy - L.z) - 8.5 * L.vz) * dt; L.z += L.vz * dt;
    const ca = Math.cos(this.aimYaw), sa = Math.sin(this.aimYaw);
    const lx = L.x * ca - L.z * sa, lz = L.x * sa + L.z * ca;       // lag in torso-local axes (+x = character's left)

    // walk cycle: one step every stepLen units, so feet never skate
    this.phase += Math.PI * s.speed * dt / p.stepLen;
    const n = Math.floor(this.phase / Math.PI);
    if (n !== this.stepN) { this.stepN = n; if (speedF > 0.15) this.#footfall(n & 1, speedF); this.sv -= 0.5 * speedF * p.squash; }
    const bob = Math.abs(Math.sin(this.phase)) * 0.07 * speedF * p.bob;
    const breath = Math.sin(this.t * 2.3) * 0.012 * (1 - speedF);

    this.root.position.set(s.x, 0, s.y);
    this.legs.rotation.y = this.legYaw; this.torso.rotation.y = this.aimYaw;
    this.pivot.position.y = bob;
    this.pivot.rotation.x = clamp(lz * 0.026 * p.lean, -0.3, 0.3); this.pivot.rotation.z = clamp(-lx * 0.026 * p.lean, -0.3, 0.3);
    this.pivot.scale.set(1 - this.s * 0.55, (1 + this.s) * (1 + breath), 1 - this.s * 0.55);
    this.d.feet.forEach((f, i) => {
      const side = i === 0 ? -1 : 1, ph = this.phase + (i === 0 ? 0 : Math.PI);
      f.position.x = side * this.d.footX; f.position.z = (f.userData.z0 ??= f.position.z) + Math.sin(ph) * 0.4 * speedF; f.position.y = (f.userData.y0 ??= f.position.y) + Math.max(0, Math.cos(ph)) * 0.17 * speedF;
    });
    // blink and look
    this.blinkT -= dt; if (this.blinkT < 0) { this.blinkHold = 0.13; this.blinkT = R2(2, 4.5); } this.blinkHold = Math.max(0, this.blinkHold - dt);
    for (const m of this.d.blink) { m.userData.sy ??= m.scale.y; m.scale.y = m.userData.sy * (this.blinkHold > 0 ? 0.1 : 1); }
    this.d.secondary(dt, this.t, { lx, lz, speedF });
    this.bv += (110 * ((this.bOn ? 1 : 0) - this.b) - 8 * this.bv) * dt; this.b += this.bv * dt;
    if (!this.bOn && this.b < 0.002 && Math.abs(this.bv) < 0.02) this.b = this.bv = 0;
    if (this.b !== 0 || this.bOn) this.beast.update(dt, this.t, this.b, this.bWarn, { lx, lz, speedF });
    this.root.scale.setScalar(1 + (this.beast.size - 1) * this.b);

    // arms + gun: scrub the authored hold / fire clips. The reload is the gun's own (tips up, the magazine drops and a fresh one goes in), driven by the gun's state
    // so the animation, the sounds and the ammo never drift apart.
    const rl = s.reload ?? -1;
    const finished = rl < 0 && this.reloadPrev >= 0 && this.reloadDone;          // a reload that ENDS between two slow frames still plays its last beats (one that was cut short does not)
    for (const stage of crossed(this.reloadPrev, finished ? 1 : rl)) this.#reloadStage(stage);
    this.reloadDone = false;
    this.reloadPrev = rl;
    this.fireT += dt;
    const ft = this.fireT * 3, wF = ft < this.dur.fire ? 0.4 : 0, wH = 1 - wF;             // a short, light version of the authored kick
    const set = (name, w, t) => { const a = this.act[name]; a.setEffectiveWeight(Math.max(0, w)); a.time = clamp(t, 0, this.dur[name] - 1e-3); };
    set('reload', 0, 0); set('fire', wF, ft); set('hold', wH, ((this.t % this.dur.hold) + this.dur.hold) % this.dur.hold);
    this.#restoreAuthored();                                              // the mixer only writes a bone when the authored value changes, so hand it back what it wrote
    this.mixer.update(0);
    this.#sideHold(1);
    for (let i = 0; i < 2; i++) this.#gun(i)?.update(dt, rl);
    this.rig.position.y = bob * 0.5;
    this.carried.forEach(c => { if (c) c.visible = false; });
    this.shadow.scale.setScalar(1 + this.s * 0.2);
  }

  /**
   * Carry the gun at the right side. The authored pose holds it dead centre with both hands. Shift the whole rig out to the side, put the
   * shoulders back on the body, and solve each arm (two bones) so the hands still reach the gun. Hand orientation stays as authored.
   */
  #sideHold(g) {
    const { root, arms } = this.bones, dx = SIDE_X * g;
    this.saved = [root, ...arms.flat()].map(o => ({ o, p: o.position.clone(), q: o.quaternion.clone() }));   // the authored pose, before we bend it
    if (dx < 1e-3) return;
    root.position.x -= dx;                                                  // local -x is the character's right
    for (const [up] of arms) up.position.x += dx;
    this.rig.updateWorldMatrix(true, true);
    this.rig.getWorldQuaternion(_q); const k = this.rig.getWorldScale(_a).x;
    const shift = _b.set(-dx, 0, 0).applyQuaternion(_q).multiplyScalar(k).clone();
    arms.forEach(([up, fore, hand], i) => {
      const S = up.getWorldPosition(_a).clone(), E = fore.getWorldPosition(_c).clone(), H = hand.getWorldPosition(_d).clone(), hq = hand.getWorldQuaternion(_q2).clone();
      const g0 = this.#gun(0), T = (i === 0 && this.dual) ? this.#gun(1).group.getWorldPosition(new THREE.Vector3()) : g0?.handsOnGun ? (i === 1 ? g0.group : g0.support).getWorldPosition(new THREE.Vector3()) : H.clone().add(shift), l1 = E.distanceTo(S), l2 = H.distanceTo(E);
      const dir = _e.copy(T).sub(S), d = Math.min(dir.length(), (l1 + l2) * 0.999); dir.normalize();
      const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
      const pole = _f.copy(E).sub(S); pole.addScaledVector(dir, -pole.dot(dir)); if (pole.lengthSq() < 1e-8) pole.set(0, -1, 0); pole.normalize();
      const E2 = S.clone().addScaledVector(dir, along).addScaledVector(pole, h), Tc = S.clone().addScaledVector(dir, d);
      this.#aim(up, S, E, E2);
      this.#aim(fore, E2, hand.getWorldPosition(_d).clone(), Tc);
      fore.getWorldQuaternion(_q); hand.quaternion.copy(_q.invert().multiply(hq)); hand.updateWorldMatrix(false, true);
    });
  }
  #restoreAuthored() { if (this.saved) for (const { o, p, q } of this.saved) { o.position.copy(p); o.quaternion.copy(q); } }
  /** turn `bone` (pivoting at `from`) so the point that was at `tipNow` ends up at `tipNew` */
  #aim(bone, from, tipNow, tipNew) {
    _q.setFromUnitVectors(tipNow.clone().sub(from).normalize(), tipNew.clone().sub(from).normalize());
    bone.getWorldQuaternion(_q2).premultiply(_q);
    bone.parent.getWorldQuaternion(_q).invert(); bone.quaternion.copy(_q.multiply(_q2)); bone.updateWorldMatrix(false, true);
  }

  #footfall(side, speedF) {
    const f = this.d.feet[side]; this.legs.updateMatrixWorld(true); this.legs.localToWorld(_v.set(f.position.x, 0, f.userData.z0 ?? 0));
    this.fx?.dust(_v.x, _v.z, Math.sin(this.legYaw), Math.cos(this.legYaw), speedF * 0.7);
    this.onStep?.(side, speedF);
  }

  #reloadStage(stage) { this.onReloadStage?.(stage, this); }

  /** The gun says its reload completed (so the last beats are played even if no frame was drawn while it ended). */
  finishReload() { this.reloadDone = true; }

  /** Pull the trigger visually: plays the authored fire clip (recoil of gun and arms). */
  fire(hand = 0) { this.fireT = 0; this.#gun(hand)?.kick(); }

  /**
   * Put the visible hero exactly where the simulation says it is, aimed along `yaw`, right now. Called at the instant of firing so the gun,
   * the muzzle flash and the pellet origin all come from the same pose (the torso normally eases toward the aim over a few frames,
   * and the body is only moved once per rendered frame).
   */
  snapAim(x, y, yaw) { this.aimYaw = yaw; this.root.position.set(x, 0, y); this.torso.rotation.y = yaw; this.root.updateMatrixWorld(true); }

  /** World position of the muzzle (where the pellets and the flash start). */
  muzzleWorld(out = new THREE.Vector3(), hand = 0) { this.root.updateMatrixWorld(true); return (this.#gun(hand) ?? this.#gun(0)).muzzle.getWorldPosition(out); }
}
