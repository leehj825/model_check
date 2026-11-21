// Converts a whole folder of Mixamo .fbx animations into one clip file in the DW_ANIMS format (13-bone rig, Euler XYZ per frame at
// 24 fps, plus hipsY / hipsZ), using the same retargeting as tools/fbx_to_clip.mjs. A map file says which .fbx becomes which clip.
//
//   node tools/fbx_pack_to_anims.mjs <fbx root folder> tools/gun_clips.json data/anims_guns.js
//
// map file: [{ "file": "pistol/pistol idle.fbx", "name": "pistolIdle", "loop": true, "hit": 0 }, ...]
//   loop: true / false, or "auto" (loops when the last frame matches the first)
//   inPlace: false keeps the forward travel in hipsZ (a fall); by default it is taken out, like every clip in anims.js, so the game moves the body
//   hit:  seconds into the clip where the move lands (a shot, a footfall); "auto" finds the biggest upper-body kick
// Needs the three package (npm i three). Besides the usual d / n / loop / hit / t, every clip gets
//   root: [sideways, forward, turn] = how far the hips travel over the clip in metres (+ = to the character's left / forward)
//         and degrees (+ = turning left), so a game can match playback speed to its walking speed and tell strafes apart.
import fs from 'fs';
import path from 'path';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

const [,, root, mapFile, outFile] = process.argv;
if (!root || !mapFile || !outFile) { console.error('usage: node tools/fbx_pack_to_anims.mjs <fbx root> <map.json> <out.js>'); process.exit(1); }
const map = JSON.parse(fs.readFileSync(mapFile, 'utf8'));

const DOWN = new THREE.Vector3(0, -1, 0);
const RIG = { hips: null, spine: 'hips', head: 'spine', shoulderL: 'spine', shoulderR: 'spine', elbowL: 'shoulderL', elbowR: 'shoulderR', handL: 'elbowL', handR: 'elbowR', hipL: 'hips', hipR: 'hips', kneeL: 'hipL', kneeR: 'hipR' };
const r3 = (v) => +v.toFixed(3);

// Some Mixamo exports carry one stray byte after the footer, and three's FBXLoader then reads the footer as more nodes and throws
// ("Unknown property type"). Trimming the trailing bytes one by one until it parses is enough.
function parseFbx(buf) {
  let err;
  for (let trim = 0; trim <= 16; trim++) {
    const b = trim ? buf.subarray(0, buf.length - trim) : buf;
    try { return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), ''); } catch (e) { err = e; }
  }
  throw err;
}

