// Ships: a .glb with its parts as separate meshes (each part a node, one shared texture). Read in the browser (no three.js
// needed here): every part comes out with its positions in the ship's own space, its normals, UVs and indices.
import { parseGlb, accessor } from './glb.js';

// 4x4 matrices, column-major (as glTF writes them)
const identity = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function mul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
function fromTRS(t, q, s) {
  const [x, y, z, w] = q;
  const xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z;
  return [
    (1 - 2 * (yy + zz)) * s[0], 2 * (xy + wz) * s[0], 2 * (xz - wy) * s[0], 0,
    2 * (xy - wz) * s[1], (1 - 2 * (xx + zz)) * s[1], 2 * (yz + wx) * s[1], 0,
    2 * (xz + wy) * s[2], 2 * (yz - wx) * s[2], (1 - 2 * (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
}
const applyPoint = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const applyDir = (m, p) => { const v = [m[0] * p[0] + m[4] * p[1] + m[8] * p[2], m[1] * p[0] + m[5] * p[1] + m[9] * p[2], m[2] * p[0] + m[6] * p[1] + m[10] * p[2]]; const l = Math.hypot(...v) || 1; return v.map(x => x / l); };

// The ship's parts, from a .glb (an ArrayBuffer). Returns { name, parts: [{ name, position, normal, uv, index, size }], texture }
// The ship is scaled so its longest side is `length` metres (8 by default), centred on x and z, with its lowest point at y = 0.
export function parseShip(buffer, name, length = 8) {
  const g = parseGlb(buffer), j = g.json;
  const worldOf = new Array(j.nodes.length);
  const visit = (i, parent) => {
    const n = j.nodes[i];
    const local = n.matrix || fromTRS(n.translation || [0, 0, 0], n.rotation || [0, 0, 0, 1], n.scale || [1, 1, 1]);
    worldOf[i] = parent ? mul(parent, local) : local;
    for (const c of n.children || []) visit(c, worldOf[i]);
  };
  for (const r of j.scenes[j.scene || 0].nodes) visit(r, null);

  const raw = [];
  j.nodes.forEach((n, i) => {
    if (n.mesh === undefined) return;
    const m = worldOf[i], pos = [], nor = [], uv = [], idx = [];
    let base = 0;
    for (const pr of j.meshes[n.mesh].primitives) {
      const P = accessor(g, pr.attributes.POSITION), N = pr.attributes.NORMAL !== undefined ? accessor(g, pr.attributes.NORMAL) : null;
      const U = pr.attributes.TEXCOORD_0 !== undefined ? accessor(g, pr.attributes.TEXCOORD_0) : null;
      for (let v = 0; v < P.count; v++) {
        const p = applyPoint(m, [P.data[v * 3], P.data[v * 3 + 1], P.data[v * 3 + 2]]);
        pos.push(...p);
        const nv = N ? applyDir(m, [N.data[v * 3], N.data[v * 3 + 1], N.data[v * 3 + 2]]) : [0, 1, 0];
        nor.push(...nv);
        uv.push(U ? U.data[v * 2] : 0, U ? U.data[v * 2 + 1] : 0);
      }
      const I = pr.indices !== undefined ? accessor(g, pr.indices).data : Float64Array.from({ length: P.count }, (_, k) => k);
      for (const k of I) idx.push(k + base);
      base += P.count;
    }
    raw.push({ name: n.name || `part ${raw.length + 1}`, pos, nor, uv, idx });
  });

  // the whole ship's box, to scale and centre it
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of raw) for (let k = 0; k < p.pos.length; k += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p.pos[k + a]); hi[a] = Math.max(hi[a], p.pos[k + a]); }
  const s = length / Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-9);
  const cx = (lo[0] + hi[0]) / 2, cz = (lo[2] + hi[2]) / 2, cy = lo[1];
  const parts = raw.map((p, k) => {
    const n = p.pos.length / 3;
    const position = new Float32Array(n * 3), normal = new Float32Array(n * 3);
    for (let v = 0; v < n; v++) {
      position[v * 3] = (p.pos[v * 3] - cx) * s; position[v * 3 + 1] = (p.pos[v * 3 + 1] - cy) * s; position[v * 3 + 2] = (p.pos[v * 3 + 2] - cz) * s;
      normal.set(p.nor.slice(v * 3, v * 3 + 3), v * 3);
    }
    const size = [0, 1, 2].map(a => { let l = Infinity, h = -Infinity; for (let v = 0; v < n; v++) { l = Math.min(l, position[v * 3 + a]); h = Math.max(h, position[v * 3 + a]); } return +(h - l).toFixed(2); });
    return { id: k, name: p.name, position, normal, uv: Float32Array.from(p.uv), index: Uint32Array.from(p.idx), size };
  });

  // the one texture the parts share
  let texture = null;
  const img = j.images && j.images[0];
  if (img && img.bufferView !== undefined) {
    const view = j.bufferViews[img.bufferView];
    const bytes = g.bin.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength);
    let text = '';
    for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    texture = `data:${img.mimeType || 'image/png'};base64,${btoa(text)}`;
  }
  return { name, parts, texture, size: [0, 1, 2].map(a => +((hi[a] - lo[a]) * s).toFixed(2)) };
}

// The parts a ship starts with: every part shown, where the .glb puts it. Each entry: { id, src (index into ship.parts), name, visible, offset }
// names: optional, by the part's name in the .glb (see data/ships/part_names.js); the rest are called "Part N"
export function startParts(ship, names = {}) {
  return ship.parts.map((p, i) => ({ id: 'p' + i, src: i, name: names[p.name] || `Part ${i + 1}`, visible: true, offset: [0, 0, 0] }));
}

// The axis along the ship's length (0 for x, 2 for z): where a copied part is nudged to
export function longAxis(ship) {
  return ship.size[0] >= ship.size[2] ? 0 : 2;
}

// The shown parts as one static model (a .cmf prop): their vertices moved by their offsets, indices joined. null when none is shown.
export function mergeParts(ship, entries) {
  const shown = entries.filter(e => e.visible);
  if (!shown.length) return null;
  let nv = 0, ni = 0;
  for (const e of shown) { nv += ship.parts[e.src].position.length / 3; ni += ship.parts[e.src].index.length; }
  const position = new Float32Array(nv * 3), normal = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), index = new Uint32Array(ni);
  let v0 = 0, i0 = 0;
  for (const e of shown) {
    const s = ship.parts[e.src], n = s.position.length / 3;
    for (let v = 0; v < n; v++) for (let a = 0; a < 3; a++) {
      position[(v0 + v) * 3 + a] = s.position[v * 3 + a] + e.offset[a];
      normal[(v0 + v) * 3 + a] = s.normal[v * 3 + a];
    }
    uv.set(s.uv.subarray(0, n * 2), v0 * 2);
    for (let k = 0; k < s.index.length; k++) index[i0 + k] = s.index[k] + v0;
    v0 += n; i0 += s.index.length;
  }
  return { name: ship.name, nv, nt: ni / 3, position, normal, uv, index, textures: { base: ship.texture } };
}
