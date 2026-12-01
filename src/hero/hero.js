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
import { reloadPose, crossed, smooth as ease } from './reload.js';
import { toon, clamp, R2 } from '../engine/stage.js';
import { buildWeaponModel, torsoToGunRoot } from './weaponModels.js';
import { createBeast } from './beast.js';

const _v = new THREE.Vector3();
const SIDE_X = 0.52;     // the gun is carried at the character's right side, this far out from the middle (it used to point straight at the face)
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3();

export class Hero {
  constructor(design, stage, fx, rig) {
    this.d = design.build(); this.key = design.key; this.fx = fx; this.meta = rig.meta; this.scene = stage.scene; this.damage = 0; this.lostHat = null; this.bandage = null;
    this.root = new THREE.Group(); stage.scene.add(this.root);
    this.legs = new THREE.Group(); this.root.add(this.legs); for (const f of this.d.feet) this.legs.add(f);
    this.torso = new THREE.Group(); this.root.add(this.torso);
    this.pivot = new THREE.Group(); this.torso.add(this.pivot); this.pivot.add(this.d.body);
    // authored arms + shotgun + shells; the three clips are scrubbed by hand so they stay locked to the gun's real state
    this.rig = cloneRig(rig, this.d.armColor); this.torso.add(this.rig);
    this.mixer = new THREE.AnimationMixer(this.rig); this.act = {};
    for (const name of ['hold', 'fire', 'reload']) { const a = this.mixer.clipAction(rig.clips[name]); a.play(); a.paused = true; a.setEffectiveWeight(name === 'hold' ? 1 : 0); this.act[name] = a; }
    this.dur = { hold: rig.clips.hold.duration, fire: rig.clips.fire.duration, reload: rig.clips.reload.duration };
    this.muzzleBone = this.rig.getObjectByName('muzzle'); this.chamberBones = [this.rig.getObjectByName('chamberL'), this.rig.getObjectByName('chamberR')];
    this.bones = { root: this.rig.getObjectByName('root'), arms: ['L', 'R'].map(k => ['upperArm', 'foreArm', 'hand'].map(n => this.rig.getObjectByName(n + k))) };
    this.sideG = 1;                                                         // 1 = gun carried at the side, 0 = in the middle (the shotgun comes across to reload)
    this.fireT = 99; this.wReload = 0;
    // the pistol and the SMG ride on the same gun bone as the authored shotgun, so the arms and the fire kick work for all three
    this.weapon = 'shotgun'; this.fireSpeed = 1; this.fireWeight = 1; this.models = {};
    this.mount = new THREE.Group(); this.mount.matrixAutoUpdate = false; this.mount.matrix.copy(torsoToGunRoot()); this.rig.getObjectByName('gunRoot').add(this.mount);
    for (const k of ['pistol', 'smg']) { const m = buildWeaponModel(k); m.setVisible(false); this.mount.add(m.group); this.models[k] = m; }
    this.shotgunParts = []; this.rig.traverse(o => { if (o.isMesh && /^(gunBarrels|gunStock)/.test(o.name)) this.shotgunParts.push(o); });
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.85, 24), new THREE.MeshBasicMaterial({ color: '#050a08', transparent: true, opacity: 0.35, depthWrite: false }));
    this.shadow.rotation.x = -Math.PI / 2; this.shadow.position.y = 0.03; this.root.add(this.shadow);
    // belt of spare shells around the waist; the free hand fetches from the left-front slots during a reload
    this.belt = new THREE.Group(); this.belt.position.y = this.d.belt.y; this.pivot.add(this.belt);
    const strap = new THREE.Mesh(new THREE.TorusGeometry(this.d.belt.r, 0.045, 6, 30), toon('#6b4426')); strap.rotation.x = Math.PI / 2; strap.castShadow = true; this.belt.add(strap);
    this.beltShells = [];
    for (let i = 0; i < 8; i++) { const a = (-105 + i * 30) * Math.PI / 180, sh = buildShell(0.8); sh.position.set(Math.sin(a) * (this.d.belt.r + 0.03), -0.06, Math.cos(a) * (this.d.belt.r + 0.03)); sh.rotation.set(0, 0, 0); this.belt.add(sh); this.beltShells.push({ sh, a }); }
    this.beltGrabAngle = this.meta.belt_grab_angle;                              // left-front: where the authored hand reaches
    this.beltShells.forEach(b => { b.near = Math.abs(b.a - this.beltGrabAngle); });
    this.beltByReach = [...this.beltShells].sort((a, b) => a.near - b.near);        // the free hand takes shells from the front of this list
    // the two carried shells in the rig: A goes to chamber 0 (L), B to chamber 1 (R); only the ones this reload needs are drawn
    this.carried = [null, null]; this.rig.traverse(o => { if (o.isBone) return; const m = /^shell([AB])(_\d+)?$/.exec(o.name); if (m) this.carried[m[1] === 'A' ? 0 : 1] = o; });   // the loader renames the meshes' parent groups (shellA_1)
    if (!this.carried[0] || !this.carried[1]) throw new Error('hero rig: carried shells not found');
    this.reloadPrev = -1; this.onReloadStage = null;
    // animation state
    this.legYaw = Math.PI; this.aimYaw = Math.PI; this.phase = 0; this.stepN = 0; this.t = Math.random() * 10;
    this.s = 0; this.sv = 0; this.prevSpeed = 0; this.accSm = 0; this.lag = { x: 0, z: 0, vx: 0, vz: 0 };
    this.blinkT = 2; this.blinkHold = 0; this.onStep = null;
    // beast mode: b is a springy 0..1 transformation progress (it overshoots a little for a pop)
    this.beast = createBeast({ key: this.key }, fx, this); this.bOn = false; this.bWarn = false; this.b = 0; this.bv = 0;
    this.setVisible(false);
  }
  /** Turn beast mode on or off. warn: it is about to wear off. */
  setBeast(on, warn = false) {
    if (on && !this.bOn && this.root.visible) {                              // the moment it changes: a burst from the supplied sprite sheets
      const x = this.root.position.x, z = this.root.position.z;
      if (this.key === 'marshmallow') this.fx?.sheet('explosion', x, 1.3, z, 4.2, 0.7); else this.fx?.sheet('aura', x, 1.1, z, 4.6, 0.8);
    }
    this.bOn = on; this.bWarn = on && warn;
  }
  setVisible(v) { this.root.visible = v; }
  /**
   * How battered the hero looks: 0 healthy, 1 lost the head piece (it flies off and lies on the ground), 2 and up bandaged as well.
   * Going down plays the loss; going back to 0 restores everything (a new run).
   */
  setDamage(level) {
    const prev = this.damage; this.damage = level; const acc = this.d.accessory;
    if (level >= 1 && prev < 1 && acc) this.popHat();
    if (level < 1) { if (acc) acc.visible = true; if (this.lostHat) { this.lostHat.mesh.removeFromParent(); this.lostHat = null; } }
    if (level >= 2 && !this.bandage) this.bandage = this.makeBandage();
    if (this.bandage) this.bandage.visible = level >= 2;
  }
  popHat() {
    const acc = this.d.accessory; acc.updateWorldMatrix(true, false);
    const mesh = acc.clone(true); mesh.matrix.copy(acc.matrixWorld); mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale); mesh.matrixAutoUpdate = true; this.scene.add(mesh);
    acc.visible = false;
    if (this.lostHat) this.lostHat.mesh.removeFromParent();
    const a = Math.random() * Math.PI * 2;
    this.lostHat = { mesh, vx: Math.cos(a) * 2.4, vy: 5.5, vz: Math.sin(a) * 2.4, spin: (Math.random() < 0.5 ? -1 : 1) * 9, age: 0 };
  }
  /** a plaster across the head, placed relative to the right eye so it sits on whichever body this design has */
  makeBandage() {
    const eye = this.d.look.reduce((a, b) => (b.position.x > a.position.x ? b : a)), g = new THREE.Group();
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.15, 0.1), toon('#f4ecd8')), pad = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.17, 0.115), toon('#d98a8a'));
    for (const m of [cloth, pad]) { m.castShadow = true; g.add(m); }
    g.position.set(eye.position.x * 0.95, eye.position.y + 0.3, eye.position.z - 0.08); g.rotation.set(-0.25, 0.25, 0.55);
    eye.parent.add(g); return g;
  }
  /** the dropped hat: a short arc, a bounce, then it lies there for a while */
  updateFx(dt) {
    const h = this.lostHat; if (!h) return;
    h.age += dt; const m = h.mesh;
    if (m.position.y > 0.06 || h.vy > 0) {
      h.vy -= 16 * dt; m.position.x += h.vx * dt; m.position.y += h.vy * dt; m.position.z += h.vz * dt; m.rotation.y += h.spin * dt; m.rotation.x += h.spin * 0.4 * dt;
      if (m.position.y <= 0.06 && h.vy < 0) { m.position.y = 0.06; if (h.vy < -2) { h.vy *= -0.3; h.vx *= 0.5; h.vz *= 0.5; h.spin *= 0.4; } else { h.vy = 0; h.vx = h.vz = 0; h.spin = 0; m.rotation.x = 0.15; } }
    }
    if (h.age > 12) { m.removeFromParent(); this.lostHat = null; }
  }
  get radius() { return this.d.radius; }
  /** How far in front of the torso the muzzle is, for the current weapon. */
  get muzzleReach() { return this.weapon === 'shotgun' ? this.meta.muzzle_fwd : this.models[this.weapon].muzzleReach; }
  /** 'shotgun' | 'pistol' | 'smg'. cfg: { fireSpeed, fireWeight } how fast and how strongly the authored fire kick plays (fast guns get a short, light kick). */
  setWeapon(id, cfg = {}) {
    this.weapon = id; const sg = id === 'shotgun';
    for (const m of this.shotgunParts) m.visible = sg;
    this.belt.visible = sg;
    for (const [k, m] of Object.entries(this.models)) m.setVisible(k === id);
    this.fireSpeed = cfg.fireSpeed ?? 1; this.fireWeight = cfg.fireWeight ?? 1; this.reloadPrev = -1;
  }

  /**
   * s: { x, y, vx, vy, speed, aimYaw|null }, p: tuning (maxSpeed, aimFollow, legsFollow, squash, lean, bob, stepLen)
   * Positions are world X and world Z (called y in the 2D sim).
   */
  update(dt, s, p) {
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

    // arms + gun: scrub the authored clips. Reload progress comes straight from the gun's state, so animation, sounds and ammo never drift apart.
    const rl = s.reload ?? -1, pose = reloadPose(rl);
    const need = s.spent ?? [true, true], needN = (need[0] ? 1 : 0) + (need[1] ? 1 : 0);     // which chambers are empty: that is all this reload ejects, fetches and loads
    const sg = this.weapon === 'shotgun';
    for (const stage of crossed(this.reloadPrev, rl)) { if (sg) this.#reloadStage(stage, need); else this.onReloadStage?.(stage, this); }   // the sounds and clicks follow the same stages for every gun
    this.reloadPrev = rl;
    this.fireT += dt;
    this.wReload += ((sg && rl >= 0 ? 1 : 0) - this.wReload) * smooth(40, dt);       // only the shotgun uses the authored reload clip; the others reload with their own motion                       // blend in/out over a few frames; the poses match at both ends anyway
    const ft = this.fireT * this.fireSpeed, wFire = ft < this.dur.fire ? this.fireWeight : 0, wR = this.wReload, wF = (1 - wR) * wFire, wH = 1 - wR - wF;
    const set = (name, w, t) => { const a = this.act[name]; a.setEffectiveWeight(Math.max(0, w)); a.time = clamp(t, 0, this.dur[name] - 1e-3); };
    set('reload', wR, Math.max(0, rl) * this.dur.reload); set('fire', wF, ft); set('hold', wH, ((this.t % this.dur.hold) + this.dur.hold) % this.dur.hold);
    this.#restoreAuthored();                                              // the mixer only writes a bone when the authored value changes, so hand it back what it wrote
    this.mixer.update(0);
    this.sideG += (((sg && rl >= 0) ? 0 : 1) - this.sideG) * smooth(12, dt); this.#sideHold(this.sideG);
    this.models[this.weapon]?.update(dt, rl);
    this.rig.position.y = bob * 0.5;
    this.handShellsHidden = !pose.shellsInHand;
    this.carried.forEach((c, i) => { if (c) c.visible = sg && !!need[i]; });
    const taken = this.beltByReach.slice(0, needN);
    for (const b of this.beltShells) b.sh.visible = !(pose.beltTaken && taken.includes(b));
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
    for (const [up, fore, hand] of arms) {
      const S = up.getWorldPosition(_a).clone(), E = fore.getWorldPosition(_c).clone(), H = hand.getWorldPosition(_d).clone(), hq = hand.getWorldQuaternion(_q2).clone();
      const T = H.clone().add(shift), l1 = E.distanceTo(S), l2 = H.distanceTo(E);
      const dir = _e.copy(T).sub(S), d = Math.min(dir.length(), (l1 + l2) * 0.999); dir.normalize();
      const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
      const pole = _f.copy(E).sub(S); pole.addScaledVector(dir, -pole.dot(dir)); if (pole.lengthSq() < 1e-8) pole.set(0, -1, 0); pole.normalize();
      const E2 = S.clone().addScaledVector(dir, along).addScaledVector(pole, h), Tc = S.clone().addScaledVector(dir, d);
      this.#aim(up, S, E, E2);
      this.#aim(fore, E2, hand.getWorldPosition(_d).clone(), Tc);
      fore.getWorldQuaternion(_q); hand.quaternion.copy(_q.invert().multiply(hq)); hand.updateWorldMatrix(false, true);
    }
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

  #reloadStage(stage, need) {
    if (stage === 'eject') {
      this.root.updateMatrixWorld(true); const cos = Math.cos(this.aimYaw), sin = Math.sin(this.aimYaw);
      for (let i = 0; i < 2; i++) {
        if (!need[i]) continue;
        const w = this.chamberBones[i].getWorldPosition(new THREE.Vector3()), side = i === 0 ? -1 : 1;     // chambers pop up and out to either side, then tumble to the ground
        this.fx?.casing(w.x, w.y, w.z, -cos * side * R2(0.8, 1.6) + sin * R2(-1.4, -0.4), R2(4, 5.5), sin * side * R2(0.8, 1.6) + cos * R2(-1.4, -0.4));
      }
    }
    this.onReloadStage?.(stage, this);
  }

  /** Pull the trigger visually: plays the authored fire clip (recoil of gun and arms). */
  fire() { this.fireT = 0; this.models[this.weapon]?.kick(); }

  /**
   * Put the visible hero exactly where the simulation says it is, aimed along `yaw`, right now. Called at the instant of firing so the gun,
   * the muzzle flash and the pellet origin all come from the same pose (the torso normally eases toward the aim over a few frames,
   * and the body is only moved once per rendered frame).
   */
  snapAim(x, y, yaw) { this.aimYaw = yaw; this.root.position.set(x, 0, y); this.torso.rotation.y = yaw; this.root.updateMatrixWorld(true); }

  /** World position of the muzzle (where the pellets and the flash start). */
  muzzleWorld(out = new THREE.Vector3()) { this.root.updateMatrixWorld(true); return (this.models[this.weapon]?.muzzle ?? this.muzzleBone).getWorldPosition(out); }
}
