// Decodes the baked character data (data/characters/*.js, data/nexus/models.js) into typed arrays.
// The layout is Nexus's js/models_data.js: one base64 'bin' holds every character, and meta[name] says where its
// slices are and how to undo the quantising. Nothing here needs three.js, so the output can feed any renderer.
import { BONES } from './rig.js';

const bytesOf = b64 => {
  const s = atob(b64), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
};

// Returns the names of the characters in a dataset: { meta, bones, bin }
export const kinds = data => Object.keys(data.meta);

// Decodes one character. Returns plain arrays and typed arrays:
//   pos (nv*3, metres), uv (nv*2), nor (nv*3, unit), skinIndex (nv*4, indices into BONES), skinWeight (nv*4, sums to 1),
//   index (nt*3), joints ({ bone: [x, y, z] } in the rest pose), tilt, headTop, base, emissive (data URIs)
export function decode(data, kind) {
  const m = data.meta[kind];
  if (!m) throw new Error(`no character "${kind}" in this dataset`);
  const b = bytesOf(data.bin);
  let o = m.offset;
  const slice = len => { const s = b.slice(o, o + len); o += len; return s.buffer; };   // typed views need aligned copies
  const pq = new Uint16Array(slice(m.lens[0])), uq = new Uint16Array(slice(m.lens[1])), nq = new Int8Array(slice(m.lens[2]));
  const iq = new Uint8Array(slice(m.lens[3])), wq = new Uint8Array(slice(m.lens[4])), tq = new Uint16Array(slice(m.lens[5]));
  const nv = m.nv;
  const pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), nor = new Float32Array(nv * 3), wt = new Float32Array(nv * 4);
  for (let i = 0; i < nv; i++) {
    for (let k = 0; k < 3; k++) {
      pos[i * 3 + k] = m.pmin[k] + pq[i * 3 + k] / 65535 * m.prange[k];
      nor[i * 3 + k] = nq[i * 3 + k] / 127;
    }
    uv[i * 2] = uq[i * 2] / 65535; uv[i * 2 + 1] = uq[i * 2 + 1] / 65535;
    let sum = 0;
    for (let k = 0; k < 4; k++) { wt[i * 4 + k] = wq[i * 4 + k] / 255; sum += wt[i * 4 + k]; }
    if (sum > 0) for (let k = 0; k < 4; k++) wt[i * 4 + k] /= sum;
  }
  return {
    name: kind, bones: data.bones || BONES, nv, nt: m.nt, pos, uv, nor, skinIndex: iq, skinWeight: wt, index: tq,
    joints: m.joints, tilt: m.tilt, headTop: m.headTop, base: m.base, emissive: m.emissive,
  };
}

// The rest-pose joints of a character as { bone: [x, y, z] }, for the rig's joint positions
export const restJoints = (data, kind) => data.meta[kind].joints;
