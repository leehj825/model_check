// Mode 2: a figure built in code. Each body part is a primitive (a tube between two joints, a sphere, a box) hung from the
// joint it belongs to, so the clips in src/mocap.js drive it the same way they drive a custom mesh. The sizes come from the
// factors in `factors` ({ part: { length, width } }, both 1 by default), so the figure is rebuilt whenever a size changes.
import { BONES, PARENT } from './rig.js';

const THREE = globalThis.THREE;   // three.js is loaded as a global (vendor/three.min.js) in the viewer

// Base proportions in metres, standing with the feet on y = 0 (close to the Nexus crew)
const BASE = {
  ankle: 0.11, shin: 0.38, thigh: 0.37, pelvisDrop: 0.08, pelvisHalf: 0.113, waist: 0.054, chest: 0.38,
  shoulderHalf: 0.17, upper: 0.27, fore: 0.2, headR: 0.12, handR: 0.05, footLen: 0.24, footW: 0.1, footH: 0.07,
  radius: { pelvis: 0.12, torso: 0.15, neck: 0.1, shoulder: 0.055, upperArm: 0.055, forearm: 0.045, thigh: 0.09, shin: 0.07 },
};

// The sliders, in the order they appear: id, label, and the range of each factor (null = not used for that part)
export const PARTS = [
  { id: 'head', label: 'Head', length: null, width: [0.6, 1.6] },
  { id: 'neck', label: 'Chest & neck', length: [0.6, 1.6], width: [0.6, 1.6] },
  { id: 'torso', label: 'Waist', length: [0.6, 1.6], width: [0.6, 1.6] },
  { id: 'pelvis', label: 'Hips', length: null, width: [0.6, 1.6] },
  { id: 'shoulder', label: 'Shoulders', length: null, width: [0.6, 1.6] },
  { id: 'upperArm', label: 'Upper arms', length: [0.6, 1.5], width: [0.6, 1.6] },
  { id: 'forearm', label: 'Forearms', length: [0.6, 1.5], width: [0.6, 1.6] },
  { id: 'hand', label: 'Hands', length: null, width: [0.6, 1.8] },
  { id: 'thigh', label: 'Thighs', length: [0.6, 1.5], width: [0.6, 1.6] },
  { id: 'shin', label: 'Shins', length: [0.6, 1.5], width: [0.6, 1.6] },
  { id: 'foot', label: 'Feet', length: [0.6, 1.6], width: [0.6, 1.6] },
];

const Y = new THREE.Vector3(0, 1, 0), ZERO = new THREE.Vector3();
// Unit primitives, shared by every figure: a cylinder of radius 1 and height 1 (centred), a sphere of radius 1, a cube of side 1
const CYL = new THREE.CylinderGeometry(1, 1, 1, 14), SPH = new THREE.SphereGeometry(1, 16, 12), BOX = new THREE.BoxGeometry(1, 1, 1);
const material = new THREE.MeshStandardMaterial({ color: 0x8fa0bb, roughness: 0.6, metalness: 0.05 });
const accent = new THREE.MeshStandardMaterial({ color: 0x3ff0ff, roughness: 0.4, metalness: 0.1, emissive: 0x0b4a52 });

// A tube from a to b (both in the frame of `parent`), r its radius
function tube(parent, a, b, r, mat = material) {
  const d = b.clone().sub(a), len = d.length();
  if (len < 1e-6) return null;
  const m = new THREE.Mesh(CYL, mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(Y, d.normalize());
  m.scale.set(r, len, r);
  parent.add(m);
  return m;
}

// Returns { root, hips, j, hipsRest, joints, tilt: null } - the same shape the viewer uses for a custom mesh
export function buildFigure(factors = {}) {
  const f = (id, k) => factors[id]?.[k] ?? 1;
  const ankle = BASE.ankle, shin = BASE.shin * f('shin', 'length'), thigh = BASE.thigh * f('thigh', 'length');
  const waist = BASE.waist * f('torso', 'length'), chest = BASE.chest * f('neck', 'length');
  const upper = BASE.upper * f('upperArm', 'length'), fore = BASE.fore * f('forearm', 'length');
  const pelvisX = BASE.pelvisHalf * f('pelvis', 'width'), shoulderX = BASE.shoulderHalf * f('shoulder', 'width');
  const kneeY = ankle + shin, hipY = kneeY + thigh, hipsY = hipY + BASE.pelvisDrop, torsoY = hipsY + waist, headY = torsoY + chest;
  const elbowY = headY - upper, wristY = elbowY - fore;

  // joints in absolute rest positions, for both sides (Left = +x as in Nexus)
  const joints = { hips: [0, hipsY, 0], torso: [0, torsoY, 0], head: [0, headY, 0] };
  for (const [s, sx] of [['L', 1], ['R', -1]]) {
    joints['hip' + s] = [sx * pelvisX, hipY, 0];
    joints['knee' + s] = [sx * pelvisX, kneeY, 0];
    joints['ank' + s] = [sx * pelvisX, ankle, 0];
    joints['sh' + s] = [sx * shoulderX, headY, 0];
    joints['el' + s] = [sx * shoulderX, elbowY, 0];
    joints['wr' + s] = [sx * shoulderX, wristY, 0];
  }

  const root = new THREE.Group(), j = {};
  for (const b of BONES) { j[b] = new THREE.Group(); j[b].name = b; }
  for (const b of BONES) {
    if (PARENT[b]) { const p = PARENT[b]; j[b].position.fromArray(joints[b].map((v, i) => v - joints[p][i])); j[p].add(j[b]); }
    else { j[b].position.fromArray(joints[b]); root.add(j[b]); }
  }

  // segments: the tube from a joint's parent to the joint, hung from the parent (so it turns with the parent's joint)
  const seg = (owner, r, mat) => tube(j[PARENT[owner]], ZERO, j[owner].position, r, mat);
  const r = (part) => BASE.radius[part] * f(part, 'width');
  seg('torso', r('torso'));
  seg('head', r('neck'));
  for (const s of ['L', 'R']) {
    seg('hip' + s, r('pelvis'));
    seg('knee' + s, r('thigh'));
    seg('ank' + s, r('shin'));
    seg('sh' + s, r('shoulder'));
    seg('el' + s, r('upperArm'));
    seg('wr' + s, r('forearm'));
    // hand and foot: a sphere at the wrist, a box at the ankle pointing forward (+z)
    const hr = BASE.handR * f('hand', 'width');
    const hand = new THREE.Mesh(SPH, material); hand.scale.setScalar(hr); hand.position.set(0, -hr * 0.8, 0); j['wr' + s].add(hand);
    const fl = BASE.footLen * f('foot', 'length'), fw = BASE.footW * f('foot', 'width');
    const foot = new THREE.Mesh(BOX, material); foot.scale.set(fw, BASE.footH, fl); foot.position.set(0, -BASE.footH / 2, fl / 2 - 0.04); j['ank' + s].add(foot);
  }
  // head: a sphere on top of the neck joint
  const hr = BASE.headR * f('head', 'width');
  const head = new THREE.Mesh(SPH, accent); head.scale.setScalar(hr); head.position.set(0, hr + 0.02, 0); j.head.add(head);

  const headTop = headY + 2 * hr + 0.02;
  return { kind: 'figure', root, hips: j.hips, j, hipsRest: joints.hips[1], joints, headTop, tilt: null };
}
