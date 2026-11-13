#!/usr/bin/env python3
"""Converts a .glb of a character made of separate parts (a T-pose, one mesh per part, one shared texture, no skeleton) into a
character module for src/models.js, with every part bound rigidly to a single joint.

usage:
  python3 tools/convert_parts.py <parts.glb> <name> [--out data/characters] [--tex 1024] [--height 1.8] [--keep-wires]

The pieces of such a model are joined by thin dark connector rods (the "wires": above each thigh, between thigh and shin, between
shin and boot, inside each forearm). They are removed, and the part they sat in is cut where the rod was. Then every piece is
given to ONE joint of the Nexus rig (src/rig.js) at full weight, so each piece moves on its own and never drags another one:

  head -> head          torso (tunic and belt) -> torso
  per arm:  sleeve and the bare upper arm -> shoulder (shL, shR)   forearm -> elbow (elL, elR)   hand -> wrist (wrL, wrR)
  per leg:  thigh -> hip (hipL, hipR)   shin and its cuff -> knee (kneeL, kneeR)   boot -> ankle (ankL, ankR)

The arms are turned about the shoulders until they hang straight down (the rest pose the clips assume). Conventions as in
convert_glb.py: feet at y = 0, facing +Z, the body centred on x = z = 0, Left = +x, UVs as in the file.
The pieces are found by where they are (not by their names), so another parts model laid out the same way converts the same way.
"""
import sys, os, io, json, base64, struct, argparse
import numpy as np
from PIL import Image

BONES = ['hips', 'torso', 'head', 'hipL', 'kneeL', 'ankL', 'hipR', 'kneeR', 'ankR', 'shL', 'elL', 'wrL', 'shR', 'elR', 'wrR']
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NN = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def read_parts(path):
    """The parts of the .glb: [{name, pos (world), nor, uv, idx}], and the texture as a PIL image."""
    d = open(path, 'rb').read()
    if d[:4] != b'glTF': sys.exit(f'{path} is not a binary .glb file')
    cl = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + cl]); off = 20 + cl
    blob = d[off + 8:off + 8 + struct.unpack('<I', d[off:off + 4])[0]]

    def acc(i):
        a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; n = NN[a['type']]; dt = np.dtype(CT[a['componentType']])
        return np.frombuffer(blob, dt, a['count'] * n, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)

    im = j['images'][0]; bv = j['bufferViews'][im['bufferView']]
    tex = Image.open(io.BytesIO(blob[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])).convert('RGB')
    parts = []
    for n in j['nodes']:
        if 'mesh' not in n: continue
        pr = j['meshes'][n['mesh']]['primitives'][0]; a = pr['attributes']
        t = np.array(n.get('translation', [0, 0, 0]), float)
        parts.append(dict(name=n.get('name', f"part{n['mesh']}"), pos=acc(a['POSITION']).astype(float) + t,
                          nor=acc(a['NORMAL']).astype(float), uv=acc(a['TEXCOORD_0']).astype(float), idx=acc(pr['indices']).ravel().astype(int)))
    if not parts: sys.exit('no meshes in the file')
    return parts, tex


