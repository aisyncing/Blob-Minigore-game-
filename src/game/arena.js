// The movement test arena: visuals plus the collision world they came from.
// Layout is deliberate, each zone isolates one feel:
//   west  : slalom of posts          (weaving, gentle stick control)
//   centre: big pillar and rocks     (circling, wall sliding on curves)
//   east  : zig-zag stone corridor   (tight turns, reversing, sliding along flat walls)
//   south : open playground          (start/stop/reverse in the clear)
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toon, paintCanvas, facet, R2 } from '../engine/stage.js';
import { BOUNDS, SPAWN, LAYOUT, buildWorld } from './layout.js';
import { STAGES } from './stages.js';
import KIT from '../assets/kit.json';
import NATURE from '../assets/nature.json';      // single objects cut from "Isometric Game Level Low Poly" by Karthik Naidu (CC-BY-4.0): tools/extract-kit.py

const b64 = (x, T) => { const a = atob(x), u = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) u[i] = a.charCodeAt(i); return new T(u.buffer); };
const kitGeo = {};
/** One piece of the kit as flat-shaded geometry (cached), centred on its base. */
const piece = name => kitGeo[name] ||= (() => { const p = KIT.pieces.find(q => q.name === name), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(b64(p.pos, Float32Array), 3)); g.setIndex(new THREE.BufferAttribute(b64(p.idx, Uint16Array), 1)); const n = facet(g); n.userData.size = p.size; return n; })();

export { SPAWN };

