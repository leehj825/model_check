// Converts a skinned .glb (a Mixamo-style skeleton) into the custom-mesh data layout, in the browser. This is the same conversion
// as tools/convert_glb.py: the bones are mapped onto the rig (rig.js), the arms are turned to hang and the legs straightened,
// the mesh is scaled to a height with its feet on the floor, and the skin and texture are quantised into one base64 'bin'.
import { BONES, FINGERS, FINGER_BONES } from './rig.js';

const JOINT_SOURCE = {
  hips: 'Hips', torso: 'Spine', head: 'Neck',
  hipL: 'LeftUpLeg', kneeL: 'LeftLeg', ankL: 'LeftFoot', shL: 'LeftArm', elL: 'LeftForeArm', wrL: 'LeftHand',
  hipR: 'RightUpLeg', kneeR: 'RightLeg', ankR: 'RightFoot', shR: 'RightArm', elR: 'RightForeArm', wrR: 'RightHand',
};
const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const ARRAY = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };

// The rig's bone for a Mixamo joint name, or null (the same mapping as bone_of in the converter)
export function boneOf(name) {
  let n = name.replace('mixamorig:', '');
  const side = n.startsWith('Left') ? 'L' : n.startsWith('Right') ? 'R' : '';
  if (side) n = n.slice(side === 'L' ? 4 : 5);
  if (n.startsWith('Hand') && n !== 'Hand') {
    for (const f of FINGERS) {
      const cap = f[0].toUpperCase() + f.slice(1);
      if (n.startsWith('Hand' + cap)) {
        const d = n[('Hand' + cap).length];
        if (d >= '0' && d <= '9') return f + side + Math.min(+d, 3);
      }
    }
  }
  if (n === 'Hips') return 'hips';
  if (n.startsWith('Spine') || n === 'Shoulder') return 'torso';
  if (n === 'Neck' || n === 'Head' || n === 'HeadTop_End') return 'head';
  if (n === 'Arm') return 'sh' + side;
  if (n === 'ForeArm') return 'el' + side;
  if (n === 'Hand' || (n.startsWith('Hand') && n[4] >= 'A' && n[4] <= 'Z')) return 'wr' + side;
  if (n === 'UpLeg') return 'hip' + side;
  if (n === 'Leg') return 'knee' + side;
  if (n === 'Foot' || n === 'ToeBase' || n === 'Toe_End') return 'ank' + side;
  return null;
}

// Mixamo joint name for a finger bone, e.g. 'indexL2' -> 'LeftHandIndex2'
function fingerSource(bone) {
  const f = bone.slice(0, -2), k = bone.slice(-1), side = bone[bone.length - 2];
  return (side === 'L' ? 'Left' : 'Right') + 'Hand' + f[0].toUpperCase() + f.slice(1) + k;
}

// Reads a .glb: its JSON and its binary chunk
export function parseGlb(buffer) {
  const dv = new DataView(buffer);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a binary .glb file');
  const jsonLen = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLen)));
  const binStart = 20 + jsonLen;
  const bin = binStart + 8 <= buffer.byteLength ? new Uint8Array(buffer, binStart + 8, dv.getUint32(binStart, true)) : new Uint8Array(0);
  return { json, bin };
}

// Typed array and component count of an accessor (normalised integers are returned as 0..1 floats)
export function accessor(gltf, i) {
  const a = gltf.json.accessors[i], view = gltf.json.bufferViews[a.bufferView], n = COMPONENTS[a.type];
  const Type = ARRAY[a.componentType], size = Type.BYTES_PER_ELEMENT;
  const stride = view.byteStride || n * size;
  const start = (view.byteOffset || 0) + (a.byteOffset || 0);
  const out = new Float64Array(a.count * n);
  const dv = new DataView(gltf.bin.buffer, gltf.bin.byteOffset, gltf.bin.byteLength);
  const read = { 5120: (o) => dv.getInt8(o), 5121: (o) => dv.getUint8(o), 5122: (o) => dv.getInt16(o, true), 5123: (o) => dv.getUint16(o, true),
    5125: (o) => dv.getUint32(o, true), 5126: (o) => dv.getFloat32(o, true) }[a.componentType];
  const norm = a.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType] : 0;
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) {
    const v = read(start + k * stride + c * size);
    out[k * n + c] = norm ? v / norm : v;
  }
  return { data: out, count: a.count, n };
}

