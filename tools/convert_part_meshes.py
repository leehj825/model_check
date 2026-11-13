#!/usr/bin/env python3
"""Converts a .glb of a character made of separate part meshes (a T-pose, one mesh per part, each part with its OWN texture, no
skeleton) into a character module for src/models.js, every part bound rigidly to one joint of the Nexus rig.

usage:
  python3 tools/convert_part_meshes.py <parts.glb> <name> [--out data/characters] [--tex 2048] [--height 1.8] [--keep-wires]

These models (the Claymation game's villagers, guard and knight) have the same layout as the one convert_parts.py reads, but every
mesh is one welded piece with its own picture, and the thin connector rods between the parts are separate meshes or sticks welded
to a part. The converter
  1. removes the rods: at each plane across an axis, if the triangles crossing it are only a rod wide, they are a rod;
  2. finds the parts by where they are (head on top, trunk in the middle, arms out to the sides, legs below) and gives each to one
     joint at full weight:  head -> head, trunk (tunic, belt, skirt) -> torso, sleeve and upper arm -> shL/shR, forearm -> elL/elR,
     hand -> wrL/wrR, thigh -> hipL/hipR, shin -> kneeL/kneeR, boot -> ankL/ankR. A leg that is one mesh is cut where the other leg is;
  3. slides the parts together along the limbs (boots stay, everything above comes down; arms go in to the torso) so they touch;
  4. hangs the arms down (the rest pose the clips assume) and slides each against the torso's side;
  5. packs the textures of all parts into one atlas and moves each part's UVs into its tile.
Conventions as in convert_parts.py: feet at y = 0, facing +Z, Left = +x.
"""
import sys, os, io, json, base64, struct, argparse
import numpy as np
from PIL import Image

BONES = ['hips', 'torso', 'head', 'hipL', 'kneeL', 'ankL', 'hipR', 'kneeR', 'ankR', 'shL', 'elL', 'wrL', 'shR', 'elR', 'wrR']
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NN = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def read_parts(path):
    """[{name, pos, nor, uv, idx, img}] for every mesh node, each with its own base colour image."""
    d = open(path, 'rb').read()
    if d[:4] != b'glTF': sys.exit(f'{path} is not a binary .glb file')
    cl = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + cl]); off = 20 + cl
    blob = d[off + 8:off + 8 + struct.unpack('<I', d[off:off + 4])[0]]

    def acc(i):
        a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; n = NN[a['type']]; dt = np.dtype(CT[a['componentType']])
        return np.frombuffer(blob, dt, a['count'] * n, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)

    parts = []
    for n in j['nodes']:
        if 'mesh' not in n: continue
        pr = j['meshes'][n['mesh']]['primitives'][0]; a = pr['attributes']
        tx = j['materials'][pr['material']]['pbrMetallicRoughness']['baseColorTexture']['index']
        im = j['images'][j['textures'][tx]['source']]; bv = j['bufferViews'][im['bufferView']]
        img = Image.open(io.BytesIO(blob[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])).convert('RGB')
        t = np.array(n.get('translation', [0, 0, 0]), float)
        parts.append(dict(name=n.get('name', f"part{n['mesh']}"), pos=acc(a['POSITION']).astype(float) + t,
                          nor=acc(a['NORMAL']).astype(float), uv=acc(a['TEXCOORD_0']).astype(float),
                          idx=acc(pr['indices']).ravel().astype(int), img=img))
    if not parts: sys.exit('no meshes in the file')
    return parts


# ---------------------------------------------------------------------------------------------------------- the connector rods
def _welded(P):
    key = {}
    return np.array([key.setdefault(tuple(np.round(q, 4)), len(key)) for q in P]), len(key)


