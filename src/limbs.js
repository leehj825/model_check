// Resizes a skinned character. A part is a region: a start point, a direction and a rest length, with the skin on it.
//   length: stretches the part along its direction, and carries the parts and skin beyond its far end with it;
//   width / depth / height: scale the skin across the direction (x = side, z = front-back, y = up-down). The skin of the part
//   scales; the skin of other parts does not. Each change fades out just past both ends of the part.
// Parts are either a bone segment (SEGMENTS in rig.js, from a joint to its child joint) or a named region of the body
// (regions() below: neck, head, chest, shoulders, hands, feet), which is placed from the rest joints.
// With all factors at 1 the positions come back unchanged. Factors add up across parts, so a small edit on each of
// two neighbouring parts blends smoothly.
import { BONES, PARENT, SEGMENTS, fingersOf } from './rig.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp01 = t => Math.max(0, Math.min(1, t));
const FADE = 0.25;   // how far past each end of a part its width still reaches, as a share of its length

// The bones below a joint, the joint included
const children = {};
for (const b of Object.keys(PARENT)) (children[PARENT[b]] = children[PARENT[b]] || []).push(b);
const below = b => [b, ...(children[b] || []).flatMap(below)];

// The named regions of the body, placed from the rest joints. top = the height of the head (char.headTop).
// own: the bones whose skin is the part; carry: the bones that move with its far end.
function regions(char) {
  const R = char.joints, top = char.headTop;
  const neckL = 0.25 * (top - R.head[1]);                 // the neck: the lower quarter of the head region
  const out = {
    neck: { origin: R.head, axis: [0, 1, 0], L: neckL, own: ['head'], carry: ['head'] },
    head: { origin: [R.head[0], R.head[1] + neckL, R.head[2]], axis: [0, 1, 0], L: top - R.head[1] - neckL, own: ['head'], carry: [] },
    // the chest's width fades nowhere: its skin is the whole torso, even where the joints are closer than the body is tall
    chest: { origin: R.torso, axis: [0, 1, 0], L: R.head[1] - R.torso[1], own: ['torso', 'head'], carry: ['head'], fadeFree: true },
  };
  for (const s of ['L', 'R']) {
    const sh = R['sh' + s];
    out['shoulder' + s] = { origin: R.head, axis: unit(sub(sh, R.head)), L: Math.hypot(...sub(sh, R.head)), own: ['sh' + s], carry: ['sh' + s, 'el' + s, 'wr' + s] };
    // the hand carries its fingers (when the model has them), and they are its skin as well
    const fingers = fingersOf(s).filter(b => R[b]);
    out['hand' + s] = { origin: R['wr' + s], axis: [0, -1, 0], L: 0.07 * top, own: ['wr' + s, ...fingers], carry: fingers };
    out['foot' + s] = { origin: R['ank' + s], axis: [0, 0, 1], L: 0.14 * top, own: ['ank' + s], carry: [] };
  }
  return out;
}

// edits: { neck: { length, width }, chest: { width, depth }, foot: { length, width, height }, thighL: { length }, ... }
// Names are the regions above or the SEGMENTS in rig.js. A missing factor is 1; depth and height default to width.
// Returns { pos (Float32Array, nv*3), joints ({ bone: [x, y, z] }) } for the edited character.
// The move for a character's rest pose: move(point, w) returns where a point goes, w(set) being how much it belongs to
// a set of bones. Used for skinned vertices (editLimbs) and for rigid meshes (a mesh belongs to the joint it hangs from).
export function makeMover(char, edits = {}) {
  const rest = char.joints, regs = regions(char);
  const parts = Object.entries(edits).map(([name, f]) => {
    let o, a, L, own, carry;
    if (regs[name]) ({ origin: o, axis: a, L, own, carry } = regs[name]);
    else if (SEGMENTS[name]) {
      const c = SEGMENTS[name], p = PARENT[c], d = sub(rest[c], rest[p]);
      o = rest[p]; a = unit(d); L = Math.hypot(d[0], d[1], d[2]); own = [p, c]; carry = below(c).concat(p);
    } else throw new Error(`unknown segment "${name}"`);
    const Wx = f.width ?? 1, Wz = f.depth ?? Wx, Wy = f.height ?? Wx;
    const reach = new Set([...own, ...carry]);                 // the skin that stretches with the part: its own, and what it carries
    return { o, a, L, own: new Set(own), carry: new Set(carry), reach, len: f.length ?? 1, Wx, Wy, Wz, fadeFree: !!(regs[name]?.fadeFree) };
  });

  // Moves one point (a vertex or a joint) by the parts. w(set) says how much the point belongs to a set of bones.
  const move = (point, w) => {
    const out = point.slice();
    for (const s of parts) {
      const rel = sub(point, s.o), t = dot(rel, s.a) / s.L;
      const along = (s.len - 1) * s.L * clamp01(t);                                   // 0 at the near end, full past the far end
      const fade = t < 0 ? 1 + t / FADE : t > 1 ? 1 - (t - 1) / FADE : 1;
      const k = s.fadeFree ? 1 : clamp01(fade);
      const across = dot(rel, s.a);
      const perp = [rel[0] - s.a[0] * across, rel[1] - s.a[1] * across, rel[2] - s.a[2] * across];
      const scaled = [perp[0] * s.Wx, perp[1] * s.Wy, perp[2] * s.Wz];
      const mc = w(s.reach), mo = w(s.own);
      for (let i = 0; i < 3; i++) out[i] += s.a[i] * along * mc + (scaled[i] - perp[i]) * k * mo;
    }
    return out;
  };

  return move;
}

// Returns { pos (Float32Array, nv*3), joints ({ bone: [x, y, z] }) } for the edited character (skinned, see makeMover).
export function editLimbs(char, edits = {}) {
  const rest = char.joints, move = makeMover(char, edits), bones = char.bones || BONES;
  const pos = new Float32Array(char.nv * 3);
  for (let v = 0; v < char.nv; v++) {
    const p = [char.pos[v * 3], char.pos[v * 3 + 1], char.pos[v * 3 + 2]];
    const wt = {};                                                                    // the weight of this vertex on each bone
    for (let k = 0; k < 4; k++) { const w = char.skinWeight[v * 4 + k]; if (w > 0) { const b = bones[char.skinIndex[v * 4 + k]]; wt[b] = (wt[b] || 0) + w; } }
    const w = set => { let s = 0; for (const b of set) s += wt[b] || 0; return Math.min(1, s); };
    const q = move(p, w);
    pos[v * 3] = q[0]; pos[v * 3 + 1] = q[1]; pos[v * 3 + 2] = q[2];
  }

  // the joints move the same way: each one is a point that belongs to itself
  const joints = {};
  for (const b of Object.keys(rest)) joints[b] = move(rest[b], set => (set.has(b) ? 1 : 0));
  return { pos, joints };
}