// Rotation of a point about the z axis through origin o (the arms are turned in the xy plane)
function rotZ(p, o, a) {
  const c = Math.cos(a), s = Math.sin(a), dx = p[0] - o[0], dy = p[1] - o[1];
  return [o[0] + c * dx - s * dy, o[1] + s * dx + c * dy, p[2]];
}
// The 3x3 rotation (row-major, 9 numbers) that turns unit vector a onto unit vector b
function rotBetween(a, b) {
  const v = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2], s2 = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
  if (s2 < 1e-18) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const K = [0, -v[2], v[1], v[2], 0, -v[0], -v[1], v[0], 0];
  const K2 = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) K2[i * 3 + j] += K[i * 3 + k] * K[k * 3 + j];
  return K.map((x, i) => (i % 4 === 0 ? 1 : 0) + x + K2[i] * ((1 - c) / s2));
}
const apply3 = (R, p) => [R[0] * p[0] + R[1] * p[1] + R[2] * p[2], R[3] * p[0] + R[4] * p[1] + R[5] * p[2], R[6] * p[0] + R[7] * p[1] + R[8] * p[2]];

// Converts a .glb (an ArrayBuffer) to the custom-mesh dataset { meta: { [name]: ... }, bones, bin }.
// options: height (metres, feet to the top of the head), yaw (degrees about the vertical axis first), texture ({ encode(blob, size),
// blank(size, grey) } giving JPEG data URIs: the browser's jpegTexture and blankTexture below; without it the textures are left out).
export async function convertGlb(buffer, name, { height = 1.8, yaw = 0, texture = null, size = 512 } = {}) {
  const gltf = parseGlb(buffer);
  const j = gltf.json;
  const skin = j.skins && j.skins[0];
  if (!skin) throw new Error('the model has no skeleton: it needs a rigged (skinned) .glb');
  const names = skin.joints.map(x => (j.nodes[x].name || '').replace('mixamorig:', ''));
  const fingerNames = names.some(n => /^(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)\d/.test(n));
  const ALL = fingerNames ? BONES.concat(FINGER_BONES) : BONES;

  // joint rest positions: the bind-pose origin of each joint, -R^T t of its inverse bind matrix
  const ibm = accessor(gltf, skin.inverseBindMatrices).data;
  const jpos = {};
  skin.joints.forEach((node, k) => {
    const m = ibm.subarray(k * 16, k * 16 + 16);   // column-major: m[col*4 + row]
    const R = [[m[0], m[4], m[8]], [m[1], m[5], m[9]], [m[2], m[6], m[10]]];       // R[row][col] transposed
    const t = [m[12], m[13], m[14]];
    jpos[names[k]] = [0, 1, 2].map(i => -(R[0][i] * t[0] + R[1][i] * t[1] + R[2][i] * t[2]));
  });
  const jmap = names.map(boneOf);
  const yawR = yaw ? (() => { const t = yaw * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); return [c, 0, s, 0, 1, 0, -s, 0, c]; })() : null;
  if (yawR) for (const k of Object.keys(jpos)) jpos[k] = apply3(yawR, jpos[k]);   // the mesh is turned below, with the joints

  // the mesh: every primitive, joined
  const P = [], N = [], U = [], I = [], SI = [], SW = [];
  let base = 0;
  for (const mesh of j.meshes) for (const pr of mesh.primitives) {
    const a = pr.attributes;
    const p = accessor(gltf, a.POSITION), nn = accessor(gltf, a.NORMAL), uv = accessor(gltf, a.TEXCOORD_0);
    const ji = accessor(gltf, a.JOINTS_0), jw = accessor(gltf, a.WEIGHTS_0);
    P.push(p.data); N.push(nn.data); U.push(uv.data);
    SI.push(ji.data); SW.push(jw.data);
    const ix = accessor(gltf, pr.indices).data;
    for (const v of ix) I.push(v + base);
    base += p.count;
  }
  const vcount = base;
  if (vcount > 65535) throw new Error(`${vcount} vertices: more than the 65535 the rig can index`);
  const pos = new Float64Array(vcount * 3), nor = new Float64Array(vcount * 3), uv = new Float64Array(vcount * 2);
  const idx = Uint32Array.from(I);
  let o3 = 0, o2 = 0;
  for (let k = 0; k < P.length; k++) {
    pos.set(P[k], o3); nor.set(N[k], o3); uv.set(U[k], o2);
    o3 += P[k].length; o2 += U[k].length;
  }
  if (yawR) for (let i = 0; i < vcount; i++) {
    pos.set(apply3(yawR, [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]), i * 3);
    nor.set(apply3(yawR, [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]]), i * 3);
  }
  // the per-vertex influences in the rig's bones, merged and largest first (4 each)
  const si = new Int32Array(vcount * 4), sw = new Float64Array(vcount * 4);
  const joints4 = [], weights4 = [];
  let vi = 0;
  for (let k = 0; k < P.length; k++) {
    const ji = SI[k], jw = SW[k], count = P[k].length / 3;
    for (let v = 0; v < count; v++, vi++) {
      joints4.length = 0; weights4.length = 0;
      for (let q = 0; q < 4; q++) joints4.push(ji[v * 4 + q]), weights4.push(jw[v * 4 + q]);
      const acc = new Map();
      for (let q = 0; q < 4; q++) {
        const bone = jmap[joints4[q]];
        const b = bone ? ALL.indexOf(bone) : -1;
        if (b >= 0 && weights4[q] > 0) acc.set(b, (acc.get(b) || 0) + weights4[q]);
      }
      if (!acc.size) acc.set(ALL.indexOf('hips'), 1);
      const top = [...acc.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4);
      let total = 0; for (const [, w] of top) total += w;
      top.forEach(([b, w], q) => { si[vi * 4 + q] = b; sw[vi * 4 + q] = w / Math.max(total, 1e-9); });
    }
  }
  const J = {};
  for (const b of ALL) {
    const src = JOINT_SOURCE[b] || (FINGER_BONES.includes(b) ? fingerSource(b) : null);
    if (src && jpos[src]) J[b] = jpos[src].slice();
  }
  for (const b of BONES) if (!J[b]) throw new Error(`the model has no ${JOINT_SOURCE[b]} joint`);

  // the arms hang straight down from their shoulders, and the legs straight down from their hips
  const wsum = (bones) => { const ids = bones.map(b => ALL.indexOf(b)).filter(i => i >= 0); const w = new Float64Array(vcount); for (let v = 0; v < vcount; v++) for (let q = 0; q < 4; q++) if (ids.includes(si[v * 4 + q])) w[v] += sw[v * 4 + q]; return w; };
  for (const side of ['L', 'R']) {
    const S = J['sh' + side], v = [J['wr' + side][0] - S[0], J['wr' + side][1] - S[1]];
    let a = -Math.PI / 2 - Math.atan2(v[1], v[0]); a = ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    const arm = ['sh' + side, 'el' + side, 'wr' + side, ...FINGER_BONES.filter(b => b[b.length - 2] === side)];
    const wa = wsum(arm);
    for (let i = 0; i < vcount; i++) {
      if (!wa[i]) continue;
      const p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], r = rotZ(p, S, a);
      const n = [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]], c = Math.cos(a), s = Math.sin(a);
      const rn = [c * n[0] - s * n[1], s * n[0] + c * n[1], n[2]];
      for (let k = 0; k < 3; k++) { pos[i * 3 + k] += wa[i] * (r[k] - p[k]); nor[i * 3 + k] += wa[i] * (rn[k] - n[k]); }
    }
    for (const b of arm.slice(1)) if (J[b]) J[b] = rotZ(J[b], S, a);
  }
  for (const side of ['L', 'R']) {
    const hip = J['hip' + side], d = [J['ank' + side][0] - hip[0], J['ank' + side][1] - hip[1], J['ank' + side][2] - hip[2]];
    const L = Math.hypot(...d);
    if (L < 1e-9) continue;
    const R = rotBetween(d.map(x => x / L), [0, -1, 0]);
    const wa = wsum(['hip' + side, 'knee' + side, 'ank' + side]);
    for (let i = 0; i < vcount; i++) {
      if (!wa[i]) continue;
      const p = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], q = apply3(R, [p[0] - hip[0], p[1] - hip[1], p[2] - hip[2]]);
      const r = [q[0] + hip[0], q[1] + hip[1], q[2] + hip[2]];
      const n = [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]], rn = apply3(R, n);
      for (let k = 0; k < 3; k++) { pos[i * 3 + k] += wa[i] * (r[k] - p[k]); nor[i * 3 + k] += wa[i] * (rn[k] - n[k]); }
    }
    for (const b of ['knee' + side, 'ank' + side]) {
      const q = apply3(R, [J[b][0] - hip[0], J[b][1] - hip[1], J[b][2] - hip[2]]);
      J[b] = [q[0] + hip[0], q[1] + hip[1], q[2] + hip[2]];
    }
  }

  // the centre on the hips, the feet at y = 0, and the height
  let ymin = Infinity, ymax = -Infinity;
  for (let i = 0; i < vcount; i++) { ymin = Math.min(ymin, pos[i * 3 + 1]); ymax = Math.max(ymax, pos[i * 3 + 1]); }
  const sc = height / (ymax - ymin), cx = J.hips[0], cz = J.hips[2];
  const X = (p) => [(p[0] - cx) * sc, (p[1] - ymin) * sc, (p[2] - cz) * sc];
  for (let i = 0; i < vcount; i++) { pos.set(X([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]), i * 3); }
  for (const b of Object.keys(J)) J[b] = X(J[b]);
  for (let i = 0; i < vcount; i++) {
    const n = [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]], l = Math.hypot(...n) || 1;
    nor[i * 3] = n[0] / l; nor[i * 3 + 1] = n[1] / l; nor[i * 3 + 2] = n[2] / l;
  }
  let headTop = -Infinity;
  for (let i = 0; i < vcount; i++) headTop = Math.max(headTop, pos[i * 3 + 1]);

  // quantise: positions over their box, normals and UVs, weights to sum to 255, indices
  const pmin = [0, 1, 2].map(k => { let m = Infinity; for (let i = 0; i < vcount; i++) m = Math.min(m, pos[i * 3 + k]); return m; });
  const prange = [0, 1, 2].map(k => { let M = -Infinity; for (let i = 0; i < vcount; i++) M = Math.max(M, pos[i * 3 + k]); return Math.max(M - pmin[k], 1e-6); });
  const pq = new Uint16Array(vcount * 3), uq = new Uint16Array(vcount * 2), nq = new Int8Array(vcount * 3), iq = new Uint8Array(vcount * 4), wq = new Uint8Array(vcount * 4);
  for (let i = 0; i < vcount; i++) {
    for (let k = 0; k < 3; k++) { pq[i * 3 + k] = Math.round((pos[i * 3 + k] - pmin[k]) / prange[k] * 65535); nq[i * 3 + k] = Math.round(nor[i * 3 + k] * 127); }
    uq[i * 2] = Math.round(Math.min(1, Math.max(0, uv[i * 2])) * 65535); uq[i * 2 + 1] = Math.round(Math.min(1, Math.max(0, uv[i * 2 + 1])) * 65535);
    let sum = 0;
    for (let q = 0; q < 4; q++) { iq[i * 4 + q] = si[i * 4 + q]; wq[i * 4 + q] = Math.round(sw[i * 4 + q] * 255); sum += wq[i * 4 + q]; }
    wq[i * 4] += 255 - sum;
  }
  const tq = Uint16Array.from(idx);
  const parts = [pq, uq, nq, iq, wq, tq].map(a => new Uint8Array(a.buffer));
  const lens = parts.map(p => p.byteLength);
  const raw = new Uint8Array(lens.reduce((a, b) => a + b, 0));
  let off = 0; for (const p of parts) { raw.set(p, off); off += p.byteLength; }

  // textures: the base colour, and the emissive map (black when the model has none)
  const material = (j.materials && j.materials[0]) || {};
  const pbr = material.pbrMetallicRoughness || {};
  const imageUri = async (ref) => {
    if (!texture || !ref) return null;
    const img = j.images[j.textures[ref.index].source], view = j.bufferViews[img.bufferView];
    const blob = new Blob([gltf.bin.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength)], { type: img.mimeType || 'image/png' });
    return texture.encode(blob, size);
  };
  const baseUri = (await imageUri(pbr.baseColorTexture)) || (texture ? texture.blank(size, 200) : '');
  const emissive = (await imageUri(material.emissiveTexture)) || (texture ? texture.blank(size, 0) : '');

  const meta = {
    headTop: Math.round(headTop * 1e4) / 1e4, nv: vcount, nt: idx.length / 3,
    pmin: pmin.map(v => Math.round(v * 1e6) / 1e6), prange: prange.map(v => Math.round(v * 1e6) / 1e6),
    joints: Object.fromEntries(ALL.map(b => [b, J[b].map(v => Math.round(v * 1e4) / 1e4)])),
    tilt: { L: [0, 0, 0], R: [0, 0, 0] }, offset: 0, lens, base: baseUri, emissive,
  };
  return { meta: { [name]: meta }, bones: ALL, bin: bytesToBase64(raw) };
}

function bytesToBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

// Browser texture encoder: the image (a blob) drawn at size x size, as a JPEG data URI
export async function jpegTexture(blob, size = 512) {
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  c.getContext('2d').drawImage(bmp, 0, 0, size, size);
  return c.toDataURL('image/jpeg', 0.84);
}

// Browser: a plain JPEG of one grey level (the base colour when a model has no texture; grey 0 is the emissive map of no glow)
export function blankTexture(size, grey) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = `rgb(${grey},${grey},${grey})`; ctx.fillRect(0, 0, size, size);
  return c.toDataURL('image/jpeg', 0.84);
}
