#!/usr/bin/env python3
"""Converts a vehicle .glb (one textured mesh, wheels included, longest side 1.0) into a .cmf with the wheels split off as parts.

usage:
  python3 tools/vehicle_to_cmf.py car.glb sedan data/vehicles/sedan.cmf [--front +z] [--wheel-radius 0.09] [--tex 512]

The .cmf (docs/CMF.md) is static: positions, normals, uvs, indices and the base colour texture, as for a prop, so any .cmf reader shows the whole
vehicle. The header carries one extra field, `parts`: each part is a range of the index stream (`indexStart`, `indexCount`, in indices) - the `body`,
and one part per wheel with its `center` (the axle, in the model's own space) and `radius`. A game moves the wheel parts (spin about the axle, steer)
and keeps the body still. `vehicle` holds the model's length, width, height and which way it faces (`front`: '+z' for the cars, '+x' for the scooter).

How the wheels are found: first as separate pieces of the mesh (vertices welded by position, connected pieces that are small and touch the ground);
if the wheels are fused to the body, by shape: for each axle a circle on the ground in the side view, fitted to the vertices at the sides, and every
triangle inside that circle at the sides is a wheel.
"""
import sys, io, json, struct, argparse
import numpy as np
from PIL import Image

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NN = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def read_glb(path):
    d = open(path, 'rb').read()
    assert d[:4] == b'glTF', path + ' is not a .glb'
    cl = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + cl]); off = 20 + cl
    blob = d[off + 8:off + 8 + struct.unpack('<I', d[off:off + 4])[0]]

    def acc(i):
        a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; k = NN[a['type']]; dt = np.dtype(CT[a['componentType']])
        return np.frombuffer(blob, dt, a['count'] * k, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k)
    pr = j['meshes'][0]['primitives'][0]; at = pr['attributes']
    pbr = j['materials'][0]['pbrMetallicRoughness']
    im = j['images'][j['textures'][pbr['baseColorTexture']['index']]['source']]; bv = j['bufferViews'][im['bufferView']]
    img = Image.open(io.BytesIO(blob[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])).convert('RGB')
    return (acc(at['POSITION']).astype(np.float32), acc(at['NORMAL']).astype(np.float32), acc(at['TEXCOORD_0']).astype(np.float32),
            acc(pr['indices']).ravel().astype(np.uint32).reshape(-1, 3), img)


def components(pos, tris):
    """Connected pieces of the mesh, vertices welded by position: the piece number of every triangle."""
    key = np.round(pos * 2000).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.ravel()
    par = np.arange(inv.max() + 1)

    def find(a):
        while par[a] != a:
            par[a] = par[par[a]]; a = par[a]
        return a
    for t in tris:
        ra = find(inv[t[0]]); par[find(inv[t[1]])] = ra; par[find(inv[t[2]])] = ra
    return np.array([find(inv[t[0]]) for t in tris])


def wheels_from_pieces(pos, tris, ax, lat):
    """Small pieces that touch the ground are wheels. Returns a list of triangle masks, or None if there are not at least two."""
    comp = components(pos, tris)
    out = []
    for c in np.unique(comp):
        m = comp == c
        p = pos[np.unique(tris[m])]
        size = p.max(0) - p.min(0)
        if p[:, 1].min() < 0.012 and size[1] < 0.2 and size[ax] < 0.2 and abs(p[:, lat].mean()) > 0.08 and m.sum() > 40:
            out.append(m)
    return out if len(out) >= 4 or (len(out) >= 2 and False) else None


def circle_fit(pos, ax, lat, side, rmin, rmax):
    w = np.abs(pos[:, lat]).max()
    sel = pos[:, lat] * side > w * 0.55
    P = pos[sel][:, [ax, 1]]
    best = []
    for r in np.arange(rmin, rmax, 0.005):
        for zc in np.arange(-0.46, 0.46, 0.005):
            d = np.hypot(P[:, 0] - zc, P[:, 1] - r)
            best.append((int((np.abs(d - r) < 0.006).sum()), float(zc), float(r)))
    best.sort(reverse=True)
    out = [best[0]]
    for b in best[1:]:
        if all(abs(b[1] - o[1]) > 0.2 for o in out): out.append(b)
        if len(out) >= 2: break
    return out


