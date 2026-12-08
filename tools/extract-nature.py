#!/usr/bin/env python3
"""Pick bushes, grass tufts and trees out of "Low Poly Nature Pack - 1000 game assets" (supplied by the user as low_poly_nature_pack____1000_game_assets.glb)
and write them to src/assets/nature.json: vertex-coloured meshes centred on their base (y up). Positions are int16 (1/8000 m), colours u8 (sRGB), indices u16.
usage: python3 tools/extract-nature.py path/to/pack.glb"""
import json, struct, sys, base64
import numpy as np
d = open(sys.argv[1], 'rb').read(); cl = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + cl]); binb = d[20 + cl + 8:]; N = j['nodes']
def acc(i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; n = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[a['type']]; dt = {5126: '<f4', 5123: '<u2', 5125: '<u4'}[a['componentType']]
    return np.frombuffer(binb, dtype=dt, count=a['count'] * n, offset=bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)
def find(group, sub):
    g = [N[c] for c in N[3]['children'] if N[c]['name'].startswith(group)][0]; s = [N[c] for c in g['children'] if N[c]['name'].startswith(sub)][0]; return {N[c]['name']: c for c in s['children']}
def mesh(ci):
    n = N[ci]
    while 'mesh' not in n: n = N[n['children'][0]]
    return j['meshes'][n['mesh']]['primitives'][0]
PICK = [('shrub', 'SHRUB', 'Shrub | Azalea', 'shrub_azalea_', [1, 2, 4]), ('shrub', 'SHRUB', 'Shrub | Boxwood', 'shrub_boxwood_', [1, 2, 4]), ('shrub', 'SHRUB', 'Shrub | Juniper', 'shrub_juniper_', [1, 3]),
        ('grass', 'GRASS', 'Grass | Meadow', 'grass_meadow_', [1, 2, 4]), ('grass', 'GRASS', 'Grass | Dry', 'grass_dry_', [1, 2, 3]),
        ('tree', 'TREE', 'Tree | Oak', 'tree_oak_', [1, 3, 4]), ('tree', 'TREE', 'Tree | Sakura', 'tree_sakura_', [2, 4]), ('spruce', 'TREE', 'Tree | Spruce', 'tree_spruce_', [2, 3]),
        ('rock', 'ROCK', 'Rock | Granite', 'rock_granite_', [5, 9, 12]), ('rock', 'ROCK', 'Rock | Sandstone', 'rock_sandstone_', [8, 10]), ('rock', 'ROCK', 'Rock | River', 'rock_river_', [10]),
        ('flat', 'ROCK', 'Rock | River', 'rock_river_', [4, 8, 12])]
out = []
for kind, grp, sub, pre, nums in PICK:
    vs = find(grp, sub)
    for k in nums:
        name = [n for n in vs if n.startswith(pre + '%02d_' % k)][0]; p = mesh(vs[name]); P = acc(p['attributes']['POSITION']).astype(float); C = acc(p['attributes']['COLOR_0'])[:, :3].astype(float); I = acc(p['indices']).astype('<u2')
        lo, hi = P.min(0), P.max(0); P = P - np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]); size = (hi - lo).round(3).tolist()
        q = np.round(P * 8000).astype('<i2'); col = np.round(np.clip(C, 0, 1) ** (1 / 2.2) * 255).astype('u1')
        out.append({'name': name.rsplit('_', 1)[0], 'kind': kind, 'size': size, 'tris': len(I) // 3, 'pos': base64.b64encode(q.tobytes()).decode(), 'col': base64.b64encode(col.tobytes()).decode(), 'idx': base64.b64encode(I.tobytes()).decode()})
json.dump({'credit': 'Low Poly Nature Pack - 1000 game assets (supplied by the user)', 'pieces': out}, open('src/assets/nature.json', 'w'), separators=(',', ':'))
for o in out: print(o['name'], o['kind'], o['tris'], o['size'])