def _clusters(W, nw, mask):
    par = list(range(nw))
    def f(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    for k in np.nonzero(mask)[0]:
        a, b, c = W[k]; par[f(b)] = f(a); par[f(c)] = f(a)
    g = {}
    for k in np.nonzero(mask)[0]: g.setdefault(f(W[k][0]), []).append(k)
    return list(g.values())


def rod_triangles(P, I, s, thin=0.024, step=0.002, minlen=0.012):
    """A boolean mask of the triangles of connector rods. `s` is the model's size relative to 0.9 (the sizes are for 0.9 tall).
    Across each axis, at every plane `step` apart, the triangles that cross the plane are looked at: if together they are no wider
    than a rod (`thin`), and each is thin itself, they are rod. Short or tiny groups (a bevel grazing a plane) are dropped, and the
    thin triangles that touch a rod are added (its ends, where it enters a block)."""
    I = I.reshape(-1, 3); V = P[I]; lo = V.min(1); hi = V.max(1)
    thin *= s; step *= s; minlen *= s
    wire = np.zeros(len(I), bool)
    for ax in range(3):
        o = [a for a in range(3) if a != ax]
        own = np.ptp(V[:, :, o], axis=1).max(1)
        for c in np.arange(lo[:, ax].min(), hi[:, ax].max() + step, step):
            m = (lo[:, ax] <= c) & (hi[:, ax] >= c)
            if m.any() and np.ptp(V[m][:, :, o].reshape(-1, 2), axis=0).max() <= thin: wire |= m & (own <= thin)
    W, nw = _welded(P); W = W[I]; out = np.zeros(len(I), bool)
    for c in _clusters(W, nw, wire):
        e = np.sort(np.ptp(P[I[c]].reshape(-1, 3), axis=0))
        if e[2] >= minlen and e[1] <= thin * 1.5: out[c] = True
    own = np.ptp(V, axis=1).max(1)
    for _ in range(2):                                    # thin triangles that share a corner with a rod
        vs = np.zeros(nw, bool); vs[W[out].ravel()] = True
        out |= vs[W].any(1) & (own <= thin * 0.6) & ~out
    return out


def cap_holes(p):
    """Closes the holes the rods leave. A rod entered its part through a hole in a face; once the rod is gone the hole shows the inside
    of the part. Every new open loop (an edge used by one kept triangle that was not open before) is closed with a fan of triangles whose
    colour is taken from the lightest neighbouring triangle corner (the rod is black, the part is not)."""
    I = p['idx'].reshape(-1, 3); W, nw = _welded(p['pos']); WI = W[I]
    def boundary(tris):
        cnt = {}
        for t in tris:
            for k in range(3):
                a, b = WI[t][k], WI[t][(k + 1) % 3]
                cnt.setdefault((min(a, b), max(a, b)), []).append((int(a), int(b), int(t), k))
        return {e: v[0] for e, v in cnt.items() if len(v) == 1}
    before = boundary(range(len(I))); after = boundary(p['tri'])
    new = {e: v for e, v in after.items() if e not in before}
    if not new: return 0
    nxt = {}                                                    # directed boundary edges a -> b of the kept triangles
    for (a, b, t, k) in new.values(): nxt.setdefault(a, []).append((b, t, k))
    img = np.asarray(p['img'].resize((256, 256)).convert('L'), float)
    luma = lambda uv: img[min(255, int(np.clip(uv[1], 0, 1) * 255)), min(255, int(np.clip(uv[0], 0, 1) * 255))]
    corners = {}                                                # welded id -> the corners (vertex index) of kept triangles
    for t in p['tri']:
        for k in range(3): corners.setdefault(int(WI[t][k]), []).append(int(I[t][k]))
    pos, nor, uv, idx = [p['pos']], [p['nor']], [p['uv']], []
    base = len(p['pos']); made = 0; seen = set()
    for a0 in list(nxt):
        for (b0, t0, k0) in nxt[a0]:
            if (a0, b0) in seen: continue
            loop = [a0]; cur = b0; seen.add((a0, b0)); ok = True
            while cur != a0 and len(loop) < 5000:
                loop.append(cur)
                step = [e for e in nxt.get(cur, []) if (cur, e[0]) not in seen]
                if not step: ok = False; break
                seen.add((cur, step[0][0])); cur = step[0][0]
            if not ok or len(loop) < 3: continue
            vs = []
            for w in loop:
                cs = sorted(corners[w], key=lambda i: luma(p['uv'][i])); top = cs[len(cs) // 2:]      # the lighter half (the rod is black)
                vs.append(top[len(top) // 2])
            c_pos = p['pos'][vs].mean(0); c_nor = p['nor'][vs].mean(0); c_nor /= max(np.linalg.norm(c_nor), 1e-9)
            c_uv = p['uv'][vs].mean(0)
            n0 = base; pos.append(c_pos[None]); nor.append(c_nor[None]); uv.append(c_uv[None]); base += 1
            ring = list(range(base, base + len(vs)))
            pos.append(p['pos'][vs]); nor.append(p['nor'][vs]); uv.append(p['uv'][vs]); base += len(vs)
            for i in range(len(vs)):                           # a loop follows the kept triangles' direction a -> b, the cap runs b -> a
                idx += [ring[(i + 1) % len(vs)], ring[i], n0]
            made += len(vs)
    if not made: return 0
    n_old = len(I)
    p['pos'] = np.concatenate(pos); p['nor'] = np.concatenate(nor); p['uv'] = np.concatenate(uv)
    p['idx'] = np.concatenate([p['idx'], np.array(idx, int)]); p['rod'] = np.concatenate([p['rod'], np.zeros(made, bool)])
    p['tri'] = np.concatenate([p['tri'], np.arange(n_old, n_old + made)])
    return made


# ------------------------------------------------------------------------------------------------------------------- helpers
# Claymation (parts), as a share of its height 1.76: legs (floor to the tops of the thighs), trunk, head, arm (shoulder to the hand's end,
# hanging), and how far the arm's top is below the trunk's top
REF = {'leg': 0.403, 'torso': 0.358, 'head': 0.227, 'arm': 0.403, 'arm_drop': 0.017}


def neck_of(piece, sg, s9):
    """Where a forearm-and-hand mesh narrows or widens into the hand: the x of the biggest jump in the cross-section between bins 1 cm
    wide (None when there is no clear one). `sg` is the side (+1 or -1): x grows away from the body on +1."""
    P = piece.pts(); x = P[:, 0] * sg; step = 0.01 * s9; lo = x.min()
    prof = []
    for a in np.arange(lo, x.max(), step):
        m = (x >= a) & (x < a + step)
        prof.append(np.ptp(P[m][:, 1]) + np.ptp(P[m][:, 2]) if m.sum() >= 3 else None)
    best, at, last = 0.0, None, None
    for i in range(1, len(prof) - 1):
        if prof[i] is None: continue
        if last is not None and 2 <= last[0] and i < len(prof) - 2:
            j = abs(prof[i] - last[1])
            if j > best: best, at = j, lo + i * step
        last = (i, prof[i])
    ref = np.median([v for v in prof if v is not None])
    return None if at is None or best < 0.3 * ref else at * sg


def rot_z(p, origin, a):
    c, sn = np.cos(a), np.sin(a); d = p - origin
    return origin + np.stack([c * d[..., 0] - sn * d[..., 1], sn * d[..., 0] + c * d[..., 1], d[..., 2]], -1)


class Piece:
    """Some triangles of a part, bound to one bone. `shift` moves it (to touch its neighbours)."""
    def __init__(self, part, tris, bone, tag):
        self.part, self.tris, self.bone, self.tag = part, np.array(sorted(tris), int), bone, tag
        self.shift = np.zeros(3); self.clean = None
        I = part['idx'].reshape(-1, 3)[self.tris]; self.verts = np.unique(I.ravel())
    def pts(self):
        return self.part['pos'][self.verts] + self.shift
    def core(self):
        """The vertices of the triangles that lie wholly on this piece's side of a cut (the triangles a cut splits leave ragged tips)."""
        if self.clean is None or not self.clean.any(): return self.pts()
        I = self.part['idx'].reshape(-1, 3)[self.tris[self.clean]]
        return self.part['pos'][np.unique(I.ravel())] + self.shift
    def lo(self): return self.core().min(0)
    def hi(self): return self.core().max(0)
    def edge_lo(self, ax): return float(self.core()[:, ax].min())
    def edge_hi(self, ax): return float(self.core()[:, ax].max())
    def ctr(self): return (self.lo() + self.hi()) / 2


def split_piece(pc, axis, at, bones):
    """Cuts a piece at coordinate `at` along `axis`: [(piece below, bone), (piece above, bone)] by triangle centre."""
    I = pc.part['idx'].reshape(-1, 3)[pc.tris]; V = pc.part['pos'][I][:, :, axis]; cen = V.mean(1)
    lo = Piece(pc.part, pc.tris[cen < at], bones[0], pc.tag + ' (lower)'); hi = Piece(pc.part, pc.tris[cen >= at], bones[1], pc.tag + ' (upper)')
    lo.clean = V[cen < at].max(1) <= at; hi.clean = V[cen >= at].min(1) >= at
    return [lo, hi]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('glb'); ap.add_argument('name')
    ap.add_argument('--out', default='data/characters')
    ap.add_argument('--tex', type=int, default=2048, help='atlas size in pixels (every part gets a tile of it)')
    ap.add_argument('--height', type=float, default=1.76, help='the height of Claymation (parts)')
    ap.add_argument('--no-match', action='store_true', help='keep the file\'s own proportions instead of Claymation (parts)\'s')
    ap.add_argument('--keep-wires', action='store_true')
    ap.add_argument('--apose', action='store_true', help='the arms hang at an angle (an A-pose, not a T-pose): each arm is first turned about its shoulder until it is level')
    ap.add_argument('--head-cut', type=float, default=None, help='the y (in the file) where one mesh holding the body and the head is cut in two (a helmet joined to a chestplate)')
    ap.add_argument('--rod-width', type=float, default=0.03, help='how wide the connector rods are, for a model 0.9 tall (a thicker rod leaves stubs if this is too small)')
    ap.add_argument('--overlap', type=float, default=0.002, help='how far touching parts overlap, for a model 0.9 tall')
    args = ap.parse_args()

    parts = read_parts(args.glb)
    allp = np.concatenate([p['pos'] for p in parts]); size = float(np.ptp(allp[:, 1])); s9 = size / 0.9
    for p in parts: p['s9'] = s9
    ov = args.overlap * s9
    # --- the rods
    for p in parts:
        p['rod'] = np.zeros(len(p['idx']) // 3, bool) if args.keep_wires else rod_triangles(p['pos'], p['idx'], s9, thin=args.rod_width)
        if len(p['idx']) // 3 < 60: p['rod'][:] = True            # a part this small is a connector between two parts
        p['tri'] = np.nonzero(~p['rod'])[0]
        if len(p['tri']):                                          # loose scraps of rod (an end cap left over) go too
            W, nw = _welded(p['pos']); WI = W[p['idx'].reshape(-1, 3)]
            for c in _clusters(WI, nw, ~p['rod']):
                if len(c) < 12: p['rod'][c] = True
            p['tri'] = np.nonzero(~p['rod'])[0]
        P = p['pos'][p['idx'].reshape(-1, 3)[p['tri']].ravel()] if len(p['tri']) else p['pos']
        p['lo'], p['hi'] = P.min(0), P.max(0); p['c'] = (p['lo'] + p['hi']) / 2
    if not args.keep_wires:
        for p in parts:
            if len(p['tri']) and p['rod'].any(): p['capped'] = cap_holes(p)
    for p in parts:
        if len(p['tri']):
            P = p['pos'][p['idx'].reshape(-1, 3)[p['tri']].ravel()]; p['lo'], p['hi'] = P.min(0), P.max(0); p['c'] = (p['lo'] + p['hi']) / 2
    print('holes closed with', {p['name']: p['capped'] for p in parts if p.get('capped')}, 'cap triangles')
    gone = [p for p in parts if len(p['tri']) == 0]
    parts = [p for p in parts if len(p['tri']) > 0]
    print('rod triangles removed:', {p['name']: int(p['rod'].sum()) for p in parts + gone if p['rod'].any()}, '| parts that were only a rod:', [p['name'] for p in gone])

    # --- one mesh that holds the trunk and the head: cut where asked
    if args.head_cut is not None:
        for p in list(parts):
            if p['lo'][1] < args.head_cut < p['hi'][1] and abs(p['c'][0]) < 0.12 * s9:
                I = p['idx'].reshape(-1, 3); cen = p['pos'][I].mean(1)[:, 1]
                low = dict(p, name=p['name'] + 'a', tri=p['tri'][cen[p['tri']] < args.head_cut]); high = dict(p, name=p['name'] + 'b', tri=p['tri'][cen[p['tri']] >= args.head_cut])
                for q in (low, high):
                    P = p['pos'][I[q['tri']].ravel()]; q['lo'], q['hi'] = P.min(0), P.max(0); q['c'] = (q['lo'] + q['hi']) / 2
                parts.remove(p); parts += [low, high]
                print('  %s cut at y = %.3f into body and head' % (p['name'], args.head_cut))
                break
    # --- an A-pose: each arm (the parts well out to the side) is turned about its shoulder until it is level, so that everything below works as for a T-pose
    if args.apose:
        for sg in (1, -1):
            arm = sorted([p for p in parts if sg * p['c'][0] > 0.14 * s9], key=lambda p: sg * p['c'][0])
            if len(arm) < 2: continue
            pad, hand = arm[0], arm[-1]
            pivot = np.array([pad['lo'][0] if sg > 0 else pad['hi'][0], pad['hi'][1] - 0.02 * s9, pad['c'][2]])
            v = hand['c'] - pivot
            a = -np.arctan2(v[1], v[0]) if sg > 0 else np.pi - np.arctan2(v[1], v[0])
            a = (a + np.pi) % (2 * np.pi) - np.pi
            for p in arm:
                p['pos'] = rot_z(p['pos'], pivot, a); p['nor'] = rot_z(p['nor'], np.zeros(3), a)
                P = p['pos'][p['idx'].reshape(-1, 3)[p['tri']].ravel()]; p['lo'], p['hi'] = P.min(0), P.max(0); p['c'] = (p['lo'] + p['hi']) / 2
            print('  %s arm turned %.1f degrees to be level' % ('+x' if sg > 0 else '-x', np.degrees(a)))
    # --- which part is which, by where it is
    cx = float(np.mean([p['c'][0] for p in parts if abs(p['c'][0]) < 0.1 * s9]))
    head_y, trunk_y = 0.66 * s9, 0.36 * s9
    trunk = [p for p in parts if abs(p['c'][0] - cx) < 0.12 * s9 and trunk_y <= p['c'][1] < head_y]
    head = [p for p in parts if abs(p['c'][0] - cx) < 0.12 * s9 and p['c'][1] >= head_y]
    rest = [p for p in parts if p not in trunk and p not in head]
    arms = {sg: sorted([p for p in rest if p['c'][1] >= 0.5 * s9 and np.sign(p['c'][0] - cx) == sg], key=lambda p: abs(p['c'][0] - cx)) for sg in (1, -1)}
    legs = {sg: sorted([p for p in rest if p['c'][1] < 0.5 * s9 and np.sign(p['c'][0] - cx) == sg], key=lambda p: -p['c'][1]) for sg in (1, -1)}
    for sg in (1, -1):
        if len(arms[sg]) not in (2, 3, 4): sys.exit(f'{len(arms[sg])} arm parts on the {"+x" if sg > 0 else "-x"} side: expected 2 to 4')
    print('head:', [p['name'] for p in head], '| trunk:', [p['name'] for p in trunk])
    for sg in (1, -1):
        print('%s side  arm: %s  leg: %s' % ('+x (L)' if sg > 0 else '-x (R)', ', '.join(p['name'] for p in arms[sg]), ', '.join(p['name'] for p in legs[sg])))

    if not args.no_match:
        # Claymation (parts) is the reference: its legs, trunk, head and arms are this share of the figure's height. Every group is
        # scaled (whole, about a fixed point) to that share, so the characters have the same size of parts in the same places.
        def scale_parts(group, f, anchor):
            for p in group:
                p['pos'] = anchor + f * (p['pos'] - anchor)
                p['lo'] = anchor + f * (p['lo'] - anchor); p['hi'] = anchor + f * (p['hi'] - anchor); p['c'] = (p['lo'] + p['hi']) / 2
        H = size
        tr_lo_y = min(p['lo'][1] for p in trunk); tr_hi_y = max(p['hi'][1] for p in trunk)
        hd_main = max(head, key=lambda p: float(np.prod(p['hi'] - p['lo'])))
        f_head = REF['head'] * H / float(hd_main['hi'][1] - hd_main['lo'][1])
        f_trunk = REF['torso'] * H / (tr_hi_y - tr_lo_y)
        scale_parts(head, f_head, np.array([hd_main['c'][0], hd_main['lo'][1], hd_main['c'][2]]))
        scale_parts(trunk, f_trunk, np.array([cx, tr_lo_y, float(np.mean([p['c'][2] for p in trunk]))]))
        for sg in (1, -1):
            lg = legs[sg]; f = REF['leg'] * H / (max(p['hi'][1] for p in lg) - min(p['lo'][1] for p in lg))
            scale_parts(lg, f, np.array([float(np.mean([p['c'][0] for p in lg])), min(p['lo'][1] for p in lg), float(np.mean([p['c'][2] for p in lg]))]))
            am = arms[sg]; xs = np.concatenate([[p['lo'][0], p['hi'][0]] for p in am])
            f = REF['arm'] * H / float(np.ptp(xs))
            inner = xs.min() if sg > 0 else xs.max()
            scale_parts(am, f, np.array([inner, float(am[0]['c'][1]), float(am[0]['c'][2])]))
        print('  proportions matched: head x%.2f, trunk x%.2f' % (f_head, f_trunk))
    pieces = []
    def add(p, bone, tag):
        pc = Piece(p, p['tri'], bone, tag); pieces.append(pc); return pc
    for p in head: add(p, 'head', 'head')
    for p in trunk: add(p, 'torso', 'trunk')
    # arms: a sleeve and maybe a bare upper arm -> shoulder, then forearm -> elbow, hand -> wrist (two parts: the second is forearm and hand)
    arm_chain = {}
    for sg, L in ((1, 'L'), (-1, 'R')):
        a = arms[sg]; n = len(a)
        roles = {2: ['sh', 'el'], 3: ['sh', 'el', 'wr'], 4: ['sh', 'sh', 'el', 'wr']}[n]
        arm_chain[L] = [add(p, r + L, 'arm') for p, r in zip(a, roles)]
        if n == 3 and float(np.ptp(arm_chain[L][1].pts()[:, 0])) >= 0.17 * s9:    # a long middle part is upper arm and forearm in one: cut it
            mid = arm_chain[L][1]; I = mid.part['idx'].reshape(-1, 3)[mid.tris]; X = mid.part['pos'][I][:, :, 0] + mid.shift[0]
            iv = sorted(zip(X.min(1), X.max(1))); reach = iv[0][1]; best, at = 0.0, None       # the empty stretch between the two blocks:
            x0, x1 = iv[0][0], max(b for _, b in iv)                                          # where no triangle reaches
            for a_, b_ in iv[1:]:
                if a_ > reach and x0 + 0.2 * (x1 - x0) < (a_ + reach) / 2 < x1 - 0.2 * (x1 - x0) and a_ - reach > best: best, at = a_ - reach, float((a_ + reach) / 2)
                reach = max(reach, b_)
            if at is None or best < 0.003 * s9:
                cx_ = X.mean(1); edges = np.arange(cx_.min(), cx_.max() + 0.01 * s9, 0.01 * s9); cnt = np.histogram(cx_, edges)[0]
                k = 2 + int(np.argmax(cnt[2:-2])) if len(cnt) > 5 else len(cnt) // 2
                at = float((edges[k] + edges[k + 1]) / 2)
            pieces.remove(mid)
            below, above = split_piece(mid, 0, at, ('sh' + L, 'sh' + L))
            upper, fore = (below, above) if sg > 0 else (above, below)
            upper.tag, fore.tag, upper.bone, fore.bone = 'upper arm', 'forearm', 'sh' + L, 'el' + L
            pieces += [upper, fore]; arm_chain[L] = [arm_chain[L][0], upper, fore, arm_chain[L][2]]
            print('  %s arm: upper arm and forearm cut at x = %.3f' % (L, at))
        if n == 2:                                                  # the second part is forearm and hand: cut it at the wrist if it shows one
            at = neck_of(arm_chain[L][1], sg, s9)
            if at is not None:
                pieces.remove(arm_chain[L][1])
                below, above = split_piece(arm_chain[L][1], 0, at, ('el' + L, 'el' + L))     # by x: below < at
                inner, outer = (below, above) if sg > 0 else (above, below)
                inner.tag, outer.tag, inner.bone, outer.bone = 'forearm', 'hand', 'el' + L, 'wr' + L
                pieces += [inner, outer]; arm_chain[L] = [arm_chain[L][0], inner, outer]
                print('  %s arm: forearm and hand cut at x = %.3f' % (L, at))
    # legs: thigh -> hip, shin -> knee, boot -> ankle. A leg that is one mesh is cut where the other leg's parts are.
    nlegs = max(len(legs[1]), len(legs[-1]))
    for sg in (1, -1):
        if len(legs[sg]) == 0: sys.exit('a leg has no parts')
    ref = legs[1] if len(legs[1]) == nlegs else legs[-1]
    cuts = [(ref[k]['lo'][1] + ref[k + 1]['hi'][1]) / 2 for k in range(nlegs - 1)]        # the y where one part ends and the next begins
    leg_chain = {}
    for sg, L in ((1, 'L'), (-1, 'R')):
        ls = legs[sg]
        if len(ls) < nlegs:
            if len(ls) != 1: sys.exit('a leg with %d of %d parts: only a whole single mesh can be cut' % (len(ls), nlegs))
            cur = Piece(ls[0], ls[0]['tri'], None, 'leg'); out = []
            names = ['hip', 'knee', 'ank'][:nlegs]
            for k, y in enumerate(sorted(cuts, reverse=True)):
                lo_pc, hi_pc = split_piece(cur, 1, y, (names[k + 1] + L, names[k] + L))
                out.append(hi_pc); cur = lo_pc
            cur.bone = names[nlegs - 1] + L; out.append(cur)
            for pc in out: pieces.append(pc)
            leg_chain[L] = out
        else:
            names = ['hip', 'knee', 'ank'][:nlegs]
            leg_chain[L] = [add(p, names[k] + L, 'leg') for k, p in enumerate(ls[:nlegs])]
        print('  %s leg: %s' % (L, [(pc.bone, round(float(pc.lo()[1]), 3), round(float(pc.hi()[1]), 3)) for pc in leg_chain[L]]))
    for L in 'LR':                                             # a lower leg that is shin and boot in one mesh: cut it where the rod left a gap
        ch = leg_chain[L]
        if len(ch) == 2:
            low = ch[1]; ys = np.unique(np.round(low.pts()[:, 1], 5)); d = np.diff(ys)
            k = int(np.argmax(d[2:-2])) + 2 if len(d) > 5 else None
            if k is not None and d[k] > 0.004 * s9:
                at = float((ys[k] + ys[k + 1]) / 2); pieces.remove(low)
                below, above = split_piece(low, 1, at, ('ank' + L, 'knee' + L))
                above.tag, below.tag, above.bone, below.bone = 'shin', 'boot', 'knee' + L, 'ank' + L
                pieces += [above, below]; leg_chain[L] = [ch[0], above, below]
                print('  %s leg: shin and boot cut at y = %.3f' % (L, at))
    pieces = [pc for pc in pieces if len(pc.tris)]

    # --- the parts slide together so they touch. Boots stay; everything above comes down.
    for L in 'LR':                                             # the leg's parts line up on the thigh's centre (a boot keeps its toe forward)
        ch = leg_chain[L]; c0 = ch[0].ctr()
        for k, q in enumerate(ch[1:], 1):
            c = q.ctr(); q.shift[0] += c0[0] - c[0]
            if k == 1: q.shift[2] += c0[2] - c[2]
    for L in 'LR':                                             # each part sits on the one below, and everything above comes down with it
        ch = leg_chain[L]
        for k in range(len(ch) - 2, -1, -1):
            gap = ch[k].edge_lo(1) - ch[k + 1].edge_hi(1)
            if gap > -ov:
                for q in ch[:k + 1]: q.shift[1] -= gap + ov
    hip_top = {L: leg_chain[L][0].hi()[1] for L in 'LR'}
    thigh_top = float(np.mean(list(hip_top.values())))
    tr_lo = min(pc.lo()[1] for pc in pieces if pc.bone == 'torso')
    d = tr_lo - (thigh_top - 0.0227 * size)         # the thighs reach into the trunk's hem, as in Claymation (parts)
    trunk_dy = -d if d > 0 else 0.0
    for pc in pieces:
        if pc.bone in ('torso', 'head') or pc.bone[:2] in ('sh', 'el', 'wr'): pc.shift[1] += trunk_dy
    tr_hi = max(pc.hi()[1] for pc in pieces if pc.bone == 'torso')
    for pc in pieces:
        if pc.bone == 'head':
            hd_lo = min(q.lo()[1] for q in pieces if q.bone == 'head')
            dd = hd_lo - (tr_hi - 0.008 * size)
            if dd > 0: pc.shift[1] -= dd
    crest = set()                                               # pieces on top of the head (a plume): they do not count towards the height
    heads = [pc for pc in pieces if pc.bone == 'head']          # a plume or crest on the head comes down onto it
    if len(heads) > 1:
        main = max(heads, key=lambda pc: float(np.prod(pc.hi() - pc.lo())))
        for pc in heads:
            if pc is main: continue
            crest.add(id(pc))
            if pc.lo()[1] > main.hi()[1] - ov: pc.shift[1] -= pc.lo()[1] - (main.hi()[1] - ov)
    for L in 'LR':                                             # the arm's parts line up on the sleeve's centre, so the arm is straight
        ch = arm_chain[L]; c0 = ch[0].ctr()
        for q in ch[1:]:
            c = q.ctr(); q.shift[1] += c0[1] - c[1]; q.shift[2] += c0[2] - c[2]
    torso_pts = np.concatenate([pc.pts() for pc in pieces if pc.bone == 'torso'])
    for sg, L in ((1, 'L'), (-1, 'R')):                        # arms: the sleeve slides in to the torso's side, the rest follow along x
        ch = arm_chain[L]
        ylo = min(pc.lo()[1] for pc in ch); yhi = max(pc.hi()[1] for pc in ch)
        near = torso_pts[(torso_pts[:, 1] > ylo) & (torso_pts[:, 1] < yhi)]
        side = np.percentile(sg * (near[:, 0] - cx), 98) if len(near) else 0.0
        inner = sg * (ch[0].lo()[0] - cx) if sg > 0 else sg * (ch[0].hi()[0] - cx)
        d = inner - (side - ov)
        if d > 0: ch[0].shift[0] -= sg * d
        for k in range(1, len(ch)):
            prev = ch[k - 1]
            edge = sg * (prev.edge_hi(0) - cx) if sg > 0 else sg * (prev.edge_lo(0) - cx)
            mine = sg * (ch[k].edge_lo(0) - cx) if sg > 0 else sg * (ch[k].edge_hi(0) - cx)
            gap = mine - edge
            tuck = 0.02 * s9 if ch[k].bone == prev.bone else 0.0       # the bare upper arm goes a little way into its sleeve (one piece), hiding the seam
            if gap > -ov:
                for q in ch[k:]: q.shift[0] -= sg * (gap + ov + tuck)

    # --- the joints, from where the parts ended up
    J = {}
    thighs = {L: leg_chain[L][0] for L in 'LR'}
    for L in 'LR':
        t = thighs[L]; c = t.ctr(); ch = leg_chain[L]
        J['hip' + L] = np.array([c[0], t.hi()[1] - 0.01 * s9, c[2]])
        J['knee' + L] = np.array([c[0], (ch[0].lo()[1] + ch[1].hi()[1]) / 2 if len(ch) > 1 else ch[0].lo()[1], c[2]])
        if len(ch) > 2: J['ank' + L] = np.array([c[0], (ch[1].lo()[1] + ch[2].hi()[1]) / 2, c[2]])
        else: J['ank' + L] = np.array([c[0], ch[-1].lo()[1] + 0.07 * s9, c[2]])
    tp = np.concatenate([pc.pts() for pc in pieces if pc.bone == 'torso']); hp = max((pc for pc in pieces if pc.bone == 'head'), key=lambda pc: float(np.prod(pc.hi() - pc.lo()))).pts()   # the head itself, not its crest
    J['hips'] = np.array([(J['hipL'][0] + J['hipR'][0]) / 2, (J['hipL'][1] + J['hipR'][1]) / 2 + 0.01 * s9, (J['hipL'][2] + J['hipR'][2]) / 2])
    J['torso'] = np.array([(tp[:, 0].min() + tp[:, 0].max()) / 2, tp[:, 1].min() + 0.30 * np.ptp(tp[:, 1]), (tp[:, 2].min() + tp[:, 2].max()) / 2])
    J['head'] = np.array([(hp[:, 0].min() + hp[:, 0].max()) / 2, (tp[:, 1].max() + hp[:, 1].min()) / 2, (hp[:, 2].min() + hp[:, 2].max()) / 2])
    for sg, L in ((1, 'L'), (-1, 'R')):
        ch = arm_chain[L]; slv = [q for q in ch if q.bone == 'sh' + L]; sl = slv[0]; c = sl.ctr()
        inner = sl.lo()[0] if sg > 0 else sl.hi()[0]
        J['sh' + L] = np.array([inner + sg * 0.15 * float(np.ptp(sl.pts()[:, 0])), c[1], c[2]])
        el = [q for q in ch if q.bone == 'el' + L][0]; ce = el.ctr()
        J['el' + L] = np.array([(slv[-1].hi()[0] + el.lo()[0]) / 2 if sg > 0 else (slv[-1].lo()[0] + el.hi()[0]) / 2, ce[1], ce[2]])
        wr = [q for q in ch if q.bone == 'wr' + L]
        if wr:
            cw = wr[0].ctr(); J['wr' + L] = np.array([(el.hi()[0] + wr[0].lo()[0]) / 2 if sg > 0 else (el.lo()[0] + wr[0].hi()[0]) / 2, cw[1], cw[2]])
        else:
            e0 = el.lo()[0] if sg > 0 else el.hi()[0]; e1 = el.hi()[0] if sg > 0 else el.lo()[0]
            J['wr' + L] = np.array([e0 + 0.85 * (e1 - e0), ce[1], ce[2]])

    # --- the atlas: every part's picture in its own tile, its UVs moved into the tile
    n = len(parts); cols = int(np.ceil(np.sqrt(n))); rows = int(np.ceil(n / cols)); T = args.tex // cols
    atlas = Image.new('RGB', (cols * T, rows * T)); tile_of = {}
    for i, p in enumerate(parts):
        col, row = i % cols, i // cols; atlas.paste(p['img'].resize((T, T), Image.LANCZOS), (col * T, row * T)); tile_of[p['name']] = (col, row)
    inset = 1.5 / T

    # --- one vertex array from the pieces, one bone per vertex
    pos, nor, uv, idx, bone, base, crest_v = [], [], [], [], [], 0, []
    for pc in pieces:
        p = pc.part; I = p['idx'].reshape(-1, 3)[pc.tris]; used = np.unique(I.ravel()); remap = {int(v): i for i, v in enumerate(used)}
        col, row = tile_of[p['name']]
        u = np.clip(p['uv'][used], 0, 1)
        uvt = np.stack([(col + inset + u[:, 0] * (1 - 2 * inset)) / cols, (row + inset + u[:, 1] * (1 - 2 * inset)) / rows], 1)
        pos.append(p['pos'][used] + pc.shift); nor.append(p['nor'][used]); uv.append(uvt)
        idx.append(np.vectorize(remap.get)(I).ravel() + base); bone += [BONES.index(pc.bone)] * len(used); base += len(used); crest_v += [id(pc) in crest] * len(used)
        print('  %-14s %-10s -> %-6s %5d triangles' % (p['name'], pc.tag, pc.bone, len(pc.tris)))
    pos = np.concatenate(pos); nor = np.concatenate(nor); uv = np.concatenate(uv); idx = np.concatenate(idx); bone = np.array(bone); crest_v = np.array(crest_v, bool)
    if len(pos) > 65535: sys.exit(f'{len(pos)} vertices: over the 65535 the 16-bit index can hold')

    # --- the arms hang straight down: each arm is turned whole about its shoulder, then slid against the torso's side
    for sg, L in ((1, 'L'), (-1, 'R')):
        S = J['sh' + L].copy(); a = -np.pi / 2 * sg
        sel = np.isin(bone, [BONES.index(x + L) for x in ('sh', 'el', 'wr')])
        pos[sel] = rot_z(pos[sel], S, a)
        nor[sel] = rot_z(nor[sel], np.zeros(3), a)
        for x in ('el', 'wr'): J[x + L] = rot_z(J[x + L], S, a)
        tor = bone == BONES.index('torso'); upper = bone == BONES.index('sh' + L)
        ylo, yhi = pos[upper][:, 1].min(), pos[upper][:, 1].max()
        near = tor & (pos[:, 1] > ylo) & (pos[:, 1] < yhi)
        if near.any():
            side = np.percentile(sg * (pos[near][:, 0] - cx), 98); inner = np.percentile(sg * (pos[upper][:, 0] - cx), 2)
            dx = sg * (side - inner - ov)
            pos[sel, 0] += dx
            for x in ('sh', 'el', 'wr'): J[x + L] = J[x + L] + np.array([dx, 0, 0])
            print('  %s arm hangs %.4f from the torso side' % (L, dx))

    if not args.no_match:                                       # the hanging arms start just below the top of the trunk, as in Claymation (parts)
        top = pos[bone == BONES.index('torso')][:, 1].max()
        for sg, L in ((1, 'L'), (-1, 'R')):
            sel = np.isin(bone, [BONES.index(x + L) for x in ('sh', 'el', 'wr')])
            dy = (top - REF['arm_drop'] * size) - pos[sel][:, 1].max()
            pos[sel, 1] += dy
            for x in ('sh', 'el', 'wr'): J[x + L] = J[x + L] + np.array([0, dy, 0])

    # --- centre on the hips, feet at y = 0, scale to the height
    ymin = pos[:, 1].min(); sc = args.height / (pos[~crest_v][:, 1].max() - ymin)      # the plume stands above the height
    centre = np.array([J['hips'][0], 0, J['hips'][2]])
    X = lambda q: (np.asarray(q) - np.array([centre[0], ymin, centre[2]])) * sc
    pos = X(pos); J = {b: X(q) for b, q in J.items()}
    nor = nor / np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9)
    headtop = float(pos[:, 1].max())
    if not (J['shL'][0] > 0 > J['shR'][0]): print('warning: Left is not at +x here (shL x = %.3f)' % J['shL'][0])

    si = np.zeros((len(pos), 4), np.int64); sw = np.zeros((len(pos), 4)); si[:, 0] = bone; sw[:, 0] = 1.0
    pmin = pos.min(0); prange = np.maximum(pos.max(0) - pmin, 1e-6)
    pq = np.round((pos - pmin) / prange * 65535).astype('<u2'); uq = np.round(np.clip(uv, 0, 1) * 65535).astype('<u2')
    nq = np.round(nor * 127).astype('i1'); wq = np.round(sw * 255).astype(np.int32); wq[:, 0] += 255 - wq.sum(1)
    iq = si.astype(np.uint8); wq = wq.astype(np.uint8); tq = idx.astype('<u2').reshape(-1, 3)
    lens = [pq.nbytes, uq.nbytes, nq.nbytes, iq.nbytes, wq.nbytes, tq.nbytes]
    raw = b''.join(a.tobytes() for a in (pq, uq, nq, iq, wq, tq))
    def jpeg(im, q=86):
        buf = io.BytesIO(); im.save(buf, 'JPEG', quality=q, optimize=True); return buf.getvalue()
    meta = {'headTop': round(headtop, 4), 'nv': len(pos), 'nt': len(tq), 'pmin': [round(float(v), 6) for v in pmin],
            'prange': [round(float(v), 6) for v in prange], 'joints': {b: [round(float(v), 4) for v in J[b]] for b in BONES},
            'tilt': {'L': [0, 0, 0], 'R': [0, 0, 0]}, 'offset': 0, 'lens': lens,
            'base': 'data:image/jpeg;base64,' + base64.b64encode(jpeg(atlas)).decode(),
            'emissive': 'data:image/jpeg;base64,' + base64.b64encode(jpeg(Image.new('RGB', (8, 8), (0, 0, 0)), 80)).decode()}
    out = {'meta': {args.name: meta}, 'bones': BONES, 'bin': base64.b64encode(raw).decode()}
    os.makedirs(args.out, exist_ok=True)
    path = os.path.join(args.out, args.name + '.js')
    with open(path, 'w') as f:
        f.write('// Generated by tools/convert_part_meshes.py from %s. Do not edit by hand.\nexport default ' % os.path.basename(args.glb))
        f.write(json.dumps(out, separators=(',', ':')) + ';\n')
    print('wrote %s: %d vertices, %d triangles, %d KB' % (path, len(pos), len(tq), os.path.getsize(path) // 1024))
    print('joints:', {b: [round(float(v), 3) for v in J[b]] for b in BONES})


if __name__ == '__main__':
    main()
