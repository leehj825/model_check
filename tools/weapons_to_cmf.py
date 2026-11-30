#!/usr/bin/env python3
"""Cuts data/weapons/weapons.glb (16 pieces on one texture atlas) into one static .cmf per weapon: data/weapons/<name>.cmf.

usage:  python3 tools/weapons_to_cmf.py [data/weapons/weapons.glb] [--tex 1024]

Each weapon is recentred on x and z with its lowest point at y = 0, and scaled so that its longest side is 1.0 (the header's `weapon.size` keeps
its size in the pack's own units). The pieces that are not weapons (a traffic light, a sign and a plate that were in the picture) are left out.
The pieces are found as connected sets of triangles (vertices welded by position) and named by their place on the sheet (see README.md there).
"""
import sys, io, json, struct, argparse
import numpy as np
from PIL import Image
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from vehicle_to_cmf import read_glb

NAMES = {0: 'pistol', 1: 'fists', 2: 'bat', 3: 'smg', 4: 'baton', (5, 7): 'spike_strip', 6: 'paintball_gun', 11: 'shotgun', 12: 'c4', 13: 'smoke_grenade', 14: 'rocket_launcher', 15: 'grenade'}
LABEL = {'pistol': 'Weapon: pistol', 'fists': 'Weapon: fists', 'bat': 'Weapon: baseball bat', 'smg': 'Weapon: SMG', 'baton': 'Weapon: nightstick', 'spike_strip': 'Weapon: spike strip',
         'paintball_gun': 'Weapon: paintball gun', 'shotgun': 'Weapon: shotgun', 'c4': 'Weapon: C4', 'smoke_grenade': 'Weapon: smoke grenade', 'rocket_launcher': 'Weapon: rocket launcher', 'grenade': 'Weapon: grenade'}


def pieces(pos, tris):
    par = list(range(len(pos)))
    def find(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    key = {}
    for i, v in enumerate(map(tuple, np.round(pos, 5))):
        key.setdefault(v, i)
        if key[v] != i: par[find(i)] = find(key[v])
    for t in tris: par[find(t[1])] = find(t[0]); par[find(t[2])] = find(t[0])
    comp = {}
    for k, t in enumerate(tris): comp.setdefault(find(t[0]), []).append(k)
    out = [np.array(v) for v in comp.values()]
    out.sort(key=lambda ks: pos[np.unique(tris[ks].ravel())][:, 0].min())   # left to right on the sheet
    return out


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('glb', nargs='?', default='data/weapons/weapons.glb'); ap.add_argument('--tex', type=int, default=1024)
    a = ap.parse_args()
    pos, nor, uv, tris, img = read_glb(a.glb)
    ps = pieces(pos, tris)
    assert len(ps) == 16, 'expected the 16 pieces of the pack, found %d' % len(ps)
    def jpeg(im, size):
        b = io.BytesIO(); im.resize((size, size), Image.LANCZOS).save(b, 'JPEG', quality=86, optimize=True); return b.getvalue()
    base = jpeg(img, a.tex); emis = jpeg(Image.new('RGB', (8, 8), (0, 0, 0)), 8)
    for ids, name in NAMES.items():
        ids = ids if isinstance(ids, tuple) else (ids,)
        t = tris[np.concatenate([ps[i] for i in ids])]
        vs = np.unique(t.ravel()); remap = np.zeros(len(pos), np.uint32); remap[vs] = np.arange(len(vs))
        P = pos[vs].copy(); lo, hi = P.min(0), P.max(0); size = hi - lo; s = 1.0 / size.max()
        P = (P - np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])) * s
        index = remap[t].ravel().astype('<u4')
        streams, chunks, off = {}, [], 0
        def add(k, arr, typ, per):
            nonlocal off
            data = np.ascontiguousarray(arr, dtype=typ).tobytes()
            streams[k] = {'type': {'<f4': 'float32', '<u4': 'uint32'}[typ], 'per': per, 'count': len(arr.reshape(-1, per)), 'offset': off, 'length': len(data)}
            chunks.append(data); off += len(data)
        add('position', P, '<f4', 3); add('normal', nor[vs], '<f4', 3); add('uv', uv[vs], '<f4', 2); add('index', index, '<u4', 3)
        textures = {}
        for k, data in (('base', base), ('emissive', emis)):
            textures[k] = {'mime': 'image/jpeg', 'offset': off, 'length': len(data)}; chunks.append(data); off += len(data)
        header = json.dumps({'format': 'cmf', 'version': 1, 'name': LABEL[name], 'nv': int(len(vs)), 'nt': int(len(t)), 'headTop': round(float(P[:, 1].max()), 4),
                             'bones': [], 'parents': {}, 'joints': {}, 'streams': streams, 'textures': textures,
                             'weapon': {'key': name, 'size': [round(float(v), 4) for v in size]}}, separators=(',', ':')).encode()
        out = 'data/weapons/%s.cmf' % name
        with open(out, 'wb') as f:
            f.write(b'CMF1' + struct.pack('<II', 1, len(header)) + header)
            for c in chunks: f.write(c)
        print('wrote %s: %d vertices, %d triangles, %d KB' % (out, len(vs), len(t), len(open(out, 'rb').read()) // 1024))


if __name__ == '__main__':
    main()
