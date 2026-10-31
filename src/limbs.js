// Resizes the limbs of a skinned character. A segment (see SEGMENTS in rig.js) runs from its parent joint p to its joint c.
//   length: stretches the segment along its own axis, and carries everything beyond c (the child joints and their skin) with it;
//   width:  scales the skin across the segment's axis, only where the skin belongs to p or c, and fades out past either end.
// The skin on the segment itself is what moves; the skin of other limbs and of the torso is left alone, so the hip width
// does not touch the thigh, and the forearm does not touch the hand except to move it.
// With all factors at 1 the positions come back unchanged.
import { BONES, PARENT, SEGMENTS } from './rig.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp01 = t => Math.max(0, Math.min(1, t));
const FADE = 0.25;   // how far past each end of a segment its width still reaches, as a share of its length

// The bones below a joint, the joint included
const children = {};
for (const b of BONES) if (PARENT[b]) (children[PARENT[b]] = children[PARENT[b]] || []).push(b);
const below = b => [b, ...(children[b] || []).flatMap(below)];

// edits: { thighL: { length: 1.1, width: 0.9 }, upperArmR: { length: 0.95 }, ... } (names from SEGMENTS; missing factors are 1)
// Returns { pos (Float32Array, nv*3), joints ({ bone: [x, y, z] }) } for the edited character.
export function editLimbs(char, edits = {}) {
  const rest = char.joints;
  const segs = Object.entries(edits).map(([name, f]) => {
    const c = SEGMENTS[name];
    if (!c) throw new Error(`unknown segment "${name}"`);
    const p = PARENT[c], d = sub(rest[c], rest[p]), L = Math.hypot(d[0], d[1], d[2]);
    return { c, p, a: unit(d), L, len: f.length ?? 1, wid: f.width ?? 1, carry: new Set(below(c).concat(p)), own: new Set([p, c]) };
  });

  // Moves one point (a vertex or a joint) by the segments. w(set) says how much the point belongs to a set of bones.
  const move = (point, w) => {
    const out = point.slice();
    for (const s of segs) {
      const rel = sub(point, rest[s.p]), t = dot(rel, s.a) / s.L;
      const along = (s.len - 1) * s.L * clamp01(t);                                  // 0 at the parent, full past the far joint
      const across = s.wid - 1;
      const fade = t < 0 ? 1 + t / FADE : t > 1 ? 1 - (t - 1) / FADE : 1;             // 1 across the segment, falling to 0 at both ends
      const k = clamp01(fade);
      const perp = [rel[0] - s.a[0] * dot(rel, s.a), rel[1] - s.a[1] * dot(rel, s.a), rel[2] - s.a[2] * dot(rel, s.a)];
      const mc = w(s.carry), mo = w(s.own);
      for (let i = 0; i < 3; i++) out[i] += s.a[i] * along * mc + perp[i] * across * k * mo;
    }
    return out;
  };

  const pos = new Float32Array(char.nv * 3);
  for (let v = 0; v < char.nv; v++) {
    const p = [char.pos[v * 3], char.pos[v * 3 + 1], char.pos[v * 3 + 2]];
    const wt = {};                                                                    // the weight of this vertex on each bone
    for (let k = 0; k < 4; k++) { const w = char.skinWeight[v * 4 + k]; if (w > 0) { const b = BONES[char.skinIndex[v * 4 + k]]; wt[b] = (wt[b] || 0) + w; } }
    const w = set => { let s = 0; for (const b of set) s += wt[b] || 0; return Math.min(1, s); };
    const q = move(p, w);
    pos[v * 3] = q[0]; pos[v * 3 + 1] = q[1]; pos[v * 3 + 2] = q[2];
  }

  // the joints move the same way: each one is a point that belongs to itself
  const joints = {};
  for (const b of BONES) joints[b] = move(rest[b], set => (set.has(b) ? 1 : 0));
  return { pos, joints };
}
