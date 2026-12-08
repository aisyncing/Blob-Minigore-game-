#!/usr/bin/env python3
"""Split the merged meshes of "Isometric Game Level Low Poly" (Karthik Naidu, CC-BY-4.0, https://sketchfab.com/3d-models/isometric-game-level-low-poly-ff26ac263bc746ceab92382ab267199b)
into single objects and write src/assets/kit.json: the tower, gate pillars, pine trees and rocks, each centred on its base (y up, metres as in the model after its own 0.548 root scale).
usage: python3 tools/extract-kit.py path/to/model.glb"""
import json, struct, sys, base64
import numpy as np
S = 0.5480924248695374
d = open(sys.argv[1], 'rb').read(); l = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + l]); binb = d[20 + l + 8:]
def acc(i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC3': 3}[a['type']]; dt = {5126: '<f4', 5123: '<u2', 5125: '<u4'}[a['componentType']]
    return np.frombuffer(binb, dtype=dt, count=a['count'] * n, offset=bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)
comps = []     # { mat, verts (n,3 world), tris (m,3 local idx) }
for m in j['meshes']:
    for p in m['primitives']:
        P = acc(p['attributes']['POSITION']).astype(float); I = acc(p['indices']).reshape(-1, 3).astype(int); mat = j['materials'][p['material']]['name']
        key = {}; vid = np.array([key.setdefault(tuple(v), len(key)) for v in np.round(P, 4)]); par = list(range(len(key)))
        def fd(x):
            while par[x] != x: par[x] = par[par[x]]; x = par[x]
            return x
        for t in I: par[fd(vid[t[0]])] = fd(vid[t[1]]); par[fd(vid[t[1]])] = fd(vid[t[2]])
        groups = {}
        for t in I: groups.setdefault(fd(vid[t[0]]), []).append(t)
        for ts in groups.values():
            ts = np.array(ts); u, inv = np.unique(ts.ravel(), return_inverse=True); v = P[u]; w = np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1) * S    # root node: y up
            comps.append({'mat': mat, 'v': w, 't': inv.reshape(-1, 3)})
def merge(cs):
    vs, ts, off, mats = [], [], 0, []
    for c in cs: vs.append(c['v']); ts.append(c['t'] + off); off += len(c['v']); mats.append(np.full(len(c['v']), c['mat'] == 'Veins' and 1 or 0))
    return np.concatenate(vs), np.concatenate(ts), np.concatenate(mats)
cen = lambda c: c['v'].mean(0)
def piece(name, cs, tint):
    v, t, vc = merge(cs); lo, hi = v.min(0), v.max(0); solid = [c for c in cs if c['mat'] != 'Veins'] or cs; base = np.array([(lo[0] + hi[0]) / 2, min(c['v'][:, 1].min() for c in solid), (lo[2] + hi[2]) / 2])    # vines that hang below the base sink into the ground; v = v - base
    return {'name': name, 'tint': tint, 'size': (hi - lo).round(3).tolist(), 'pos': base64.b64encode(v.astype('<f4').tobytes()).decode(), 'idx': base64.b64encode(t.astype('<u2').tobytes()).decode(), 'vein': base64.b64encode(vc.astype('u1').tobytes()).decode(), 'tris': int(len(t))}
out = []
# tower: the big pillar piece, plus every brick and vine inside its footprint
big = max((c for c in comps if c['mat'] == 'Castle_n_pillar'), key=lambda c: len(c['t'])); lo, hi = big['v'].min(0), big['v'].max(0)
inside = lambda c: lo[0] - 0.3 <= cen(c)[0] <= hi[0] + 0.3 and lo[2] - 0.3 <= cen(c)[2] <= hi[2] + 0.3 and c['mat'] in ('Castle_blocks', 'Castle_n_pillar', 'Veins')
out.append(piece('tower', [c for c in comps if inside(c)], 'stone'))
# gate pillars: the four small pillars at the island corners with their vines
pil = sorted([c for c in comps if c['mat'] == 'Castle_n_pillar' and c is not big], key=lambda c: -len(c['t']))
vein = [c for c in comps if c['mat'] == 'Veins' and not inside(c)]
for k, p in enumerate(pil[:2]): out.append(piece(f'pillar{k}', [p] + [v for v in vein if np.hypot(*(cen(v) - cen(p))[[0, 2]]) < 1.2], 'stone'))
# pine trees: pine cones + trunks that sit together
pines = [c for c in comps if c['mat'] == 'Pine_tree']; trunks = [c for c in comps if c['mat'] == 'Stump_tree']; used = set(); trees = []
for i, c in enumerate(pines):
    if i in used: continue
    grp = [i]; used.add(i)
    for k, o in enumerate(pines):
        if k not in used and np.hypot(*(cen(o) - cen(c))[[0, 2]]) < 1.3: grp.append(k); used.add(k)
    cs = [pines[k] for k in grp]; trees.append(cs)      # (the model's trunks are long poles that stick out through the foliage: the game adds a short trunk itself)
trees.sort(key=lambda cs: -sum(len(c['t']) for c in cs))
print('trees found', len(trees), [len(cs) for cs in trees[:8]])
for k, cs in enumerate(trees[:4]): out.append(piece(f'pine{k}', cs, 'pine'))
# rocks: single stones, biggest first
rocks = sorted([c for c in comps if c['mat'] == 'Stones'], key=lambda c: (-len(c['t']), -np.ptp(c['v'], 0).max()))
for k, c in enumerate(rocks[:12:2]): out.append(piece(f'rock{k}', [c], 'rock'))
json.dump({'credit': 'Isometric Game Level Low Poly by Karthik Naidu, CC-BY-4.0, sketchfab.com/3d-models/isometric-game-level-low-poly-ff26ac263bc746ceab92382ab267199b', 'pieces': out}, open('src/assets/kit.json', 'w'), separators=(',', ':'))
for p in out: print(p['name'], p['tris'], 'tris', p['size'])
