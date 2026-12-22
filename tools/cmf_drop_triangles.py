#!/usr/bin/env python3
"""Removes triangles (by their number in the index stream) from a .cmf: python3 tools/cmf_drop_triangles.py model.cmf triangles.json [out.cmf]
triangles.json is a list of triangle numbers (see tools/find_stretched.cjs). The vertices stay; the other streams and the textures are kept as they are."""
import sys, json, struct
import numpy as np

src, drop = sys.argv[1], json.load(open(sys.argv[2]))
out = sys.argv[3] if len(sys.argv) > 3 else src
b = open(src, 'rb').read(); n = struct.unpack('<I', b[8:12])[0]; h = json.loads(b[12:12 + n]); d = b[12 + n:]
chunks = []                                                  # (kind, key, bytes) in file order
items = [('s', k, v) for k, v in h['streams'].items()] + [('t', k, v) for k, v in h['textures'].items()]
items.sort(key=lambda e: e[2]['offset'])
for kind, key, v in items: chunks.append((kind, key, bytes(d[v['offset']:v['offset'] + v['length']])))
idx = np.frombuffer([c for c in chunks if c[0] == 's' and c[1] == 'index'][0][2], '<u4').reshape(-1, 3)
keep = np.ones(len(idx), bool); keep[np.array(drop, int)] = False
new = idx[keep].astype('<u4').tobytes()
off = 0; blob = b''
for kind, key, data in chunks:
    if kind == 's' and key == 'index': data = new
    e = h['streams'][key] if kind == 's' else h['textures'][key]
    e['offset'] = off; e['length'] = len(data)
    if kind == 's': e['count'] = len(data) // (4 * e['per'])
    blob += data; off += len(data)
h['nt'] = int(keep.sum())
hdr = json.dumps(h, separators=(',', ':')).encode()
open(out, 'wb').write(b'CMF1' + struct.pack('<II', 1, len(hdr)) + hdr + blob)
print('dropped %d of %d triangles -> %s' % (len(idx) - int(keep.sum()), len(idx), out))
