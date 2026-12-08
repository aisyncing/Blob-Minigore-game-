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
import KIT from '../assets/kit.json';      // single objects cut from "Isometric Game Level Low Poly" by Karthik Naidu (CC-BY-4.0): tools/extract-kit.py

const b64 = (x, T) => { const a = atob(x), u = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) u[i] = a.charCodeAt(i); return new T(u.buffer); };
const kitGeo = {};
/** One piece of the kit as flat-shaded geometry (cached), centred on its base. */
const piece = name => kitGeo[name] ||= (() => { const p = KIT.pieces.find(q => q.name === name), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(b64(p.pos, Float32Array), 3)); g.setIndex(new THREE.BufferAttribute(b64(p.idx, Uint16Array), 1)); const n = facet(g); n.userData.size = p.size; return n; })();

export { SPAWN };

/** Both stages are drawn once; setStage(name) shows one of them and swaps the shared `world` (collision) and `spawn` over to it.
 *  'range' is the practice arena above (movement zones + training board); 'courtyard' is the walled graveyard with four corner gates (src/game/stages.js). */
export function createArena(stage, stages = STAGES) {
  const { scene } = stage;
  const group = new THREE.Group(); scene.add(group);
  const world = { bounds: BOUNDS, circles: [], boxes: [], pockets: [] };       // one object for the whole session: setStage fills it in, so everything holding a reference sees the current stage
  const rangeGroup = new THREE.Group(), yardGroup = new THREE.Group(), voidGroup = new THREE.Group(); group.add(rangeGroup, yardGroup, voidGroup);
  { const floor = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), toon('#08080a')); floor.receiveShadow = false; floor.rotation.x = -Math.PI / 2; voidGroup.add(floor); }      // the void: a near-black floor, nothing else (just dark enough for the torch's pool of light to show)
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

  /* ---------- props (each adds both a mesh and a collider) ---------- */
  const stoneMat = toon('#ffffff', { map: stone }), woodMat = toon('#ffffff', { map: wood });
  function addWall(x, y, hw, hh, height = 1.5) {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(hw * 2, height, hh * 2, 3, Math.min(0.25, hh * 0.8)), stoneMat);
    mesh.position.set(x, height / 2, y); mesh.castShadow = mesh.receiveShadow = true; cur.add(mesh);
  }
  function addCrate(x, y, s = 1.2) {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(s, s, s, 3, 0.1), woodMat); mesh.position.set(x, s / 2, y); mesh.rotation.y = R2(-0.05, 0.05); mesh.castShadow = mesh.receiveShadow = true; cur.add(mesh);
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
  const state = { name: null, stage: null, spawn: { x: SPAWN.x, y: SPAWN.y } };
  /** Show one stage and make it the one that collides. 'courtyard' (survival) or 'range' (practice). */
  function setStage(name) {
    const b = built[name]; if (!b) throw new Error(`unknown stage "${name}"`);
    Object.assign(world, b.world); world.bounds = b.world.bounds; state.name = name; state.stage = b.stage; state.spawn = b.stage.spawn;
    rangeGroup.visible = name === 'range'; yardGroup.visible = name === 'courtyard'; voidGroup.visible = name === 'void'; outer.visible = name !== 'void';
    for (const l of scene.children) if (l.isHemisphereLight || l.isDirectionalLight) l.visible = name !== 'void';      // the void has no light but the hero's torch
    scene.background = new THREE.Color(name === 'void' ? '#000000' : '#0c1512'); scene.fog.color.set(name === 'void' ? '#000000' : '#0e1a17');
    for (const [k, v] of Object.entries(built)) v.debug.visible = k === name;
  }
  setStage('range');

  return { group, world, debug, boardMark, clearMarks, setStage, get stageName() { return state.name; }, get stage() { return state.stage; }, get spawn() { return state.spawn; }, setVisible: v => { group.visible = v; } };
}
