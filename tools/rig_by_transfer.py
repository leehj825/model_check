#!/usr/bin/env python3
"""Gives an UNRIGGED humanoid .glb (a plain mesh with a texture, no skeleton) a skeleton, by copying the skin weights of a rigged model of similar build.

usage:
  python3 tools/rig_by_transfer.py unrigged.glb rigged_reference.glb out.glb

How: both meshes stand in the same pose (T or A) and face +z. The unrigged one is scaled to the reference's height, set on the same floor and centred on
the same axis; then every vertex takes the joints and weights of the nearest reference vertices (the three nearest, blended by distance). The result is a
.glb with the reference's skeleton and the unrigged model's mesh and texture, which tools/convert_glb.py converts like any other. It is an approximation:
limbs that are shaped very differently from the reference's will bend a little wrongly, so check the result in the viewer.
"""
import sys, io, json, struct, re
import numpy as np

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NN = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def load(path):
    d = open(path, 'rb').read()
    assert d[:4] == b'glTF', path + ' is not a .glb'
    cl = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + cl]); off = 20 + cl
    blob = d[off + 8:off + 8 + struct.unpack('<I', d[off:off + 4])[0]]
    return j, blob


def accessor(j, blob, i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; n = NN[a['type']]; dt = np.dtype(CT[a['componentType']])
    return np.frombuffer(blob, dt, a['count'] * n, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)


def image_bytes(j, blob, mat):
    ref = j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']
    im = j['images'][j['textures'][ref['index']]['source']]; bv = j['bufferViews'][im['bufferView']]
    return blob[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']], im.get('mimeType', 'image/png')


def main():
    src, ref, out = sys.argv[1:4]
    sj, sb = load(src); rj, rb = load(ref)
    pr = sj['meshes'][0]['primitives'][0]['attributes']
    sp = accessor(sj, sb, pr['POSITION']).astype(np.float64); sn = accessor(sj, sb, pr['NORMAL']).astype(np.float32); su = accessor(sj, sb, pr['TEXCOORD_0']).astype(np.float32)
    si = accessor(sj, sb, sj['meshes'][0]['primitives'][0]['indices']).ravel().astype(np.uint32)
    rpr = rj['meshes'][0]['primitives'][0]['attributes']
    rp = accessor(rj, rb, rpr['POSITION']).astype(np.float64); rji = accessor(rj, rb, rpr['JOINTS_0']).astype(np.uint16); rjw = accessor(rj, rb, rpr['WEIGHTS_0']).astype(np.float64)
    # the reference's mesh may sit under a node transform: apply it the way convert_glb.py would (it reads the mesh as it is, so the transform is identity here)
    # fit the unrigged mesh to the reference: same height, same floor, same axis
    s_h = sp[:, 1].max() - sp[:, 1].min(); r_h = rp[:, 1].max() - rp[:, 1].min()
    k = r_h / s_h
    q = (sp - [(sp[:, 0].max() + sp[:, 0].min()) / 2, sp[:, 1].min(), (sp[:, 2].max() + sp[:, 2].min()) / 2]) * k
    q += [(rp[:, 0].max() + rp[:, 0].min()) / 2, rp[:, 1].min(), (rp[:, 2].max() + rp[:, 2].min()) / 2]
    print('scale %.3f (height %.3f -> %.3f); width %.3f vs %.3f' % (k, s_h, r_h, np.ptp(q[:, 0]), np.ptp(rp[:, 0])))
    # the three nearest reference vertices of each vertex
    ji = np.zeros((len(q), 4), np.uint16); jw = np.zeros((len(q), 4), np.float32)
    for a in range(0, len(q), 512):
        d = np.linalg.norm(q[a:a + 512, None, :] - rp[None, :, :], axis=2)
        nn = np.argsort(d, axis=1)[:, :3]
        for r, row in enumerate(nn):
            wts = 1.0 / (d[r, row] + 1e-3); wts /= wts.sum()
            acc = {}
            for v, wv in zip(row, wts):
                for jj, ww in zip(rji[v], rjw[v]):
                    if ww > 0: acc[int(jj)] = acc.get(int(jj), 0.0) + ww * wv
            top = sorted(acc.items(), key=lambda kv: -kv[1])[:4]
            tot = sum(w for _, w in top)
            for c, (jj, w) in enumerate(top): ji[a + r, c] = jj; jw[a + r, c] = w / tot
    # a vertex must not follow a bone that is far from it (a cord at the waist that took the weights of a hand): drop the influences of bones farther than
    # a hand's length from the vertex, and if none are left, follow the nearest bone
    ibm = accessor(rj, rb, rj['skins'][0]['inverseBindMatrices']).astype(np.float32)
    joints = rj['skins'][0]['joints']
    bind = np.array([np.linalg.inv(ibm[k].reshape(4, 4).T)[:3, 3] for k in range(len(joints))])
    node_to_k = {n: k for k, n in enumerate(joints)}
    tip = bind.copy()
    for k, n in enumerate(joints):
        kids = [node_to_k[c] for c in rj['nodes'][n].get('children', []) if c in node_to_k]
        if kids: tip[k] = bind[kids[0]]
        else: tip[k] = bind[k] + (bind[k] - bind[node_to_k[next(m for m in joints if n in rj['nodes'][m].get('children', []))]]) * 0.5 if any(n in rj['nodes'][m].get('children', []) for m in joints) else bind[k]
    def seg_dist(pts, a, b):
        ab = b - a; t = np.clip(((pts - a) @ ab) / max(ab @ ab, 1e-9), 0, 1)
        return np.linalg.norm(pts - (a + t[:, None] * ab), axis=1)
    D = np.stack([seg_dist(q, bind[k], tip[k]) for k in range(len(joints))], axis=1)    # vertex -> bone segment distances
    names0 = [rj['nodes'][n].get('name', '') for n in joints]
    cut = 0
    for v in range(len(q)):
        keep = [(int(ji[v, c]), float(jw[v, c])) for c in range(4) if jw[v, c] > 0 and D[v, int(ji[v, c])] <= (0.075 if re.search(r'Arm|Hand', names0[int(ji[v, c])]) else 0.20)]
        if len(keep) < sum(1 for c in range(4) if jw[v, c] > 0): cut += 1
        if not keep: keep = [(int(np.argmin(D[v])), 1.0)]
        tot = sum(w for _, w in keep)
        ji[v] = 0; jw[v] = 0
        for c, (jj, w) in enumerate(keep[:4]): ji[v, c] = jj; jw[v, c] = w / tot
    print('vertices whose far influences were dropped:', cut)
    # nothing in the middle of the body follows an arm (in an A pose the hands hang near the apron or the pockets, and a cord there would stretch from the hand)
    names = [rj['nodes'][n].get('name', '') for n in joints]
    arm = [bool(re.search(r'Arm|Hand|Shoulder', nm)) for nm in names]
    trunk = [k for k, nm in enumerate(names) if re.search(r'Spine|Hips', nm)]
    half = 0.5 * np.ptp(q[:, 0]) * 0.28                      # a bit more than the half width of the chest
    centre = (q[:, 0].max() + q[:, 0].min()) / 2
    moved = 0
    for v in range(len(q)):
        if abs(q[v, 0] - centre) > half: continue
        keep = [(int(ji[v, c]), float(jw[v, c])) for c in range(4) if jw[v, c] > 0 and not arm[int(ji[v, c])]]
        if len(keep) == sum(1 for c in range(4) if jw[v, c] > 0): continue
        if not keep: keep = [(min(trunk, key=lambda k: D[v, k]), 1.0)]
        tot = sum(w for _, w in keep); ji[v] = 0; jw[v] = 0
        for c, (jj, w) in enumerate(keep[:4]): ji[v, c] = jj; jw[v, c] = w / tot
        moved += 1
    print('vertices in the middle of the body taken off the arms:', moved)
    # a new .glb: the reference's skeleton and skin, the unrigged mesh and its texture
    img, mime = image_bytes(sj, sb, None)
    chunks, views, accs = [], [], []

    def add(arr, comp, typ, target=None):
        data = np.ascontiguousarray(arr).tobytes()
        pad = (-sum(len(c) for c in chunks)) % 4
        if pad: chunks.append(b'\0' * pad)
        views.append({'buffer': 0, 'byteOffset': sum(len(c) for c in chunks), 'byteLength': len(data), **({'target': target} if target else {})})
        chunks.append(data)
        accs.append({'bufferView': len(views) - 1, 'componentType': comp, 'count': len(arr), 'type': typ})
        return len(accs) - 1

    a_pos = add(q.astype(np.float32), 5126, 'VEC3', 34962); a_nor = add(sn, 5126, 'VEC3', 34962); a_uv = add(su, 5126, 'VEC2', 34962)
    a_ji = add(ji, 5123, 'VEC4', 34962); a_jw = add(jw, 5126, 'VEC4', 34962); a_idx = add(si, 5125, 'SCALAR', 34963); a_ibm = add(ibm, 5126, 'MAT4')
    accs[a_pos]['min'] = q.min(0).tolist(); accs[a_pos]['max'] = q.max(0).tolist()
    pad = (-sum(len(c) for c in chunks)) % 4
    if pad: chunks.append(b'\0' * pad)
    views.append({'buffer': 0, 'byteOffset': sum(len(c) for c in chunks), 'byteLength': len(img)}); chunks.append(img)
    img_view = len(views) - 1
    j = {k: v for k, v in rj.items() if k not in ('accessors', 'bufferViews', 'buffers', 'meshes', 'materials', 'textures', 'images', 'samplers')}
    j['meshes'] = [{'primitives': [{'attributes': {'POSITION': a_pos, 'NORMAL': a_nor, 'TEXCOORD_0': a_uv, 'JOINTS_0': a_ji, 'WEIGHTS_0': a_jw}, 'indices': a_idx, 'material': 0}]}]
    j['materials'] = [{'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 1}}]
    j['textures'] = [{'source': 0}]; j['images'] = [{'bufferView': img_view, 'mimeType': mime}]
    j['accessors'] = accs; j['bufferViews'] = views
    blob = b''.join(chunks); blob += b'\0' * ((-len(blob)) % 4)
    j['buffers'] = [{'byteLength': len(blob)}]
    j['skins'] = [dict(rj['skins'][0], inverseBindMatrices=a_ibm)]
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
    with open(out, 'wb') as f:
        f.write(b'glTF' + struct.pack('<II', 2, 12 + 8 + len(js) + 8 + len(blob)))
        f.write(struct.pack('<I', len(js)) + b'JSON' + js)
        f.write(struct.pack('<I', len(blob)) + b'BIN\0' + blob)
    print('wrote', out)


if __name__ == '__main__':
    main()
