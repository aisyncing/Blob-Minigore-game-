// The game: pick a design on the turntable, then survive waves of furry critters in the arena with a machine gun (and the shotguns and grenade launchers the crates bring).
// A training range (north-west, still and patrolling dummies and a pattern board) doubles as the practice mode.
//
// This file wires the pieces together and owns the fixed 120 Hz simulation step and the run (waves, hearts, score). The pieces:
//   game/*        pure simulation: movement, collision, pellets, aim help, gun, critters, waves, rules
//   input/*       devices -> one input snapshot; controller menus; rumble and adaptive triggers
//   hero/*        everything you see: the hero rig, enemy and dummy looks, turntable, HUD, aim visuals, camera, tuning panel
import * as THREE from 'three';
import { createStage, R2 } from '../engine/stage.js';
import { clamp } from '../engine/math.js';
for (const f of ['400 44px "SF Fedora"', '700 16px "Josefin Sans"', '400 14px "Josefin Sans"']) document.fonts?.load(f).catch(() => {});      // the embedded fonts, ready before the first frame that needs them (canvas text too)
import { createFx } from '../engine/fx.js';
import * as audio from '../engine/audio.js';
import { createArena } from '../game/arena.js';
import { LAYOUT } from '../game/layout.js';
import { resolveWorld, circleVsCircle } from '../game/collide.js';
import { stepVelocity } from '../game/movement.js';
import { PelletSim, pelletPattern } from '../game/pellets.js';
import { createShotgun } from '../game/shotgun.js';
import { chooseAim, createAutoGate, limitSwing } from '../game/assist.js';
import { launchBlast } from '../game/blast.js';
import { Target } from '../game/targets.js';
import { createDirector, paceFor, isHorde } from '../game/waves.js';
import { createNav } from '../game/nav.js';
import { createSpawner } from '../game/spawn.js';
import { createHealth, createScore } from '../game/run.js';
import { createTutorial } from '../game/tutorial.js';
import { RULES } from '../game/rules.js';
import { mouseAim } from '../input/process.js';
import { createInput } from '../input/source.js';
import { createMenuNav, menuCommands } from '../input/menu.js';
import { createHaptics } from '../input/haptics.js';
import { createDualSense } from '../input/dualsense.js';
import { tuning, DEFS } from '../tuning.js';
import { DESIGNS } from './designs.js';
import { Hero } from './hero.js';
import { loadRig } from './rigAsset.js';
import { DummyView } from './dummy.js';
import { CritterView, PALETTE } from './critter.js';
import { Critter } from '../game/critters.js';
import { PAGE, $ } from './page.js';
import { createTurntable } from './turntable.js';
import { createShotVisuals } from './shotViz.js';
import { createHud, resultHtml, fitNumbers } from './hud.js';
import { createHaloView } from './spawnHalo.js';
import { createCloverView } from './cloverView.js';
import { createCrateView } from './crateView.js';
import { createFlame } from '../engine/flame.js';
import { flameHits, chompHits, pulseHits } from '../game/powers.js';
import { createLoadout, weaponStats } from '../game/loadout.js';
import { GrenadeSim, blastDamage } from '../game/grenades.js';
import { createGrenadeView } from './grenadeView.js';
import { createCrates } from '../game/crates.js';
import { createPickups } from '../game/pickups.js';
import { createPickupView } from './pickupView.js';
import { createCamp } from '../game/camp.js';
import { deathStyle, KILLERS, KILLER_NAMES } from '../game/deathStyle.js';
let DEATH_STYLES = __DEATH_STYLES__;          // true only in the death-lab build until the per-enemy, per-weapon deaths are approved
import { createClovers, createBeast } from '../game/clovers.js';
import { createCameraRig } from './camera.js';
import { createPanel } from './panel.js';
import { createTutorialView } from './tutorialView.js';

const STEP = 1 / RULES.sim.hz;
const { hero: HERO, run: RUN, feedback: FEEDBACK } = RULES;

/* ------------------------------ page and engine ------------------------------ */
$('#app').innerHTML = PAGE;
const canvas = $('#c');
const stage = createStage(canvas), fx = createFx(stage.scene);
const view = { left: 0, top: 0, width: 1, height: 1 };                  // the canvas rect in CSS pixels, refreshed on resize (not every frame)
const measure = () => { const r = canvas.getBoundingClientRect(); view.left = r.left; view.top = r.top; view.width = r.width; view.height = r.height; };
addEventListener('resize', measure); measure();
const arena = createArena(stage);
const navs = {}, routes = new Proxy({}, { get: (_, k) => { const n = navs[arena.stageName], v = n[k]; return typeof v === 'function' ? v.bind(n) : v; } });   // critters' route map round the walls (src/game/nav.js), one per stage; `routes` is whichever stage is showing
function showStage(name) { if (arena.stageName !== name) arena.setStage(name); navs[name] ||= createNav(arena.world); }
showStage('range');
const spawner = createSpawner({ world: arena.world, nav: routes, stage: { get gates() { return arena.stage.gates; } } });   // where and how critters arrive (src/game/spawn.js): through the stage's gates
const halos = createHaloView(stage.scene, spawner);                   // the halo on the ground that announces each spawn area
const rig = await loadRig();                                  // arms authored in Blender, plus the machine gun, shotgun and launcher models
const heroes = DESIGNS.map(d => new Hero(d, stage, fx, rig));
const clovers = createClovers(), beastMode = createBeast(), cloverView = createCloverView(stage.scene);   // Iteration 6: dropped clovers, the meter and beast mode (src/game/clovers.js)
const pickups = createPickups(), pickupView = createPickupView(stage.scene), loadout = createLoadout(), crates = createCrates(), crateView = createCrateView(stage.scene, rig), pulseState = {};   // the crate weapons in hand, airdrops, the root pulse's timer
const camp = createCamp(); let campRing = 0; const autoGate = createAutoGate(RULES.aim.auto);          // standing still is punished (src/game/camp.js); the gate: Auto-aim is only on while you move
const flame = createFlame(stage.scene, stage.camera);          // the realistic flamethrower (docs/flamethrower-research.md, option D)
const grenades = new GrenadeSim(), grenadeView = createGrenadeView(stage.scene);
let wasBeast = false;
const cheats = /[?&]beast/.test(location.search); let prevY = false;   // ?beast keeps the B key / controller △ shortcut that starts beast mode by hand
let selected = 0, mode = 'compare';
const turntable = createTurntable({ scene: stage.scene, camera: stage.camera, heroes, labels: $('#turntableNames') });

/* ------------------------------ the training range ------------------------------ */
const targets = [], views = new Map();
for (const [x, y] of LAYOUT.range.still) targets.push(new Target({ x, y }));
{ const pc = LAYOUT.range.patrol; for (let i = 0; i < pc.count; i++) targets.push(new Target({ x: 0, y: 0, path: pc.path, speed: pc.speed, phase: i / pc.count })); }
const dummies = targets.slice();                          // the training dummies; targets = dummies + every critter that is out of the ground
for (const t of dummies) views.set(t, new DummyView(arena.group, t, stage.camera));
const critters = [];                                       // every critter, including ones still warning, climbing out, or just killed

const shotViz = createShotVisuals(stage.scene);

/* ------------------------------ player and gun (the simulation state) ------------------------------ */
const player = { x: arena.spawn.x, y: arena.spawn.y, vx: 0, vy: 0, aimX: 0, aimY: -1, hasAim: false, speed: 0, impact: 0, skidT: 0, v: { x: 0, y: 0 }, kb: { x: 0, y: 0 }, assistTarget: null };   // kb: recoil shove, decays on its own so braking cannot cancel it instantly
const P = {};                                              // the live tuning values the game reads, refreshed whenever a setting changes
function readTuning() {
  P.maxSpeed = tuning.get('move.maxSpeed'); P.accel = tuning.get('move.accel'); P.brake = tuning.get('move.brake'); P.turnAccel = tuning.get('move.turnAccel');
  P.aimFollow = tuning.get('aim.follow'); P.legsFollow = tuning.get('legs.follow'); P.squash = tuning.get('anim.squash'); P.lean = tuning.get('anim.lean'); P.bob = tuning.get('anim.bob'); P.stepLen = tuning.get('anim.stepLen');
  P.pellets = tuning.get('gun.pellets'); P.spread = tuning.get('gun.spread') * Math.PI / 180; P.bias = tuning.get('gun.bias'); P.damage = tuning.get('gun.damage'); P.range = tuning.get('gun.range');
  P.falloffStart = tuning.get('gun.falloffStart'); P.minDamage = tuning.get('gun.minDamage'); P.pelletSpeed = tuning.get('gun.pelletSpeed'); P.interval = tuning.get('gun.interval'); P.reload = tuning.get('gun.reload');
  P.hold = tuning.get('gun.hold'); P.capacity = tuning.get('gun.capacity'); P.recoil = tuning.get('gun.recoil'); P.assistMode = ['manual', 'assist', 'auto'][tuning.get('assist.mode')]; P.assistCone = tuning.get('assist.cone'); P.assistStrength = tuning.get('assist.strength');
  P.camKick = tuning.get('fx.camKick'); P.hitPause = tuning.get('fx.hitPause'); P.rumble = tuning.get('fx.rumble') > 0.5; P.numbers = tuning.get('fx.numbers') > 0.5;
  P.camDist = tuning.get('cam.dist'); P.camTilt = tuning.get('cam.tilt'); P.camFollow = tuning.get('cam.follow'); P.camVelLead = tuning.get('cam.velLead'); P.camAimLead = tuning.get('cam.aimLead');
}
readTuning(); tuning.onChange(readTuning);
const gun = createShotgun({ capacity: P.capacity, interval: P.interval, reload: P.reload, hold: P.hold });
const pellets = new PelletSim();
const stats = { shots: 0, pellets: 0, hits: 0, damage: 0, kills: 0, recent: new Map(), last: null };
let shotId = 0, pauseT = 0;
const camera = createCameraRig(stage);

