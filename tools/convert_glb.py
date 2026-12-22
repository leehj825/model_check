#!/usr/bin/env python3
"""Converts a skinned .glb (a Mixamo-style skeleton with skin weights) into a character module for src/models.js.

usage:
  python3 tools/convert_glb.py <model.glb> <name> [--out data/characters] [--tex 512] [--height 1.8]

The output, <out>/<name>.js, has the same layout as Nexus's js/models_data.js: quantised vertices, normals and UVs,
4 bone influences per vertex, a base colour texture and an emissive texture, all in one base64 'bin'. The bones are the
15 joints of the Nexus rig (src/rig.js). Mixamo joints are merged into them (see JOINT_SOURCE and BONE_OF below).

Conventions (the same as Nexus): feet at y = 0, facing +Z, the body centred on x = z = 0, Left = +x.
Each arm is turned about its shoulder until it hangs straight down, so the mesh rests with its arms hanging, which is
the rest pose the clips assume (this works for a T-pose or for arms that already hang). The tilt is therefore zero.
UVs are used as they are in the file, because src/models.js loads textures with flipY = false, as Nexus does.
"""
import sys, os, io, json, base64, struct, argparse
import numpy as np
from PIL import Image

BONES = ['hips', 'torso', 'head', 'hipL', 'kneeL', 'ankL', 'hipR', 'kneeR', 'ankR', 'shL', 'elL', 'wrL', 'shR', 'elR', 'wrR']
# The finger joints (three per finger, the fingertip joints go into the third): thumbL1..pinkyR3. A model with hands in its
# skeleton gets these after the 15 bones; a model without them gets just the 15.
FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky']
FINGER_BONES = [f + s + str(k) for s in 'LR' for f in FINGERS for k in (1, 2, 3)]
# Nexus joint -> the Mixamo joint whose position it takes (the joint is the start of its segment)
JOINT_SOURCE = {'hips': 'Hips', 'torso': 'Spine', 'head': 'Neck',
                'hipL': 'LeftUpLeg', 'kneeL': 'LeftLeg', 'ankL': 'LeftFoot', 'shL': 'LeftArm', 'elL': 'LeftForeArm', 'wrL': 'LeftHand',
                'hipR': 'RightUpLeg', 'kneeR': 'RightLeg', 'ankR': 'RightFoot', 'shR': 'RightArm', 'elR': 'RightForeArm', 'wrR': 'RightHand'}
# Mixamo name of a finger joint (without the 'mixamorig:' prefix) for a finger bone like 'indexL2'
def finger_source(bone):
    f, k, side = bone[:-2], int(bone[-1]), bone[-2]
    return ('Left' if side == 'L' else 'Right') + 'Hand' + f.capitalize() + str(k)

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NN = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def finger_of(n):
    """(finger, k) for a Mixamo finger joint name without its side, e.g. 'HandIndex2' -> ('index', 2); None for anything else."""
    for f in FINGERS:
        if n.startswith('Hand' + f.capitalize()):
            rest = n[len('Hand' + f.capitalize()):]
            if rest[:1].isdigit(): return f, min(int(rest[0]), 3)
    return None


def bone_of(name):
    """Nexus bone name for a Mixamo joint name, or None when the joint carries no weight we keep (the clavicle goes to the torso)."""
    n = name.replace('mixamorig:', '')
    side = 'L' if n.startswith('Left') else 'R' if n.startswith('Right') else ''
    if side:
        n = n[len('Left'):] if side == 'L' else n[len('Right'):]
    fk = finger_of('Hand' + n[4:]) if n.startswith('Hand') and n != 'Hand' else None
    if fk: return fk[0] + side + str(fk[1])
    if n == 'Hips': return 'hips'
    if n.startswith('Spine') or n == 'Shoulder': return 'torso'
    if n in ('Neck', 'Head', 'HeadTop_End'): return 'head'
    if n == 'Arm': return 'sh' + side
    if n == 'ForeArm': return 'el' + side
    if n == 'Hand' or (n.startswith('Hand') and n[4:5].isupper()):   # the hand and its fingers follow the wrist
        return 'wr' + side
    if n == 'UpLeg': return 'hip' + side
    if n == 'Leg': return 'knee' + side
    if n in ('Foot', 'ToeBase', 'Toe_End'): return 'ank' + side
    return None


