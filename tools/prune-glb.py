#!/usr/bin/env python3
"""Keep only some top-level nodes (and everything below them) of a .glb, with just the buffers, materials, textures and images they use, so the game ships a small file.
   python3 tools/prune-glb.py in.glb out.glb "fire big_8" "fire internal_9" """
import json, struct, sys

src, dst, keep = sys.argv[1], sys.argv[2], set(sys.argv[3:])
raw = open(src, 'rb').read(); jl = struct.unpack('<I', raw[12:16])[0]; J = json.loads(raw[20:20 + jl]); B = raw[20 + jl + 8:]
N = J['nodes']

def sub(i, out):
    out.append(i)
    for c in N[i].get('children', []): sub(c, out)
    return out
roots = [i for i, n in enumerate(N) if n.get('name') in keep]; assert roots, 'no node named ' + str(keep)
chain = []                                    # the ancestors (their transforms are kept; they get no siblings)
parent = {c: i for i, n in enumerate(N) for c in n.get('children', [])}
for r in roots:
    k = parent.get(r)
    while k is not None and k not in chain: chain.append(k); k = parent.get(k)
used = set(chain)
for r in roots: used.update(sub(r, []))
order = sorted(used); remap = {o: i for i, o in enumerate(order)}
nodes = []
for o in order:
    n = dict(N[o]); n['children'] = [remap[c] for c in n.get('children', []) if c in used]
    if not n['children']: del n['children']
    nodes.append(n)
meshes, mmap = [], {}
for n in nodes:
    if 'mesh' in n:
        m = n['mesh']
        if m not in mmap: mmap[m] = len(meshes); meshes.append(J['meshes'][m])
        n['mesh'] = mmap[m]
mats, matmap, texs, texmap, imgs, imgmap, samps, sampmap = [], {}, [], {}, [], {}, [], {}
def take(lst, store, mp, i):
    if i not in mp: mp[i] = len(store); store.append(lst[i])
    return mp[i]
accs, accmap, bvs, bvmap, chunks = [], {}, [], {}, bytearray()
def bv(i):
    if i in bvmap: return bvmap[i]
    v = dict(J['bufferViews'][i]); v.pop('byteStride', None) if False else None
    data = B[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
    while len(chunks) % 4: chunks.append(0)
    v['byteOffset'] = len(chunks); v['buffer'] = 0; chunks.extend(data); bvmap[i] = len(bvs); bvs.append(v); return bvmap[i]
CB = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT2': 4, 'MAT3': 9, 'MAT4': 16}
def acc(i):                                   # each accessor gets its own tight copy of its bytes (exports often keep every mesh in one huge buffer view)
    if i in accmap: return accmap[i]
    a = dict(J['accessors'][i]); v = J['bufferViews'][a['bufferView']]; el = CB[a['componentType']] * NC[a['type']]; stride = v.get('byteStride', el)
    start = v.get('byteOffset', 0) + a.get('byteOffset', 0); length = stride * (a['count'] - 1) + el; data = B[start:start + length]
    while len(chunks) % 4: chunks.append(0)
    nv = {'buffer': 0, 'byteOffset': len(chunks), 'byteLength': len(data)}
    if 'byteStride' in v: nv['byteStride'] = v['byteStride']
    chunks.extend(data); a['bufferView'] = len(bvs); a.pop('byteOffset', None); bvs.append(nv); accmap[i] = len(accs); accs.append(a); return accmap[i]
for m in meshes:
    for p in m['primitives']:
        p['attributes'] = {k: acc(v) for k, v in p['attributes'].items()}
        if 'indices' in p: p['indices'] = acc(p['indices'])
        if 'material' in p:
            mi = p['material']
            if mi not in matmap:
                mat = json.loads(json.dumps(J['materials'][mi]))
                def fix(o):
                    if isinstance(o, dict):
                        if 'index' in o and 'texCoord' in o or ('index' in o and len(o) <= 2):
                            t = dict(J['textures'][o['index']])
                            if 'source' in t: t['source'] = take(J['images'], imgs, imgmap, t['source'])
                            if 'sampler' in t: t['sampler'] = take(J['samplers'], samps, sampmap, t['sampler'])
                            o['index'] = take([t], texs, texmap, 0) if False else None
                            key = json.dumps(t, sort_keys=True)
                            if key not in texmap: texmap[key] = len(texs); texs.append(t)
                            o['index'] = texmap[key]
                        else:
                            for v in o.values(): fix(v)
                fix(mat); matmap[mi] = len(mats); mats.append(mat)
            p['material'] = matmap[mi]
for im in imgs:
    if 'bufferView' in im: im['bufferView'] = bv(im['bufferView'])
out = {'asset': J['asset'], 'scene': 0, 'scenes': [{'nodes': [remap[c] for c in J['scenes'][J.get('scene', 0)]['nodes'] if c in used]}], 'nodes': nodes, 'meshes': meshes, 'materials': mats, 'accessors': accs, 'bufferViews': bvs, 'buffers': [{'byteLength': len(chunks)}]}
if texs: out['textures'] = texs
if imgs: out['images'] = imgs
if samps: out['samplers'] = samps
js = json.dumps(out, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); chunks += b'\0' * (-len(chunks) % 4)
open(dst, 'wb').write(b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(chunks)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(chunks)) + b'BIN\0' + chunks)
print(dst, len(chunks) // 1024, 'KB binary;', len(nodes), 'nodes', len(meshes), 'meshes', len(mats), 'materials', len(imgs), 'images')