/* ------------------------------ input ------------------------------ */
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ndc = new THREE.Vector2(), hit = new THREE.Vector3();
let lastClient = { x: 0, y: 0 };
function groundPoint(cx, cy) {
  ndc.set((cx - view.left) / view.width * 2 - 1, -((cy - view.top) / view.height) * 2 + 1);
  ray.setFromCamera(ndc, stage.camera); return ray.ray.intersectPlane(plane, hit) ? { x: hit.x, y: hit.z } : null;
}
canvas.addEventListener('pointermove', e => { lastClient = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener('pointerdown', e => { lastClient = { x: e.clientX, y: e.clientY }; });
const input = createInput({ target: canvas, toWorld: e => groundPoint(e.clientX, e.clientY), origin: () => player, lastAim: () => ({ x: player.aimX, y: player.aimY }), tuning });
const snap = input.snap;

/* ------------------------------ controller feel: rumble patterns + PS5 adaptive triggers ------------------------------ */
const dualsense = createDualSense({ onStatus: t => { const el = document.querySelector('#dsStatus'); if (el) el.textContent = t; } });
const rumbleLevel = k => Math.pow(Math.min(10, Math.max(0, tuning.get(k))) / 10, 1.5);       // 0-10 slider; a gentle curve because the motors respond steeply at the low end
const haptics = createHaptics({
  rumble: (strong, weak, ms) => { if (!P.rumble || snap.source !== 'controller') return; if (!dualsense.motors(strong, weak, ms)) snap.pad.rumble?.(strong, weak, ms); },   // over the DualSense link when connected (reliable on Bluetooth), else the browser's rumble; only for a controller player
  trigger: dualsense, scale: () => rumbleLevel('fx.vibAll'), mix: g => rumbleLevel(g === 'reload' ? 'fx.vibReload' : g === 'walk' ? 'fx.vibWalk' : 'fx.vibShoot'), triggersOn: () => tuning.get('fx.triggers') > 0.5,
});
const smart = () => tuning.get('fx.smartRumble') > 0.5;
const releaseTriggers = () => dualsense.release();                              // never leave the triggers stiff when the page goes away
addEventListener('pagehide', releaseTriggers); document.addEventListener('visibilitychange', () => { if (document.hidden) releaseTriggers(); });
dualsense.autoConnect();                                                        // a controller allowed before reconnects by itself

/* ------------------------------ the run: waves of critters, hearts, score ------------------------------ */
const health = createHealth(), score = createScore(), director = createDirector({ pace: paceFor });
const hud = createHud(stage.camera), tutorialView = createTutorialView(stage.camera);
const bestKey = 'blobshooter.best';
const loadBest = () => { try { return +localStorage.getItem(bestKey) || 0; } catch { return 0; } };
const tutorial = createTutorial(), tutorialOff = /[?&]tutorial=off/.test(location.search);   // the first-run lesson (move, aim, shoot, then a short grenade lesson); ?tutorial=off skips it (automated tests)
const run = { mode: /[?&]practice/.test(location.search) ? 'practice' : 'run', state: 'idle', overT: 0, best: loadBest(), time: 0 };   // mode: 'run' (survival) or 'practice' (just the dummies)
const syncTargets = () => { targets.length = dummies.length; for (const c of critters) if (c.alive) targets.push(c); };
function addCritter(c) { critters.push(c); views.set(c, new CritterView(arena.group, c)); return c; }
/* the first-run lesson's enemy: once the movement step is done one small critter walks toward the hero, stops a few steps away and waits to be shot (the lesson ends when it dies).
   It comes in off to one side of where the gun points, so the player has to aim at it with the right stick before shooting */
let tutEnemy = null, tutSpeed = 0, tutRing = 0;
function spawnTutorialEnemy() {
  const ax = player.hasAim ? player.aimX : 0, ay = player.hasAim ? player.aimY : -1, base = Math.atan2(ay, ax), side = Math.random() < 0.5 ? 1 : -1;
  const g = spawner.gateSpot('small', player, { aimX: ax, aimY: ay });            // on a stage with gates the lesson's enemy walks in through one, off to one side of where the gun points
  if (g) { tutEnemy = addCritter(new Critter({ tier: 'small', x: g.x, y: g.y, warn: 1.0, rise: 0.45, speedK: 1.35 })); tutSpeed = tutEnemy.speed; tutorial.expectKill(); return; }
  for (const da of [1.1, -1.1, 0.8, -0.8, 1.6, -1.6, 2.2, -2.2, 0.5, -0.5].map((a, i) => a * (i % 2 ? -side : side))) for (const d of [10, 11, 12]) {
    const x = player.x + Math.cos(base + da) * d, y = player.y + Math.sin(base + da) * d;
    if (spawner.valid('small', x, y, player)) { tutEnemy = addCritter(new Critter({ tier: 'small', x, y, warn: 1.0, rise: 0.45, speedK: 0.9 })); tutSpeed = tutEnemy.speed; tutorial.expectKill(); return; }
  }
}
function tutorialEnemyStep(h) {
  const stage = tutorial.state.stage; if (stage !== 'wait' && stage !== 'aim' && stage !== 'shoot') return;
  if (!tutEnemy) { spawnTutorialEnemy(); return; }
  const c = tutEnemy; if (!c.alive && c.state !== 'warn' && c.state !== 'rise') return;
  c.speed = Math.hypot(c.x - player.x, c.y - player.y) < 5.5 ? 0 : tutSpeed;        // it never reaches the hero: it waits to be shot
  if (c.state === 'chase' && (tutRing -= h) <= 0) { tutRing = 0.5; fx.ring(c.x, c.y, c.r * 2.4, '#ffd23f', 0.6); }       // a gold ring pulses round it
}
/** What the lesson needs to know each frame: how far the lesson enemy is, whether the player (not the aim help) has the gun pointed at it, and the grenade lesson's conditions */
function tutorialSight() {
  const T = RULES.tutorial, e = tutEnemy && tutEnemy.state === 'chase' && tutEnemy.alive ? tutEnemy : null, out = { enemyDist: null, aimErr: null, engage: Math.max(5.6, Math.min(T.engage, P.falloffStart)) };      // inside the gun's full-damage distance, but never closer than the spot where the enemy stops
  if (e) {
    const dx = e.x - player.x, dy = e.y - player.y; out.enemyDist = Math.hypot(dx, dy);
    if (snap.mouseAim || snap.aim.mag > 0.02) { const d = Math.atan2(player.aimX, player.aimY) - Math.atan2(dx, dy); out.aimErr = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); }
  }
  if (tutorial.done) {
    out.launcher = loadout.active && loadout.kinds.includes('launcher') && !(beastMode.active && heroes[selected].key === 'marshmallow'); out.lobDist = lobDist;
    out.enemyNear = out.launcher && critters.some(c => c.alive && c.state !== 'warn' && c.state !== 'rise' && Math.hypot(c.x - player.x, c.y - player.y) <= T.lobRange);
  }
  return out;
}
function clearCritters() { tutEnemy = null; for (const c of critters) { views.get(c)?.dispose(); views.delete(c); } critters.length = 0; syncTargets(); }
function setDummies(on) { for (const t of dummies) { t.alive = on; t.hp = t.maxHp; t.respawnT = on ? 2.5 : 1e9; t.deadFor = 0; views.get(t).group.visible = on; if (on) views.get(t).respawn(); } }
function resetPlayer() { player.x = arena.spawn.x; player.y = arena.spawn.y; player.v.x = player.v.y = 0; player.kb.x = player.kb.y = 0; player.speed = 0; gun.reset(); pellets.clear(); }
function startRun() {
  pendingNote = ''; showStage(run.mode === 'run' ? (['ruins', 'void', 'courtyard', 'range', 'field'].find(n => new RegExp('[?&]stage=' + n).test(location.search)) || 'meadow') : 'range');       // survival is played in the walled courtyard, practice on the open training range (survival defaults to the empty black void; ?stage=range keeps it on the range, which the old mechanics tests rely on, and ?stage=courtyard loads the walled courtyard)
  beastMode.reset(); clovers.reset(); cloverView.clear(); loadout.reset(); camp.reset(); flame.clear(); grenades.clear(); grenadeView.clear(); crates.reset(); crateView.clear(); arena.resetCrates(); pickups.reset(); pickupView.clear(); navs[arena.stageName]?.rebuild(); director.setSurge(false); wasBeast = false;
  clearCritters(); spawner.halos.length = 0; director.reset(); health.reset(); score.reset(); run.state = run.mode === 'run' ? 'playing' : 'idle'; run.overT = 0; run.time = 0; hud.reset();
  resetPlayer(); pauseT = 0;
  tutorial.cancel(); if (run.mode === 'run' && !tutorialOff) tutorial.begin();      // a run that is still in the lesson starts it over; a finished lesson stays finished
  setDummies(run.mode === 'practice'); hud.hideOver(); heroes[selected].root.visible = true;
  $('#bPractice').textContent = run.mode === 'run' ? 'Practice range' : 'Back to survival';
  document.body.classList.toggle('practice', run.mode === 'practice');
}
let overSel = 0;      // which game-over choice is highlighted: 0 Play again, 1 Main menu
const overPick = i => { overSel = i; hud.overSelect(i); }, overGo = i => { if (i === 0) startRun(); else setMode('compare'); };
function endRun() {
  run.state = 'over'; run.overT = 0; overSel = 0; audio.sfx.over(); haptics.play('hurt');
  const pts = score.state.points, isBest = pts > run.best; if (isBest) { run.best = pts; try { localStorage.setItem(bestKey, String(pts)); } catch { /* ignore */ } }
  const result = { wave: Math.max(1, director.state.wave), kills: score.state.kills, points: pts, best: run.best, isBest };
  $('#runBody').innerHTML = resultHtml({ ...result, title: 'Last run' }); $('#runLine').classList.add('has'); fitNumbers($('#runBody')); heroes[selected].root.visible = true;
  hud.showOver({ ...result, title: 'Game over' });
}
function hurtPlayer(c) {
  if (beastMode.active) return;                              // a beast cannot be hurt
  if (!health.hit(1)) return;
  const dx = player.x - c.x, dy = player.y - c.y, d = Math.hypot(dx, dy) || 1; player.kb.x += dx / d * RUN.hurtShove; player.kb.y += dy / d * RUN.hurtShove;
  camera.shake(0.55); pauseT = Math.max(pauseT, 0.05); audio.sfx.hurt(); haptics.play('hurt'); fx.sparks(player.x, player.y, dx / d, dy / d, '#ff6b6b', 8);
  const vg = $('#vig'); vg.classList.add('hurt'); setTimeout(() => vg.classList.remove('hurt'), 260);
  if (health.dead) endRun();
}
function critterDied(c, dx = 0, dy = 0, S = deathStyle(c.tier, 'bullet', { enabled: false })) {
  if (c === tutEnemy) { tutEnemy = null; tutorial.onEnemyDead(); }
  const pal = PALETTE[c.tier]; let gained = score.kill(c.def.score); c.goneAt = clock + Math.max(RUN.corpseLinger, S.T);
  if (beastMode.scoreMult > 1) { const extra = gained * (beastMode.scoreMult - 1); score.state.points += extra; gained += extra; }       // beast mode doubles every kill
  if (run.mode === 'run' && !beastMode.active) clovers.maybeDrop(c.x, c.y, c.tier);
  if (run.mode === 'run' && run.state === 'playing' && crates.onKill(player, arena.world)) audio.sfx.clear();       // every so many kills a crate drops
  if (S.split) setTimeout(() => { if (run.state === 'playing' && mode === 'play') for (const k of c.splits()) addCritter(k); }, S.T * S.splitAt * 1000);       // the Furries leap out once the Giant has opened
  else for (const k of c.splits()) addCritter(k);
  if (run.mode === 'run') fx.number(c.x, 2.4, c.y, '+' + gained, score.mult > 1 ? '#ffd23f' : '#ffffff');
  deathFx(c, dx, dy, pal, S);
}
/** What a killed critter leaves behind: a flash and shockwave, tufts of fur, chunky pieces flung along the shot, a splat on the ground, and a jolt of camera. Bigger critters, bigger everything. */
const fireDeaths = [], sandDeaths = [];
function deathFx(c, dx, dy, pal, S) {
  const T = c.tier, big = T === 'big', mid = T === 'mid', sc = big ? 2.4 : mid ? 1.5 : 1, dl = Math.hypot(dx, dy), ux = dl > 1e-6 ? dx / dl : 0, uy = dl > 1e-6 ? dy / dl : 0, hasDir = dl > 1e-6;
  const dirt = S.kind === 'dirt', ash = S.kind === 'none' && S.splat > 0;
  fx.sheet('impact', c.x, 0.9, c.y, c.r * (big ? 3 : 3.4) * S.flash, 0.28);
  fx.ring(c.x, c.y, c.r * (big ? 3.4 : 2.6) * S.ring, dirt ? '#8a6a3a' : '#fff6e8', 0.3); fx.ring(c.x, c.y, c.r * (big ? 2.6 : 2.0) * S.ring, dirt ? '#6bd47a' : pal.body, 0.45);
  const tufts = Math.round((big ? 22 : mid ? 14 : 8) * (S.kind === 'none' ? 0.3 : 1));
  for (let i = 0; i < tufts; i++) { const a = Math.random() * 6.28, sp = R2(2, 6); fx.emit(c.x, 0.9, c.y, Math.cos(a) * sp + ux * 2, R2(2, 6), Math.sin(a) * sp + uy * 2, R2(0.4, 0.8), R2(0.07, 0.15), dirt ? (i & 1 ? '#6b4a2a' : '#6bd47a') : S.char > 0.8 ? (i & 1 ? '#2d2723' : '#ff8a2a') : i & 1 ? pal.body : pal.tuft, { g: 14, op: 1 }); }
  const pieces = Math.round((big ? 14 : mid ? 8 : 5) * S.chunks);                          // chunks fly out mostly the way the shot was going
  for (let i = 0; i < pieces; i++) { const a = Math.random() * 6.28, sp = R2(2, 5) * (S.chunks > 1.8 ? 1.6 : 1), fl = hasDir ? R2(3, 9) * (S.chunks > 1.8 ? 1.5 : 1) : 0; fx.chunk(c.x, 0.5 + R2(0, 0.6) * sc, c.y, Math.cos(a) * sp + ux * fl, R2(4, 9), Math.sin(a) * sp + uy * fl, R2(0.1, 0.19) * (0.7 + sc * 0.45), dirt ? (i & 1 ? '#6b4a2a' : '#4f8a3a') : i % 3 === 0 ? '#4a2210' : i & 1 ? pal.body : pal.tuft, R2(0.8, 1.3)); }
  if (S.splat > 0) {
    fx.splat(c.x + ux * 0.3, c.y + uy * 0.3, c.r * R2(2.8, 3.6) * (big ? 1.3 : 1) * S.splat, S.splatColor, big ? 8 : 5.5, ash ? 0.7 : 0.8);
    if (!ash) for (let i = 0; i < (big ? 4 : mid ? 3 : 2); i++) { const d = R2(0.8, 2.4) * sc, a = (hasDir ? Math.atan2(uy, ux) : R2(0, 6.28)) + R2(-0.9, 0.9); fx.splat(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, R2(0.3, 0.7) * c.r * 1.6, S.splatColor, 4.5, 0.7); }       // drops flung along the shot
  }
  for (let i = 0; i < S.embers; i++) { const a = Math.random() * 6.28, sp = R2(0.4, 2); fx.emit(c.x + Math.cos(a) * c.r * 0.5, 0.6 + R2(0, 0.6), c.y + Math.sin(a) * c.r * 0.5, Math.cos(a) * sp, R2(2, 5), Math.sin(a) * sp, R2(0.7, 1.4), R2(0.04, 0.08), i & 1 ? '#ff9a2a' : '#ffd23f', { g: -2, op: 1 }); }       // embers float up
  for (let i = 0; i < S.sparkle; i++) { const a = Math.random() * 6.28, sp = R2(1, 4), col = '#' + new THREE.Color().setHSL(Math.random(), 0.9, 0.65).getHexString(); fx.emit(c.x, 0.9, c.y, Math.cos(a) * sp - ux * 3, R2(1, 4), Math.sin(a) * sp - uy * 3, R2(0.4, 0.7), R2(0.05, 0.1), col, { g: 4, op: 1 }); }        // rainbow sparkles
  if (S.fireLag) fireDeaths.push({ x: c.x, y: c.y, t: 0, r: c.r });
  if (S.dissolve) sandDeaths.push({ c, t: 0, T: S.T });
  if (S.split) setTimeout(() => { fx.ring(c.x, c.y, c.r * 3, '#fff6e8', 0.45); camera.shake(0.2); audio.sfx.hit(1); for (let i = 0; i < 12; i++) { const a = Math.random() * 6.28, sp = R2(2, 6); fx.emit(c.x, 0.8, c.y, Math.cos(a) * sp, R2(3, 7), Math.sin(a) * sp, R2(0.5, 0.9), R2(0.07, 0.14), i & 1 ? '#efe4cc' : pal.tuft, { g: 10, op: 1 }); } }, S.T * S.splitAt * 1000);       // the moment it opens
  camera.shake((big ? 0.32 : mid ? 0.09 : 0.03) * S.shake);
  const stop = (big ? P.hitPause * 2 : mid ? P.hitPause * 0.6 : 0) * S.stop / (big ? 2 : 1); pauseT = Math.max(pauseT, stop);
}
function dummyDied(tg) {
  pauseT = Math.max(pauseT, P.hitPause);
  for (let i = 0; i < 22; i++) { const a = Math.random() * 6.28, sp = R2(2, 6); fx.emit(tg.x, 1, tg.y, Math.cos(a) * sp, R2(2, 6), Math.sin(a) * sp, R2(0.5, 0.9), R2(0.08, 0.16), ['#e8c85a', '#c9a66b', '#fff6e8', '#e85d5d'][i & 3], { g: 14, op: 1 }); }
  fx.ring(tg.x, tg.y, 2.6, '#ffd23f', 0.5);
}
/** A critter's strike (landed or dodged): the giant's slam rings the ground and thumps the camera (less the further away it is); smaller ones kick up dust. */
function strikeFx(c) {
  const dx = Math.sin(c.heading), dy = Math.cos(c.heading), hx = c.x + dx * c.r * 1.15, hy = c.y + dy * c.r * 1.15;
  if (c.tier === 'big') { fx.ring(hx, hy, 3.2, '#c9a66b', 0.5); fx.dust(hx, hy, dx, dy, 1); fx.dust(hx, hy, -dx, -dy, 0.8); camera.shake(0.45 * clamp(1 - Math.hypot(c.x - player.x, c.y - player.y) / 16, 0, 1)); }
  else fx.dust(hx, hy, dx, dy, c.tier === 'mid' ? 0.5 : 0.3);
}
/** Events from the wave director, inside a simulation step. */
/** Damage from the beast powers and the crate-free paths: the same reactions as a pellet hit, but throttled so a flame does not restart the hit animation every step. */
function hurtTarget(t, amount, dx, dy, { knock = 0, killer = 'bullet' } = {}) {
  const v = views.get(t), r = t.damage(amount); if (!v || (!r.dealt && !r.killed)) return r;
  if (!r.killed && t.kind === 'critter') { const k = t.hitSpawn?.(); if (k) addCritter(k); }       // a Furry sheds a Minifurry every time it is hit
  if (knock) t.knock?.(dx, dy, knock);
  if (clock - (t.fxAt ?? -1) > 0.14 || r.killed) { v.hit(dx, dy, Math.min(amount * 2.5, 18)); t.fxAt = clock; }
  if (r.killed) { stats.kills++; const S = t.kind === 'critter' ? deathStyle(t.tier, killer, { fiery: t.hot, enabled: DEATH_STYLES }) : null; v.kill(dx, dy, S); audio.sfx.pop(t.tier, score.state.chain, DEATH_STYLES ? killer : 'bullet'); haptics.hit(true, smart()); if (t.kind === 'critter') critterDied(t, dx, dy, S); else dummyDied(t); }
  return r;
}
function flameStep(h) {                                       // Marshmallow's beast: the flamethrower. Damage here; the flames themselves are src/engine/flame.js
  const R = RULES.powers.flame, ax = player.aimX, ay = player.aimY;
  for (const hit of flameHits(player, { x: ax, y: ay }, targets, h)) { hurtTarget(hit.t, hit.amount, hit.dx, hit.dy, { killer: 'flame' }); if (hit.t.kind === 'critter' && hit.t.alive) hit.t.burnT = R.burn; }       // anything in the cone takes damage and keeps taking a little for a moment
  const hero = heroes[selected]; hero.snapAim(player.x, player.y, Math.atan2(ax, ay)); hero.muzzleWorld(_m); flame.fire(_m.x, _m.z, ax, ay, h, { range: R.range, half: R.half });      // the stream starts at the muzzle of the flamethrower in Marshmallow's hands
}
/** the damage that lingers after the stream moves on, and the small flames and the charring on what is burning */
function burnStep(h) {
  for (let i = sandDeaths.length - 1; i >= 0; i--) {                                                          // crumbling into sand: grains fall from where the body is being eaten away
    const f = sandDeaths[i], v = views.get(f.c); f.t += h; if (!v || v.dying < 0 || v.dissolveH === null || f.t > 1.4) { sandDeaths.splice(i, 1); continue; }
    if (f.t > 0.3 * f.T) for (let n = 0; n < 2; n++) if (Math.random() < 0.35) fx.emit(f.c.x + R2(-0.6, 0.6) * f.c.r, Math.max(0.08, v.dissolveH), f.c.y + R2(-0.6, 0.6) * f.c.r, R2(-0.3, 0.3), R2(-0.2, 0.4), R2(-0.3, 0.3), R2(0.5, 0.9), R2(0.04, 0.08), Math.random() < 0.5 ? '#c9a86a' : '#a8895a', { g: 9, op: 1 });
  }
  for (let i = fireDeaths.length - 1; i >= 0; i--) { const f = fireDeaths[i]; f.t += h; if (f.t > 0.5) { fireDeaths.splice(i, 1); continue; } flame.burning(f.x, f.y, f.r * (1 - f.t / 0.5) * 0.9, h); }       // a Firefurry's flame stays where it was hit and dies out, lagging behind the body
  for (const c of critters) {
    if (c.hot && c.alive && c.state !== 'warn') flame.burning(c.x, c.y, c.r * 0.9, h);                 // a Firefurry is on fire
    const burning = c.burnT > 0 && c.alive;
    const v = views.get(c); if (v) v.burnOn = burning; if (burning) flame.burning(c.x, c.y, c.r, h);
    if (!burning) continue; c.burnT -= h; hurtTarget(c, RULES.powers.flame.burnDps * h, 0, 0, { killer: 'flame' });
  }
}
function chompStep(h, rad) {                                  // Gumdrop's beast: eats whatever it touches
  for (const hit of chompHits(player, rad, targets, h)) {
    const r = hurtTarget(hit.t, hit.amount, hit.dx, hit.dy, { knock: hit.eaten ? 0 : 14, killer: 'chomp' });
    const col = '#' + new THREE.Color().setHSL((clock * 0.9) % 1, 0.9, 0.6).getHexString();
    for (let i = 0; i < (r.killed ? 14 : 6); i++) { const a = Math.random() * 6.28, sp = R2(2, 6); fx.emit(hit.t.x, 0.9, hit.t.y, Math.cos(a) * sp, R2(1, 4), Math.sin(a) * sp, R2(0.3, 0.6), R2(0.07, 0.14), col, { g: 10, op: 1 }); }
    if (!r.killed) audio.sfx.hit(0.8);
  }
}
function pulseStep(h) {                                       // Sprout's beast: roots burst out all round it
  const hits = pulseHits(pulseState, h, player, targets); if (!hits) return;
  fx.ring(player.x, player.y, RULES.powers.pulse.radius * 1.05, '#7bd45a', 0.55); fx.ring(player.x, player.y, RULES.powers.pulse.radius * 0.6, '#8a5a32', 0.4); camera.shake(0.3); audio.sfx.pop();
  for (let i = 0; i < 30; i++) { const a = Math.random() * 6.28, sp = R2(2, 7); fx.emit(player.x, 0.4, player.y, Math.cos(a) * sp, R2(1, 5), Math.sin(a) * sp, R2(0.4, 0.8), R2(0.07, 0.16), i % 3 ? '#6bd47a' : '#8a5a32', { g: 12, op: 1 }); }
  for (const hit of hits) hurtTarget(hit.t, hit.amount, hit.dx, hit.dy, { knock: 22, killer: 'roots' });
}
/** One round from a crate gun in the given hand: shotgun pellets or a grenade. The gun is carried at the side, so the shot angles inward and crosses the aim line at AIM_FOCUS. */
/** Where the grenade will come down. The player sets how far (lobDist, from the hero): mouse = the cursor; controller = L1 / R1 (or D-pad down / up); keyboard = Q / E. It is shown on the ground as a ring the size of the blast. */
let lobDist = 6; const LOB = { min: 2.5, rate: 5 };
function lobTarget(hand) {
  const h = heroes[selected], ax = player.aimX, ay = player.aimY; h.muzzleWorld(_m, hand);
  const mx = _m.x, my = _m.z, fx0 = player.x + ax * AIM_FOCUS - mx, fy0 = player.y + ay * AIM_FOCUS - my, fl = Math.hypot(fx0, fy0) || 1, dx = fx0 / fl, dy = fy0 / fl, range = Math.max(1, lobDist - Math.hypot(mx - player.x, my - player.y));
  return { x: mx + dx * range, y: my + dy * range, range, dx, dy, mx, my };
}
function lobUpdate(h) {
  const maxD = weaponStats('launcher', loadout.state.level.launcher).range;
  if (snap.mouseAim) lobDist = clamp(Math.hypot(input.mouse.x - player.x, input.mouse.y - player.y), LOB.min, maxD);
  else { const more = input.keys.has('KeyE') || snap.buttons[5]?.pressed || snap.buttons[12]?.pressed, less = input.keys.has('KeyQ') || snap.buttons[4]?.pressed || snap.buttons[13]?.pressed; lobDist = clamp(lobDist + ((more ? 1 : 0) - (less ? 1 : 0)) * LOB.rate * h, LOB.min, maxD); }
}
function shootCrate(shot) {
  const h = heroes[selected], ax = player.aimX, ay = player.aimY, S = shot.stats, hand = shot.hand; h.snapAim(player.x, player.y, Math.atan2(ax, ay)); h.muzzleWorld(_m, hand);
  const muzzle = { x: _m.x, y: _m.z }, fx0 = player.x + ax * AIM_FOCUS - muzzle.x, fy0 = player.y + ay * AIM_FOCUS - muzzle.y, fl = Math.hypot(fx0, fy0) || 1, dir = { x: fx0 / fl, y: fy0 / fl }, id = ++shotId;
  if (shot.kind === 'shotgun') {
    launchBlast({ sim: pellets, from: player, muzzle, dir, angles: pelletPattern(S.pellets, S.spread, 0.2), spec: { range: S.range, damage: S.damage, falloffStart: S.falloffStart, minDamage: S.minDamage, src: 'shotgun' }, speed: () => S.speed * R2(0.9, 1.1), world: arena.world, targets, shot: id, onHit });
    fx.flash(_m.x, 0.8, _m.z, ax, ay, 2.2); fx.sparks(_m.x, _m.z, ax, ay, '#ffb347', 6); camera.shake(0.12); audio.sfx.shotgun();
    const px = -ay, py = ax; fx.casing(_m.x - ax * 0.4 + px * 0.2, 0.85, _m.z - ay * 0.4 + py * 0.2, px * R2(1.2, 2.4), R2(3, 4.5), py * R2(1.2, 2.4), false);
  } else {
    grenades.spawn(muzzle.x, muzzle.y, dir.x, dir.y, { ...S, range: lobTarget(hand).range });       // it comes down where the ring was
    fx.flash(_m.x, 0.8, _m.z, ax, ay, 1.6); fx.emit(_m.x, 0.8, _m.z, ax * 2, 0.6, ay * 2, 0.6, 0.35, '#cfc8bb', { grow: 2, op: 0.5 }); camera.shake(0.18); audio.sfx.launcher();
  }
  player.kb.x -= ax * S.recoil * 0.15; player.kb.y -= ay * S.recoil * 0.15; h.fire(hand); camera.kick(-ax * P.camKick * 4, -ay * P.camKick * 4); haptics.play('barrel1');
}
function grenadeBlast(g) {                                    // a grenade came down: everything within its radius takes damage that is strongest at the middle
  fx.ring(g.x, g.y, g.radius, '#ffb347', 0.5); fx.ring(g.x, g.y, g.radius * 0.6, '#fff2c4', 0.3); fx.sheet('explosion', g.x, 1.2, g.y, g.radius * 2.2, 0.6);
  for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, sp = R2(3, 9); fx.emit(g.x, 0.5, g.y, Math.cos(a) * sp, R2(1, 6), Math.sin(a) * sp, R2(0.4, 0.8), R2(0.08, 0.18), i % 3 ? '#ffb347' : '#6b5a48', { g: 12, op: 1 }); }
  camera.shake(0.45 * clamp(1 - Math.hypot(g.x - player.x, g.y - player.y) / 20, 0.3, 1)); audio.sfx.boom(); haptics.play('hurt');
  for (const c of arena.blastCrates(g.x, g.y, g.radius)) crateBroken(c);
  for (const t of targets.slice()) {
    if (!t.alive) continue; const dx = t.x - g.x, dy = t.y - g.y, d = Math.hypot(dx, dy) || 1, amount = blastDamage(d, g.radius, g.damage, t.r || 0); if (amount <= 0) continue;
    hurtTarget(t, t.kind === 'critter' ? t.hp + 1 : amount, dx / d, dy / d, { knock: 18, killer: 'grenade' });       // everything inside the blast radius dies, not just what the grenade lands on
  }
}
function onCrate(ev) {
  const c = ev.crate;
  if (ev.type === 'land') { camera.shake(0.3); fx.ring(c.x, c.y, 3.2, '#ffd23f', 0.5); for (let i = 0; i < 14; i++) fx.dust(c.x, c.y, Math.cos(i), Math.sin(i), 0.8); audio.sfx.hit(1); }
  else if (ev.type === 'open') { loadout.give(c.contents); fx.sheet('aura', c.x, 1.0, c.y, 3.2, 0.6); fx.sheet('impact', c.x, 1.0, c.y, 2.2, 0.35); camera.shake(0.2); audio.sfx.clear(); audio.sfx.wave(); }
}
let pendingNote = '';
function onWaveEvent(e) {
  if (e.type === 'wave') { spawner.begin(e.n, e.total, player); hud.banner('Wave ' + e.n, pendingNote); pendingNote = ''; audio.sfx.wave();      // the wave number sits at the top of the screen; no count of critters is ever announced
    if (crates.dueIn(e.n) && crates.drop(player, arena.world)) audio.sfx.clear(); }
  else if (e.type === 'spawn') for (const c of spawner.spawn(e.tier, player, { camp: camp.active ? RULES.camp.spawn : null })) addCritter(c);
  else if (e.type === 'clear') {
    const bonus = RUN.waveBonus * e.n; score.state.points += bonus; let sub = '+' + bonus + ' bonus';
    if (e.n % RUN.healEvery === 0 && health.state.hp < health.state.max) { health.heal(1); sub += ' · +1 heart'; }
    pendingNote = sub; audio.sfx.clear();      // no "cleared" call-out: the next wave announces itself (with the bonus as its note)
  }
}