def wheels_from_shape(pos, tris, ax, lat, rmin, rmax, tol=0.04, given=None):
    """Two axles found as circles at both sides (the same position at the left and the right), then every triangle inside a circle at the sides.
    `given`: the axles as (position along the length, radius) pairs, when the search cannot find them."""
    L, R = circle_fit(pos, ax, lat, 1, rmin, rmax), circle_fit(pos, ax, lat, -1, rmin, rmax)
    axles = list(given) if given else []
    if given: L = R = []
    for a in L:
        # the matching circle on the other side (nearly the same place)
        b = min(R, key=lambda q: abs(q[1] - a[1]))
        if abs(b[1] - a[1]) < tol: axles.append(((a[1] + b[1]) / 2, (a[2] + b[2]) / 2))
    if len(axles) < 2: raise SystemExit('could not find two axles: ' + str(L) + str(R))
    w = np.abs(pos[:, lat]).max()
    masks = []
    for zc, r in axles:
        for side in (1, -1):
            d = np.hypot(pos[:, ax] - zc, pos[:, 1] - r)
            inside = (d <= r * 1.04) & (pos[:, lat] * side > w * 0.5)
            m = inside[tris].all(axis=1)
            if m.sum() > 30: masks.append(m)
    return masks


def wheels_from_center(pos, tris, ax, lat, rmin, rmax, given=None):
    """A two-wheeler: two wheels on the centre line. Two circles on the ground in the side view, fitted to the vertices near the centre plane, then every
    triangle inside a circle near the centre plane."""
    near = np.abs(pos[:, lat]) < 0.11
    P = pos[near][:, [ax, 1]]
    best = []
    for r in np.arange(rmin, rmax, 0.005):
        for c in np.arange(-0.48, 0.48, 0.005):
            d = np.hypot(P[:, 0] - c, P[:, 1] - r)
            best.append((int((np.abs(d - r) < 0.007).sum()), float(c), float(r)))
    best.sort(reverse=True)
    axles = [best[0]]
    for b in best[1:]:
        if all(abs(b[1] - o[1]) > 0.4 for o in axles): axles.append(b)
        if len(axles) >= 2: break
    if given: axles = [(0, c, r) for c, r in given]
    print('   two-wheeler circles:', [(round(c, 3), round(r, 3), n) for n, c, r in axles])
    masks = []
    for _, c, r in axles:
        d = np.hypot(pos[:, ax] - c, pos[:, 1] - r)
        inside = (d <= r * 1.04) & (np.abs(pos[:, lat]) < 0.11)
        m = inside[tris].all(axis=1)
        masks.append(m)
    return masks


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('glb'); ap.add_argument('name'); ap.add_argument('out')
    ap.add_argument('--front', default='+z', choices=['+z', '-z', '+x', '-x'], help='which way the model faces (the cars face +z, the scooter -x)')
    ap.add_argument('--axles', help='two-wheeler: the wheels as position:radius pairs along the length, for example -0.39:0.115,0.26:0.11 (instead of searching)')
    ap.add_argument('--wheel-radius', type=float, nargs=2, default=[0.06, 0.13], metavar=('MIN', 'MAX'), help='wheel radius range for the shape search (model units: length = 1)')
    ap.add_argument('--tex', type=int, default=512)
    ap.add_argument('--axle-tol', type=float, default=0.04, help='how far apart (length = 1) the left and right circles of an axle may be found')
    ap.add_argument('--two-wheeler', action='store_true', help='a scooter or a bike: two wheels on the centre line')
    a = ap.parse_args()
    pos, nor, uv, tris, img = read_glb(a.glb)
    ax, lat = (2, 0) if a.front[1] == 'z' else (0, 2)
    sign = 1 if a.front[0] == '+' else -1
    masks = None if a.two_wheeler else wheels_from_pieces(pos, tris, ax, lat)
    how = 'pieces'
    if masks is None:
        masks = wheels_from_center(pos, tris, ax, lat, *a.wheel_radius, given=[tuple(float(v) for v in q.split(':')) for q in a.axles.split(',')] if a.axles else None) if a.two_wheeler else wheels_from_shape(pos, tris, ax, lat, *a.wheel_radius, tol=a.axle_tol, given=[tuple(float(v) for v in q.split(':')) for q in a.axles.split(',')] if a.axles else None); how = 'shape'
    print('%s: %d wheels found by %s' % (a.name, len(masks), how))
    # each wheel: its triangles, its centre (the axle: middle of the lateral extent, at the circle centre) and radius
    wheels = []
    for m in masks:
        p = pos[np.unique(tris[m])]
        zc = (p[:, ax].min() + p[:, ax].max()) / 2; yc = (p[:, 1].min() + p[:, 1].max()) / 2; xc = (p[:, lat].min() + p[:, lat].max()) / 2
        r = max(p[:, ax].max() - p[:, ax].min(), p[:, 1].max() - p[:, 1].min()) / 2
        c = [0, 0, 0]; c[lat] = 0.0 if a.two_wheeler else xc; c[1] = yc; c[ax] = zc
        wheels.append((m, c, r))
    # order: front axle first, then by side (left = +lateral first)
    wheels.sort(key=lambda w: (-sign * w[1][ax], -w[1][lat]))
    wmask = np.zeros(len(tris), bool)
    for m, _, _ in wheels: wmask |= m
    # the index stream: the body triangles first, then each wheel's
    order = [np.where(~wmask)[0]] + [np.where(m)[0] for m, _, _ in wheels]
    index = np.concatenate([tris[o].ravel() for o in order]).astype('<u4')
    parts, at = [], 0
    for k, o in enumerate(order):
        n = len(o) * 3
        parts.append({'name': 'body' if k == 0 else 'wheel%d' % (k - 1), 'indexStart': at, 'indexCount': n,
                      **({} if k == 0 else {'center': [round(float(v), 4) for v in wheels[k - 1][1]], 'radius': round(float(wheels[k - 1][2]), 4)})})
        at += n
    def jpeg(im, size):
        b = io.BytesIO(); im.resize((size, size), Image.LANCZOS).save(b, 'JPEG', quality=84, optimize=True); return b.getvalue()
    base = jpeg(img, a.tex); emis = jpeg(Image.new('RGB', (8, 8), (0, 0, 0)), 8)
    streams, chunks, off = {}, [], 0
    def add(key, arr, typ, per):
        nonlocal off
        data = np.ascontiguousarray(arr, dtype=typ).tobytes()
        streams[key] = {'type': {'<f4': 'float32', '<u4': 'uint32'}[typ], 'per': per, 'count': len(arr.reshape(-1, per)), 'offset': off, 'length': len(data)}
        chunks.append(data); off += len(data)
    add('position', pos, '<f4', 3); add('normal', nor, '<f4', 3); add('uv', uv, '<f4', 2); add('index', index, '<u4', 3)
    textures = {}
    for key, data in (('base', base), ('emissive', emis)):
        textures[key] = {'mime': 'image/jpeg', 'offset': off, 'length': len(data)}; chunks.append(data); off += len(data)
    size = pos.max(0) - pos.min(0)
    header = json.dumps({'format': 'cmf', 'version': 1, 'name': a.name, 'nv': int(len(pos)), 'nt': int(len(tris)), 'headTop': round(float(pos[:, 1].max()), 4),
                         'bones': [], 'parents': {}, 'joints': {}, 'streams': streams, 'textures': textures, 'parts': parts,
                         'vehicle': {'front': a.front, 'length': round(float(size[ax]), 4), 'width': round(float(size[lat]), 4), 'height': round(float(size[1]), 4)}},
                        separators=(',', ':')).encode()
    with open(a.out, 'wb') as f:
        f.write(b'CMF1' + struct.pack('<II', 1, len(header)) + header)
        for c in chunks: f.write(c)
    print('wrote %s: %d vertices, %d triangles (%d in wheels), %d KB' % (a.out, len(pos), len(tris), int(wmask.sum()), len(open(a.out, 'rb').read()) // 1024))
    for w in wheels: print('   wheel centre %s radius %.3f, %d triangles' % ([round(float(v), 3) for v in w[1]], w[2], int(w[0].sum())))


if __name__ == '__main__':
    main()