def read_glb(path):
    d = open(path, 'rb').read()
    if d[:4] != b'glTF': sys.exit(f'{path} is not a binary .glb file')
    cl = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + cl]); off = 20 + cl
    blob = d[off + 8:off + 8 + struct.unpack('<I', d[off:off + 4])[0]]

    def acc(i):
        a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; n = NN[a['type']]; dt = np.dtype(CT[a['componentType']])
        arr = np.frombuffer(blob, dt, a['count'] * n, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)
        return arr.astype(np.float64) if dt.kind == 'f' else arr.astype(np.int64)

    def image(tex_ref):
        im = j['images'][j['textures'][tex_ref['index']]['source']]; bv = j['bufferViews'][im['bufferView']]
        return Image.open(io.BytesIO(blob[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']])).convert('RGB')

    sk = j['skins'][0]
    ibm = acc(sk['inverseBindMatrices']).reshape(-1, 4, 4)
    names = [j['nodes'][x]['name'] for x in sk['joints']]
    # glTF matrices are column-major, so each block is the transpose of the matrix; the inverse of the inverse bind matrix is the bind pose
    jpos = {n.replace('mixamorig:', ''): np.linalg.inv(ibm[k].T)[:3, 3] for k, n in enumerate(names)}
    jmap = [bone_of(n) for n in names]
    P, N, U, I, SI, SW, base = [], [], [], [], [], [], 0
    for m in j['meshes']:
        for pr in m['primitives']:
            a = pr['attributes']
            P.append(acc(a['POSITION'])); N.append(acc(a['NORMAL'])); U.append(acc(a['TEXCOORD_0']))
            I.append(acc(pr['indices']).ravel() + base); base += len(P[-1])
            SI.append(acc(a['JOINTS_0'])); SW.append(acc(a['WEIGHTS_0']))
    mat = j['materials'][0]['pbrMetallicRoughness']
    base_img = image(mat['baseColorTexture']) if 'baseColorTexture' in mat else Image.new('RGB', (8, 8), (200, 200, 200))
    emis_ref = j['materials'][0].get('emissiveTexture')
    emis_img = image(emis_ref) if emis_ref else Image.new('RGB', (8, 8), (0, 0, 0))   # no glow map: a black one
    cat = lambda xs: np.concatenate(xs)
    return dict(pos=cat(P), nor=cat(N), uv=cat(U), idx=cat(I), ji=cat(SI), jw=cat(SW), jmap=jmap, jpos=jpos,
                base=base_img, emis=emis_img, nodes=len(j['nodes']))


def rot_between(a, b):
    """The rotation matrix that turns unit vector a onto unit vector b (a and b not opposite)."""
    v = np.cross(a, b); c = float(np.dot(a, b)); sn2 = float(np.dot(v, v))
    if sn2 < 1e-18: return np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K * ((1 - c) / sn2)


def rot_about(p, origin, a):
    """Turns point p (in the xy plane) about origin, z axis, by angle a."""
    c, s = np.cos(a), np.sin(a)
    d = np.asarray(p) - origin
    return origin + np.array([c * d[0] - s * d[1], s * d[0] + c * d[1], d[2]])


def jpeg(im, size, q=84):
    buf = io.BytesIO(); im.resize((size, size), Image.LANCZOS).save(buf, 'JPEG', quality=q, optimize=True)
    return buf.getvalue()


def parent_of(bone):
    """The parent of a rig joint (src/rig.js): the 15 body joints, then the finger joints (the knuckle hangs from the wrist)."""
    body = {'torso': 'hips', 'head': 'torso', 'hipL': 'hips', 'kneeL': 'hipL', 'ankL': 'kneeL', 'hipR': 'hips', 'kneeR': 'hipR', 'ankR': 'kneeR',
            'shL': 'torso', 'elL': 'shL', 'wrL': 'elL', 'shR': 'torso', 'elR': 'shR', 'wrR': 'elR'}
    if bone in body: return body[bone]
    if bone == 'hips': return None
    side, k = bone[-2], int(bone[-1])
    return ('wr' + side) if k == 1 else bone[:-1] + str(k - 1)


def write_cmf(path, name, bones, joints, headtop, pos, nor, uv, si, sw, idx, base_jpeg, emis_jpeg):
    """A .cmf file (docs/CMF.md): JSON header, then the streams and the textures."""
    streams, chunks, at = {}, [], 0
    def add(key, arr, typ, per):
        nonlocal at
        data = np.ascontiguousarray(arr, dtype=typ).tobytes()
        streams[key] = {'type': {'<f4': 'float32', 'u1': 'uint8', '<u4': 'uint32'}[typ], 'per': per, 'count': len(arr), 'offset': at, 'length': len(data)}
        chunks.append(data); at += len(data)
    add('position', pos.reshape(-1, 3), '<f4', 3); add('normal', nor.reshape(-1, 3), '<f4', 3); add('uv', uv.reshape(-1, 2), '<f4', 2)
    add('skinIndex', si.reshape(-1, 4), 'u1', 4); add('skinWeight', sw.reshape(-1, 4), '<f4', 4); add('index', idx.reshape(-1, 3), '<u4', 3)
    textures = {}
    for key, data in (('base', base_jpeg), ('emissive', emis_jpeg)):
        textures[key] = {'mime': 'image/jpeg', 'offset': at, 'length': len(data)}; chunks.append(data); at += len(data)
    header = json.dumps({'format': 'cmf', 'version': 1, 'name': name, 'nv': int(len(pos)), 'nt': int(len(idx.reshape(-1, 3))), 'headTop': round(float(headtop), 4),
                         'bones': bones, 'parents': {b: parent_of(b) for b in bones}, 'joints': {b: [round(float(v), 4) for v in joints[b]] for b in bones},
                         'streams': streams, 'textures': textures}, separators=(',', ':')).encode()
    with open(path, 'wb') as f:
        f.write(b'CMF1' + struct.pack('<II', 1, len(header)) + header)
        for c in chunks: f.write(c)
    print('wrote %s: %d KB' % (path, os.path.getsize(path) // 1024))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('glb'); ap.add_argument('name')
    ap.add_argument('--out', default='data/characters'); ap.add_argument('--tex', type=int, default=512)
    ap.add_argument('--cmf', help='also write a common model file (docs/CMF.md) to this path (floats, not quantised: for games that read .cmf)')
    ap.add_argument('--height', type=float, default=1.8, help='metres, feet to the top of the head')
    ap.add_argument('--remove-yellow', action='store_true', help='drop the triangles that are all yellow in the texture (an ornament that would swing with the leg)')
    ap.add_argument('--coat-legs', action='store_true', help='the coat in front of and between the legs (below the hips) is shared equally by both legs, so it does not pass through one')
    ap.add_argument('--coat-hug', type=float, default=0.7, help='how close the coat comes to the legs (0 = touching, 1 = unchanged)')
    ap.add_argument('--yaw', type=float, default=0, help='degrees to turn the model about the vertical axis first (for a model that faces +x)')
    ap.add_argument('--finger-radius', type=float, default=0.05, help='metres: a finger bone keeps its weight only this close to its own finger (3 cm for a coat with the hand in a pocket)')
    ap.add_argument('--stray', type=float, default=0.55, help='a vertex whose forearm, wrist and finger weights together are below this loses them (the stray weight a hand leaves on a coat or trousers it touches in the bind pose); 0 = off')
    ap.add_argument('--rigid-skirt', action='store_true', help='anything that hangs outside the legs (a coat\'s skirt) follows the hips, not the two legs')
    ap.add_argument('--skirt', type=float, default=0.12, help='metres from the leg bones beyond which --rigid-skirt applies')
    ap.add_argument('--leg-top', type=float, default=None, help='with --waist-legs: the height (m) above which the legs lose their weights (default: the hip joint); lower it for a long coat that hangs over the thighs')
    ap.add_argument('--waist-legs', action='store_true', help='vertices above the hip joint follow the hips, not the thighs (a coat over the waist does not tear as the legs open)')
    ap.add_argument('--no-cut-bridges', dest='cut_bridges', action='store_false', help='keep the triangles that join a hand or forearm to the body (where a hand touches the coat or trousers in the bind pose they are removed, or they would stretch into a sheet when the arm moves)')
    ap.add_argument('--arm-radius', type=float, default=0.065, help='metres: the radius of the hand (the forearm is 1.3 times, the upper arm 1.5): an arm keeps its weight only inside a sleeve\'s width of its bone line, so clothes that touch the hand (shorts, a coat, a bag) do not follow it; 0 = off')
    ap.add_argument('--rigid', action='store_true', help='hard skin weights: every vertex follows only its one strongest bone (the fingers go to the wrist), so each part '
                    '(upper arm, forearm, hand, thigh, shin, foot, torso, head) bends on its own and never drags a neighbouring part')
    args = ap.parse_args()

    g = read_glb(args.glb)
    if not args.yaw and 'LeftArm' in g['jpos'] and 'RightArm' in g['jpos']:
        # a model that faces sideways (its shoulders are apart along z, not x) is turned to face +z with its left at +x
        a, b = g['jpos']['LeftArm'], g['jpos']['RightArm']
        if abs(a[2] - b[2]) > 2 * abs(a[0] - b[0]):
            args.yaw = -90 if a[2] < b[2] else 90
            print('the shoulders are apart along z: turning the model %d degrees about the vertical axis' % args.yaw)
    if args.yaw:                                           # turn the whole model about the vertical axis (positions, normals and joints)
        t = np.radians(args.yaw); Ry = np.array([[np.cos(t), 0, np.sin(t)], [0, 1, 0], [-np.sin(t), 0, np.cos(t)]])
        g['pos'] = g['pos'] @ Ry.T; g['nor'] = g['nor'] @ Ry.T
        g['jpos'] = {k: Ry @ v for k, v in g['jpos'].items()}
    # a skeleton with joints missing on one side (a hand cut off, some fingers left out): they are put where the other side's are, mirrored about the body's middle
    mid = g['jpos']['Hips'][0]
    for nm in list(g['jpos']):
        for a, b in (('Right', 'Left'), ('Left', 'Right')):
            if nm.startswith(a):
                other = b + nm[len(a):]
                if other not in g['jpos']:
                    v = np.array(g['jpos'][nm]); v[0] = 2 * mid - v[0]; g['jpos'][other] = v; print('missing joint', other, '(mirrored from', nm + ')')
    # the 15 bones, plus the finger bones when the skeleton has the hand joints
    side_free = lambda n: n.replace('mixamorig:', '').replace('Left', '', 1).replace('Right', '', 1)
    ALL = BONES + FINGER_BONES if any(finger_of(side_free(n)) for n in g['jpos']) else BONES
    pos, nor, uv, idx, ji, jw = g['pos'], g['nor'], g['uv'], g['idx'], g['ji'], g['jw']
    if len(pos) > 65535: sys.exit(f'{len(pos)} vertices: over the 65535 the 16-bit index can hold')
    unknown = sorted(n for n in g['jpos'] if bone_of(n) is None)
    if unknown: print('joints with no bone (their weights are dropped):', ', '.join(unknown))

    # --- merge the 4 influences into the 15 bones (sum the weights of joints that share a bone; keep the largest 4)
    gb = np.array([[ALL.index(g['jmap'][k]) if g['jmap'][k] else -1 for k in row] for row in ji])
    si = np.zeros((len(pos), 4), np.int64); sw = np.zeros((len(pos), 4))
    for v in range(len(pos)):
        acc = {}
        for k in range(4):
            if gb[v, k] >= 0 and jw[v, k] > 0: acc[gb[v, k]] = acc.get(gb[v, k], 0) + jw[v, k]
        if not acc: acc = {ALL.index('hips'): 1.0}
        for k, (b, w) in enumerate(sorted(acc.items(), key=lambda e: -e[1])[:4]): si[v, k] = b; sw[v, k] = w
    sw /= np.maximum(sw.sum(1, keepdims=True), 1e-9)
    # --- weight clean-up in the bind pose, before the arms and legs are straightened (a vertex that is not the arm's must not be turned with it)
    if args.stray > 0:
        # Stray weights: a hand resting on the thigh or in a pocket in the bind pose leaves a little thumb or finger weight (10-40%) on the coat or trousers beside it, which then
        # stretch toward the hand. A vertex that is mostly the body's (the forearm, wrist and finger weights together below --stray) loses them.
        distal = {ALL.index(b) for b in ALL if (b[:2] in ('el', 'wr') and b[-1] in 'LR') or b in FINGER_BONES}
        stripped = 0
        for v in range(len(pos)):
            aw = sum(sw[v, k] for k in range(4) if int(si[v, k]) in distal)
            if 0 < aw < args.stray:
                for k in range(4):
                    if int(si[v, k]) in distal: sw[v, k] = 0
                if sw[v].sum() < 1e-6: sw[v, 0] = 1.0; si[v, 0] = ALL.index('hips')
                stripped += 1
        sw /= np.maximum(sw.sum(1, keepdims=True), 1e-9)
        print('stray forearm/hand weights removed from %d vertices that are mostly the body\'s' % stripped)
    if args.arm_radius > 0:
        # Clothes that touch the hand in the bind pose (shorts, a long coat, a bag, a pocket) are weighted to the arm by the auto-rigger and are dragged by it. An arm keeps its
        # weight only on vertices inside a sleeve's width of its own bone line (upper arm 1.5, forearm 1.3 and hand 1.0 times --arm-radius), fading out over 2.5 cm.
        jp = g['jpos']; R = args.arm_radius
        def seg(P, A, B):
            d = B - A; t = np.clip(((P - A) @ d) / max(d @ d, 1e-12), 0, 1)
            return np.linalg.norm(P - (A + t[:, None] * d), axis=1)
        J_ = lambda k: np.array(jp[k]) if k in jp else None
        hipsY = jp['Hips'][1]
        cut = 0
        for side, nm in (('L', 'Left'), ('R', 'Right')):
            pts = [J_(nm + 'Arm'), J_(nm + 'ForeArm'), J_(nm + 'Hand')]
            mid3 = jp.get(nm + 'HandMiddle3')                      # the hand's line ends at the middle fingertip (a thumb or a finger hooked into the coat is not the hand's length)
            if mid3 is not None and np.linalg.norm(np.array(mid3) - pts[2]) < 0.2: pts.append(np.array(mid3))
            radii = [1.5 * R, 1.3 * R] + [R] * (len(pts) - 2)
            f = np.max([np.clip(1 - (seg(pos, pts[i], pts[i + 1]) - radii[i]) / 0.025, 0, 1) for i in range(len(pts) - 1)], axis=0)
            # each finger bone keeps its weight only within 5 cm of its own finger (wrist, then the three joints and a little beyond the tip): a thumb or finger hooked into a coat or
            # a pocket in the bind pose does not own the cloth around it
            for fg in ('thumb', 'index', 'middle', 'ring', 'pinky'):
                jn = [J_(nm + 'Hand' + fg.capitalize() + str(i)) for i in (1, 2, 3)]
                if any(x is None for x in jn): continue
                tipx = jn[2] + (jn[2] - jn[1]) * 0.5
                ch = [pts[2]] + jn + [tipx]
                dfg = np.min([seg(pos, ch[i], ch[i + 1]) for i in range(len(ch) - 1)], axis=0)
                ff = np.clip(1 - (dfg - args.finger_radius) / 0.015, 0, 1)
                for b_ in [fg + side + str(i) for i in (1, 2, 3)]:
                    if b_ not in ALL: continue
                    bi_ = ALL.index(b_)
                    for v in np.where(ff < 1)[0]:
                        for k in range(4):
                            if int(si[v, k]) == bi_ and sw[v, k] > 0:
                                sw[v, k] *= ff[v]; cut += 1
                                if sw[v].sum() < 1e-6:
                                    y, x = pos[v][1], pos[v][0]
                                    b2 = 'torso' if y > hipsY + 0.1 else 'hips' if y > hipsY - 0.05 else ('hipL' if x > 0 else 'hipR')
                                    si[v, 0] = ALL.index(b2); sw[v, 0] = 1.0
            armset = {ALL.index(b) for b in (['sh' + side, 'el' + side, 'wr' + side] + [x for x in FINGER_BONES if x[-2] == side]) if b in ALL}
            for v in np.where(f < 1)[0]:
                lost = 0.0
                for k in range(4):
                    if sw[v, k] > 0 and int(si[v, k]) in armset: lost += sw[v, k] * (1 - f[v]); sw[v, k] *= f[v]
                if lost <= 0: continue
                cut += 1
                if sw[v].sum() < 1e-6:                       # nothing else held it: the body part it is on
                    y, x = pos[v][1], pos[v][0]
                    b = 'torso' if y > hipsY + 0.1 else 'hips' if y > hipsY - 0.05 else ('hipL' if x > 0 else 'hipR')
                    si[v, 0] = ALL.index(b); sw[v, 0] = 1.0
        sw /= np.maximum(sw.sum(1, keepdims=True), 1e-9)
        print('arm weights cut from %d vertices (outside a sleeve\'s width of the arm)' % cut)
    if args.waist_legs:
        # Weights to a leg on vertices above the hip joint (a coat or shirt over the waist) make them swing with the thigh and tear a sheet as the legs open: they follow the hips
        # instead, over 10 cm above the hip joint.
        hipY = jp_hips = g['jpos']['Hips'][1] if 'Hips' in g['jpos'] else None
        if hipY is not None:
            legset = {ALL.index(b) for b in ('hipL', 'hipR', 'kneeL', 'kneeR', 'ankL', 'ankR')}
            hips = ALL.index('hips'); moved = 0
            for v in range(len(pos)):
                f = float(np.clip(1 - (pos[v][1] - (hipY if args.leg_top is None else args.leg_top)) / 0.10, 0, 1))
                if f >= 1: continue
                lost = 0.0
                for k in range(4):
                    if sw[v, k] > 0 and int(si[v, k]) in legset: lost += sw[v, k] * (1 - f); sw[v, k] *= f
                if lost <= 0: continue
                moved += 1
                k = [kk for kk in range(4) if int(si[v, kk]) == hips and sw[v, kk] > 0]
                if k: sw[v, k[0]] += lost
                else:
                    kk = int(np.argmin(sw[v])); si[v, kk] = hips; sw[v, kk] = lost
            sw /= np.maximum(sw.sum(1, keepdims=True), 1e-9)
            print('leg weights moved to the hips on %d vertices above the hip joint' % moved)
    if args.rigid_skirt:
        # A coat's skirt (anything that hangs outside the legs) follows the hips as one piece instead of the two legs, so it is not torn into a sheet when the legs open.
        jpd = g['jpos']
        def seg2(P, A, B):
            d = B - A; t = np.clip(((P - A) @ d) / max(d @ d, 1e-12), 0, 1)
            return np.linalg.norm(P - (A + t[:, None] * d), axis=1)
        dl = np.full(len(pos), np.inf)
        for nm in ('Left', 'Right'):
            for a_, b_ in ((nm + 'UpLeg', nm + 'Leg'), (nm + 'Leg', nm + 'Foot')):
                if a_ in jpd and b_ in jpd: dl = np.minimum(dl, seg2(pos, np.array(jpd[a_]), np.array(jpd[b_])))
        legset = {ALL.index(b) for b in ('hipL', 'hipR', 'kneeL', 'kneeR', 'ankL', 'ankR')}; hips = ALL.index('hips'); moved = 0
        for v in np.where(dl > args.skirt)[0]:
            f = float(np.clip(1 - (dl[v] - args.skirt) / 0.04, 0, 1))      # 1 keeps the leg weights, 0 moves them all to the hips
            lost = 0.0
            for k in range(4):
                if sw[v, k] > 0 and int(si[v, k]) in legset: lost += sw[v, k] * (1 - f); sw[v, k] *= f
            if lost <= 0: continue
            moved += 1
            k = [kk for kk in range(4) if int(si[v, kk]) == hips and sw[v, kk] > 0]
            if k: sw[v, k[0]] += lost
            else:
                kk = int(np.argmin(sw[v])); si[v, kk] = hips; sw[v, kk] = lost
        sw /= np.maximum(sw.sum(1, keepdims=True), 1e-9)
        print('skirt: leg weights moved to the hips on %d vertices (further than %.0f cm from the legs)' % (moved, args.skirt * 100))
    if args.cut_bridges:
        # Where a hand (or forearm) touches the body in the bind pose, the mesh is fused there: triangles that join a hand/forearm vertex to a body vertex would be stretched into
        # a sheet whenever the arm moves. They are removed (the shoulder stays joined to the torso).
        distal = {ALL.index(b) for b in ALL if (b[:2] in ('el', 'wr') and b[-1] in 'LR') or b in FINGER_BONES}
        shoulder = {ALL.index(b) for b in ('shL', 'shR')}
        dom = np.array([int(si[v][int(np.argmax(sw[v]))]) for v in range(len(pos))])
        cls = np.where(np.isin(dom, list(distal)), 1, np.where(np.isin(dom, list(shoulder)), 2, 0))   # 1 forearm/hand, 2 shoulder, 0 the rest of the body
        tri = np.asarray(idx).reshape(-1, 3)
        c = cls[tri]
        bad = (c == 1).any(axis=1) & (c == 0).any(axis=1)
        print('triangles joining a hand or forearm to the body removed: %d of %d' % (int(bad.sum()), len(tri)))
        idx = tri[~bad].ravel().astype(np.asarray(idx).dtype)
    if args.rigid:
        # Hard weights. The finger joints are folded into the wrist first, so a hand moves as one piece; then each vertex keeps only
        # the bone with the largest summed weight, at weight 1. Done before the arms and legs are straightened below, so those turns
        # are rigid too (a part is turned whole, not stretched at its edge).
        fold = {ALL.index(b): ALL.index('wr' + b[-2]) for b in ALL if b in FINGER_BONES}
        dom = np.zeros(len(pos), np.int64)
        for v in range(len(pos)):
            tot = {}
            for k in range(4):
                if sw[v, k] > 0:
                    b = fold.get(int(si[v, k]), int(si[v, k]))
                    tot[b] = tot.get(b, 0) + sw[v, k]
            dom[v] = max(tot.items(), key=lambda e: e[1])[0] if tot else ALL.index('hips')
        si = np.zeros((len(pos), 4), np.int64); sw = np.zeros((len(pos), 4))
        si[:, 0] = dom; sw[:, 0] = 1.0
        print('rigid weights:', ', '.join('%s %d' % (ALL[b], n) for b, n in sorted(((b, int((dom == b).sum())) for b in set(dom.tolist())), key=lambda e: -e[1])))

    # --- joints: rest positions from the bind pose, and the arms swung down about the shoulders
    J = {b: np.array(g['jpos'][JOINT_SOURCE[b]]) for b in BONES}
    for b in FINGER_BONES:
        if b in ALL and finger_source(b) in g['jpos']: J[b] = np.array(g['jpos'][finger_source(b)])
    for side in 'LR':                                     # turn each arm about its shoulder until it hangs straight down
        S = J['sh' + side]; v = J['wr' + side] - S
        a = -np.pi / 2 - np.arctan2(v[1], v[0]); a = (a + np.pi) % (2 * np.pi) - np.pi   # the shorter turn
        arm = ['sh' + side, 'el' + side, 'wr' + side] + [b for b in FINGER_BONES if b[-2] == side]
        wa = np.zeros(len(pos)); bi = [ALL.index(b) for b in arm if b in ALL]
        for k in range(4): wa += np.where(np.isin(si[:, k], bi), sw[:, k], 0)
        turned = np.array([rot_about(p, S, a) for p in pos])
        pos = pos + wa[:, None] * (turned - pos)
        cn = np.array([[np.cos(a) * n[0] - np.sin(a) * n[1], np.sin(a) * n[0] + np.cos(a) * n[1], n[2]] for n in nor])
        nor = nor + wa[:, None] * (cn - nor)
        for b in [x for x in arm[1:] if x in J]: J[b] = rot_about(J[b], S, a)
    # --- the legs straight down from the hips: the rig's clips assume vertical legs, and a Mixamo rest pose splays them a little
    for side in 'LR':
        hip = J['hip' + side]
        v = J['ank' + side] - hip
        if np.linalg.norm(v) < 1e-9: continue
        R = rot_between(v / np.linalg.norm(v), np.array([0.0, -1.0, 0.0]))
        leg = ['hip' + side, 'knee' + side, 'ank' + side]
        wa = np.zeros(len(pos)); bi = [ALL.index(b) for b in leg if b in ALL]
        for k in range(4): wa += np.where(np.isin(si[:, k], bi), sw[:, k], 0)
        pos = pos + wa[:, None] * ((pos - hip) @ R.T + hip - pos)
        nor = nor + wa[:, None] * (nor @ R.T - nor)
        for b in ('knee' + side, 'ank' + side): J[b] = (J[b] - hip) @ R.T + hip
    # --- centre on the hips, feet at y = 0, scale to the height
    ymin = pos[:, 1].min(); s = args.height / (pos[:, 1].max() - ymin)
    centre = np.array([J['hips'][0], 0, J['hips'][2]])
    X = lambda p: (np.asarray(p) - np.array([centre[0], ymin, centre[2]])) * s
    pos = X(pos); J = {b: X(p) for b, p in J.items()}
    # --- texture and weight edits (after the scale, so the rules can use the metres): the yellow ornament and the coat
    yellow = None
    if args.remove_yellow or args.coat_legs:
        im = np.asarray(g['base'].resize((512, 512)).convert('RGB'), float)
        cx = np.clip((uv[:, 0] * 511).astype(int), 0, 511); cy = np.clip((uv[:, 1] * 511).astype(int), 0, 511)
        col = im[cy, cx]
        yellow = (col[:, 0] > 170) & (col[:, 1] > 140) & (col[:, 2] < 110) & (col[:, 0] - col[:, 2] > 80)
    if args.remove_yellow:
        # only the yellow on the legs (the ornament); the yellow trim on the chest and head stays
        leg_bones = [ALL.index(b) for b in ('hipL', 'hipR', 'kneeL', 'kneeR', 'ankL', 'ankR') if b in ALL]
        dom = np.array([si[v][np.argmax(sw[v])] for v in range(len(pos))])
        legy = yellow & np.isin(dom, leg_bones)
        tri = idx.reshape(-1, 3); keep = ~legy[tri].any(1)     # any yellow corner on the leg: the ornament's edges too
        idx = tri[keep].ravel()
        print('triangles removed (yellow):', int((~keep).sum()))
    if args.coat_legs:
        # the coat: the lower-body skin lying outside both legs (not within the leg's radius of its hip-to-ankle line). Each coat
        # vertex follows its nearer leg (more at the hem) and the hips, so the coat bends with the legs and the thighs keep their skin.
        # the leg's skin radius and the coat's clearance from it, thigh and shin (blended across the knee): the coat round the
        # shin is as wide as, or a little wider than, round the thigh
        THIGH_SKIN, THIGH_CLEAR, SHIN_SKIN, SHIN_CLEAR, COAT_R, COAT_HUG = 0.12, 0.23, 0.085, 0.23, 0.45, args.coat_hug
        hip_b = ALL.index('hips')
        def seg_dist(p, a, b):
            ab = b - a; t = np.clip(np.dot(p - a, ab) / max(np.dot(ab, ab), 1e-9), 0, 1)
            return float(np.linalg.norm(p - (a + t * ab)))
        lower = [ALL.index(b) for b in ('hips', 'hipL', 'hipR', 'kneeL', 'kneeR') if b in ALL]
        moved = 0
        for v in range(len(pos)):
            p = pos[v]
            if not (0.2 < p[1] < J['hips'][1] + 0.05): continue
            if sw[v][np.isin(si[v], lower + [ALL.index('torso')])].sum() < 0.5: continue   # the coat tails are often on the torso
            dL, dR = seg_dist(p, J['hipL'], J['ankL']), seg_dist(p, J['hipR'], J['ankR'])
            side = 'L' if dL < dR else 'R'
            wt = float(np.clip((p[1] - (J['knee' + side][1] - 0.1)) / 0.2, 0, 1))  # 1 above the knee (thigh), 0 below (shin)
            skin = SHIN_SKIN + (THIGH_SKIN - SHIN_SKIN) * wt
            clear = SHIN_CLEAR + (THIGH_CLEAR - SHIN_CLEAR) * wt
            if min(dL, dR) < skin or min(dL, dR) > COAT_R: continue
            # hug the leg: the coat's distance from the leg line is pulled in (COAT_HUG of the way), so the coat sits close
            # to the leg and moves with it instead of flaring out
            a_, b_ = J['hip' + side], J['ank' + side]
            ab = b_ - a_
            t = float(np.clip(np.dot(p - a_, ab) / max(np.dot(ab, ab), 1e-9), 0, 1))
            q = a_ + t * ab
            off = np.array([p[0] - q[0], 0.0, p[2] - q[2]])
            dh = float(np.linalg.norm(off))
            if dh > clear:
                pulled = clear + (dh - clear) * COAT_HUG
                p = pos[v] = np.array([q[0] + off[0] / dh * pulled, p[1], q[2] + off[2] / dh * pulled])
            # cloth-like weights: the coat's skin overlaps the hip, knee and ankle of both legs, each share falling off smoothly
            # with the height along the leg and with the distance to each leg, so the coat bends over the knee instead of snapping
            # to one joint. The hips keep a small share so the coat stays hung from the waist.
            names, weights = [], []
            ds = {sd: seg_dist(p, J['hip' + sd], J['ank' + sd]) for sd in 'LR'}
            side_w = {sd: float(np.exp(-ds[sd] / 0.08)) for sd in 'LR'}
            total_side = sum(side_w.values())
            for sd in 'LR':
                hip_y, ank_y, knee_y = J['hip' + sd][1], J['ank' + sd][1], J['knee' + sd][1]
                ty = (p[1] - ank_y) / max(hip_y - ank_y, 1e-6)
                tk = (knee_y - ank_y) / max(hip_y - ank_y, 1e-6)
                gw = {'hip': np.exp(-((ty - 1) / 0.35) ** 2), 'knee': np.exp(-((ty - tk) / 0.35) ** 2), 'ank': np.exp(-(ty / 0.35) ** 2)}
                gt = sum(gw.values()) + 1e-9
                for part, val in gw.items():
                    names.append(part + sd); weights.append(0.75 * side_w[sd] / total_side * val / gt)
            names.append('hips'); weights.append(0.25)
            order = sorted(range(len(names)), key=lambda k: -weights[k])[:4]
            wsum_ = sum(weights[k] for k in order)
            si[v] = [ALL.index(names[k]) for k in order] + [0] * (4 - len(order))
            sw[v] = [weights[k] / wsum_ for k in order] + [0] * (4 - len(order))
            moved += 1
        print('coat vertices following the legs:', moved)
        sw /= np.maximum(sw.sum(1, keepdims=True), 1e-9)
    nor = nor / np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9)
    headtop = float(pos[:, 1].max())
    if not (J['shL'][0] > 0 > J['shR'][0]):
        print('warning: Left is not at +x here (shL x = %.3f); check the model faces +Z' % J['shL'][0])

    # --- quantise (the decoder in src/models.js reverses each step)
    pmin = pos.min(0); prange = np.maximum(pos.max(0) - pmin, 1e-6)
    pq = np.round((pos - pmin) / prange * 65535).astype('<u2')
    uq = np.round(np.clip(uv, 0, 1) * 65535).astype('<u2')
    nq = np.round(nor * 127).astype('i1')
    wq = np.round(sw * 255).astype(np.int32); wq[:, 0] += 255 - wq.sum(1)               # the four weights sum to exactly 255
    iq = si.astype(np.uint8); wq = wq.astype(np.uint8)
    tq = idx.astype('<u2').reshape(-1, 3)
    lens = [pq.nbytes, uq.nbytes, nq.nbytes, iq.nbytes, wq.nbytes, tq.nbytes]
    raw = b''.join(a.tobytes() for a in (pq, uq, nq, iq, wq, tq))
    base_b, emis_b = jpeg(g['base'], args.tex), jpeg(g['emis'], args.tex)

    meta = {'headTop': round(headtop, 4), 'nv': len(pos), 'nt': len(tq), 'pmin': [round(float(v), 6) for v in pmin],
            'prange': [round(float(v), 6) for v in prange], 'joints': {b: [round(float(v), 4) for v in J[b]] for b in ALL},
            'tilt': {'L': [0, 0, 0], 'R': [0, 0, 0]}, 'offset': 0, 'lens': lens,
            'base': 'data:image/jpeg;base64,' + base64.b64encode(base_b).decode(),
            'emissive': 'data:image/jpeg;base64,' + base64.b64encode(emis_b).decode()}
    if args.cmf: write_cmf(args.cmf, args.name, ALL, J, headtop, pos, nor, uv, si, sw, idx, base_b, emis_b)
    out = {'meta': {args.name: meta}, 'bones': ALL, 'bin': base64.b64encode(raw).decode()}
    os.makedirs(args.out, exist_ok=True)
    path = os.path.join(args.out, args.name + '.js')
    with open(path, 'w') as f:
        f.write('// Generated by tools/convert_glb.py from %s. Do not edit by hand.\nexport default ' % os.path.basename(args.glb))
        f.write(json.dumps(out, separators=(',', ':')) + ';\n')
    print('wrote %s: %d vertices, %d triangles, %d KB' % (path, len(pos), len(tq), os.path.getsize(path) // 1024))


if __name__ == '__main__':
    main()
