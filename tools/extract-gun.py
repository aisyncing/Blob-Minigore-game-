#!/usr/bin/env python3
"""Cut one gun out of a multi-gun .glb and bake its world transform into the vertices, so the game ships only the gun it uses.
   python3 tools/extract-gun.py src/assets/weapons/guns_low_poly.glb MSR_Grey_0 src/assets/weapons/pistol.glb"""
import json, struct, sys, math
import numpy as np

src, mesh_node, dst = sys.argv[1:4]
raw = open(src, 'rb').read()
jl = struct.unpack('<I', raw[12:16])[0]; J = json.loads(raw[20:20 + jl]); bin0 = 20 + jl + 8; B = raw[bin0:]

def local(n):
    if 'matrix' in n: return np.array(n['matrix'], dtype=float).reshape(4, 4).T
    t = np.array(n.get('translation', [0, 0, 0])); q = n.get('rotation', [0, 0, 0, 1]); s = np.array(n.get('scale', [1, 1, 1]))
    x, y, z, w = q
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    M = np.eye(4); M[:3, :3] = R @ np.diag(s); M[:3, 3] = t; return M

parent = {}
for i, n in enumerate(J['nodes']):
    for c in n.get('children', []): parent[c] = i
idx = next(i for i, n in enumerate(J['nodes']) if n['name'] == mesh_node)
M = np.eye(4); k = idx
while k is not None: M = local(J['nodes'][k]) @ M; k = parent.get(k)

def acc(ai):
    a = J['accessors'][ai]; bv = J['bufferViews'][a['bufferView']]
    comp = {5126: ('f', 4), 5123: ('H', 2), 5125: ('I', 4), 5121: ('B', 1)}[a['componentType']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0); stride = bv.get('byteStride', comp[1] * n)
    out = np.zeros((a['count'], n))
    for i in range(a['count']):
        out[i] = struct.unpack_from('<' + comp[0] * n, B, off + i * stride)
    return out

prim = J['meshes'][J['nodes'][idx]['mesh']]['primitives'][0]
uv = acc(prim['attributes']['TEXCOORD_0']); pos = acc(prim['attributes']['POSITION']); nor = acc(prim['attributes']['NORMAL']); ind = acc(prim['indices']).astype(np.uint32).flatten() if 'indices' in prim else np.arange(len(pos), dtype=np.uint32)
P = (M @ np.hstack([pos, np.ones((len(pos), 1))]).T).T[:, :3]
N = (np.linalg.inv(M[:3, :3]).T @ nor.T).T; N /= np.linalg.norm(N, axis=1, keepdims=True)
c = (P.min(0) + P.max(0)) / 2; P = P - c                                   # centre it on its own box
img_view = J['bufferViews'][J['images'][J['textures'][J['materials'][prim.get('material', 0)]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]['bufferView']]
img = B[img_view.get('byteOffset', 0):img_view.get('byteOffset', 0) + img_view['byteLength']]       # the colour palette the gun's UVs point into
parts = [P.astype('<f4').tobytes(), N.astype('<f4').tobytes(), uv.astype('<f4').tobytes(), ind.astype('<u4').tobytes(), img]
offs = []; o = 0
for q in parts: offs.append(o); o += len(q) + (-len(q) % 4)
bin_ = b''.join(q + b'\0' * (-len(q) % 4) for q in parts)
G = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'name': 'gun', 'mesh': 0}],
     'meshes': [{'name': 'gun', 'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2}, 'indices': 3, 'material': 0}]}],
     'materials': [{'name': 'palette', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0.0, 'roughnessFactor': 0.7}}],
     'textures': [{'source': 0}], 'images': [{'bufferView': 4, 'mimeType': 'image/png'}],
     'accessors': [{'bufferView': 0, 'componentType': 5126, 'count': len(P), 'type': 'VEC3', 'min': P.min(0).tolist(), 'max': P.max(0).tolist()},
                   {'bufferView': 1, 'componentType': 5126, 'count': len(N), 'type': 'VEC3'},
                   {'bufferView': 2, 'componentType': 5126, 'count': len(uv), 'type': 'VEC2'},
                   {'bufferView': 3, 'componentType': 5125, 'count': len(ind), 'type': 'SCALAR'}],
     'bufferViews': [{'buffer': 0, 'byteOffset': offs[0], 'byteLength': len(parts[0]), 'target': 34962}, {'buffer': 0, 'byteOffset': offs[1], 'byteLength': len(parts[1]), 'target': 34962},
                     {'buffer': 0, 'byteOffset': offs[2], 'byteLength': len(parts[2]), 'target': 34962}, {'buffer': 0, 'byteOffset': offs[3], 'byteLength': len(parts[3]), 'target': 34963},
                     {'buffer': 0, 'byteOffset': offs[4], 'byteLength': len(parts[4])}],
     'buffers': [{'byteLength': len(bin_)}]}
js = json.dumps(G).encode(); js += b' ' * (-len(js) % 4)
open(dst, 'wb').write(b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(bin_)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(bin_)) + b'BIN\0' + bin_)
ext = P.max(0) - P.min(0)
print(f'{mesh_node}: {len(P)} vertices, {len(ind)//3} triangles, size {ext.round(3).tolist()} -> {dst} ({len(js)+len(bin_)} bytes)')