/* ------------------------------ shooting ------------------------------ */
const _m = new THREE.Vector3(), AIM_FOCUS = 7;      // how far ahead the side-carried gun's shots cross the centre aim line
const muzzleReach = () => heroes[selected].muzzleReach;

function shoot(_barrel, ammoLeft = 1) {
  const h = heroes[selected], ax = player.aimX, ay = player.aimY;
  // the visible gun takes the exact aim and position of this shot first, so the flash, the gun and the bullet's start are one and the same place
  h.snapAim(player.x, player.y, Math.atan2(ax, ay)); h.muzzleWorld(_m);
  const muzzle = { x: _m.x, y: _m.z };
  const id = ++shotId, spec = { range: P.range, damage: P.damage, falloffStart: P.falloffStart, minDamage: P.minDamage, src: 'bullet' };
  const st = { id, fired: P.pellets, hits: 0, damage: 0, nearest: Infinity, kills: 0, t: performance.now() }; stats.recent.set(id, st); stats.last = st; stats.shots++; stats.pellets += P.pellets;
  if (stats.recent.size > 6) stats.recent.delete(stats.recent.keys().next().value);
  // anything between the player and the muzzle (a dummy against the gun, a wall) is resolved before the bullet starts flying; the gun is carried at the
  // side, so the shot angles inward and crosses the aim line out in front, where you are aiming
  const fx0 = player.x + ax * AIM_FOCUS - muzzle.x, fy0 = player.y + ay * AIM_FOCUS - muzzle.y, fl = Math.hypot(fx0, fy0) || 1, dir = { x: fx0 / fl, y: fy0 / fl };
  const spreadNow = P.spread;                                 // the machine gun's own spread: the same on every bullet, as in Minigore
  launchBlast({ sim: pellets, from: player, muzzle, dir, angles: pelletPattern(P.pellets, spreadNow, P.bias), spec, speed: () => P.pelletSpeed * R2(0.97, 1.03), world: arena.world, targets, shot: id, onHit });
  // recoil on the hero, kick on the gun and camera
  player.kb.x -= ax * P.recoil; player.kb.y -= ay * P.recoil; h.fire();
  const kbm = Math.hypot(player.kb.x, player.kb.y); if (kbm > HERO.maxShove) { player.kb.x *= HERO.maxShove / kbm; player.kb.y *= HERO.maxShove / kbm; }
  camera.kick(-ax * P.camKick * 5, -ay * P.camKick * 5);
  // the muzzle flash is drawn where the bullet starts; a brass casing flips out
  fx.flash(_m.x, 0.8, _m.z, ax, ay, 1.5); fx.sparks(_m.x, _m.z, ax, ay, '#ffd88a', 3);
  const px = -ay, py = ax; fx.casing(_m.x - ax * (h.muzzleReach - 0.55) + px * 0.18, 0.85, _m.z - ay * (h.muzzleReach - 0.55) + py * 0.18, px * R2(1.4, 2.4), R2(3, 4.5), py * R2(1.4, 2.4), true);
  audio.sfx.mg(); haptics.shot(ammoLeft, P.capacity);
}
/** A wooden crate prop was smashed: splinters, a thud, the ground is open again for walking and routes, and now and then it leaves a heart. */
function crateBroken(c) {
  for (let i = 0; i < 16; i++) { const a = Math.random() * 6.28, sp = R2(2, 6); fx.emit(c.x, 0.5, c.y, Math.cos(a) * sp, R2(1.5, 5), Math.sin(a) * sp, R2(0.5, 0.9), R2(0.1, 0.2), ['#a8743c', '#7a4f26', '#c99a5a'][i % 3], { g: 12, op: 1 }); }
  fx.ring(c.x, c.y, 1.6, '#d9b36a', 0.3); audio.sfx.hit(1); camera.shake(0.12);
  navs[arena.stageName]?.rebuild();
  if (run.mode === 'run' && run.state === 'playing') pickups.drop(c.x, c.y);
}
function onHit(h) {
  const st = stats.recent.get(h.shot);
  if (h.kind === 'target') {
    const tg = h.ref, v = views.get(tg), r = tg.damage(h.src === 'shotgun' && tg.kind === 'critter' ? tg.hp + 1 : h.damage);       // a shotgun blast kills whatever it hits: one shot, one kill
    if (!r.killed && tg.kind === 'critter') { const k = tg.hitSpawn?.(); if (k) addCritter(k); }
    haptics.hit(r.killed, smart());
    stats.hits++; stats.damage += r.dealt; if (st) { st.hits++; st.damage += r.dealt; st.nearest = Math.min(st.nearest, h.dist); }
    v.hit(h.dx, h.dy, h.damage); tg.knock?.(h.dx, h.dy, h.damage); fx.sheet('impact', h.x, 0.8, h.y, r.killed ? 1.5 : 0.8, r.killed ? 0.35 : 0.22); fx.sparks(h.x, h.y, h.nx, h.ny, '#fff2c4', 2);
    for (let i = 0; i < 2; i++) fx.emit(h.x, 0.9, h.y, h.nx * R2(1, 3) + R2(-1, 1), R2(0.5, 2), h.ny * R2(1, 3) + R2(-1, 1), R2(0.25, 0.4), R2(0.06, 0.11), '#e8c85a', { g: 9, op: 0.95 });
    tg.dmgAcc = (tg.dmgAcc || 0) + r.dealt; tg.dmgT = FEEDBACK.numberDelay; tg.dmgKill = tg.dmgKill || r.killed;
    if (!(tg.sndT > 0)) { audio.sfx.hit(clamp(h.damage / 12, 0.3, 1)); tg.sndT = FEEDBACK.hitSoundGap; }
    if (r.killed) { stats.kills++; if (st) st.kills++; const S = tg.kind === 'critter' ? deathStyle(tg.tier, h.src || 'bullet', { fiery: tg.hot, enabled: DEATH_STYLES }) : null; v.kill(h.dx, h.dy, S); audio.sfx.pop(tg.tier, score.state.chain, DEATH_STYLES ? (h.src || 'bullet') : 'bullet'); if (tg.kind === 'critter') critterDied(tg, h.dx, h.dy, S); else dummyDied(tg); }
  } else {
    fx.sparks(h.x, h.y, h.nx, h.ny, '#ffe9a8', 4); fx.emit(h.x, 0.5, h.y, h.nx * 0.5, 0.4, h.ny * 0.5, 0.35, 0.1, '#cdbd9a', { grow: 1.6, op: 0.5 });
    if (h.ref.kind === 'board') arena.boardMark(h.x);
    if (h.ref.crate) { const r = arena.damageCrate(h.ref); if (r?.destroyed) crateBroken(r); }
  }
}

