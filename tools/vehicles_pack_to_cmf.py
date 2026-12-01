#!/usr/bin/env python3
"""Cuts a pack of vehicles (one glb, one mesh, the vehicles side by side and stacked, all facing +z) into one .cmf per vehicle in data/vehicles/.

usage:  python3 tools/vehicles_pack_to_cmf.py <pack.glb> [--only name,name]

The pack's pieces (connected parts of the mesh) are put together by name (see VEHICLES: which pieces make each vehicle). Each vehicle is moved to the
origin (centred, on the ground), scaled to a length of 1, simplified by clustering its vertices on a grid to about its target number of triangles, and
coloured: every triangle gets a little block of its own in a small texture atlas (blocks ordered along a space-filling curve, so that the neighbours in
the atlas are neighbours on the vehicle) - the colours come from the pack's big texture. The result goes through tools/vehicle_to_cmf.py, which finds the
wheels and splits them off as parts. (The game repaints a vehicle by changing the saturated texels of this atlas, as it does for the others.)
"""
import io, json, os, struct, subprocess, sys, tempfile
import numpy as np
from PIL import Image

# name: (pieces by x order among all the pieces of the mesh, target triangles, 'two' for a two-wheeler, extra options for vehicle_to_cmf.py)
VEHICLES = {
    'police_car': ([0, 1, 4], 7000, None, ['--axles', '0.27:0.085,-0.28:0.09']),
    'fire_truck': ([2, 3], 8500, None, []),
    'interceptor': ([5], 7000, None, ['--axles', '0.26:0.085,-0.29:0.09']),
    'motorbike': ([6], 6500, 'two', []),
    'swat_truck': ([7, 8], 8000, None, ['--axles', '0.255:0.1,-0.265:0.105']),
    'bicycle': ([9, 10], 5000, 'two', []),
    'ambulance': ([11, 12], 7000, None, ['--axle-tol', '0.09']),
    'bus': ([13], 8000, None, ['--axle-tol', '0.09']),
}
BLOCK = 4
ATLAS = 512


def load(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); blob = b[20 + n + 8:]
    def acc(i):
        a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]
        ct = {5126: 'f4', 5123: 'u2', 5125: 'u4'}[a['componentType']]; nc = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
        return np.frombuffer(blob, ct, a['count'] * nc, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, nc)
    p = j['meshes'][0]['primitives'][0]
    pos = acc(p['attributes']['POSITION']).astype(np.float64); uv = acc(p['attributes']['TEXCOORD_0']); idx = acc(p['indices']).reshape(-1, 3).astype(np.int64)
    bc = j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']
    im = j['images'][j['textures'][bc]['source']]; bv = j['bufferViews'][im['bufferView']]
    tex = Image.open(io.BytesIO(blob[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])).convert('RGB')
    return pos, uv, idx, np.asarray(tex)


