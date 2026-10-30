// Resizes the limbs of a skinned character, in place of a new mesh. Each segment (see SEGMENTS in rig.js) has two factors:
//   length: stretches the segment along its own axis (the joints further out move with it);
//   width:  scales the rest of the segment across that axis.
// Every vertex is moved through each joint it is weighted to, so the change blends smoothly where two segments meet.
// With all factors at 1 the positions come back unchanged.
import { BONES, PARENT, SEGMENTS } from './rig.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return scale(a, 1 / l); };

// edits: { thighL: { length: 1.1, width: 0.9 }, upperArmR: { length: 0.95 }, ... } (names from SEGMENTS; missing factors are 1)
// Returns { pos (Float32Array, nv*3), joints ({ bone: [x, y, z] }) } for the edited character.
export function editLimbs(char, edits = {}) {
  const len = {}, wid = {};
  for (const [seg, f] of Object.entries(edits)) {
    const joint = SEGMENTS[seg];
    if (!joint) throw new Error(`unknown segment "${seg}"`);
    if (f.length !== undefined) len[joint] = f.length;
    if (f.width !== undefined) wid[joint] = f.width;
  }
  const rest = char.joints;
  const axis = {}, now = {};
  for (const b of BONES) {
    if (!PARENT[b]) { now[b] = rest[b].slice(); continue; }
    const p = PARENT[b];
    axis[b] = unit(sub(rest[b], rest[p]));
    now[b] = add(now[p], scale(sub(rest[b], rest[p]), len[b] ?? 1));   // the joints move down the chain with the lengths
  }

  const pos = new Float32Array(char.nv * 3);
  for (let v = 0; v < char.nv; v++) {
    const p = [char.pos[v * 3], char.pos[v * 3 + 1], char.pos[v * 3 + 2]];
    let out = [0, 0, 0];
    for (let k = 0; k < 4; k++) {
      const w = char.skinWeight[v * 4 + k];
      if (w === 0) continue;
      const b = BONES[char.skinIndex[v * 4 + k]];
      const o = sub(p, rest[b]);                                        // the vertex relative to its joint at rest
      let moved;
      if (!PARENT[b]) moved = o;                                        // the hips have no segment of their own
      else {
        const a = axis[b], along = dot(o, a);
        const perp = sub(o, scale(a, along));
        moved = add(scale(a, along * (len[b] ?? 1)), scale(perp, wid[b] ?? 1));
      }
      out = add(out, scale(add(now[b], moved), w));
    }
    pos[v * 3] = out[0]; pos[v * 3 + 1] = out[1]; pos[v * 3 + 2] = out[2];
  }
  return { pos, joints: now };
}