/* ------------------------------ simulation (fixed 120 Hz) ------------------------------ */
let prevFire = false;
function simStep(h) {
  if (mode !== 'play') { input.consumeTap(); return; }      // taps made on menus must not fire a shot when play starts
  if (run.state === 'over') { input.consumeTap(); run.overT += h; return; }
  run.time += h;
  if (__DEATH_LAB__ && labFire) { snap.fire = true; snap.mouseAim = false; snap.aim.x = snap.aim.y = snap.aim.mag = 0; snap.move.x = snap.move.y = snap.move.mag = 0; }      // the death lab holds the trigger itself, aimed straight ahead
  const v = player.v, boosted = beastMode.active && heroes[selected].key === 'gumdrop', ms = P.maxSpeed; if (boosted) P.maxSpeed = ms * RULES.powers.chomp.speed;
  stepVelocity(v, snap.move, P, h); P.maxSpeed = ms;
  const sp = Math.hypot(v.x, v.y), skid = HERO.skid;
  if (snap.move.mag > skid.minStick && sp > skid.minSpeed && (v.x * snap.move.x + v.y * snap.move.y) / (sp * snap.move.mag) < skid.against) { player.skidT -= h; if (player.skidT <= 0) { player.skidT = skid.every; fx.dust(player.x, player.y, v.x / sp, v.y / sp, 0.9); } }
  player.x += (v.x + player.kb.x) * h; player.y += (v.y + player.kb.y) * h;
  const kd = Math.exp(-HERO.shoveDecay * h); player.kb.x *= kd; player.kb.y *= kd;
  const rad = heroes[selected].radius;
  const impact = resolveWorld(player, v, rad, arena.world);
  for (const t of targets) if (t.alive && t.kind !== 'critter') circleVsCircle(player, v, rad, t);               // dummies are solid; critters crowd round instead (they keep out of the hero themselves)
  if (smart()) haptics.bump(impact);
  if (impact > HERO.bumpImpact && player.impact <= 0) { player.impact = 0.15; fx.dust(player.x, player.y, -v.x, -v.y, Math.min(1, impact / 7)); camera.shake(Math.min(0.25, impact * 0.025)); }
  player.impact -= h; player.vx = v.x + player.kb.x; player.vy = v.y + player.kb.y; player.speed = Math.hypot(player.vx, player.vy);

  // aim: explicit input (cursor, right stick, arrows) wins; otherwise auto mode picks a visible target; otherwise, while firing, the walking direction
  let explicit = { x: 0, y: 0 };
  if (snap.mouseAim) { const a = mouseAim(player, input.mouse, { x: player.aimX, y: player.aimY }); explicit = { x: a.x, y: a.y }; }
  else if (snap.aim.mag > 0.02) explicit = { x: snap.aim.x / snap.aim.mag, y: snap.aim.y / snap.aim.mag };
  // Auto-aim mode is deliberately limited (Iteration 9): it only locks on critters within AUTO.range, only while you are moving (it stays on AUTO.grace seconds after you stop), and
  // it swings between targets at a limited speed. Standing still means aiming with the stick yourself.
  const AUTO = RULES.aim.auto, autoMode = !snap.mouseAim && P.assistMode === 'auto';
  const autoOn = autoGate.update(h, player.speed);
  const helped = chooseAim(player, explicit, snap.move, snap.fire, targets, arena.world, { mode: snap.mouseAim ? 'manual' : autoMode && !autoOn ? 'manual' : P.assistMode, coneDeg: P.assistCone, strength: P.assistStrength, range: autoMode ? AUTO.range : P.range + RULES.aim.rangePad });
  if (helped.source === 'auto' && (player.aimX || player.aimY)) {                  // the aim turns toward the target, it does not teleport
    const s = limitSwing(player.aimX, player.aimY, helped.x, helped.y, AUTO.swing * h); helped.x = s.x; helped.y = s.y;
  }
  if (helped.aiming) { player.aimX = helped.x; player.aimY = helped.y; player.hasAim = true; } else player.hasAim = snap.fire;   // firing without any aim keeps the last direction
  player.assistTarget = helped.target;

  // the gun
  gun.setParams({ capacity: P.capacity, interval: P.interval, reload: P.reload, hold: P.hold });      // a changed reload time only applies to the NEXT reload
  if (snap.fire && !prevFire && (gun.reloading || gun.state.ammo <= 0)) { haptics.dry(); audio.sfx.dry(); }       // pulling a trigger that cannot fire: a small dry tick
  prevFire = snap.fire;
  const reloadKey = input.keys.has('KeyR') || !!snap.buttons[2]?.pressed;
  const hero = heroes[selected], flaming = beastMode.active && hero.key === 'marshmallow' && run.state === 'playing', crateOn = loadout.active && !flaming && run.state === 'playing';
  hero.setLoadout(flaming ? ['flamethrower'] : crateOn ? loadout.kinds : []);              // crate guns are in hand while they have rounds; the flamethrower beats them while rampaging; otherwise the machine gun
  if (crateOn && loadout.kinds.includes('launcher')) lobUpdate(h);
  if (crateOn) { for (const shot of loadout.update(h, snap.fire)) shootCrate(shot); } else loadout.update(h, false);
  grenades.step(h, arena.world, grenadeBlast);
  if (flaming && snap.fire) flameStep(h);
  for (const e of gun.update(h, { fire: snap.fire && !flaming && !crateOn, reload: reloadKey && !flaming && !crateOn })) {
    if (e.type === 'shot') { shoot(e.barrel, e.ammoLeft); tutorial.onShot(); }
    else if (e.type === 'reloadStart') audio.sfx.open();
    else if (e.type === 'reloadDone') { heroes[selected].finishReload(); haptics.reload('grab'); }                     // a tiny tick: the gun is ready
  }
  input.consumeTap();                                        // this step has now seen any tap; fire falls back to the real held state
  pellets.step(h, arena.world, targets, onHit);
  if (run.mode === 'run') {                                  // waves, critters, hearts
    health.update(h); score.update(h);
    if (run.state === 'playing') {                           // clovers: walk over one to collect it; enough of them and you turn into a beast
      const got = clovers.step(h, player);
      if (got) { audio.sfx.hit(0.35); fx.sheet('aura', player.x, 1.0, player.y, 1.6, 0.4); if (beastMode.collect(got)) { audio.sfx.wave(); camera.shake(0.35); haptics.play('hurt'); } }
      beastMode.step(h);
      if (beastMode.active) { if (hero.key === 'gumdrop') chompStep(h, rad); else if (hero.key === 'sprout') pulseStep(h); }
      for (const ev of crates.step(h, player)) onCrate(ev);
      for (const ev of pickups.step(h, player, run.mode === 'run' && health.state.hp < health.state.max)) { health.heal(1); audio.sfx.clear(); fx.sheet('aura', ev.x, 1.0, ev.y, 2.2, 0.5); fx.ring(ev.x, ev.y, 1.8, '#ff6b7a', 0.4); }
    }
    burnStep(h);
    if (run.state === 'playing' && !tutorial.active && !__DEATH_LAB__) {                              // standing still: after a couple of seconds the crowd turns on you (src/game/camp.js)
      const was = camp.active, cr = camp.update(h, player);
      if (camp.active && !was) { audio.sfx.alarm(); camera.shake(0.12); }
      if (camp.active && (campRing -= h) <= 0) { campRing = 0.9; fx.ring(player.x, player.y, 2.6, '#ff5d5d', 0.7); }
      if (cr.hot) for (const c of spawner.hot(player, RULES.camp.spawn, RULES.camp.hotSpeed)) addCritter(c);
    } else camp.reset();
    routes.update(player.x, player.y);
    tutorialEnemyStep(h);
    const ctx = { player: { x: player.x, y: player.y, r: rad }, world: arena.world, others: critters, nav: routes };
    for (const c of critters) { const res = c.step(h, ctx); if (res) { strikeFx(c); if (res === 'attack' && run.state === 'playing') hurtPlayer(c); } }   // 'attack' landed, 'whiff' dodged
    if (run.state === 'playing' && !tutorial.active && !__DEATH_LAB__) {                          // wave 1 waits for the lesson (the death lab has no waves)
      const live = critters.reduce((n, c) => n + (c.state === 'dead' ? 0 : 1), 0);
      spawner.tick(h); for (const e of director.step(h, live)) onWaveEvent(e);
    }
    for (let i = critters.length - 1; i >= 0; i--) { const c = critters[i]; if (c.state === 'dead' && clock >= (c.goneAt ?? 0)) { views.get(c)?.dispose(); views.delete(c); critters.splice(i, 1); } }
    syncTargets();
  }
  for (const t of targets) {
    if (t.update(h) === 'respawned') { views.get(t).respawn(); fx.ring(t.x, t.y, 1.8, '#fff6e8', 0.4); }
    if (t.sndT > 0) t.sndT -= h;
    if (t.dmgAcc > 0 && (t.dmgT -= h) <= 0) { if (P.numbers) fx.number(t.x, 2.6, t.y, String(Math.round(t.dmgAcc)), t.dmgKill || t.dmgAcc >= FEEDBACK.bigNumber ? '#ffd23f' : '#ffffff'); t.dmgAcc = 0; t.dmgKill = false; }
  }
}
// every footfall of the walk animation is one rumble beat, so what you feel is what you see
for (const h of heroes) h.onStep = (side, speedF) => { if (mode === 'play' && h === heroes[selected] && snap.source === 'controller') haptics.footstep(side, speedF, smart()); };
// the hero reports each beat of the reload animation; sounds only play for the hero you are actually controlling
for (const h of heroes) h.onReloadStage = (stage, who) => {
  if (mode !== 'play' || who !== heroes[selected]) return;
  if (stage === 'eject') audio.sfx.eject(); else if (stage === 'grab') audio.sfx.grab(); else if (stage === 'insert') audio.sfx.insert(); else if (stage === 'close') audio.sfx.close();
  haptics.reload(stage);                                                       // each beat of the reload has its own click, building toward the close
};