def pieces(pos, idx):
    par = list(range(len(pos)))
    def find(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    key = {}
    for i, v in enumerate(map(tuple, np.round(pos, 4))):
        key.setdefault(v, i)
        if key[v] != i: par[find(i)] = find(key[v])
    for t in idx: par[find(t[1])] = find(t[0]); par[find(t[2])] = find(t[0])
    comp = {}
    for k, t in enumerate(idx): comp.setdefault(find(t[0]), []).append(k)
    out = [np.array(v) for v in comp.values()]
    out.sort(key=lambda ks: pos[np.unique(idx[ks].ravel())][:, 0].min())
    return out


def cluster(P, T, target):
    """Vertex clustering on a grid sized to leave about `target` triangles; returns the new vertex positions and, per original triangle, its new vertex triple."""
    lo = P.min(0); size = (P.max(0) - lo).max()
    lo_s, hi_s = size / 600, size / 2.5
    best = None
    for _ in range(24):
        cell = (lo_s * hi_s) ** 0.5
        q = np.floor((P - lo) / cell).astype(np.int64)
        key = (q[:, 0] * 100003 + q[:, 1]) * 100003 + q[:, 2]
        uk, inv = np.unique(key, return_inverse=True)
        c = inv[T]
        ok = (c[:, 0] != c[:, 1]) & (c[:, 1] != c[:, 2]) & (c[:, 0] != c[:, 2])
        n = len(np.unique(np.sort(c[ok], axis=1), axis=0))
        best = (inv, uk, c, ok)
        if n > target: lo_s = cell
        else: hi_s = cell
    inv, uk, c, ok = best
    cnt = np.bincount(inv, minlength=len(uk)).astype(np.float64)
    NP = np.zeros((len(uk), 3))
    for k in range(3): NP[:, k] = np.bincount(inv, weights=P[:, k], minlength=len(uk)) / cnt
    return NP, c, ok


def morton(p):
    q = np.clip((p * 1023).astype(np.int64), 0, 1023)
    def spread(v):
        v = (v | (v << 16)) & 0x030000FF; v = (v | (v << 8)) & 0x0300F00F; v = (v | (v << 4)) & 0x030C30C3; v = (v | (v << 2)) & 0x09249249
        return v
    return spread(q[:, 0]) | (spread(q[:, 1]) << 1) | (spread(q[:, 2]) << 2)


def write_glb(path, V, N, UV, tex_png):
    n = len(V)
    I = np.arange(n, dtype='<u4')
    parts = [V.astype('<f4').tobytes(), N.astype('<f4').tobytes(), UV.astype('<f4').tobytes(), I.tobytes(), tex_png]
    def pad(x): return x + b'\0' * ((4 - len(x) % 4) % 4)
    offs, blob, o = [], b'', 0
    for x in parts: offs.append(o); x2 = pad(x); blob += x2; o += len(x2)
    bvs = [{'buffer': 0, 'byteOffset': offs[i], 'byteLength': len(parts[i])} for i in range(5)]
    acs = [{'bufferView': 0, 'componentType': 5126, 'count': n, 'type': 'VEC3', 'min': V.min(0).tolist(), 'max': V.max(0).tolist()},
           {'bufferView': 1, 'componentType': 5126, 'count': n, 'type': 'VEC3'}, {'bufferView': 2, 'componentType': 5126, 'count': n, 'type': 'VEC2'},
           {'bufferView': 3, 'componentType': 5125, 'count': n, 'type': 'SCALAR'}]
    g = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0}],
         'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2}, 'indices': 3, 'material': 0}]}],
         'materials': [{'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}}}], 'textures': [{'source': 0}], 'images': [{'bufferView': 4, 'mimeType': 'image/png'}],
         'accessors': acs, 'bufferViews': bvs, 'buffers': [{'byteLength': len(blob)}]}
    js = json.dumps(g).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + blob)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    only = None
    if '--only' in sys.argv: only = sys.argv[sys.argv.index('--only') + 1].split(',')
    pos, uv, idx, tex = load(args[0])
    ps = pieces(pos, idx)
    th, tw = tex.shape[:2]
    here = os.path.dirname(os.path.abspath(__file__))
    for name, (members, target, kind, extra) in VEHICLES.items():
        if only and name not in only: continue
        ks = np.concatenate([ps[m] for m in members]); T = idx[ks]
        vs = np.unique(T.ravel()); remap = np.zeros(len(pos), np.int64); remap[vs] = np.arange(len(vs))
        P = pos[vs]; T = remap[T]
        u = uv[idx[ks]].mean(1)
        col = tex[np.clip((u[:, 1] * th).astype(int), 0, th - 1), np.clip((u[:, 0] * tw).astype(int), 0, tw - 1)].astype(np.float64)
        NP, c, ok = cluster(P, T, target)
        tri = np.sort(c[ok], axis=1)
        ut, inv = np.unique(tri, axis=0, return_inverse=True)
        cols = np.zeros((len(ut), 3)); cn = np.bincount(inv, minlength=len(ut)).astype(np.float64)
        for k in range(3): cols[:, k] = np.bincount(inv, weights=col[ok][:, k], minlength=len(ut)) / cn
        first = np.zeros(len(ut), np.int64); first[inv[::-1]] = np.arange(len(inv))[::-1]
        oc = c[ok][first]; old = T[ok][first]
        a = NP[oc[:, 1]] - NP[oc[:, 0]]; b = NP[oc[:, 2]] - NP[oc[:, 0]]
        oa = P[old[:, 1]] - P[old[:, 0]]; ob = P[old[:, 2]] - P[old[:, 0]]
        flip = np.einsum('ij,ij->i', np.cross(a, b), np.cross(oa, ob)) < 0
        oc[flip] = oc[flip][:, [0, 2, 1]]
        V = NP[oc]                                           # (n, 3, 3)
        # centred, on the ground, a length of 1 (+z)
        flat = V.reshape(-1, 3); lo = flat.min(0); hi = flat.max(0)
        V = (V - np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])) / (hi[2] - lo[2])
        n = len(V)
        assert n <= (ATLAS // BLOCK) ** 2, '%s: %d triangles do not fit the atlas' % (name, n)
        # flat normals, a block in the atlas for each triangle (ordered along a space-filling curve)
        N = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        cen = V.mean(1); cl = cen.min(0); ch = cen.max(0)
        order = np.argsort(morton((cen - cl) / np.maximum(ch - cl, 1e-9)))
        atlas = np.zeros((ATLAS, ATLAS, 3), np.uint8); atlas[:] = (128, 128, 128)
        per = ATLAS // BLOCK
        UV = np.zeros((n, 3, 2), np.float32)
        for slot, t in enumerate(order):
            r, cc = divmod(slot, per)
            atlas[r * BLOCK:(r + 1) * BLOCK, cc * BLOCK:(cc + 1) * BLOCK] = np.clip(cols[t], 0, 255).astype(np.uint8)
            UV[t, :] = ((cc * BLOCK + BLOCK / 2) / ATLAS, (r * BLOCK + BLOCK / 2) / ATLAS)
        buf = io.BytesIO(); Image.fromarray(atlas).save(buf, 'PNG')
        tmp = os.path.join(tempfile.gettempdir(), 'veh_%s.glb' % name)
        write_glb(tmp, V.reshape(-1, 3), np.repeat(N, 3, axis=0), UV.reshape(-1, 2), buf.getvalue())
        out = os.path.join('data', 'vehicles', name + '.cmf')
        cmd = [sys.executable, os.path.join(here, 'vehicle_to_cmf.py'), tmp, name, out, '--front', '+z', '--tex', str(ATLAS)]
        if kind == 'two': cmd.append('--two-wheeler')
        cmd += extra
        print('%s: %d triangles ->' % (name, n), ' '.join(cmd[-3:]))
        r = subprocess.run(cmd, capture_output=True, text=True)
        print(r.stdout.strip()[-600:], r.stderr.strip()[-300:])


if __name__ == '__main__':
    main()
