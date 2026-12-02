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
    'police_car': ([0, 1, 4], 14000, None, ['--axles', '0.27:0.085,-0.28:0.09']),
    'fire_truck': ([2, 3], 16000, None, ['--axles', '0.235:0.09,-0.285:0.082']),
    'interceptor': ([5], 14000, None, ['--axles', '0.26:0.085,-0.29:0.09']),
    'motorbike': ([6], 10000, 'two', []),
    'swat_truck': ([7, 8], 15000, None, ['--axles', '0.255:0.1,-0.265:0.105']),
    'bicycle': ([9, 10], 8000, 'two', []),
    'ambulance': ([11, 12], 13000, None, ['--axles', '0.31:0.085,-0.3:0.09']),
    'bus': ([13], 15000, None, ['--axles', '0.27:0.075,-0.33:0.075']),
}
TEXSIZE = 2048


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


def write_glb(path, P, N, U, idx, tex_jpeg):
    n = len(P)
    parts = [P.astype('<f4').tobytes(), N.astype('<f4').tobytes(), U.astype('<f4').tobytes(), idx.astype('<u4').tobytes(), tex_jpeg]
    def pad(x): return x + b'\0' * ((4 - len(x) % 4) % 4)
    offs, blob, o = [], b'', 0
    for x in parts: offs.append(o); x2 = pad(x); blob += x2; o += len(x2)
    bvs = [{'buffer': 0, 'byteOffset': offs[i], 'byteLength': len(parts[i])} for i in range(5)]
    acs = [{'bufferView': 0, 'componentType': 5126, 'count': n, 'type': 'VEC3', 'min': P.min(0).tolist(), 'max': P.max(0).tolist()},
           {'bufferView': 1, 'componentType': 5126, 'count': n, 'type': 'VEC3'}, {'bufferView': 2, 'componentType': 5126, 'count': n, 'type': 'VEC2'},
           {'bufferView': 3, 'componentType': 5125, 'count': len(idx), 'type': 'SCALAR'}]
    g = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0}],
         'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2}, 'indices': 3, 'material': 0}]}],
         'materials': [{'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}}}], 'textures': [{'source': 0}], 'images': [{'bufferView': 4, 'mimeType': 'image/jpeg'}],
         'accessors': acs, 'bufferViews': bvs, 'buffers': [{'byteLength': len(blob)}]}
    js = json.dumps(g).encode(); js += b' ' * ((4 - len(js) % 4) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(blob), 0x004E4942) + blob)


def smooth_normals(P, T):
    N = np.zeros_like(P)
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    for k in range(3): np.add.at(N, T[:, k], fn)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)


def main():
    args = [x for x in sys.argv[1:] if not x.startswith('--')]
    only = None
    if '--only' in sys.argv: only = sys.argv[sys.argv.index('--only') + 1].split(',')
    pos, uv, idx, tex = load(args[0])
    ps = pieces(pos, idx)
    here = os.path.dirname(os.path.abspath(__file__))
    tex_small = Image.fromarray(tex).resize((TEXSIZE, TEXSIZE), Image.LANCZOS)
    tb = io.BytesIO(); tex_small.save(tb, 'JPEG', quality=80, optimize=True); jpeg = tb.getvalue()
    for name, (members, target, kind, extra) in VEHICLES.items():
        if only and name not in only: continue
        ks = np.concatenate([ps[m] for m in members]); T = idx[ks]
        vs = np.unique(T.ravel()); remap = np.zeros(len(pos), np.int64); remap[vs] = np.arange(len(vs))
        P = pos[vs].copy(); U = uv[vs].copy(); T = remap[T]
        # turned so that the long axis of the footprint lies along z (the pack's vehicles are a few degrees off: the bus by 3.6, which put its tail off to one side)
        xz = P[:, [0, 2]] - P[:, [0, 2]].mean(0); major = np.linalg.eigh(np.cov(xz.T))[1][:, 1]
        a = np.arctan2(major[0], major[1]); a = a if abs(a) < np.pi / 2 else a - np.sign(a) * np.pi
        P = np.stack([P[:, 0] * np.cos(a) - P[:, 2] * np.sin(a), P[:, 1], P[:, 0] * np.sin(a) + P[:, 2] * np.cos(a)], axis=1)
        # centred, on the ground, a length of 1 (+z)
        lo = P.min(0); hi = P.max(0)
        P = (P - np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])) / (hi[2] - lo[2])
        tmp = tempfile.gettempdir()
        fin, fout = os.path.join(tmp, 'veh_%s_in.bin' % name), os.path.join(tmp, 'veh_%s_out.bin' % name)
        with open(fin, 'wb') as f:
            f.write(struct.pack('<III', len(P), T.size, target * 3)); f.write(P.astype('<f4').tobytes()); f.write(U.astype('<f4').tobytes()); f.write(T.astype('<u4').ravel().tobytes())
        r = subprocess.run(['node', os.path.join(here, 'simplify_mesh.mjs'), fin, fout], capture_output=True, text=True)
        if r.returncode: print(r.stderr[-400:]); continue
        b = open(fout, 'rb').read(); nv, ni = struct.unpack('<II', b[:8])
        P2 = np.frombuffer(b, '<f4', nv * 3, 8).reshape(-1, 3).astype(np.float64); U2 = np.frombuffer(b, '<f4', nv * 2, 8 + nv * 12).reshape(-1, 2)
        T2 = np.frombuffer(b, '<u4', ni, 8 + nv * 20).reshape(-1, 3).astype(np.int64)
        N2 = smooth_normals(P2, T2)
        tmpglb = os.path.join(tmp, 'veh_%s.glb' % name)
        write_glb(tmpglb, P2, N2, U2, T2.ravel(), jpeg)
        out = os.path.join('data', 'vehicles', name + '.cmf')
        cmd = [sys.executable, os.path.join(here, 'vehicle_to_cmf.py'), tmpglb, name, out, '--front', '+z', '--tex', str(TEXSIZE)]
        if kind == 'two': cmd.append('--two-wheeler')
        cmd += extra
        print('%s: %d -> %d triangles' % (name, len(T), len(T2)))
        r = subprocess.run(cmd, capture_output=True, text=True)
        print(r.stdout.strip()[-300:], r.stderr.strip()[-300:])


if __name__ == '__main__':
    main()