/* ------------------------------ modes: the turntable and play ------------------------------ */
function choose(i) {
  if (mode === 'compare' && i !== selected) haptics.menuSwitch();
  selected = i;
  heroes.forEach((h, k) => h.setVisible(mode === 'compare' || k === i));
  updateModeButton();
  if (mode === 'play') {
    heroes[i].legYaw = heroes[i].aimYaw = Math.atan2(player.aimX, player.aimY);
    heroes[i].reloadPrev = gun.progress;     // pick the reload up where it is, don't replay its earlier beats
  }
}
// the button always names the hero that is selected right now, however it was selected (turntable, 1/2/3, controller)
function updateModeButton() { $('#bMode').textContent = mode === 'compare' ? `Play as ${heroes[selected].d.name}` : 'Compare designs'; }
function setMode(m) {
  beastMode.reset(); clovers.reset(); cloverView.clear(); loadout.reset(); camp.reset(); flame.clear(); grenades.clear(); grenadeView.clear(); crates.reset(); crateView.clear(); arena.resetCrates(); pickups.reset(); pickupView.clear(); navs[arena.stageName]?.rebuild(); director.setSurge(false); wasBeast = false; const was = mode; mode = m; updateModeButton();
  if (was === 'compare' && m === 'play') haptics.menuConfirm();   // confirms the pick: a two soft taps
  arena.setVisible(m === 'play'); turntable.setVisible(m === 'compare'); shotViz.setVisible(m === 'play');
  heroes.forEach((h, k) => { h.setVisible(m === 'compare' || k === selected); h.reloadPrev = -1; });
  if (m === 'play') { resetPlayer(); turntable.release(); startRun(); }
  if (m === 'compare') { requestAnimationFrame(() => fitNumbers($('#runBody'))); tutorial.cancel(); clearCritters(); run.state = 'idle'; hud.hideOver(); setDummies(true); }
  document.body.classList.toggle('in-run', m === 'play');
  if (m === 'compare') $('#panel').classList.add('collapsed');            // the tuning panel only opens when asked for
  $('#bPlayNow').style.display = m === 'compare' ? 'block' : 'none'; hud.setVisible(false); halos.setVisible(m === 'play'); cloverView.setVisible(m === 'play'); crateView.setVisible(m === 'play');
  document.body.classList.toggle('mode-compare', m === 'compare');
  $('#hint').innerHTML = m === 'compare' ? ''
    : '<b>WASD</b> move, mouse aims, <b>click</b> fires, <b>R</b> reloads, <b>C</b> compare, <b>1</b><b>2</b><b>3</b> switch design, <b>-</b> / <b>+</b> or the mouse wheel zoom the camera.<br>Controller: sticks move and aim, <b>RT</b> fires, <b>X</b> reloads, <b>B</b> back to the designs.';
}
$('#bPractice').onclick = () => { run.mode = run.mode === 'run' ? 'practice' : 'run'; if (mode === 'play') startRun(); else { $('#bPractice').textContent = run.mode === 'run' ? 'Practice range' : 'Back to survival'; } };
$('#bRetry').onclick = () => { if (run.overT > RUN.retryClickAfter) overGo(0); };
$('#bMenu').onclick = () => { if (run.overT > RUN.retryClickAfter) overGo(1); };
$('#bRetry').onmouseenter = () => overPick(0); $('#bMenu').onmouseenter = () => overPick(1);
$('#bMode').onclick = () => setMode(mode === 'compare' ? 'play' : 'compare');
$('#bPlayNow').onclick = () => setMode('play');
const setupUp = () => !$('#focus').classList.contains('off');
/** Camera zoom: mouse wheel, or - and + on the keyboard (also the Distance slider in the settings panel). Saved with the other settings. */
const zoomBy = d => { const def = DEFS.find(q => q.key === 'cam.dist'); tuning.set('cam.dist', Math.max(def.min, Math.min(def.max, Math.round((tuning.get('cam.dist') + d) * 2) / 2))); };
canvas.addEventListener('wheel', e => { if (mode !== 'play' || setupUp()) return; e.preventDefault(); zoomBy(e.deltaY > 0 ? 1.5 : -1.5); }, { passive: false });
addEventListener('keydown', e => {
  if (e.repeat && e.code !== 'Minus' && e.code !== 'Equal') return; audio.unlock();
  if (mode === 'play' && !setupUp() && (e.code === 'Minus' || e.code === 'NumpadSubtract')) { zoomBy(1); return; }
  if (mode === 'play' && !setupUp() && (e.code === 'Equal' || e.code === 'NumpadAdd')) { zoomBy(-1); return; }
  if (setupUp()) { if (e.code === 'Enter' && !e.target.closest?.('button,input,select,summary')) startFocus(); return; }    // the setup screen is left on purpose: Start, A, or Enter
  if (mode === 'play' && run.state === 'over') {                 // the game-over card: arrows choose, Enter selects
    if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') overPick(0); else if (e.code === 'ArrowRight' || e.code === 'ArrowDown' || e.code === 'Tab') { overPick(1); e.preventDefault(); }
    else if (e.code === 'Enter' && run.overT > RUN.retryAfter) overGo(overSel);
    return;
  }
  if (e.code === 'KeyB' && cheats) toggleBeast();
  else if (e.code === 'Digit1') choose(0); else if (e.code === 'Digit2') choose(1); else if (e.code === 'Digit3') choose(2);
  else if (e.code === 'KeyC') setMode(mode === 'compare' ? 'play' : 'compare');
  else if (e.code === 'Enter' && mode === 'compare') setMode('play');
});
const startFocus = () => { audio.unlock(); $('#focus').classList.add('off'); haptics.release(); canvas.focus(); };
$('#bStart').onclick = startFocus; canvas.addEventListener('pointerdown', () => { if (!setupUp()) { audio.unlock(); canvas.focus(); } });
$('#bPad').onclick = () => { $('#focus').classList.remove('off'); };           // reopen the controller setup any time

