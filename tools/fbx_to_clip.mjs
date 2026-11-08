// Turns a Mixamo .fbx animation into a clip in the DW_ANIMS format (13-bone rig, Euler XYZ per frame at 24 fps, plus hipsY / hipsZ).
// Usage: node tools/fbx_to_clip.mjs <file.fbx> <clipName> <out.json>   (needs the three package). Arms and legs are matched by
// direction (no twist); hips, spine and head by orientation. Merge the JSON into data/anims.js and set "hit" and "loop" by hand.
import fs from 'fs';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
const [,, inFile, name, outFile] = process.argv;
const buf = fs.readFileSync(inFile);
const g = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
const B = (n) => g.getObjectByName('mixamorig' + n);
g.updateMatrixWorld(true);
const wq = (o) => o.getWorldQuaternion(new THREE.Quaternion());
const wp = (o) => o.getWorldPosition(new THREE.Vector3());
// rest (bind pose as loaded, before any animation)
const REST = {};
for (const n of ['Hips','Spine1','Head','LeftUpLeg','RightUpLeg','LeftLeg','RightLeg','LeftArm','RightArm','LeftForeArm','RightForeArm','LeftHand','RightHand']) REST[n] = wq(B(n));
if (process.env.SHOWREST) { for (const n in REST) { const e = new THREE.Euler().setFromQuaternion(REST[n]); console.log(n, e.toArray().slice(0,3).map(v=>+v.toFixed(2))); } }
const restHipsY = wp(B('Hips')).y;
const clip = g.animations[0];
const mixer = new THREE.AnimationMixer(g); mixer.clipAction(clip).play();
const d = clip.duration, n = Math.round(d * 24);
// rig rest directions are straight down for limbs, up for spine
const DOWN = new THREE.Vector3(0, -1, 0);
const RIG = {
  hips: null, spine: 'hips', head: 'spine', shoulderL: 'spine', shoulderR: 'spine', elbowL: 'shoulderL', elbowR: 'shoulderR', handL: 'elbowL', handR: 'elbowR',
  hipL: 'hips', hipR: 'hips', kneeL: 'hipL', kneeR: 'hipR',
};
const out = {}; const BONES = Object.keys(RIG).concat(['hipsY', 'hipsZ']); for (const b of BONES) out[b] = [];
const dirOf = (a, b) => wp(B(b)).sub(wp(B(a))).normalize();
const fromTo = (dir) => new THREE.Quaternion().setFromUnitVectors(DOWN, dir);
const hips0 = new THREE.Vector3();
for (let i = 0; i <= n; i++) {
  mixer.setTime(Math.min(d, (i / n) * d)); g.updateMatrixWorld(true);
  const W = {};
  W.hips = wq(B('Hips')).multiply(REST.Hips.clone().invert());
  W.spine = wq(B('Spine1')).multiply(REST.Spine1.clone().invert());
  W.head = wq(B('Head')).multiply(REST.Head.clone().invert());
  for (const s of ['L', 'R']) { const side = s === 'L' ? 'Left' : 'Right';
    W['hip' + s] = fromTo(dirOf(side + 'UpLeg', side + 'Leg'));
    W['knee' + s] = fromTo(dirOf(side + 'Leg', side + 'Foot')); }
  for (const s of ['L', 'R']) {
    const side = s === 'L' ? 'Left' : 'Right';
    W['shoulder' + s] = fromTo(dirOf(side + 'Arm', side + 'ForeArm'));
    W['elbow' + s] = fromTo(dirOf(side + 'ForeArm', side + 'Hand'));
    W['hand' + s] = fromTo(dirOf(side + 'Hand', side + 'HandMiddle1'));
  }
  for (const b of Object.keys(RIG)) {
    const par = RIG[b];
    const local = par ? W[par].clone().invert().multiply(W[b]) : W[b].clone();
    const e = new THREE.Euler().setFromQuaternion(local, 'XYZ');
    out[b].push([+e.x.toFixed(3), +e.y.toFixed(3), +e.z.toFixed(3)]);
  }
  const hp = wp(B('Hips'));
  if (i === 0) hips0.copy(hp);
  out.hipsY.push(+((hp.y / restHipsY) * 0.9).toFixed(3));
  out.hipsZ.push(+(((hp.z - hips0.z) / restHipsY) * 0.9).toFixed(3));
}
const clipOut = { d: +d.toFixed(3), n, loop: false, hit: 0.4, t: out };
fs.writeFileSync(outFile, JSON.stringify({ [name]: clipOut }));
console.log(name, 'd', clipOut.d, 'n', n, 'first', ['hips','spine','shoulderL','hipL','hipsY'].map(b => JSON.stringify(out[b][0])).join(' '));