/* ---- the supplied Low Poly Nature Pack (src/assets/nature.json): vertex-coloured trees, shrubs and grass, with a wind sway done in the vertex shader ---- */
const natGeo = {};
const nat = name => natGeo[name] ||= (() => { const p = NATURE.pieces.find(q => q.name === name), g = new THREE.BufferGeometry();
  const pos = b64(p.pos, Int16Array), col = b64(p.col, Uint8Array), P = new Float32Array(pos.length), C = new Float32Array(col.length);
  for (let i = 0; i < pos.length; i++) P[i] = pos[i] / 8000; for (let i = 0; i < col.length; i++) C[i] = Math.pow(col[i] / 255, 2.2);
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(b64(p.idx, Uint16Array), 1)); return facet(g); })();
const natOf = kind => NATURE.pieces.filter(p => p.kind === kind).map(p => p.name);
const windU = { value: 0 };
/** A toon material on vertex colours whose upper part sways: H is the piece's height, amp the slow lean, flutter the quick leaf shiver (both grow towards the top, so trunks and roots stay put). */
function windMat(H, amp, flutter) {
  const m = toon('#ffffff', { vertexColors: true, emissive: new THREE.Color('#142008') });
  m.onBeforeCompile = sh => { sh.uniforms.uWind = windU; sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
    vec2 wp = vec2(instanceMatrix[3].x, instanceMatrix[3].z);
    #else
    vec2 wp = vec2(modelMatrix[3].x, modelMatrix[3].z);
    #endif
    float wh = clamp(position.y / ${H.toFixed(2)}, 0.0, 1.0); float ww = wh * wh;
    transformed.x += (sin(uWind * 1.7 + wp.x * 0.45 + wp.y * 0.25) * ${amp.toFixed(3)} + sin(uWind * 6.1 + position.x * 7.0 + position.z * 5.0 + wp.x) * ${flutter.toFixed(3)}) * ww;
    transformed.z += (cos(uWind * 1.4 + wp.y * 0.4 + wp.x * 0.2) * ${(amp * 0.7).toFixed(3)} + cos(uWind * 5.3 + position.z * 6.0 + position.y * 4.0 + wp.y) * ${flutter.toFixed(3)}) * ww;`); };
  m.customProgramCacheKey = () => `wind${H}-${amp}-${flutter}`; return m;
}

/** Both stages are drawn once; setStage(name) shows one of them and swaps the shared `world` (collision) and `spawn` over to it.
 *  'range' is the practice arena above (movement zones + training board); 'courtyard' is the walled graveyard with four corner gates (src/game/stages.js). */
export function createArena(stage, stages = STAGES) {
  const { scene } = stage;
  const group = new THREE.Group(); scene.add(group);
  const world = { bounds: BOUNDS, circles: [], boxes: [], pockets: [] };       // one object for the whole session: setStage fills it in, so everything holding a reference sees the current stage
  const rangeGroup = new THREE.Group(), yardGroup = new THREE.Group(), voidGroup = new THREE.Group(), fieldGroup = new THREE.Group(), ruinsGroup = new THREE.Group(), meadowGroup = new THREE.Group(); group.add(meadowGroup, rangeGroup, yardGroup, voidGroup, ruinsGroup, fieldGroup);
  { const floor = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), toon('#08080a')); floor.receiveShadow = false; floor.rotation.x = -Math.PI / 2; voidGroup.add(floor); }      // the void: a near-black floor, nothing else (just dark enough for the torch's pool of light to show)
  const crateList = [], CRATE_HP = 7;                                          // the wooden crate props: each can be shot to pieces
  let cur = rangeGroup;                                                       // the group the add* helpers below put things in
  const B = BOUNDS, W = B.maxX - B.minX, H = B.maxY - B.minY;

  /* ---------- textures ---------- */
  const grass = paintCanvas(512, 512, (g, w, h) => {
    g.fillStyle = '#4b7d37'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 110; i++) { g.fillStyle = ['#43733a', '#548a3d', '#4a7c38', '#5a9442', '#3c6934'][i % 5]; g.globalAlpha = 0.5; g.beginPath(); g.ellipse(R2(0, w), R2(0, h), R2(18, 60), R2(14, 40), R2(0, 3), 0, 7); g.fill(); }
    g.globalAlpha = 0.55; g.lineCap = 'round'; g.lineWidth = 2.5;
    for (let i = 0; i < 420; i++) { g.strokeStyle = '#33622b'; const x = R2(0, w), y = R2(0, h); g.beginPath(); g.moveTo(x, y); g.lineTo(x + R2(-3, 3), y - R2(5, 11)); g.stroke(); }
    for (let i = 0; i < 240; i++) { g.strokeStyle = '#7db44d'; const x = R2(0, w), y = R2(0, h); g.beginPath(); g.moveTo(x, y); g.lineTo(x + R2(-3, 3), y - R2(4, 9)); g.stroke(); }
  });
  grass.repeat.set(W / 7, H / 7);
  const stone = paintCanvas(256, 256, (g, w, h) => {
    g.fillStyle = '#6c7f98'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(150,175,205,.25)' : 'rgba(40,55,80,.25)'; g.beginPath(); g.ellipse(R2(0, w), R2(0, h), R2(10, 40), R2(8, 26), R2(0, 3), 0, 7); g.fill(); }
    g.lineCap = 'round';
    for (let i = 0; i < 140; i++) { g.strokeStyle = Math.random() < 0.5 ? 'rgba(205,225,250,.2)' : 'rgba(25,35,60,.22)'; g.lineWidth = R2(3, 8); const x = R2(0, w), y = R2(0, h); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + R2(-14, 14), y - 12, x + R2(-10, 10), y - R2(16, 30)); g.stroke(); }
    g.fillStyle = 'rgba(88,140,80,.35)'; for (let i = 0; i < 18; i++) { g.beginPath(); g.ellipse(R2(0, w), R2(0, h), R2(6, 18), R2(4, 10), 0, 0, 7); g.fill(); }
  });
  const wood = paintCanvas(256, 256, (g, w, h) => {
    g.fillStyle = '#9a6a3a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? 'rgba(60,32,12,.22)' : 'rgba(230,180,120,.16)'; g.fillRect(0, i * 10 + R2(-2, 2), w, R2(3, 7)); }
    g.strokeStyle = '#5b3a1e'; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); g.beginPath(); g.moveTo(6, 6); g.lineTo(w - 6, h - 6); g.moveTo(w - 6, 6); g.lineTo(6, h - 6); g.stroke();
  });

  /* ---------- ground ---------- */
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(W + 2, H + 2), toon('#ffffff', { map: grass }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; rangeGroup.add(ground);
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), toon('#27472a')); outer.rotation.x = -Math.PI / 2; outer.position.y = -0.03; outer.receiveShadow = true; group.add(outer);
  // painted start circle so you can always see where "home" is
  const start = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.7, 40), new THREE.MeshBasicMaterial({ color: '#c9bc98', transparent: true, opacity: 0.7 }));
  start.rotation.x = -Math.PI / 2; start.position.set(SPAWN.x, 0.02, SPAWN.y); rangeGroup.add(start);

  // the open field (survival): the same grass and nothing else, no props, no colliders
  { const fg = new THREE.Mesh(new THREE.PlaneGeometry(W + 2, H + 2), toon('#ffffff', { map: grass })); fg.rotation.x = -Math.PI / 2; fg.receiveShadow = true; fieldGroup.add(fg); }
  /* ---------- props (each adds both a mesh and a collider) ---------- */
  const stoneMat = toon('#ffffff', { map: stone }), woodMat = toon('#ffffff', { map: wood });
  function addWall(x, y, hw, hh, height = 1.5) {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(hw * 2, height, hh * 2, 3, Math.min(0.25, hh * 0.8)), stoneMat);
    mesh.position.set(x, height / 2, y); mesh.castShadow = mesh.receiveShadow = true; cur.add(mesh);
  }
  function addCrate(x, y, s = 1.2) {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(s, s, s, 3, 0.1), woodMat); mesh.position.set(x, s / 2, y); mesh.rotation.y = R2(-0.05, 0.05); mesh.castShadow = mesh.receiveShadow = true; cur.add(mesh);
    crateList.push({ x, y, s, mesh, hp: CRATE_HP, shake: 0, alive: true, box: null, stage: cur === rangeGroup ? 'range' : cur === yardGroup ? 'courtyard' : cur === ruinsGroup ? 'ruins' : cur === meadowGroup ? 'meadow' : 'other' });
  }
  function addPost(x, y) {
    const g = new THREE.Group(); g.position.set(x, 0, y);
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 1.6, 9), woodMat); log.position.y = 0.8; log.castShadow = true; g.add(log);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.22, 9), toon('#d9463e')); cap.position.y = 1.55; cap.castShadow = true; g.add(cap);
    cur.add(g);
  }
  function addRock(x, y, s) {
    const geo = facet(new THREE.DodecahedronGeometry(s, 0));
    const m = new THREE.Mesh(geo, toon(['#6c7787', '#5d697b', '#7b8697'][(Math.random() * 3) | 0])); m.scale.y = R2(0.7, 0.95); m.position.set(x, s * 0.55, y); m.rotation.set(R2(0, 3), R2(0, 3), R2(0, 3)); m.castShadow = m.receiveShadow = true; cur.add(m);
  }
  function addPillar(x, y, r) {
    const g = new THREE.Group(); g.position.set(x, 0, y);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, 0.5, 20), stoneMat); base.position.y = 0.25; base.castShadow = base.receiveShadow = true; g.add(base);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.82, r * 0.88, 2.4, 20), stoneMat); col.position.y = 1.7; col.castShadow = col.receiveShadow = true; g.add(col);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.0, r * 0.88, 0.4, 20), stoneMat); top.position.y = 3.1; top.castShadow = true; g.add(top);
    cur.add(g);
  }
  const leaf = ['#2f7d4a', '#3b8c40', '#276b45', '#4a9638'];
  function addTree(x, y) {
    const g = new THREE.Group(); g.position.set(x, 0, y); g.scale.setScalar(R2(0.9, 1.15)); g.rotation.y = R2(0, 6);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.38, 1.6, 7), toon('#a8693a')); trunk.position.y = 0.8; trunk.castShadow = true; g.add(trunk);
    const col = leaf[(Math.random() * 4) | 0];
    [[2.1, 1.7, 2.2], [3.2, 1.35, 2.0], [4.2, 1.0, 1.8]].forEach(([yy, r, h]) => {
      const geo = facet(new THREE.ConeGeometry(r, h, 7));
      const m = new THREE.Mesh(geo, toon(col)); m.position.y = yy; m.castShadow = true; g.add(m);
    });
    cur.add(g);
  }
  function addBush(x, y, s) {
    const geo = facet(new THREE.IcosahedronGeometry(s, 1));
    const m = new THREE.Mesh(geo, toon(leaf[(Math.random() * 4) | 0])); m.position.set(x, s * 0.7, y); m.scale.y = 0.85; m.castShadow = true; cur.add(m);
  }

  cur = rangeGroup;
  LAYOUT.posts.forEach(([x, y]) => addPost(x, y));
  LAYOUT.pillars.forEach(p => addPillar(p.x, p.y, p.r));
  LAYOUT.rocks.forEach(r => addRock(r.x, r.y, r.s));
  LAYOUT.walls.forEach(w => addWall(w.x, w.y, w.hw, w.hh));
  LAYOUT.crates.forEach(c => addCrate(c.x, c.y, c.s));
  // trees and bushes frame the arena (a few collide, the rest are scenery)
  LAYOUT.trees.forEach(([x, y]) => addTree(x, y));
  for (let t = B.minX; t <= B.maxX; t += 2.2) { addBush(t + R2(-0.3, 0.3), B.minY - 0.6, R2(1, 1.5)); addBush(t + R2(-0.3, 0.3), B.maxY + 0.6, R2(1, 1.5)); }
  for (let t = B.minY; t <= B.maxY; t += 2.2) { addBush(B.minX - 0.6, t + R2(-0.3, 0.3), R2(1, 1.5)); addBush(B.maxX + 0.6, t + R2(-0.3, 0.3), R2(1, 1.5)); }
  // grass tufts and flowers
  { const tu = new THREE.InstancedMesh(new THREE.ConeGeometry(0.09, 0.5, 4), toon('#ffffff'), 700), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
    const cols = ['#3b7a2a', '#468a30', '#2f6a24', '#58a038'];
    for (let i = 0; i < 700; i++) { e.set(R2(-0.35, 0.35), R2(0, 6), R2(-0.35, 0.35)); q.setFromEuler(e); p.set(R2(B.minX, B.maxX), 0.22, R2(B.minY, B.maxY)); sc.setScalar(R2(0.7, 1.5)); m4.compose(p, q, sc); tu.setMatrixAt(i, m4); tu.setColorAt(i, c.set(cols[i & 3])); }
    rangeGroup.add(tu); }

  /* ---------- training range: a board that keeps pellet marks ---------- */
  const rb = LAYOUT.range.board, boardMesh = new THREE.Mesh(new RoundedBoxGeometry(rb.hw * 2, rb.height, rb.hh * 2, 3, 0.08), woodMat);
  boardMesh.position.set(rb.x, rb.height / 2, rb.y); boardMesh.castShadow = boardMesh.receiveShadow = true; rangeGroup.add(boardMesh);
  { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 112; const g = cv.getContext('2d'); g.fillStyle = '#e8d6b0'; g.fillRect(0, 0, 512, 112);
    g.strokeStyle = '#6b4a22'; g.lineWidth = 3; for (let x = 0; x <= 512; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 112); g.stroke(); } g.beginPath(); g.moveTo(0, 56); g.lineTo(512, 56); g.stroke();
    g.fillStyle = '#e85d5d'; g.font = '400 32px "SF Fedora", Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PATTERN BOARD', 256, 22);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(rb.hw * 2 - 0.2, 0.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true }));
    face.position.set(rb.x, rb.height - 0.4, rb.y + rb.hh + 0.012); rangeGroup.add(face); }
  const marks = Array.from({ length: 140 }, () => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.055, 8), new THREE.MeshBasicMaterial({ color: '#2a1b0e' })); m.visible = false; m.userData.mark = true; rangeGroup.add(m); return m; });
  let markI = 0;
  /** Stamp a pellet hole where a pellet hit the board (x along the board; height is random since the sim is 2D). */
  function boardMark(x) { const m = marks[markI++ % marks.length]; m.position.set(x, 0.25 + Math.random() * (rb.height - 0.95), rb.y + rb.hh + 0.015); m.visible = true; }
  function clearMarks() { for (const m of marks) m.visible = false; }

  /* ---------- warm lights against the cool ambient ---------- */
  const lamps = [];
  for (const [x, y] of LAYOUT.lamps) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.6, 6), toon('#3a2c22')); pole.position.set(x, 1.3, y); pole.castShadow = true; rangeGroup.add(pole);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.45, 0.4), new THREE.MeshBasicMaterial({ color: '#ffd27a' })); lamp.position.set(x, 2.75, y); rangeGroup.add(lamp);
    const L = new THREE.PointLight('#ffb347', 55, 17, 2); L.position.set(x, 2.8, y); rangeGroup.add(L); lamps.push(L);
  }

  /* ---------- the courtyard: a walled graveyard, four gates in the corners, a golden idol on its monument ---------- */
  cur = yardGroup;
  const Y = stages.courtyard, boxKind = k => Y.layout.walls.filter(w => w.kind === k);
  const cobble = paintCanvas(256, 256, (g, w, h) => {
    g.fillStyle = '#7d8590'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const ox = (y % 2) * 16; g.fillStyle = ['#8a929d', '#767e89', '#838b96', '#6f7782'][(x * 3 + y * 5) % 4]; g.beginPath(); g.roundRect(x * 32 + ox + 2, y * 32 + 2, 28, 28, 7); g.fill(); }
    g.fillStyle = 'rgba(88,140,80,.28)'; for (let i = 0; i < 14; i++) { g.beginPath(); g.ellipse(R2(0, w), R2(0, h), R2(4, 12), R2(3, 7), 0, 0, 7); g.fill(); }
  });
  const cobbleMat = toon('#ffffff', { map: cobble }), blockMat = toon('#55617a'), capMat = toon('#9aa6b8'), gold = toon('#ffc93c', { emissive: new THREE.Color('#6b4a00') });
  const yardGrass = new THREE.Mesh(new THREE.PlaneGeometry(W + 2, H + 2), toon('#ffffff', { map: grass }));
  yardGrass.rotation.x = -Math.PI / 2; yardGrass.receiveShadow = true; yardGroup.add(yardGrass);
  function flat(x, y, w, d, mat, lift = 0.012) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, lift, y); m.receiveShadow = true; yardGroup.add(m); return m; }
  for (const gt of Y.gates) { const r = gt.rect, m = flat((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, r.x1 - r.x0, r.y1 - r.y0, cobbleMat); m.material = cobbleMat; cobble.repeat.set(1, 1); }
  { const plaza = new THREE.Mesh(new THREE.CircleGeometry(5.2, 40), cobbleMat); plaza.rotation.x = -Math.PI / 2; plaza.position.set(-0.5 + 0.5 * 0, 0.014, -0.5 + 0.5 * 0); plaza.receiveShadow = true; yardGroup.add(plaza);
    const hub = boxKind('monument')[0]; if (hub) plaza.position.set(hub.x, 0.014, hub.y); }
  const yardStart = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.7, 40), new THREE.MeshBasicMaterial({ color: '#c9bc98', transparent: true, opacity: 0.7 })); yardStart.rotation.x = -Math.PI / 2; yardStart.position.set(Y.spawn.x, 0.02, Y.spawn.y); yardGroup.add(yardStart);
  // ring wall: a low stone wall with a row of merlons along its top
  const merlon = new THREE.BoxGeometry(0.55, 0.38, 0.55);
  for (const w of boxKind('wall')) {
    const wall = new THREE.Mesh(new RoundedBoxGeometry(w.hw * 2, 1.5, w.hh * 2, 2, 0.08), stoneMat); wall.position.set(w.x, 0.75, w.y); wall.castShadow = wall.receiveShadow = true; yardGroup.add(wall);
    const alongX = w.hw >= w.hh, len = (alongX ? w.hw : w.hh) * 2;
    for (let i = 0; i < Math.floor(len); i += 2) { const t = -len / 2 + i + 0.5, m = new THREE.Mesh(merlon, capMat); m.position.set(w.x + (alongX ? t : 0), 1.69, w.y + (alongX ? 0 : t)); m.castShadow = true; yardGroup.add(m); }
  }
  // outer blocks: the tall buildings beyond the wall (they close in the view and hide nothing that matters)
  for (const w of boxKind('block')) { const m = new THREE.Mesh(new RoundedBoxGeometry(w.hw * 2, 1.5, w.hh * 2, 2, 0.12), blockMat); m.position.set(w.x, 0.75, w.y); m.castShadow = m.receiveShadow = true; yardGroup.add(m); }
  // tombstones: each stone cell is a low plinth topped with an arched headstone, leaning a little
  const plinth = new THREE.BoxGeometry(0.96, 0.32, 0.96), headstone = new THREE.CylinderGeometry(0.34, 0.34, 0.34, 14);
  for (const w of boxKind('stone')) {
    const alongX = w.hw >= w.hh, n = Math.round((alongX ? w.hw : w.hh) * 2);
    for (let i = 0; i < n; i++) {
      const t = -n / 2 + i + 0.5, x = w.x + (alongX ? t : 0), y = w.y + (alongX ? 0 : t);
      const base = new THREE.Mesh(plinth, stoneMat); base.position.set(x, 0.16, y); base.castShadow = base.receiveShadow = true; yardGroup.add(base);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.34), stoneMat), arch = new THREE.Mesh(headstone, stoneMat);
      const g = new THREE.Group(); g.position.set(x, 0.32, y); g.rotation.y = (alongX ? 0 : Math.PI / 2) + R2(-0.12, 0.12); g.rotation.z = R2(-0.05, 0.05);
      slab.position.y = 0.39; arch.rotation.x = Math.PI / 2; arch.position.y = 0.78;
      slab.castShadow = arch.castShadow = true; g.add(slab, arch); yardGroup.add(g);
    }
  }
  // the monument: the model's ruined tower on the central plinth, the golden idol hovering over its open top
  const towerMat = toon('#7f8aa3'), pineMats = ['#2a5a3a', '#244e36', '#31633f'].map(c => toon(c)), flagMat = toon('#6e7790'), trunkMat = toon('#4a3a2e');
  for (const w of boxKind('monument')) {
    const k = (w.hw * 2 - 0.2) / 5.25, tw = new THREE.Mesh(piece('tower'), towerMat); tw.scale.setScalar(k); tw.position.set(w.x, 0, w.y); tw.rotation.y = Math.PI / 4 * 0; tw.castShadow = tw.receiveShadow = true; yardGroup.add(tw);
    const top = 8.629 * k, idol = new THREE.Mesh(facet(new THREE.IcosahedronGeometry(0.55, 0)), gold); idol.position.set(w.x, top + 0.9, w.y); idol.scale.y = 1.25; idol.userData.idol = true; idol.castShadow = true; yardGroup.add(idol);
    const glow = new THREE.PointLight('#ffc03a', 30, 11, 2); glow.position.set(w.x, top + 1.2, w.y); yardGroup.add(glow);
  }
  /** a pine from the kit (one of three shapes, a little different every time) */
  function addPine(x, y, sc = 1) { const k = sc * R2(0.85, 1.2), m = new THREE.Mesh(piece(['pine1', 'pine2', 'pine3'][(Math.random() * 3) | 0]), pineMats[(Math.random() * 3) | 0]); m.scale.setScalar(k); m.rotation.y = R2(0, 6.28); m.position.set(x, 0, y); m.castShadow = true; yardGroup.add(m);
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * k, 0.16 * k, 1.1 * k, 6), trunkMat); tr.position.set(x, 0.55 * k, y); tr.castShadow = true; yardGroup.add(tr); }
  Y.layout.rocks.forEach(r => addRock(r.x, r.y, r.s)); Y.layout.crates.forEach(c => addCrate(c.x, c.y, c.s)); Y.layout.trees.forEach(([x, y]) => addPine(x, y, 0.9));
  // a torch on each side of every gate, and one warm light per gate so the way in reads in the dark
  const torches = [];
  for (const gt of Y.gates) {
    const px = -gt.dir.y, py = gt.dir.x;
    for (const side of [-1, 1]) {
      const x = gt.mouth.x + px * side * 3.0 - gt.dir.x * 0.4, y = gt.mouth.y + py * side * 3.0 - gt.dir.y * 0.4;
      const pil = new THREE.Mesh(piece(side < 0 ? 'pillar0' : 'pillar1'), towerMat); pil.scale.setScalar(1.7); pil.position.set(x, 0, y); pil.rotation.y = R2(0, 6.28); pil.castShadow = pil.receiveShadow = true; yardGroup.add(pil);
      const fire = new THREE.Mesh(facet(new THREE.ConeGeometry(0.24, 0.6, 5)), new THREE.MeshBasicMaterial({ color: '#ffb347' })); fire.position.set(x, 4.6 + 0.25, y); yardGroup.add(fire);
    }
    const L = new THREE.PointLight('#ffb347', 45, 14, 2); L.position.set(gt.mouth.x - gt.dir.x * 0.8, 4.0, gt.mouth.y - gt.dir.y * 0.8); yardGroup.add(L); torches.push(L);
  }
  // a dark pine forest crowds the view edges outside the wall, with a few bushes at its feet
  for (const off of [1.8, 4.6]) {       // (the camera looks north from the south, so trees there stay small or they would loom over the hero)
    for (let t = B.minX - off; t <= B.maxX + off; t += 2.4) { addPine(t + R2(-0.5, 0.5), B.minY - off - R2(0, 0.8), 1.25); if (off > 3) addPine(t + R2(-0.5, 0.5), B.maxY + off + R2(0, 0.8), 0.4); }
    for (let t = B.minY; t <= B.maxY; t += 2.4) { addPine(B.minX - off - R2(0, 0.8), t + R2(-0.5, 0.5), t > 4 ? 0.7 : 1.05); addPine(B.maxX + off + R2(0, 0.8), t + R2(-0.5, 0.5), t > 4 ? 0.7 : 1.05); }
  }
  for (let t = B.minX - 1; t <= B.maxX + 1; t += 3.1) { addBush(t + R2(-0.3, 0.3), B.minY - 0.9, R2(1.1, 1.7)); addBush(t + R2(-0.3, 0.3), B.maxY + 0.9, R2(1.1, 1.7)); }
  // broken flagstones: the model's rock slabs lie scattered over the plaza and the gate floors
  { const spots = []; const hub = boxKind('monument')[0];
    if (hub) for (let i = 0; i < 26; i++) { const a = R2(0, 6.28), r = R2(2.9, 5.0); spots.push([hub.x + Math.cos(a) * r, hub.y + Math.sin(a) * r]); }
    for (const gt of Y.gates) for (let i = 0; i < 12; i++) { const c = gt.cells[(Math.random() * gt.cells.length) | 0]; spots.push([c.x + R2(-0.5, 0.5), c.y + R2(-0.5, 0.5)]); }
    for (const [x, y] of spots) { const m = new THREE.Mesh(piece('rock' + (3 + ((Math.random() * 3) | 0))), flagMat); m.scale.set(R2(0.4, 0.65), R2(0.4, 0.65), R2(0.4, 0.65)); m.rotation.y = R2(0, 6.28); m.position.set(x, 0.01, y); m.receiveShadow = true; yardGroup.add(m); } }
  { const tu = new THREE.InstancedMesh(new THREE.ConeGeometry(0.09, 0.5, 4), toon('#ffffff'), 500), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
    const cols = ['#3b7a2a', '#468a30', '#2f6a24', '#58a038'], inside = (x, y) => !Y.layout.walls.some(w => Math.abs(x - w.x) < w.hw + 0.3 && Math.abs(y - w.y) < w.hh + 0.3) && !Y.pockets.some(r => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1);
    for (let i = 0; i < 500; i++) { let x, y, n = 0; do { x = R2(B.minX, B.maxX); y = R2(B.minY, B.maxY); } while (!inside(x, y) && ++n < 12); e.set(R2(-0.35, 0.35), R2(0, 6), R2(-0.35, 0.35)); q.setFromEuler(e); p.set(x, 0.22, y); sc.setScalar(R2(0.7, 1.5)); m4.compose(p, q, sc); tu.setMatrixAt(i, m4); tu.setColorAt(i, c.set(cols[i & 3])); }
    yardGroup.add(tu); }

  /* ---------- the jungle ruins (stages.js RUINS): painted ground, palisades, a ruined temple, a watchtower, a truck, tents, a pond; lit by campfires and gate torches ---------- */
  cur = ruinsGroup; let ruinsFires = [];
  { const A = stages.ruins, art = A.art, RG = ruinsGroup, wk = k => A.layout.walls.filter(w => w.kind === k), gx = c => c - W / 2, gy = r => r - H / 2;
    const ground = paintCanvas(1536, 1024, (g, w, h) => {
      const P = (x, y) => [x * 32, y * 32];
      g.fillStyle = '#3b5428'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { g.fillStyle = ['#44602d', '#34491f', '#4b6a30', '#2f4422'][i & 3]; g.globalAlpha = 0.45; g.beginPath(); g.ellipse(R2(0, w), R2(0, h), R2(10, 38), R2(8, 26), R2(0, 3), 0, 7); g.fill(); } g.globalAlpha = 1;
      g.lineCap = g.lineJoin = 'round';
      const stroke = (pts, wd, col) => { g.strokeStyle = col; g.lineWidth = wd * 32; g.beginPath(); pts.forEach(([x, y], i) => { const [px, py] = P(x, y); i ? g.lineTo(px, py) : g.moveTo(px, py); }); g.stroke(); };
      g.save(); g.filter = 'blur(6px)';
      for (const p of art.paths) stroke(p.pts, p.w + 1.1, '#2e3d1e');
      g.restore();
      for (const p of art.paths) stroke(p.pts, p.w + 0.5, '#5b4630');
      for (const p of art.paths) stroke(p.pts, p.w, '#7b5d3b');
      for (const p of art.paths) stroke(p.pts, p.w * 0.55, '#86663f');
      { const [px, py] = P(art.plaza.x, art.plaza.y); g.fillStyle = '#5b4630'; g.beginPath(); g.arc(px, py, (art.plaza.r + 0.4) * 32, 0, 7); g.fill(); g.fillStyle = '#7b5d3b'; g.beginPath(); g.arc(px, py, art.plaza.r * 32, 0, 7); g.fill(); g.strokeStyle = '#6a4f33'; g.lineWidth = 5; g.beginPath(); g.arc(px, py, art.plaza.r * 0.62 * 32, 0, 7); g.stroke(); }
      for (let i = 0; i < 700; i++) { g.fillStyle = ['#6a4f33', '#92704a', '#5d4430'][i % 3]; g.globalAlpha = 0.5; g.beginPath(); g.arc(R2(0, w), R2(0, h), R2(1.5, 4), 0, 7); g.fill(); } g.globalAlpha = 1;
      // water: the pond, the creek
      const pond = (x, y, rx, ry, rot = 0) => { const [px, py] = P(x, y); for (const [k, c] of [[1.25, '#2a3d22'], [1.1, '#4a6a3a'], [1, '#2f5d5a'], [0.7, '#3a7470']]) { g.fillStyle = c; g.beginPath(); g.ellipse(px, py, rx * 32 * k, ry * 32 * k, rot, 0, 7); g.fill(); } };
      for (const q of art.water) pond(q.x, q.y, q.rx, q.ry, q.rot || 0);
      stroke(art.creek, 2.6, '#2a3d22'); stroke(art.creek, 2.0, '#2f5d5a'); stroke(art.creek, 1.1, '#3a7470');
      // blood splats, a nod to the painting
      for (const [x, y] of [[20, 12], [14.5, 20.5], [26.5, 23], [31, 12.5], [18, 6.5]]) { g.fillStyle = 'rgba(140,24,24,.75)'; for (let k = 0; k < 7; k++) { g.beginPath(); g.arc(...P(x + R2(-0.5, 0.5), y + R2(-0.4, 0.4)), R2(2, 8), 0, 7); g.fill(); } }
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), toon('#a9a9a9', { map: ground })); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.01; floor.receiveShadow = true; RG.add(floor);
    { const under = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), toon('#1d2f1f')); under.rotation.x = -Math.PI / 2; RG.add(under); }
    const mossMat = toon('#26352a'), mossStone = toon('#566350'), mossTop = toon('#35502e'), woodDark = toon('#4a3524'), woodMid = toon('#6b4a2e'), canvasMat = toon('#c8b78a'), rust = toon('#6e4a30'), tealRust = toon('#3f6660'), ropeMat = toon('#b79a62');
    const add = (geo, mat, x, y, z, o = {}) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (o.ry) m.rotation.y = o.ry; if (o.rz) m.rotation.z = o.rz; if (o.rx) m.rotation.x = o.rx; m.castShadow = o.cast !== false; m.receiveShadow = true; RG.add(m); return m; };
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (rt, rb, h, n = 8) => new THREE.CylinderGeometry(rt, rb, h, n);
    // jungle walls (the outer blocks): mossy rock with a leafy crown
    for (const w of wk('block')) { add(new RoundedBoxGeometry(w.hw * 2, 1.5, w.hh * 2, 2, 0.2), mossMat, w.x, 0.75, w.y); const t = add(new RoundedBoxGeometry(w.hw * 2 - 0.2, 0.3, w.hh * 2 - 0.2, 2, 0.1), mossTop, w.x, 1.55, w.y); t.castShadow = false; }
    // palisades: sharpened stakes along each run, two rails
    { const stakes = [], tips = [], rails = [];
      for (const w of wk('fence')) { const alongX = w.hw >= w.hh, n = Math.round((alongX ? w.hw : w.hh) * 2);
        for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const t = -n / 2 + i + (k + 0.5) / 3, x = w.x + (alongX ? t : R2(-0.08, 0.08)), y = w.y + (alongX ? R2(-0.08, 0.08) : t); stakes.push([x, y, R2(1.5, 2.1)]); }
        rails.push([w.x, w.y, alongX ? w.hw * 2 : 0.18, alongX ? 0.18 : w.hh * 2, 0.55], [w.x, w.y, alongX ? w.hw * 2 : 0.18, alongX ? 0.18 : w.hh * 2, 1.2]); }
      const sm = new THREE.InstancedMesh(cyl(0.15, 0.17, 1, 6), woodMid, stakes.length), tm = new THREE.InstancedMesh(new THREE.ConeGeometry(0.17, 0.4, 6), woodMid, stakes.length), M4 = new THREE.Matrix4(), S3 = new THREE.Vector3(), Q = new THREE.Quaternion(), P3 = new THREE.Vector3();
      stakes.forEach(([x, y, h], i) => { M4.compose(P3.set(x, h / 2, y), Q, S3.set(1, h, 1)); sm.setMatrixAt(i, M4); M4.compose(P3.set(x, h + 0.18, y), Q, S3.set(1, 1, 1)); tm.setMatrixAt(i, M4); });
      sm.castShadow = tm.castShadow = true; RG.add(sm, tm); for (const [x, y, w, d, h] of rails) add(box(w, 0.14, d), woodDark, x, h, y); }
    // the ruined temple: stepped mossy stone, a row of broken pillars along its front, a doorway into the shrine
    for (const w of wk('ruin')) { add(new RoundedBoxGeometry(w.hw * 2, 1.0, w.hh * 2, 2, 0.1), mossStone, w.x, 0.5, w.y); add(new RoundedBoxGeometry(w.hw * 2 - 0.9, 0.9, w.hh * 2 - 0.9, 2, 0.1), mossStone, w.x, 1.45, w.y); const gr = add(box(w.hw * 2 - 1.2, 0.08, w.hh * 2 - 1.2), mossTop, w.x, 1.95, w.y); gr.castShadow = false;
      if (w.hw > 2) { for (const sx of [-1, 1]) { const p = add(piece('pillar' + (sx < 0 ? 0 : 1)), towerMat, w.x + sx * (w.hw - 0.8), 1.9, w.y + w.hh - 0.9); p.scale.setScalar(1.1); p.rotation.y = R2(0, 6.28); }
        add(box(w.hw * 2 - 1.6, 0.5, 0.6), mossStone, w.x, 3.3, w.y + w.hh - 0.9); } else { add(box(1.2, 1.1, 1.2), mossStone, w.x, 1.55, w.y); add(box(0.5, 0.9, 0.2), toon('#101410'), w.x, 0.7, w.y + w.hh + 0.01); } }
    // watchtower: four legs, a platform with a rail, a pitched roof, a ladder
    for (const w of wk('watch')) { for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(cyl(0.12, 0.15, 3.0), woodMid, w.x + sx * 0.8, 1.5, w.y + sz * 0.8);
      add(box(2.2, 0.16, 2.2), woodDark, w.x, 3.0, w.y); for (const sz of [-1, 1]) add(box(2.2, 0.5, 0.08), woodMid, w.x, 3.35, w.y + sz * 1.05); add(box(0.08, 0.5, 2.2), woodMid, w.x - 1.05, 3.35, w.y);
      for (const sx of [-1, 1]) add(cyl(0.08, 0.08, 1.2), woodMid, w.x + sx * 0.9, 3.7, w.y - 0.9); const roof = add(new THREE.ConeGeometry(1.7, 0.9, 4), toon('#5a4030'), w.x, 4.7, w.y - 0.9); roof.rotation.y = Math.PI / 4;
      add(box(0.12, 3.1, 0.5), woodDark, w.x + 1.3, 1.5, w.y + 0.2, { rz: -0.18 }); }
    // the wrecked truck
    for (const w of wk('truck')) { const x = w.x, y = w.y; add(box(2.6, 0.7, 1.5), rust, x - 0.5, 0.85, y); add(box(1.2, 1.0, 1.5), tealRust, x + 1.2, 1.1, y); add(box(2.4, 0.9, 1.4), toon('#5b4a38'), x - 0.6, 1.5, y).rotation.z = 0.05;
      for (const sx of [-1.2, 1.3]) for (const sz of [-0.8, 0.8]) add(cyl(0.38, 0.38, 0.3, 10), toon('#222'), x + sx, 0.38, y + sz, { rx: Math.PI / 2 }); }
    // tents (a canvas roof on poles)
    for (const w of wk('tent')) { for (const sx of [-1, 1]) add(cyl(0.07, 0.07, 1.8), woodMid, w.x + sx * 0.85, 0.9, w.y + 0.85); const r = add(new THREE.ConeGeometry(1.7, 1.1, 4), canvasMat, w.x, 2.0, w.y); r.rotation.y = Math.PI / 4; add(box(1.9, 0.9, 1.0), toon('#a8956a'), w.x, 0.45, w.y - 0.5); }
    // fallen logs
    for (const w of wk('log')) { const l = add(cyl(0.48, 0.52, w.hw * 2, 9), toon('#5a4330'), w.x, 0.5, w.y); l.rotation.z = Math.PI / 2; add(cyl(0.34, 0.34, w.hw * 2 + 0.03, 9), toon('#8a6a45'), w.x, 0.5, w.y).rotation.z = Math.PI / 2; add(box(0.6, 0.3, 0.6), mossTop, w.x + w.hw * 0.3, 1.0, w.y); }
    // the idol monument (the kit's ruined tower with the golden idol over it)
    for (const w of wk('monument')) { const k = (w.hw * 2 - 0.2) / 5.25, tw = new THREE.Mesh(piece('tower'), towerMat); tw.scale.setScalar(k); tw.position.set(w.x, 0, w.y); tw.castShadow = tw.receiveShadow = true; RG.add(tw);
      const top = 8.629 * k, idol = new THREE.Mesh(facet(new THREE.IcosahedronGeometry(0.55, 0)), gold); idol.position.set(w.x, top + 0.9, w.y); idol.scale.y = 1.25; idol.userData.idol = true; idol.castShadow = true; RG.add(idol);
      const glow = new THREE.PointLight('#ffc03a', 30, 11, 2); glow.position.set(w.x, top + 1.2, w.y); RG.add(glow); }
    // little props that block nothing: scarecrow dummies and a target board, barrels, a plank bridge over the creek, a rowing boat
    for (const [x, y] of art.dummies.map(([a, b]) => [gx(a), gy(b)])) { add(cyl(0.07, 0.07, 1.3), woodMid, x, 0.65, y); add(new THREE.CapsuleGeometry(0.28, 0.5, 4, 8), toon('#c9a95a'), x, 1.35, y); add(box(1.0, 0.08, 0.08), woodMid, x, 1.25, y); }
    { const x = gx(art.board.x), y = gy(art.board.y); add(box(0.12, 1.4, 0.12), woodMid, x - 0.5, 0.7, y); add(box(0.12, 1.4, 0.12), woodMid, x + 0.5, 0.7, y); const t = add(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 20), toon('#e8dcc0'), x, 1.4, y + 0.08, { rx: Math.PI / 2 }); add(new THREE.RingGeometry(0.15, 0.3, 20), new THREE.MeshBasicMaterial({ color: '#c33', side: THREE.DoubleSide }), x, 1.4, y + 0.13, { cast: false }); }
    for (const [a, b] of art.barrels) add(cyl(0.38, 0.38, 0.8, 10), toon(['#6b4a2e', '#3f5a6a', '#7a3a2a'][(a * 7 | 0) % 3]), gx(a), 0.4, gy(b));
    { const x = gx(art.bridge.x), y = gy(art.bridge.y), g = new THREE.Group(); g.position.set(x, 0.12, y); g.rotation.y = art.bridge.rot; for (let i = -4; i <= 4; i++) { const pl = new THREE.Mesh(box(0.32, 0.1, 2.4), woodMid); pl.position.x = i * 0.4; pl.receiveShadow = true; g.add(pl); } for (const s of [-1.1, 1.1]) { const r = new THREE.Mesh(box(3.7, 0.08, 0.08), woodDark); r.position.set(0, 0.55, s); g.add(r); } RG.add(g); }
    { const g = new THREE.Group(); g.position.set(gx(art.boat.x), 0.15, gy(art.boat.y)); g.rotation.y = 0.5; const hull = new THREE.Mesh(box(2.4, 0.3, 0.9), toon('#7a5a38')); hull.castShadow = true; g.add(hull); const bow = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.6, 4), toon('#7a5a38')); bow.rotation.set(0, 0, -Math.PI / 2); bow.rotation.y = Math.PI / 4; bow.position.x = 1.4; bow.scale.y = 0.5; g.add(bow); RG.add(g); }
    // rocks, crates and pines from the layout; campfires (the lamps) with a warm light each
    A.layout.rocks.forEach(r => addRock(r.x, r.y, r.s)); A.layout.crates.forEach(c => addCrate(c.x, c.y, c.s));
    const pineRG = (x, y, sc = 1) => { const k = sc * R2(0.85, 1.2), m = new THREE.Mesh(piece(['pine1', 'pine2', 'pine3'][(Math.random() * 3) | 0]), pineMats[(Math.random() * 3) | 0]); m.scale.setScalar(k); m.rotation.y = R2(0, 6.28); m.position.set(x, 0, y); m.castShadow = true; RG.add(m); add(cyl(0.1 * k, 0.16 * k, 1.1 * k, 6), trunkMat, x, 0.55 * k, y); };
    A.layout.trees.forEach(([x, y]) => pineRG(x, y, 0.9));
    const fires = [];
    for (const [x, y] of A.layout.lamps) { const logs = [0, 1.05, 2.1].map(a => add(cyl(0.07, 0.07, 0.7), woodDark, x + Math.cos(a) * 0.18, 0.1, y + Math.sin(a) * 0.18, { rz: Math.PI / 2 - 0.4, ry: a })); for (let i = 0; i < 6; i++) add(new THREE.SphereGeometry(0.1, 5, 4), toon('#8a8f94'), x + Math.cos(i * 1.05) * 0.5, 0.08, y + Math.sin(i * 1.05) * 0.5);
      const f = new THREE.Mesh(facet(new THREE.ConeGeometry(0.28, 0.8, 5)), new THREE.MeshBasicMaterial({ color: '#ffb347' })); f.position.set(x, 0.45, y); RG.add(f); const l = new THREE.PointLight('#ff9a3c', 22, 12, 1.8); l.position.set(x, 1.2, y); RG.add(l); fires.push({ f, l, ph: Math.random() * 6 }); }
    // gates: pillar torches either side of each gate mouth, one warm light on the way in
    for (const gt of A.gates) { const px = -gt.dir.y, py = gt.dir.x;
      for (const side of [-1, 1]) { const x = gt.mouth.x + px * side * 3.0 - gt.dir.x * 0.4, y = gt.mouth.y + py * side * 3.0 - gt.dir.y * 0.4;
        const pil = add(piece(side < 0 ? 'pillar0' : 'pillar1'), towerMat, x, 0, y); pil.scale.setScalar(1.7); pil.rotation.y = R2(0, 6.28); const fire = new THREE.Mesh(facet(new THREE.ConeGeometry(0.24, 0.6, 5)), new THREE.MeshBasicMaterial({ color: '#ffb347' })); fire.position.set(x, 4.85, y); RG.add(fire); }
      const l = new THREE.PointLight('#ffb347', 24, 12, 2); l.position.set(gt.mouth.x - gt.dir.x * 0.8, 4.0, gt.mouth.y - gt.dir.y * 0.8); RG.add(l); }
    // jungle all round outside the walls (small to the south so it never looms over the camera) and bushes at its feet
    for (const off of [1.8, 4.6]) { for (let t = B.minX - off; t <= B.maxX + off; t += 2.4) { pineRG(t + R2(-0.5, 0.5), B.minY - off - R2(0, 0.8), 1.25); if (off > 3) pineRG(t + R2(-0.5, 0.5), B.maxY + off + R2(0, 0.8), 0.4); }
      for (let t = B.minY; t <= B.maxY; t += 2.4) { pineRG(B.minX - off - R2(0, 0.8), t + R2(-0.5, 0.5), t > 4 ? 0.7 : 1.05); pineRG(B.maxX + off + R2(0, 0.8), t + R2(-0.5, 0.5), t > 4 ? 0.7 : 1.05); } }
    for (let t = B.minX - 1; t <= B.maxX + 1; t += 3.1) { addBush(t + R2(-0.3, 0.3), B.minY - 0.9, R2(1.1, 1.7)); addBush(t + R2(-0.3, 0.3), B.maxY + 0.9, R2(1.1, 1.7)); }
    ruinsFires = fires; }
  cur = yardGroup;

  /* ---------- the sunlit meadow (stages.js MEADOW): a painted ground, earth cliffs with grass tops, teardrop trees, cloud bushes, sunflowers, a pond with lily pads, a fence and a scarecrow ---------- */
  cur = meadowGroup;
  { const M = stages.meadow, art = M.art, MG = meadowGroup, wk = k => M.layout.walls.filter(w => w.kind === k), gx = c => c - W / 2, gy = r => r - H / 2, S = 32;
    const ground = paintCanvas(1536, 1024, (g, w, h) => {
      g.fillStyle = '#a2c23a'; g.fillRect(0, 0, w, h);
      const pool = (x, y, r, col, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col.replace('A', a)); gr.addColorStop(1, col.replace('A', 0)); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); };
      for (const [x, y, r] of [[420, 330, 300], [1050, 260, 260], [760, 600, 340], [1200, 720, 280], [300, 760, 240], [880, 880, 260]]) pool(x, y, r, 'rgba(236,244,120,A)', 0.6);
      for (const [x, y, r] of [[160, 200, 220], [1380, 150, 220], [600, 900, 200], [1300, 520, 200], [480, 520, 160]]) pool(x, y, r, 'rgba(60,98,34,A)', 0.42);
      g.lineCap = 'round';
      for (let i = 0; i < 26; i++) { const x0 = R2(0, w), y0 = R2(0, h), a = R2(0, 6.28), L = R2(160, 420), cx = x0 + Math.cos(a + 1) * L * 0.6, cy = y0 + Math.sin(a + 1) * L * 0.6, x1 = x0 + Math.cos(a) * L, y1 = y0 + Math.sin(a) * L, lw = R2(14, 38);
        g.strokeStyle = 'rgba(62,96,34,.38)'; g.lineWidth = lw; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke();
        g.strokeStyle = 'rgba(190,210,96,.30)'; g.lineWidth = lw * 0.35; g.beginPath(); g.moveTo(x0 - 6, y0 - 6); g.quadraticCurveTo(cx - 6, cy - 6, x1 - 6, y1 - 6); g.stroke(); }
      { const s = art.slabs, x0 = s.x * S, y0 = s.y * S, ws = s.w * S, hs = s.h * S; g.save(); g.translate(x0 + ws / 2, y0 + hs / 2); g.rotate(-0.25); g.translate(-ws / 2, -hs / 2);
        for (let yy = 0; yy < hs; yy += 56) for (let xx = (yy / 56 % 2) * 30; xx < ws; xx += 92) { const rw = R2(66, 86), rh = R2(40, 50); g.fillStyle = ['rgba(182,200,86,.55)', 'rgba(160,184,74,.55)', 'rgba(198,214,104,.5)'][(xx + yy) % 3 | 0]; g.strokeStyle = 'rgba(70,98,30,.55)'; g.lineWidth = 4; g.beginPath(); g.roundRect(xx, yy, rw, rh, 12); g.fill(); g.stroke(); }
        g.strokeStyle = 'rgba(60,88,28,.6)'; g.lineWidth = 5; for (const [sx, sy] of [[ws * 0.3, hs * 0.4], [ws * 0.65, hs * 0.55]]) { g.beginPath(); let r = 4; g.moveTo(sx, sy); for (let k = 0; k < 14; k++) { const a = k * 0.9; g.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r); r += 2.6; } g.stroke(); }
        g.restore(); }
      { const p = art.pond; for (const [k, c] of [[1.35, 'rgba(70,56,36,.55)'], [1.18, 'rgba(120,96,60,.7)']]) { g.fillStyle = c; g.beginPath(); g.ellipse(p.x * S, p.y * S, p.rx * S * k, p.ry * S * k, 0, 0, 7); g.fill(); } }
      g.save(); g.filter = 'blur(10px)'; g.fillStyle = 'rgba(20,34,16,.6)'; for (const b of wk('block')) { if (b.hw > 5) continue; g.fillRect((b.x - b.hw + W / 2 - 0.5) * S, (b.y - b.hh + H / 2) * S, (b.hw * 2 + 1) * S, (b.hh * 2 + 1.2) * S); } g.restore();
      g.lineWidth = 2.5; g.globalAlpha = 0.5; for (let i = 0; i < 1500; i++) { g.strokeStyle = i % 3 ? '#4d7524' : '#b6cf5e'; const x = R2(0, w), y = R2(0, h); g.beginPath(); g.moveTo(x, y); g.lineTo(x + R2(-3, 3), y - R2(5, 11)); g.stroke(); } g.globalAlpha = 1;
      const v = g.createRadialGradient(w / 2, h / 2, h * 0.32, w / 2, h / 2, w * 0.62); v.addColorStop(0, 'rgba(24,46,20,0)'); v.addColorStop(1, 'rgba(24,46,20,.6)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), toon('#ffffff', { map: ground, emissive: new THREE.Color('#5a5a5a'), emissiveMap: ground })); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.01; floor.receiveShadow = true; MG.add(floor);
    const earth = toon('#6a4a2c'), earthDark = toon('#4e3520'), grassCap = toon('#5f9a38'), add = (geo, mat, x, y, z, o = {}) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (o.ry) m.rotation.y = o.ry; if (o.rx) m.rotation.x = o.rx; if (o.rz) m.rotation.z = o.rz; if (o.sc) m.scale.set(...o.sc); m.castShadow = o.cast !== false; m.receiveShadow = true; MG.add(m); return m; };
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n);
    // cliffs: earth sides with a grass cap that overhangs a little; the edge ones are taller
    for (const w of wk('block')) { const tall = w.hw > 5; add(new RoundedBoxGeometry(w.hw * 2, tall ? 1.6 : 1.1, w.hh * 2, 2, 0.15), earth, w.x, tall ? 0.8 : 0.55, w.y); add(new RoundedBoxGeometry(w.hw * 2 - 0.1, 0.3, w.hh * 2 - 0.1, 2, 0.12), earthDark, w.x, tall ? 0.15 : 0.15, w.y).castShadow = false; add(new RoundedBoxGeometry(w.hw * 2 + 0.3, 0.32, w.hh * 2 + 0.3, 2, 0.16), grassCap, w.x, tall ? 1.66 : 1.16, w.y); }
    // the pond: water, a lighter rim, lily pads with flowers
    { const p = art.pond, X = gx(p.x), Y = gy(p.y); const water = new THREE.Mesh(new THREE.CircleGeometry(1, 36), toon('#74aeb8')); water.scale.set(p.rx, p.ry, 1); water.rotation.x = -Math.PI / 2; water.position.set(X, 0.06, Y); water.receiveShadow = true; MG.add(water);
      const rim = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 36), toon('#b7d6d8')); rim.scale.set(p.rx, p.ry, 1); rim.rotation.x = -Math.PI / 2; rim.position.set(X, 0.075, Y); MG.add(rim);
      for (const [a, b] of art.pads) { const x = gx(a), y = gy(b); add(cyl(0.5, 0.5, 0.04, 14), toon('#5aa23c'), x, 0.1, y, { cast: false }); if ((a * 3 | 0) % 2) { add(new THREE.SphereGeometry(0.13, 8, 6), toon('#ffffff'), x + 0.1, 0.2, y); add(new THREE.SphereGeometry(0.06, 6, 5), toon('#f4c20d'), x + 0.1, 0.3, y); } } }
    // the fence: light wooden posts and two rails
    for (const w of wk('fence')) { const alongX = w.hw >= w.hh, n = Math.round((alongX ? w.hw : w.hh) * 2), wood = toon('#c9a566');
      for (let i = 0; i <= n; i++) { const t = -n / 2 + i; add(box(0.16, 1.15, 0.16), wood, w.x + (alongX ? t : 0), 0.57, w.y + (alongX ? 0 : t), { ry: R2(-0.2, 0.2) }); }
      for (const h of [0.5, 0.95]) add(box(alongX ? n : 0.1, 0.1, alongX ? 0.1 : n), wood, w.x, h, w.y); }
    // the scarecrow: a post, an arm, a body and a big floppy straw hat
    for (const w of wk('scarecrow')) { const x = w.x, y = w.y; add(cyl(0.08, 0.1, 2.0), toon('#7a5a38'), x, 1.0, y); add(box(1.6, 0.12, 0.12), toon('#7a5a38'), x, 1.55, y); add(box(0.7, 0.8, 0.45), toon('#8a6a3a'), x, 1.25, y); add(new THREE.SphereGeometry(0.28, 10, 8), toon('#e6cf9c'), x, 1.95, y); add(new THREE.ConeGeometry(0.75, 0.45, 12), toon('#d8bb7e'), x, 2.35, y); add(cyl(0.9, 0.9, 0.06, 14), toon('#d8bb7e'), x, 2.14, y); }
    // trees, bushes and grass come from the supplied Low Poly Nature Pack; their leaves sway in the wind (a vertex shader, see windMat)
    const oaks = natOf('tree').filter(n => n.includes('oak')), sakuras = natOf('tree').filter(n => n.includes('sakura')), spruces = natOf('spruce'), shrubs = natOf('shrub'), meadowGrass = natOf('grass').filter(n => n.includes('meadow')), dryGrass = natOf('grass').filter(n => n.includes('dry'));
    const mTree = windMat(3.2, 0.11, 0.07), mSpruce = windMat(3.2, 0.07, 0.04), mShrub = windMat(1.0, 0.04, 0.035), mGrass = windMat(0.5, 0.11, 0.06);
    const sm4 = new THREE.Matrix4(), sq = new THREE.Quaternion(), sp = new THREE.Vector3(), ss = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    /** Instanced copies of nature-pack pieces: list = [[x, y, scale, spin, nameList?]...]; every piece name in `names` gets its own InstancedMesh. */
    const scatter = (names, mat, list, cast = true) => { const by = {};
      for (const it of list) { const nm = (it[4] || names)[(Math.random() * (it[4] || names).length) | 0]; (by[nm] ||= []).push(it); }
      for (const [nm, arr] of Object.entries(by)) { const im = new THREE.InstancedMesh(nat(nm), mat, arr.length); arr.forEach(([x, y, s, r], i) => { sm4.compose(sp.set(x, 0, y), sq.setFromAxisAngle(up, r), ss.set(s, s, s)); im.setMatrixAt(i, sm4); }); im.castShadow = cast; im.receiveShadow = true; MG.add(im); } };
    const patch = (list, scaleLo, scaleHi, per = 1) => { const out = []; for (const [a, b, n, r] of list) for (let i = 0; i < n * per; i++) { const ang = R2(0, 6.28), d = Math.sqrt(Math.random()) * r; out.push([gx(a) + Math.cos(ang) * d, gy(b) + Math.sin(ang) * d * 0.8, R2(scaleLo, scaleHi), R2(0, 6.28)]); } return out; };
    scatter(oaks, mTree, M.layout.trees.map(([x, y]) => [x, y, R2(1.0, 1.35), R2(0, 6.28), Math.random() < 0.15 ? sakuras : oaks]));
    scatter(shrubs, mShrub, patch(art.bushes, 1.3, 2.1, 1.3));
    scatter(meadowGrass, mGrass, patch(art.tufts, 1.8, 3.2, 3).map(it => (Math.random() < 0.22 ? [...it, dryGrass] : it)), false);
    // sunflowers (instanced stems, petals and centres)
    { const spots = []; for (const [a, b, n, r] of art.sun) for (let i = 0; i < n; i++) { const ang = R2(0, 6.28), d = Math.sqrt(Math.random()) * r; spots.push([gx(a) + Math.cos(ang) * d, gy(b) + Math.sin(ang) * d * 0.8, R2(0.85, 1.2)]); }
      const stems = new THREE.InstancedMesh(cyl(0.03, 0.04, 1, 5), toon('#3f7a2a'), spots.length), pet = new THREE.InstancedMesh(cyl(0.36, 0.36, 0.05, 12), toon('#f7c21b'), spots.length), cen = new THREE.InstancedMesh(cyl(0.21, 0.21, 0.09, 12), toon('#c43c1a'), spots.length);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.75, 0, 0)), q0 = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
      spots.forEach(([x, y, k], i) => { m4.compose(p.set(x, 0.45 * k, y), q0, sc.set(1, 0.9 * k, 1)); stems.setMatrixAt(i, m4); m4.compose(p.set(x, 0.95 * k, y + 0.05), q, sc.set(k, 1, k)); pet.setMatrixAt(i, m4); m4.compose(p.set(x, 0.99 * k, y + 0.09), q, sc.set(k, 1, k)); cen.setMatrixAt(i, m4); });
      stems.castShadow = pet.castShadow = true; MG.add(stems, pet, cen);
      }
    // rocks and flat stepping stones from the nature pack (granite, sandstone and river boulders; river and slate slabs sunk into the ground)
    { const mRock = toon('#ffffff', { vertexColors: true });
      scatter(natOf('rock'), mRock, M.layout.rocks.map(r => [r.x, r.y, r.s * 1.1, R2(0, 6.28)]));
      const flats = natOf('flat'); scatter(flats, mRock, art.stones.map(([a, b]) => [gx(a) + R2(-0.15, 0.15), gy(b) + R2(-0.15, 0.15), R2(1.1, 1.6), R2(0, 6.28)]), false); }
    M.layout.crates.forEach(c => addCrate(c.x, c.y, c.s));
    // woods all round outside the cliffs (spruce, small to the south so they never loom over the camera)
    { const ring = []; for (const off of [1.2, 3.4]) { for (let t = B.minX - off; t <= B.maxX + off; t += 2.2) { ring.push([t + R2(-0.5, 0.5), B.minY - off - R2(0, 0.6), R2(1.5, 2.1), R2(0, 6.28)], [t + R2(-0.5, 0.5), B.maxY + off + 0.6, R2(0.5, 0.8), R2(0, 6.28)]); }
        for (let t = B.minY; t <= B.maxY; t += 2.2) { ring.push([B.minX - off - R2(0, 0.6), t + R2(-0.5, 0.5), R2(1.3, 1.9), R2(0, 6.28)], [B.maxX + off + R2(0, 0.6), t + R2(-0.5, 0.5), R2(1.3, 1.9), R2(0, 6.28)]); } }
      scatter(spruces, mSpruce, ring); }
  }
  cur = yardGroup;

  /* ---------- debug: collider outlines (one set per stage) and switching stages ---------- */
  const debug = new THREE.Group(); debug.visible = false; group.add(debug);
  const lineMat = new THREE.LineBasicMaterial({ color: '#ffd23f' }), pocketMat = new THREE.LineBasicMaterial({ color: '#5ad1ff' });
  const built = {};
  for (const [name, st] of Object.entries(stages)) {
    const bb = st.bounds || BOUNDS, w = buildWorld(st.layout, bb, st.pockets), dg = new THREE.Group(); dg.visible = false; debug.add(dg);
    for (const c of w.circles) { const pts = []; for (let i = 0; i <= 32; i++) pts.push(new THREE.Vector3(c.x + Math.cos(i / 32 * 6.2832) * c.r, 0.08, c.y + Math.sin(i / 32 * 6.2832) * c.r)); dg.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat)); }
    for (const b of w.boxes) { const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([sx, sy]) => new THREE.Vector3(b.x + sx * b.hw, 0.08, b.y + sy * b.hh)); dg.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat)); }
    for (const r of st.pockets) { const pts = [[r.x0, r.y0], [r.x1, r.y0], [r.x1, r.y1], [r.x0, r.y1], [r.x0, r.y0]].map(([x, y]) => new THREE.Vector3(x, 0.09, y)); dg.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), pocketMat)); }
    { const pts = [[bb.minX, bb.minY], [bb.maxX, bb.minY], [bb.maxX, bb.maxY], [bb.minX, bb.maxY], [bb.minX, bb.minY]].map(([x, y]) => new THREE.Vector3(x, 0.08, y)); dg.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat)); }
    built[name] = { world: w, debug: dg, stage: st };
  }
  for (const c of crateList) c.box = built[c.stage]?.world.boxes.find(b => b.crate && b.x === c.x && b.y === c.y) || null;
  const state = { name: null, stage: null, spawn: { x: SPAWN.x, y: SPAWN.y } };
  /** Show one stage and make it the one that collides. 'courtyard' (survival) or 'range' (practice). */
  function setStage(name) {
    const b = built[name]; if (!b) throw new Error(`unknown stage "${name}"`);
    Object.assign(world, b.world); world.bounds = b.world.bounds; state.name = name; state.stage = b.stage; state.spawn = b.stage.spawn;
    rangeGroup.visible = name === 'range'; yardGroup.visible = name === 'courtyard'; voidGroup.visible = name === 'void'; ruinsGroup.visible = name === 'ruins'; fieldGroup.visible = name === 'field'; meadowGroup.visible = name === 'meadow'; outer.visible = name !== 'void';
    for (const l of scene.children) if (l.isHemisphereLight || l.isDirectionalLight) { l.visible = name !== 'void'; l.userData.i0 ??= l.intensity; l.intensity = l.userData.i0 * (name === 'ruins' ? 0.55 : 1); }      // the void has no light but the hero's torch
    scene.background = new THREE.Color(name === 'void' ? '#000000' : '#0c1512'); scene.fog.color.set(name === 'void' ? '#000000' : '#0e1a17');
    for (const [k, v] of Object.entries(built)) v.debug.visible = k === name;
  }
  setStage('range');

  /** A pellet hit a crate: it shakes, and after CRATE_HP hits it breaks (its collider goes). Returns null if it was not a live crate, else { x, y, destroyed }. */
  function damageCrate(box, dmg = 1) {
    const c = crateList.find(q => q.box === box && q.alive); if (!c) return null;
    c.hp -= dmg; c.shake = 1; if (c.hp > 0) return { x: c.x, y: c.y, destroyed: false };
    c.alive = false; c.mesh.visible = false; const arr = built[c.stage].world.boxes, i = arr.indexOf(box); if (i >= 0) arr.splice(i, 1);
    return { x: c.x, y: c.y, destroyed: true };
  }
  /** A blast: every live crate of the current stage within r of (x, y) is smashed. Returns the broken ones as [{x, y, destroyed}]. */
  function blastCrates(x, y, r) { const out = []; for (const c of crateList.slice()) if (c.alive && c.stage === state.name && Math.hypot(c.x - x, c.y - y) <= r + c.s / 2) { const d = damageCrate(c.box, 99); if (d) out.push(d); } return out; }
  /** Put every crate back (a new run). */
  function resetCrates() { for (const c of crateList) { c.alive = true; c.hp = CRATE_HP; c.shake = 0; c.mesh.visible = true; c.mesh.rotation.z = 0; const arr = built[c.stage]?.world.boxes; if (arr && c.box && !arr.includes(c.box)) arr.push(c.box); } }
  let lastT = 0; const stepCrates = t => { const dt = Math.min(0.1, Math.max(0, t - lastT)); lastT = t; for (const c of crateList) if (c.alive && c.shake > 0) { c.mesh.rotation.z = Math.sin(t * 70) * 0.09 * c.shake; c.mesh.rotation.x = Math.cos(t * 63) * 0.06 * c.shake; c.shake = Math.max(0, c.shake - dt * 4); if (!c.shake) c.mesh.rotation.z = c.mesh.rotation.x = 0; } };

  const tick = t => { windU.value = t; stepCrates(t); for (const q of ruinsFires) { const k = 0.85 + Math.sin(t * 11 + q.ph) * 0.1 + Math.sin(t * 23 + q.ph * 2) * 0.06; q.l.intensity = 22 * k; q.f.scale.set(1, k * 1.15, 1); } };
  return { tick, damageCrate, blastCrates, resetCrates, group, world, debug, boardMark, clearMarks, setStage, get stageName() { return state.name; }, get stage() { return state.stage; }, get spawn() { return state.spawn; }, setVisible: v => { group.visible = v; } };
}