// controller menus: one action per button press (see src/input/menu.js)
const nav = createMenuNav();
function menuStep() {
  const acts = nav.update(snap.pad);
  if (mode === 'play' && run.state === 'over') {
    if (acts.includes('prev')) overPick(0); if (acts.includes('next')) overPick(1);
    if (run.overT > RUN.retryAfter && acts.includes('confirm')) overGo(overSel); else if (acts.includes('back')) overGo(1);
    return;      // the game-over card owns the buttons: the same press must not also reach the home screen's menu (it would start a new run at once)
  }
  const cmds = menuCommands(acts, { overlayUp: setupUp(), mode, selected, count: heroes.length });
  for (const c of cmds) {
    if (c.type === 'start') startFocus();
    else if (c.type === 'choose') choose(c.index);
    else if (c.type === 'play') setMode('play');
    else if (c.type === 'compare') setMode('compare');
  }
}

/* ------------------------------ the range and the panel ------------------------------ */
// Reset range: everything that belongs to the range session goes together. In-flight pellets must go too, or they would land after the
// reset and put hits, damage and kills back into a session that just said zero.
function resetRange() {
  pellets.clear(); pauseT = 0;
  arena.clearMarks();
  for (const t of dummies) { t.hp = t.maxHp; t.alive = run.mode === 'practice' || mode === 'compare'; t.deadFor = 0; t.dmgAcc = 0; t.dmgT = 0; t.dmgKill = false; t.sndT = 0; views.get(t).respawn(); }
  stats.shots = stats.pellets = stats.hits = stats.damage = stats.kills = 0; stats.recent.clear(); stats.last = null;
  panel.diag();
}
const ft = []; let steps = 0;
const panel = createPanel({ snap, haptics, dualsense, arena, stats, pellets, player, hero: () => heroes[selected], mode: () => mode, setupUp, frameTimes: ft, steps: () => steps, onResetRange: resetRange });
choose(0); setMode('compare');

