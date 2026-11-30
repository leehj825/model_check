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


# The pieces that lie at an angle on the sheet are straightened about z: the long axis (butt to muzzle, handle to tip) is turned onto +x (a long gun, like
# the other guns) or +y (a stick, like the other hand items).
STRAIGHT = {'shotgun': 'x', 'bat': 'y', 'baton': 'y'}


def straighten(P, N, axis):
    xy = P[:, :2] - P[:, :2].mean(0)
    w, v = np.linalg.eigh(np.cov(xy.T)); d = v[:, 1]
    if d[1] < 0: d = -d                                   # the axis points up the sheet: butt/handle at the bottom
    target = np.array([1.0, 0.0] if axis == 'x' else [0.0, 1.0])
    ang = np.arctan2(target[1], target[0]) - np.arctan2(d[1], d[0]); c, s = np.cos(ang), np.sin(ang)
    R = np.array([[c, -s], [s, c]], np.float32)
    P = P.copy(); N = N.copy(); P[:, :2] = P[:, :2] @ R.T; N[:, :2] = N[:, :2] @ R.T
    return P, N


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
    ap = argparse.ArgumentParser(); ap.add_argument('glb', nargs='?', default='data/weapons/weapons.glb'); ap.add_argument('--tex', type=int, default=1024)   # (no longer used: the texture is rebuilt per weapon)
    a = ap.parse_args()
    pos, nor, uv, tris, img = read_glb(a.glb)
    ps = pieces(pos, tris)
    assert len(ps) == 16, 'expected the 16 pieces of the pack, found %d' % len(ps)
    def png(im):
        b = io.BytesIO(); im.save(b, 'PNG', optimize=True); return b.getvalue()
    atlas = np.asarray(img, dtype=np.float32); AH, AW = atlas.shape[:2]
    emis = png(Image.new('RGB', (8, 8), (0, 0, 0)))
    for ids, name in NAMES.items():
        ids = ids if isinstance(ids, tuple) else (ids,)
        t = tris[np.concatenate([ps[i] for i in ids])]
        # The atlas is a patchwork of small flat patches: each triangle gets the average colour of its patch (sampled inside the triangle in the
        # atlas), written as its own block of texels in a small new texture, so the weapon is crisp at any size (and the file is small).
        nt = len(t); side = int(np.ceil(np.sqrt(nt))); B = 4
        tex = np.zeros((side * B, side * B, 3), np.uint8)
        ws = np.array([[1/3, 1/3, 1/3], [.6, .2, .2], [.2, .6, .2], [.2, .2, .6], [.45, .45, .1], [.1, .45, .45], [.45, .1, .45]], np.float32)
        P = pos[t].reshape(-1, 3).copy(); N = nor[t].reshape(-1, 3); UV = np.zeros((nt * 3, 2), np.float32)
        for k in range(nt):
            q = uv[t[k]]; pts = ws @ q                                         # sample points inside the triangle, uv -> texels
            xs = np.clip((pts[:, 0] * AW).astype(int), 0, AW - 1); ys = np.clip((pts[:, 1] * AH).astype(int), 0, AH - 1)
            col = np.median(atlas[ys, xs], axis=0)
            r, c = divmod(k, side); tex[r * B:(r + 1) * B, c * B:(c + 1) * B] = col.astype(np.uint8)
            UV[k * 3:k * 3 + 3] = [(c * B + B / 2) / (side * B), (r * B + B / 2) / (side * B)]
        base = png(Image.fromarray(tex))
        if name in STRAIGHT: P, N = straighten(P, N, STRAIGHT[name])
        lo, hi = P.min(0), P.max(0); size = hi - lo; s = 1.0 / size.max()
        P = (P - np.array([(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2])) * s
        index = np.arange(nt * 3, dtype='<u4'); vs = np.arange(nt * 3)
        streams, chunks, off = {}, [], 0
        def add(k, arr, typ, per):
            nonlocal off
            data = np.ascontiguousarray(arr, dtype=typ).tobytes()
            streams[k] = {'type': {'<f4': 'float32', '<u4': 'uint32'}[typ], 'per': per, 'count': len(arr.reshape(-1, per)), 'offset': off, 'length': len(data)}
            chunks.append(data); off += len(data)
        add('position', P, '<f4', 3); add('normal', N, '<f4', 3); add('uv', UV, '<f4', 2); add('index', index, '<u4', 3)
        textures = {}
        for k, data in (('base', base), ('emissive', emis)):
            textures[k] = {'mime': 'image/png', 'offset': off, 'length': len(data)}; chunks.append(data); off += len(data)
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