function convert(file) {
  const buf = fs.readFileSync(file);
  const g = parseFbx(buf);
  const B = (n) => g.getObjectByName('mixamorig' + n);
  g.updateMatrixWorld(true);
  const wq = (o) => o.getWorldQuaternion(new THREE.Quaternion());
  const wp = (o) => o.getWorldPosition(new THREE.Vector3());
  const REST = {};
  for (const n of ['Hips', 'Spine1', 'Head']) REST[n] = wq(B(n));
  const restHipsY = wp(B('Hips')).y;
  const clip = g.animations[0];
  const mixer = new THREE.AnimationMixer(g); mixer.clipAction(clip).play();
  const d = clip.duration, n = Math.round(d * 24);
  const out = {}; for (const b of Object.keys(RIG).concat(['hipsY', 'hipsZ'])) out[b] = [];
  const dirOf = (a, b) => wp(B(b)).sub(wp(B(a))).normalize();
  const fromTo = (dir) => new THREE.Quaternion().setFromUnitVectors(DOWN, dir);
  const hips0 = new THREE.Vector3();
  let yaw0 = 0, hipsEnd = new THREE.Vector3(), yawEnd = 0;
  for (let i = 0; i <= n; i++) {
    // stop just short of the end: at exactly t = duration the mixer wraps to the first frame, which would turn the last frame of
    // every clip (a death, a jump) back into the standing pose
    mixer.setTime(Math.min(d - 1e-4, (i / n) * d)); g.updateMatrixWorld(true);
    const W = {};
    W.hips = wq(B('Hips')).multiply(REST.Hips.clone().invert());
    W.spine = wq(B('Spine1')).multiply(REST.Spine1.clone().invert());
    W.head = wq(B('Head')).multiply(REST.Head.clone().invert());
    for (const s of ['L', 'R']) {
      const side = s === 'L' ? 'Left' : 'Right';
      W['hip' + s] = fromTo(dirOf(side + 'UpLeg', side + 'Leg'));
      W['knee' + s] = fromTo(dirOf(side + 'Leg', side + 'Foot'));
      W['shoulder' + s] = fromTo(dirOf(side + 'Arm', side + 'ForeArm'));
      W['elbow' + s] = fromTo(dirOf(side + 'ForeArm', side + 'Hand'));
      W['hand' + s] = fromTo(dirOf(side + 'Hand', side + 'HandMiddle1'));
    }
    for (const b of Object.keys(RIG)) {
      const par = RIG[b];
      const local = par ? W[par].clone().invert().multiply(W[b]) : W[b].clone();
      const e = new THREE.Euler().setFromQuaternion(local, 'XYZ');
      out[b].push([r3(e.x), r3(e.y), r3(e.z)]);
    }
    const hp = wp(B('Hips'));
    const yaw = new THREE.Euler().setFromQuaternion(wq(B('Hips')), 'YXZ').y;
    if (i === 0) { hips0.copy(hp); yaw0 = yaw; }
    hipsEnd.copy(hp); yawEnd = yaw;
    out.hipsY.push(r3((hp.y / restHipsY) * 0.9));
    out.hipsZ.push(r3(((hp.z - hips0.z) / restHipsY) * 0.9));
  }
  // the clips are in centimetres; the rig is a 1.8 m person, so the hips sit near 0.9 m
  const scale = 0.9 / restHipsY;
  const root = [r3((hipsEnd.x - hips0.x) * scale), r3((hipsEnd.z - hips0.z) * scale), Math.round(((yawEnd - yaw0) * 180) / Math.PI)];
  return { d: r3(d), n, t: out, root };
}

const angDiff = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const autoLoop = (t, n) => {
  let worst = 0;
  for (const b of Object.keys(RIG)) worst = Math.max(worst, angDiff(t[b][0], t[b][n]));
  return worst < 0.35 && Math.abs(t.hipsY[0] - t.hipsY[n]) < 0.04;
};
// the frame where the spine and right arm change fastest: the kick of a shot, the plant of a foot
const autoHit = (t, n, d) => {
  let best = 1, bv = -1;
  for (let i = 1; i < n; i++) {
    const v = ['spine', 'shoulderR', 'elbowR'].reduce((s, b) => s + angDiff(t[b][i], t[b][i + 1]), 0);
    if (v > bv) { bv = v; best = i; }
  }
  return r3((best / n) * d);
};

const result = {};
for (const m of map) {
  const c = convert(path.join(root, m.file));
  const loop = m.loop === 'auto' || m.loop === undefined ? autoLoop(c.t, c.n) : !!m.loop;
  const hit = m.hit === 'auto' ? autoHit(c.t, c.n, c.d) : (m.hit ?? 0);
  if (m.inPlace !== false) { const total = c.t.hipsZ[c.n]; c.t.hipsZ = c.t.hipsZ.map((z, i) => r3(z - (total * i) / c.n)); }
  result[m.name] = { d: c.d, n: c.n, loop, hit, root: c.root, t: c.t };
  console.log(m.name.padEnd(24), 'd', String(c.d).padEnd(6), 'frames', String(c.n + 1).padEnd(4), loop ? 'loop' : 'once', 'root', JSON.stringify(c.root));
}
const header = '// Gun clips from three Mixamo packs (Pistol / Handgun Locomotion, Shooter, Pro Rifle), retargeted to the 13-bone rig by tools/fbx_pack_to_anims.mjs.\n// Names: pistol* = the handgun pack, rifle* = the Shooter pack, pro* = the Pro Rifle pack. Do not edit by hand; see docs/GUN_ANIMATIONS.md.\n';
fs.writeFileSync(outFile, header + 'export default ' + JSON.stringify(result) + ';\n');
console.log('wrote', Object.keys(result).length, 'clips to', outFile);
