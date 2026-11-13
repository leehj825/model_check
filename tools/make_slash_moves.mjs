// Adds the slash-while-moving clips to data/anims.js: slashWalk1, slashRun1, slashWalk3 and slashRun3. Each is a slash clip
// (slash1 or slash3) for the pelvis, back, head and arms, with the legs (hips and knees) taken from the walk or run clip, which
// keeps cycling under the slash. Run from the repo root: node tools/make_slash_moves.mjs  (needs the three package).
import fs from 'fs';
import * as THREE from 'three';

const file = 'data/anims.js';
const src = fs.readFileSync(file, 'utf8');
const i = src.indexOf('export default ');
const head = src.slice(0, i);
const anims = JSON.parse(src.slice(i + 15).trim().replace(/;\s*$/, ''));

const LEGS = ['hipL', 'hipR', 'kneeL', 'kneeR'];
const q = (v) => new THREE.Quaternion().setFromEuler(new THREE.Euler(v[0], v[1], v[2], 'XYZ'));

// A bone of a clip at time t (seconds), looping, as a quaternion
function sampleBone(c, bone, t) {
  const u = (t / c.d) - Math.floor(t / c.d);
  const f = u * c.n, k = Math.min(c.n - 1, Math.floor(f)), w = f - k;
  return q(c.t[bone][k]).slerp(q(c.t[bone][k + 1]), w);
}

function combine(slash, move) {
  const s = anims[slash], m = anims[move];
  const out = { d: s.d, n: s.n, loop: false, hit: s.hit, t: {} };
  for (const bone of Object.keys(s.t)) out.t[bone] = [];
  for (let f = 0; f <= s.n; f++) {
    const t = (f / s.n) * s.d;
    for (const bone of Object.keys(s.t)) {
      if (LEGS.includes(bone) && m.t[bone]) {
        const e = new THREE.Euler().setFromQuaternion(sampleBone(m, bone, t), 'XYZ');
        out.t[bone].push([+e.x.toFixed(3), +e.y.toFixed(3), +e.z.toFixed(3)]);
      } else {
        out.t[bone].push(s.t[bone][f]);
      }
    }
  }
  return out;
}

for (const [n, slash] of [[1, 'slash1'], [3, 'slash3']]) {
  anims['slashWalk' + n] = combine(slash, 'walk');
  anims['slashRun' + n] = combine(slash, 'run');
}
fs.writeFileSync(file, head + 'export default ' + JSON.stringify(anims) + ';\n');
console.log('clips:', Object.keys(anims).filter((k) => k.startsWith('slashWalk') || k.startsWith('slashRun')).join(', '));