def components(idx, nv):
    """Groups of triangle ids that share vertices (a part is made of loose faces, so these are mostly single faces)."""
    par = list(range(nv))
    def f(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    for t in idx.reshape(-1, 3):
        a, b, c = map(f, t); par[b] = a; par[f(c)] = f(a)
    roots = {}
    for k, t in enumerate(idx.reshape(-1, 3)): roots.setdefault(f(t[0]), []).append(k)
    return list(roots.values())


def plates(p, min2=0.035, min3=0.045):
    """The big flat plates that make up a part's main body: their triangle groups and the box they fill (lo, hi).
    Sizes are for a model about 0.9 tall, so they are scaled to the model's size first."""
    I = p['idx'].reshape(-1, 3); P = p['pos']; s = p['scale']; keep = []; lo = np.full(3, 1e9); hi = np.full(3, -1e9)
    for c in components(p['idx'], len(P)):
        Q = P[np.unique(I[c].ravel())]; e = np.sort(np.ptp(Q, axis=0))
        if e[1] >= min2 * s and e[2] >= min3 * s: keep.append(c); lo = np.minimum(lo, Q.min(0)); hi = np.maximum(hi, Q.max(0))
    return keep, lo, hi


def luma(T, uv):
    h, w = T.shape[:2]
    return float(T[min(h - 1, int(uv[1] * h)), min(w - 1, int(uv[0] * w))].astype(float).mean())


def wire_triangles(p, T, axis, seed_dark=30.0, dark=140.0, seed_radius=0.03, radius=0.014):
    """The connector wires of a limb part: a thin rod on the limb's centre line, sticking out of the part's ends or sitting in a gap
    inside it. Only triangles that reach into a gap between the plates, or past either end of them, are candidates (so the plates of
    the blocks, and the cuffs and bands beside them, are never touched), found in two passes:
      1. the darkest candidates near the middle of the part give the rod's own centre line (the part's box centre is not it: a boot
         reaches forward, the rod stays on the leg);
      2. every candidate within `radius` of that line that is not bright is part of the rod (its shaded sides and end caps are
         lighter than its darkest faces)."""
    I = p['idx'].reshape(-1, 3); P = p['pos']; s = p['scale']
    pl, lo, hi = plates(p)
    spans = []                                   # the stretches along the limb covered by plates, overlapping ones joined
    for a, b in sorted((P[np.unique(I[c].ravel())][:, axis].min(), P[np.unique(I[c].ravel())][:, axis].max()) for c in pl):
        if spans and a <= spans[-1][1] + 0.0015 * s: spans[-1][1] = max(spans[-1][1], b)
        else: spans.append([a, b])
    free = [(-1e9, spans[0][0])] + [(spans[i][1], spans[i + 1][0]) for i in range(len(spans) - 1)] + [(spans[-1][1], 1e9)]   # the gaps and the two ends
    other = [a for a in range(3) if a != axis]; box_centre = (lo + hi) / 2
    eps = 0.0015 * s
    outside = []                                 # triangles that reach into a gap or past an end (a rod triangle can start in a gap and
    for k in range(len(I)):                      # run into the block, so its middle may be inside the span: use its whole extent)
        a, b = P[I[k]][:, axis].min(), P[I[k]][:, axis].max()
        if any(b > g0 + eps and a < g1 - eps for g0, g1 in free): outside.append(k)
    lum = {k: luma(T, p['uv'][I[k]].mean(0)) for k in outside}
    dev = lambda k, ctr: max(abs(P[I[k]][:, other[0]] - ctr[0]).max(), abs(P[I[k]][:, other[1]] - ctr[1]).max())
    seeds = [k for k in outside if lum[k] <= seed_dark and dev(k, (box_centre[other[0]], box_centre[other[1]])) <= seed_radius * s]
    if not seeds: return []
    ctr = (float(np.median([P[I[k]].mean(0)[other[0]] for k in seeds])), float(np.median([P[I[k]].mean(0)[other[1]] for k in seeds])))
    return [k for k in outside if lum[k] <= dark and dev(k, ctr) <= radius * s]


def rot_about(p, origin, a):
    """Turns point p about origin, z axis, by angle a (xy plane)."""
    c, s = np.cos(a), np.sin(a); d = np.asarray(p) - origin
    return origin + np.array([c * d[0] - s * d[1], s * d[0] + c * d[1], d[2]])


def jpeg(im, size, q=86):
    buf = io.BytesIO(); im.resize((size, size), Image.LANCZOS).save(buf, 'JPEG', quality=q, optimize=True)
    return buf.getvalue()


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('glb'); ap.add_argument('name')
    ap.add_argument('--out', default='data/characters'); ap.add_argument('--tex', type=int, default=1024)
    ap.add_argument('--height', type=float, default=1.8, help='metres, feet to the top of the head')
    ap.add_argument('--keep-wires', action='store_true', help='keep the connector rods (for comparison)')
    ap.add_argument('--keep-gaps', action='store_true', help='leave the pieces where the file has them, with the gaps the connector rods filled (by default the pieces are slid together until they touch)')
    ap.add_argument('--overlap', type=float, default=0.002, help='how far neighbouring pieces overlap when they are slid together, in the file\'s units for a model 0.88 tall (a hairline crack would show with none)')
    args = ap.parse_args()

    parts, tex = read_parts(args.glb)
    T = np.asarray(tex)
    allp = np.concatenate([p['pos'] for p in parts]); size = float(np.ptp(allp[:, 1]))
    for p in parts: p['scale'] = size / 0.88      # the sizes in plates() and wire_triangles() are for a model 0.88 tall
    for p in parts:
        P = p['pos']; p['centre'] = (P.min(0) + P.max(0)) / 2; p['ext'] = np.ptp(P, axis=0)

    # --- which part is which, by where it is: the head is the highest, the torso the biggest near the middle, the arms are out to the
    # sides (nearest the body first), the legs are below the torso (highest first)
    body = np.mean([p['centre'][0] for p in parts])
    head = max(parts, key=lambda p: p['centre'][1])
    rest = [p for p in parts if p is not head]
    torso = max(rest, key=lambda p: (len(p['pos']) if abs(p['centre'][0] - body) < 0.1 * size else 0))
    rest = [p for p in rest if p is not torso]
    ylow = torso['pos'][:, 1].min() + 0.02 * size
    arms = {s: sorted([p for p in rest if p['centre'][1] >= ylow and np.sign(p['centre'][0] - body) == s], key=lambda p: abs(p['centre'][0] - body)) for s in (1, -1)}
    legs = {s: sorted([p for p in rest if p['centre'][1] < ylow and np.sign(p['centre'][0] - body) == s], key=lambda p: -p['centre'][1]) for s in (1, -1)}
    for s in (1, -1):
        if len(arms[s]) != 3: sys.exit(f'expected 3 arm parts (sleeve, forearm, hand) on the {"+x" if s > 0 else "-x"} side, found {len(arms[s])}')
        if len(legs[s]) not in (2, 3): sys.exit(f'expected 2 or 3 leg parts on the {"+x" if s > 0 else "-x"} side, found {len(legs[s])}')
    print('head:', head['name'], '| torso:', torso['name'])
    for s in (1, -1):
        print('%s side  arm: %s  leg: %s' % ('+x (L)' if s > 0 else '-x (R)', ', '.join(p['name'] for p in arms[s]), ', '.join(p['name'] for p in legs[s])))

    # --- the connector wires: removed from the limb parts (a limb part's axis: x for arms, y for legs)
    removed = {}
    limb_axis = {}
    for s in (1, -1):
        for p in arms[s]: limb_axis[p['name']] = 0
        for p in legs[s]: limb_axis[p['name']] = 1
    for p in parts:
        removed[p['name']] = [] if args.keep_wires or p['name'] not in limb_axis else wire_triangles(p, T, limb_axis[p['name']])
    print('wire triangles removed:', {p['name']: len(removed[p['name']]) for p in parts if removed[p['name']]})

    # --- the pieces: each is (part, triangle ids, bone). A part with a wire in the middle is cut where the wire was.
    pieces = []          # (part, set of triangle ids, bone, tag)
    def tris_of(p):
        return set(range(len(p['idx']) // 3)) - set(removed[p['name']])
    def split(p, axis, at, tris):
        C = p['pos'][p['idx'].reshape(-1, 3)].mean(1)[:, axis]
        return {k for k in tris if C[k] < at}, {k for k in tris if C[k] >= at}
    def wire_centre(p, axis):
        w = removed[p['name']]
        if not w: return None
        V = p['pos'][p['idx'].reshape(-1, 3)[w]]
        return float((V[:, :, axis].min() + V[:, :, axis].max()) / 2)
    pieces.append((head, tris_of(head), 'head', 'head'))
    pieces.append((torso, tris_of(torso), 'torso', 'torso'))
    joint = {}
    for s, L in ((1, 'L'), (-1, 'R')):
        sleeve, fore, hand = arms[s]
        pieces.append((sleeve, tris_of(sleeve), 'sh' + L, 'sleeve'))
        pieces.append((hand, tris_of(hand), 'wr' + L, 'hand'))
        w = wire_centre(fore, 0)
        if w is None:
            pieces.append((fore, tris_of(fore), 'el' + L, 'forearm'))
            elbow_x = float(fore['pos'][:, 0].min() if s > 0 else fore['pos'][:, 0].max())
        else:
            lowx, highx = split(fore, 0, w, tris_of(fore))
            inner, outer = (lowx, highx) if s > 0 else (highx, lowx)   # the inner part is the one nearer the body
            pieces.append((fore, inner, 'sh' + L, 'upper arm (bare)'))     # between the sleeve and the wire: the lower upper arm
            pieces.append((fore, outer, 'el' + L, 'forearm'))
            elbow_x = w
        joint['el' + L + '_x'] = elbow_x
        # the wrist is halfway across the gap between the forearm and the hand
        fx = fore['pos'][:, 0]; hx = hand['pos'][:, 0]
        joint['wr' + L + '_x'] = float((fx.max() + hx.min()) / 2) if s > 0 else float((fx.min() + hx.max()) / 2)
        # the shoulder is a little way out from the inner end of the sleeve, so the arm clears the body when it hangs
        sx = sleeve['pos'][:, 0]
        inner_end = float(sx.min() if s > 0 else sx.max())
        joint['sh' + L + '_x'] = inner_end + s * 0.15 * abs(sleeve['pos'][:, 0].max() - sleeve['pos'][:, 0].min())
    for s, L in ((1, 'L'), (-1, 'R')):
        ls = legs[s]
        thigh = ls[0]
        pieces.append((thigh, tris_of(thigh), 'hip' + L, 'thigh'))
        if len(ls) == 3:
            shin, boot = ls[1], ls[2]
            pieces.append((shin, tris_of(shin), 'knee' + L, 'shin')); pieces.append((boot, tris_of(boot), 'ank' + L, 'boot'))
            shin_top = float(plates(shin)[2][1]); shin_bottom = float(plates(shin)[1][1]); boot_top = float(plates(boot)[2][1])
        else:
            both = ls[1]; pl, lo, hi = plates(both)
            # the part holds the shin above and the boot below: cut it halfway across the gap between their plates
            ys = sorted((both['pos'][np.unique(both['idx'].reshape(-1, 3)[c].ravel())][:, 1].min(), both['pos'][np.unique(both['idx'].reshape(-1, 3)[c].ravel())][:, 1].max()) for c in pl)
            merged = []                                   # overlapping spans joined, so only real gaps are left
            for a, b in ys:
                if merged and a <= merged[-1][1]: merged[-1][1] = max(merged[-1][1], b)
                else: merged.append([a, b])
            gaps = [(merged[i][1], merged[i + 1][0]) for i in range(len(merged) - 1) if merged[i + 1][0] - merged[i][1] > 0.012 * both['scale']]
            if not gaps: sys.exit('could not find the gap between the shin and the boot')
            g = max(gaps, key=lambda e: e[1] - e[0]); cut = (g[0] + g[1]) / 2
            low, high = split(both, 1, cut, tris_of(both))
            pieces.append((both, high, 'knee' + L, 'shin')); pieces.append((both, low, 'ank' + L, 'boot'))
            shin_top, shin_bottom, boot_top = float(hi[1]), g[1], g[0]
        tlo, thi = plates(thigh)[1], plates(thigh)[2]
        joint['hip' + L + '_y'] = float(thi[1])                              # the top of the thigh block
        joint['knee' + L + '_y'] = float((tlo[1] + shin_top) / 2)            # between the bottom of the thigh and the top of the shin
        joint['ank' + L + '_y'] = float((shin_bottom + boot_top) / 2)        # between the shin's cuff and the boot
        c = (tlo + thi) / 2
        joint['leg' + L + '_x'] = float(c[0]); joint['leg' + L + '_z'] = float(c[2])

    # --- touching: the pieces are slid together along their limbs until neighbours meet (the boots stay where they are; each piece
    # above is slid down to the one below it, so the figure gets shorter by the size of the gaps; the arms go down with the torso, and the
    # forearm and the hand slide in along the arm). Neighbours overlap a little, so no crack shows.
    shift = [np.zeros(3) for _ in pieces]
    def find(bone, tag):
        for i, (pp, tr, b, t) in enumerate(pieces):
            if b == bone and t == tag and tr: return i
        return None
    def ext(i, axis):
        """The stretch of a piece along an axis, from its big plates (the cuff and the block of a shin count; a stray sliver does not)."""
        pp, tr = pieces[i][0], pieces[i][1]; I = pp['idx'].reshape(-1, 3); lo_, hi_ = 1e9, -1e9
        for c in plates(pp)[0]:
            if set(c) <= tr:
                v = pp['pos'][np.unique(I[c].ravel())][:, axis]; lo_ = min(lo_, v.min()); hi_ = max(hi_, v.max())
        if lo_ > hi_:
            v = pp['pos'][np.unique(I[sorted(tr)].ravel())][:, axis]; lo_, hi_ = v.min(), v.max()
        return float(lo_), float(hi_)
    ov = 0.0 if args.keep_gaps else args.overlap * size / 0.88
    if not args.keep_gaps:
        for s_, L in ((1, 'L'), (-1, 'R')):
            boot, shin, thigh = find('ank' + L, 'boot'), find('knee' + L, 'shin'), find('hip' + L, 'thigh')
            shift[shin][1] = (ext(boot, 1)[1] - ov) - ext(shin, 1)[0]
            shift[thigh][1] = (ext(shin, 1)[1] + shift[shin][1] - ov) - ext(thigh, 1)[0]
        ti, hi_i = find('torso', 'torso'), find('head', 'head')
        shift[ti][1] = min(ext(find('hip' + L, 'thigh'), 1)[1] + shift[find('hip' + L, 'thigh')][1] for L in 'LR') - ov - ext(ti, 1)[0]
        shift[hi_i][1] = (ext(ti, 1)[1] + shift[ti][1] - ov) - ext(hi_i, 1)[0]
        for s_, L in ((1, 'L'), (-1, 'R')):
            names = [('sh' + L, 'sleeve'), ('sh' + L, 'upper arm (bare)'), ('el' + L, 'forearm'), ('wr' + L, 'hand')]
            ids = [find(b, t) for b, t in names]
            for i in ids:
                if i is not None: shift[i][1] = shift[ti][1]                       # the whole arm goes down with the torso
            inner = lambda i: ext(i, 0)[0] if s_ > 0 else ext(i, 0)[1]             # the edge of a piece nearer the body
            outer = lambda i: ext(i, 0)[1] if s_ > 0 else ext(i, 0)[0]             # and the edge farther from it
            prev = ids[1] if ids[1] is not None else ids[0]                        # the last piece before the forearm
            prev_outer = outer(prev) + shift[prev][0]
            for i in ids[2:]:
                if i is None: continue
                shift[i][0] = (prev_outer - s_ * ov) - inner(i)
                prev_outer = outer(i) + shift[i][0]
    sy = lambda i: shift[i][1]

    # --- joints in the file's own space (the T-pose), worked out from where the pieces now are
    cz = lambda p: float((plates(p)[1][2] + plates(p)[2][2]) / 2)
    J = {}
    ti, hi_i = find('torso', 'torso'), find('head', 'head')
    for s_, L in ((1, 'L'), (-1, 'R')):
        sleeve, fore, hand = arms[s_]
        arm_y = float((plates(sleeve)[1][1] + plates(sleeve)[2][1]) / 2) + sy(ti); arm_z = cz(sleeve)
        thigh, shin, boot = find('hip' + L, 'thigh'), find('knee' + L, 'shin'), find('ank' + L, 'boot')
        upper, fa, hd = find('sh' + L, 'upper arm (bare)'), find('el' + L, 'forearm'), find('wr' + L, 'hand')
        # the elbow is where the upper arm ends and the forearm begins; the wrist, where the forearm ends and the hand begins
        if upper is not None:
            elbow_x = (ext(upper, 0)[1] if s_ > 0 else ext(upper, 0)[0]) - s_ * ov / 2
        else:
            elbow_x = joint['el' + L + '_x']
        wrist_x = ((ext(fa, 0)[1] if s_ > 0 else ext(fa, 0)[0]) + shift[fa][0] - s_ * ov / 2) if not args.keep_gaps else joint['wr' + L + '_x']
        J['sh' + L] = np.array([joint['sh' + L + '_x'], arm_y, arm_z])
        J['el' + L] = np.array([elbow_x, arm_y, arm_z])
        J['wr' + L] = np.array([wrist_x, arm_y, arm_z])
        hip_y = ext(thigh, 1)[1] + sy(thigh)                                           # the top of the thigh block
        knee_y = ((ext(thigh, 1)[0] + sy(thigh)) + (ext(shin, 1)[1] + sy(shin))) / 2   # where the thigh and the shin meet
        ank_y = ((ext(shin, 1)[0] + sy(shin)) + (ext(boot, 1)[1] + sy(boot))) / 2      # where the shin's cuff and the boot meet
        J['hip' + L] = np.array([joint['leg' + L + '_x'], hip_y, joint['leg' + L + '_z']])
        J['knee' + L] = np.array([joint['leg' + L + '_x'], knee_y, joint['leg' + L + '_z']])
        J['ank' + L] = np.array([joint['leg' + L + '_x'], ank_y, joint['leg' + L + '_z']])
    tl, th = plates(torso)[1], plates(torso)[2]
    hl, hh = plates(head)[1], plates(head)[2]
    t_lo, t_hi = tl[1] + sy(ti), th[1] + sy(ti)
    J['hips'] = np.array([(J['hipL'][0] + J['hipR'][0]) / 2, (J['hipL'][1] + J['hipR'][1]) / 2 + 0.01 * size, (J['hipL'][2] + J['hipR'][2]) / 2])
    J['torso'] = np.array([(tl[0] + th[0]) / 2, t_lo + 0.30 * (t_hi - t_lo), (tl[2] + th[2]) / 2])    # at the belt
    J['head'] = np.array([(hl[0] + hh[0]) / 2, (t_hi + hl[1] + sy(hi_i)) / 2, (hl[2] + hh[2]) / 2])    # at the neck, where torso and head meet

    # --- one vertex array from the pieces (only the vertices the kept triangles use), one bone per vertex
    pos, nor, uv, idx, bone, base = [], [], [], [], [], 0
    for pi, (p, tris, b, tag) in enumerate(pieces):
        tris = sorted(tris)
        if not tris: continue
        I = p['idx'].reshape(-1, 3)[tris]
        used = np.unique(I.ravel()); remap = {int(v): i for i, v in enumerate(used)}
        pos.append(p['pos'][used] + shift[pi]); nor.append(p['nor'][used]); uv.append(p['uv'][used])
        idx.append(np.vectorize(remap.get)(I).ravel() + base); bone += [BONES.index(b)] * len(used); base += len(used)
        print('  %-14s %-18s -> %-6s %5d triangles' % (p['name'], tag, b, len(tris)))
    pos = np.concatenate(pos); nor = np.concatenate(nor); uv = np.concatenate(uv); idx = np.concatenate(idx); bone = np.array(bone)
    if len(pos) > 65535: sys.exit(f'{len(pos)} vertices: over the 65535 the 16-bit index can hold')

    # --- the arms hang straight down: each arm (all the pieces on the shoulder, elbow and wrist) is turned whole about its shoulder
    for s, L in ((1, 'L'), (-1, 'R')):
        S = J['sh' + L]; a = -np.pi / 2 * s
        arm_bones = [BONES.index(x + L) for x in ('sh', 'el', 'wr')]
        sel = np.isin(bone, arm_bones)
        c, sn = np.cos(a), np.sin(a)
        d = pos[sel] - S
        pos[sel] = S + np.stack([c * d[:, 0] - sn * d[:, 1], sn * d[:, 0] + c * d[:, 1], d[:, 2]], 1)
        n = nor[sel]
        nor[sel] = np.stack([c * n[:, 0] - sn * n[:, 1], sn * n[:, 0] + c * n[:, 1], n[:, 2]], 1)
        for x in ('el', 'wr'): J[x + L] = rot_about(J[x + L], S, a)
        # slide the hanging arm sideways until it rests against the torso's side (measured at the arm's own height)
        tor = bone == BONES.index('torso')
        upper = bone == BONES.index('sh' + L)            # the sleeve and upper arm: the part beside the chest
        ylo, yhi = pos[upper][:, 1].min(), pos[upper][:, 1].max()
        near = tor & (pos[:, 1] > ylo) & (pos[:, 1] < yhi)
        if near.any() and sel.any():
            side = np.percentile(s * pos[near][:, 0], 98)   # torso's outer face at that height
            inner = np.percentile(s * pos[upper][:, 0], 2)   # arm's inner face (a few stray corner vertices ignored)
            dx = s * (side - inner - ov)
            pos[sel, 0] += dx
            for x in ('sh', 'el', 'wr'): J[x + L] = J[x + L] + np.array([dx, 0, 0])
            print('  %s arm slid %.4f sideways against the torso' % (L, dx))

    # --- centre on the hips, feet at y = 0, scale to the height
    ymin = pos[:, 1].min(); sc = args.height / (pos[:, 1].max() - ymin)
    centre = np.array([J['hips'][0], 0, J['hips'][2]])
    X = lambda q: (np.asarray(q) - np.array([centre[0], ymin, centre[2]])) * sc
    pos = X(pos); J = {b: X(q) for b, q in J.items()}
    nor = nor / np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9)
    headtop = float(pos[:, 1].max())
    if not (J['shL'][0] > 0 > J['shR'][0]): print('warning: Left is not at +x here (shL x = %.3f); check the model faces +Z' % J['shL'][0])

    # --- every vertex follows one bone at full weight
    si = np.zeros((len(pos), 4), np.int64); sw = np.zeros((len(pos), 4)); si[:, 0] = bone; sw[:, 0] = 1.0

    # --- quantise (the decoder in src/models.js reverses each step)
    pmin = pos.min(0); prange = np.maximum(pos.max(0) - pmin, 1e-6)
    pq = np.round((pos - pmin) / prange * 65535).astype('<u2')
    uq = np.round(np.clip(uv, 0, 1) * 65535).astype('<u2')
    nq = np.round(nor * 127).astype('i1')
    wq = np.round(sw * 255).astype(np.int32); wq[:, 0] += 255 - wq.sum(1)
    iq = si.astype(np.uint8); wq = wq.astype(np.uint8)
    tq = idx.astype('<u2').reshape(-1, 3)
    lens = [pq.nbytes, uq.nbytes, nq.nbytes, iq.nbytes, wq.nbytes, tq.nbytes]
    raw = b''.join(a.tobytes() for a in (pq, uq, nq, iq, wq, tq))
    base_b, emis_b = jpeg(tex, args.tex), jpeg(Image.new('RGB', (8, 8), (0, 0, 0)), 8)
    meta = {'headTop': round(headtop, 4), 'nv': len(pos), 'nt': len(tq), 'pmin': [round(float(v), 6) for v in pmin],
            'prange': [round(float(v), 6) for v in prange], 'joints': {b: [round(float(v), 4) for v in J[b]] for b in BONES},
            'tilt': {'L': [0, 0, 0], 'R': [0, 0, 0]}, 'offset': 0, 'lens': lens,
            'base': 'data:image/jpeg;base64,' + base64.b64encode(base_b).decode(),
            'emissive': 'data:image/jpeg;base64,' + base64.b64encode(emis_b).decode()}
    out = {'meta': {args.name: meta}, 'bones': BONES, 'bin': base64.b64encode(raw).decode()}
    os.makedirs(args.out, exist_ok=True)
    path = os.path.join(args.out, args.name + '.js')
    with open(path, 'w') as f:
        f.write('// Generated by tools/convert_parts.py from %s. Do not edit by hand.\nexport default ' % os.path.basename(args.glb))
        f.write(json.dumps(out, separators=(',', ':')) + ';\n')
    print('wrote %s: %d vertices, %d triangles, %d KB' % (path, len(pos), len(tq), os.path.getsize(path) // 1024))
    print('joints:', {b: [round(float(v), 3) for v in J[b]] for b in BONES})


if __name__ == '__main__':
    main()