/* beast mode: clovers fill it (src/game/clovers.js); ?beast adds B / controller Y to start or stop it by hand. The heroes' look is src/hero/beast.js. */
function toggleBeast() { if (beastMode.active) beastMode.end(); else beastMode.start({ forever: mode === 'compare' }); }
function updateBeast() {
  const on = beastMode.active, warn = beastMode.warning;
  if (on !== wasBeast) { wasBeast = on; director.setSurge(on && mode === 'play' && run.mode === 'run'); pulseState.t = undefined; }      // more critters come while a beast runs
  heroes.forEach((h, k) => h.setBeast(on && (mode === 'compare' || k === selected), warn)); }

/* ------------------------------ loop ------------------------------ */
let last = performance.now(), acc = 0, clock = 0, labSlow = 1, labFire = false;
function frame(now) {
  const raw = Math.max(0, now - last); last = now; if (raw > 0) { ft.push(raw); if (ft.length > 120) ft.shift(); }
  const realDt = Math.min(0.1, raw / 1000); arena.tick(now / 1000);
  let dt = realDt * tutorial.timeScale * (__DEATH_LAB__ ? labSlow : 1);                                          // the lesson slows the game, never the input or the page
  if (pauseT > 0) { pauseT -= realDt; dt = 0; }                                    // hit pause: freeze the world for a few frames
  clock += dt; acc += dt;
  if (input.mouse.inside) { const w = groundPoint(lastClient.x, lastClient.y); if (w) { input.mouse.x = w.x; input.mouse.y = w.y; } }
  input.sample(now); menuStep();
  { const y = !!snap.buttons[3]?.pressed; if (cheats && y && !prevY && mode !== 'compare') toggleBeast(); prevY = y; }
  updateBeast();
  if (mode === 'play' && run.mode === 'run' && run.state === 'playing') tutorial.update(realDt, { moveMag: snap.move.mag, gunReady: !gun.reloading && gun.state.ammo > 0, ...tutorialSight() });
  steps = 0; while (acc >= STEP) { simStep(STEP); acc -= STEP; steps++; }
  haptics.update({ mode, reloading: gun.reloading, ammo: gun.state.ammo, capacity: P.capacity });      // adaptive trigger feel follows the gun
  camera.decay(realDt);
  const dtv = Math.max(dt, 1e-4);

  if (mode === 'compare') turntable.update(dtv, clock, selected, P, view);
  else {
    heroes[selected].update(dtv, { x: player.x, y: player.y, vx: player.vx, vy: player.vy, speed: player.speed, aimYaw: player.hasAim ? Math.atan2(player.aimX, player.aimY) : null, reload: gun.progress, spent: [gun.state.spent[1], gun.state.spent[0]] }, P);
    shotViz.update({ player, aiming: player.hasAim || snap.fire, mouseAim: snap.mouseAim, mouse: input.mouse, P, reach: muzzleReach(), pellets: pellets.pellets });   // aim cone shows spread, range, and the full-damage zone
    hud.ammo(gun, P.capacity);
  }
  for (const t of dummies) views.get(t).update(dtv, clock);
  for (const c of critters) views.get(c).update(dtv, clock, Math.hypot(c.x - player.x, c.y - player.y));
  if (mode === 'play') {
    const inRun = run.mode === 'run';
    hud.update({ inRun, playing: run.state === 'playing', health, score, director, critters, player, crateList: crates.list, hero: heroes[selected].key, special: { id: loadout.active ? loadout.kinds.join('+') : null, frac: loadout.fraction, lob: Math.round(lobDist), hint: snap.source === 'controller' ? 'L1 / R1' : 'Q / E or mouse' }, beast: beastMode.state, dt: dtv });
    tutorialView.update(tutorial.prompt, player, snap);
    halos.update(player); cloverView.update(dtv, clock, player, clovers.list, beastMode.state); crateView.update(clock, crates.list); pickupView.update(pickups.list, clock); grenadeView.update(grenades.list, clock); { const lh = loadout.state.hands.findIndex(x => x && x.kind === 'launcher'), flamingNow = beastMode.active && heroes[selected].key === 'marshmallow'; if (lh >= 0 && mode === 'play' && run.state === 'playing' && !flamingNow) { const T = lobTarget(lh); grenadeView.marker(T.x, T.y, weaponStats('launcher', loadout.state.level.launcher).radius, clock); } else grenadeView.marker(0, 0, 0, clock); }
    $('#vig').classList.toggle('low', run.mode === 'run' && run.state === 'playing' && health.state.hp === 1);        // the only health cue left: the screen edge stays faintly red on the last heart
    heroes[selected].root.visible = !inRun || !(health.invulnerable && run.state === 'playing' && Math.floor(clock * 14) % 2 === 0);      // the hero flickers while it cannot be hurt
  }
  fx.update(dt); flame.update(dt, stage.renderer.domElement.height / (2 * Math.tan(stage.camera.fov * Math.PI / 360))); camera.update(Math.max(realDt, 1e-4), mode, { player, P, mouseAim: snap.mouseAim, mouse: input.mouse, aimMag: snap.aim.mag }); stage.render();
  if ((now / 100 | 0) !== ((now - raw) / 100 | 0)) panel.diag();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// hooks for automated tests (harmless in play)
window.__hero = { pickups, endRun, setLob: v => { lobDist = v; }, getLob: () => lobDist, damageAs: (c, killer) => hurtTarget(c, 1e6, 0, -1, { killer }), flame, rules: RULES, camp, addCritter, crates, loadout, grenades, weaponStats, clovers, beastMode, spawner, tutorial, updateHud: () => hud.update({ inRun: run.mode === 'run', playing: run.state === 'playing', health, score, director, critters, player }), run, health, score, director, critters, startRun, resetRange, menuStep, player, heroes, input, snap, arena, stage, tuning, P, setMode, choose, simStep, gun, pellets, targets, views, stats, shoot, fx, audio, haptics, updatePelletVisuals: () => shotViz.updatePellets(pellets.pellets), state: () => ({ mode, selected }), steps: () => steps };

