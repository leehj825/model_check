// CMF (common model file) v1: a rigged, skinned character in one file, for any game or tool.
// This module has no dependencies, so it can be copied as it is into another project. The format is in docs/CMF.md.
//
// A static mesh (a building or prop) has no skeleton: no bones, joints or skin streams. Its header then has no bones.
//
// File layout: 'CMF1' | u32 version | u32 header length | header (UTF-8 JSON) | binary data
// The header gives the bones, their parents and rest joints, and where each binary stream and texture is (byte offset and
// length from the start of the binary data). All numbers are little-endian.

export const CMF_VERSION = 1;
const MAGIC = 'CMF1';
const STREAMS = {
  position: { type: 'float32', per: 3 },     // vertices, metres
  normal: { type: 'float32', per: 3 },       // unit normals
  uv: { type: 'float32', per: 2 },           // texture coordinates
  skinIndex: { type: 'uint8', per: 4 },      // up to 4 bone indices per vertex (into bones)
  skinWeight: { type: 'float32', per: 4 },   // their weights, summing to 1
  index: { type: 'uint32', per: 3 },         // triangles: 3 vertex indices each
};
const ARRAY = { float32: Float32Array, uint8: Uint8Array, uint32: Uint32Array };

// 'data:image/jpeg;base64,...' -> { mime, bytes }
function fromDataUri(uri) {
  const m = /^data:([^;]+);base64,(.*)$/.exec(uri || '');
  if (!m || !m[2]) return null;
  const s = atob(m[2]), bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return { mime: m[1], bytes };
}
function toDataUri(mime, bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(s)}`;
}

// model: { name, bones: [names], parents: { bone: parent name or null }, joints: { bone: [x, y, z] } (rest, metres),
//          headTop, nv, nt, position, normal, uv, skinIndex, skinWeight, index (the typed arrays above),
//          textures: { base, emissive } (optional data URIs) }
// Returns an ArrayBuffer.
export function encodeCmf(model) {
  const chunks = [];
  let size = 0;
  const place = (bytes) => { const at = size; chunks.push(bytes); size += bytes.byteLength; return at; };
  const streams = {};
  for (const [name, spec] of Object.entries(STREAMS)) {
    const src = model[name];
    if (!src) continue;                        // a static mesh (a prop) has no skin streams
    const data = ARRAY[spec.type].from(src);
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    streams[name] = { type: spec.type, per: spec.per, count: data.length / spec.per, offset: place(bytes.slice()), length: bytes.byteLength };
  }
  const textures = {};
  for (const kind of ['base', 'emissive']) {
    const t = fromDataUri(model.textures && model.textures[kind]);
    if (t) textures[kind] = { mime: t.mime, offset: place(t.bytes), length: t.bytes.byteLength };
  }
  const header = JSON.stringify({
    format: 'cmf', version: CMF_VERSION, name: model.name, nv: model.nv, nt: model.nt, headTop: model.headTop,
    bones: model.bones, parents: model.parents, joints: model.joints, streams, textures,
  });
  const headerBytes = new TextEncoder().encode(header);
  const head = new ArrayBuffer(12 + headerBytes.byteLength);
  const dv = new DataView(head);
  for (let i = 0; i < 4; i++) dv.setUint8(i, MAGIC.charCodeAt(i));
  dv.setUint32(4, CMF_VERSION, true);
  dv.setUint32(8, headerBytes.byteLength, true);
  new Uint8Array(head, 12).set(headerBytes);
  const out = new Uint8Array(head.byteLength + size);
  out.set(new Uint8Array(head), 0);
  let at = head.byteLength;
  for (const c of chunks) { out.set(c, at); at += c.byteLength; }
  return out.buffer;
}

// buffer: an ArrayBuffer of a .cmf file. Returns the model (the same fields as encodeCmf takes, with typed arrays, and the
// textures as data URIs).
export function decodeCmf(buffer) {
  if (buffer.byteLength < 12) throw new Error(`not a .cmf file: only ${buffer.byteLength} bytes`);
  const dv = new DataView(buffer);
  for (let i = 0; i < 4; i++) if (dv.getUint8(i) !== MAGIC.charCodeAt(i)) throw new Error('not a .cmf file');
  const version = dv.getUint32(4, true);
  if (version > CMF_VERSION) throw new Error(`.cmf version ${version} is newer than this library (${CMF_VERSION})`);
  const headerLen = dv.getUint32(8, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 12, headerLen)));
  const base = 12 + headerLen;
  const model = { name: header.name, nv: header.nv, nt: header.nt, headTop: header.headTop, bones: header.bones, parents: header.parents, joints: header.joints, textures: {} };
  if (header.weapon) model.weapon = header.weapon;   // a weapon: how the hands hold it (tools/weapons_to_cmf.py)
  if (header.parts) { model.parts = header.parts; model.vehicle = header.vehicle; }   // a vehicle: its wheels are parts of the index stream (tools/vehicle_to_cmf.py)
  for (const [name, s] of Object.entries(header.streams)) {
    const Type = ARRAY[s.type];
    model[name] = Type.from(new Type(buffer.slice(base + s.offset, base + s.offset + s.length)));
  }
  for (const [kind, t] of Object.entries(header.textures || {})) {
    const bytes = new Uint8Array(buffer, base + t.offset, t.length);
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    model.textures[kind] = `data:${t.mime};base64,${btoa(s)}`;
  }
  return model;
}

// A decoded .cmf as the data layout of a custom mesh (quantised as tools/convert_glb.py writes it), so the same loader and
// rig can use it. key: the name the character is looked up by. Returns { meta: { [key]: ... }, bones, bin } where bin is base64.
export function cmfToDataset(model, key = model.name) {
  const nv = model.nv, nt = model.nt;
  const pos = model.position, nor = model.normal, uv = model.uv;
  const pmin = [0, 1, 2].map(k => { let m = Infinity; for (let i = 0; i < nv; i++) m = Math.min(m, pos[i * 3 + k]); return m; });
  const prange = [0, 1, 2].map(k => { let M = -Infinity; for (let i = 0; i < nv; i++) M = Math.max(M, pos[i * 3 + k]); return Math.max(M - pmin[k], 1e-6); });
  const pq = new Uint16Array(nv * 3), uq = new Uint16Array(nv * 2), nq = new Int8Array(nv * 3), iq = new Uint8Array(nv * 4), wq = new Uint8Array(nv * 4);
  for (let i = 0; i < nv; i++) {
    for (let k = 0; k < 3; k++) { pq[i * 3 + k] = Math.round((pos[i * 3 + k] - pmin[k]) / prange[k] * 65535); nq[i * 3 + k] = Math.round(nor[i * 3 + k] * 127); }
    uq[i * 2] = Math.round(Math.min(1, Math.max(0, uv[i * 2])) * 65535); uq[i * 2 + 1] = Math.round(Math.min(1, Math.max(0, uv[i * 2 + 1])) * 65535);
    let sum = 0;
    for (let q = 0; q < 4; q++) { iq[i * 4 + q] = model.skinIndex[i * 4 + q]; wq[i * 4 + q] = Math.round(model.skinWeight[i * 4 + q] * 255); sum += wq[i * 4 + q]; }
    wq[i * 4] += 255 - sum;
  }
  const tq = Uint16Array.from(model.index);
  const parts = [pq, uq, nq, iq, wq, tq].map(a => new Uint8Array(a.buffer));
  const lens = parts.map(p => p.byteLength);
  const raw = new Uint8Array(lens.reduce((a, b) => a + b, 0));
  let off = 0; for (const p of parts) { raw.set(p, off); off += p.byteLength; }
  let s = '';
  for (let i = 0; i < raw.length; i += 0x8000) s += String.fromCharCode.apply(null, raw.subarray(i, i + 0x8000));
  const joints = Object.fromEntries(model.bones.map(b => [b, model.joints[b]]));
  const meta = {
    headTop: model.headTop, nv, nt, pmin, prange, joints, tilt: { L: [0, 0, 0], R: [0, 0, 0] }, offset: 0, lens,
    base: model.textures?.base || '', emissive: model.textures?.emissive || '',
  };
  return { meta: { [key]: meta }, bones: model.bones, bin: btoa(s) };
}
