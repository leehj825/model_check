// Mode 2: a figure built in code. Each body part is a primitive hung from the joint it belongs to, so the clips in
// src/mocap.js drive it the same way they drive a custom mesh. The sizes come from the factors in `factors`
// ({ part: { length, width, depth, height } }, all 1 by default), so the figure is rebuilt whenever a size changes.
// A preset gives the figure the proportions and colours of a character built in another project (see PRESETS below).
import { BONES, PARENT } from './rig.js';

const THREE = globalThis.THREE;   // three.js is loaded as a global (vendor/three.min.js) in the viewer

// Base proportions in metres, standing with the feet on y = 0 (close to the Nexus crew)
const DIMS = {
  ankle: 0.11, shin: 0.38, thigh: 0.37, pelvisDrop: 0.08, pelvisHalf: 0.113, waist: 0.054, chest: 0.38, neck: 0.1,
  shoulderHalf: 0.17, upper: 0.27, fore: 0.2, headR: 0.12, handR: 0.05, footLen: 0.24, footW: 0.1, footH: 0.07,
};
// Radii are half-sizes for the box-style figure and the radii of the round one: chestX / chestZ are the half-width and
// half-depth of the chest, neck the neck's radius, shoulder the shoulder's front-back thickness (its radius)
const RADIUS = { pelvis: 0.12, torso: 0.15, chestX: 0.17, chestZ: 0.11, neck: 0.05, shoulder: 0.055, upperArm: 0.055, forearm: 0.045, thigh: 0.09, shin: 0.07 };
const COLOURS = { body: 0x8fa0bb, legs: 0x7d8ea8, skin: 0x8fa0bb, shoes: 0x5d6b80, head: 0x3ff0ff };

// The sliders, in the order they appear. Each part lists its factors (id -> range) and, where the name is not the default,
// its labels. A factor that is not listed is not used for that part.
export const PARTS = [
  { id: 'head', label: 'Head', length: [0.7, 1.5], width: [0.6, 1.6], names: { length: 'Length (height)', width: 'Width' } },
  { id: 'neck', label: 'Neck', length: [0.4, 2.2], width: [0.5, 1.8], names: { length: 'Length', width: 'Width' } },
  { id: 'chest', label: 'Chest', length: [0.7, 1.4], width: [0.6, 1.6], depth: [0.6, 1.6], names: { length: 'Length (height)', width: 'Width (side)', depth: 'Depth (front–back)' } },
  { id: 'torso', label: 'Waist', length: [0.6, 1.6], width: [0.6, 1.6] },
  { id: 'shoulder', label: 'Shoulders', length: [0.5, 1.8], width: [0.5, 1.8], names: { length: 'Length from neck', width: 'Thickness (front–back)' } },
  { id: 'pelvis', label: 'Hips', width: [0.6, 1.6], names: { width: 'Width (overall)' } },
  { id: 'upperArm', label: 'Upper arms', length: [0.6, 1.5], width: [0.6, 1.6] },
  { id: 'forearm', label: 'Forearms', length: [0.6, 1.5], width: [0.6, 1.6] },
  { id: 'hand', label: 'Hands', length: [0.5, 1.8], width: [0.6, 1.8] },
  { id: 'thigh', label: 'Thighs', length: [0.6, 1.5], width: [0.6, 1.6] },
  { id: 'shin', label: 'Shins', length: [0.6, 1.5], width: [0.6, 1.6] },
  { id: 'foot', label: 'Feet', length: [0.6, 1.6], width: [0.6, 1.6], height: [0.5, 1.8] },
];

// The presets. Each keeps the source's proportions where the source gives numbers, and its colours. Anything the source
// does not give stays at the default. These are close approximations built from primitives, not exact copies.
export const PRESETS = {
  default: { label: 'Default', style: 'round' },
  stranger: {
    label: 'Stranger (Nexus)', style: 'round',
    dims: { ankle: 0, shin: 0.42, thigh: 0.42, pelvisDrop: 0, pelvisHalf: 0.1, waist: 0.1, chest: 0.5, neck: 0.1, shoulderHalf: 0.2, upper: 0.34, fore: 0.32, headR: 0.15, handR: 0.055, footLen: 0.31, footW: 0.17, footH: 0.09 },
    radius: { pelvis: 0.13, torso: 0.2, chestX: 0.2, chestZ: 0.14, neck: 0.06, shoulder: 0.07, upperArm: 0.06, forearm: 0.051, thigh: 0.075, shin: 0.064 },
    colours: { body: 0x3e6068, legs: 0x36494e, skin: 0xd8b498, shoes: 0x1e2224, head: 0xb09a7c },
  },
  vending: {
    label: 'Player (Vending Machine Tycoon)', style: 'box',
    dims: { ankle: 0.05, shin: 0.3, thigh: 0.35, pelvisDrop: 0, pelvisHalf: 0.13, waist: 0.37, chest: 0.13, neck: 0.08, shoulderHalf: 0.36, upper: 0.32, fore: 0.3, headR: 0.29, handR: 0.075, footLen: 0.3, footW: 0.26, footH: 0.1 },
    radius: { pelvis: 0.26, torso: 0.27, chestX: 0.27, chestZ: 0.15, neck: 0.1, shoulder: 0.075, upperArm: 0.075, forearm: 0.075, thigh: 0.13, shin: 0.13 },
    colours: { body: 0xffca28, legs: 0x4b4036, skin: 0xe2b88e, shoes: 0x2e241c, head: 0x3e2723 },
  },
  leader: {
    label: 'Leader (Nightfall Settlement)', style: 'round',
    dims: { ankle: 0.11, shin: 0.44, thigh: 0.46, pelvisDrop: 0.08, pelvisHalf: 0.145, waist: 0.06, chest: 0.4, neck: 0.1, shoulderHalf: 0.21, upper: 0.27, fore: 0.2, headR: 0.103, handR: 0.055 },
    radius: { pelvis: 0.13, torso: 0.16, chestX: 0.17, chestZ: 0.12, neck: 0.06, shoulder: 0.067, upperArm: 0.066, forearm: 0.054, thigh: 0.134, shin: 0.093 },
    colours: { body: 0x8fa0bb, legs: 0x3a2a22, skin: 0xe7ae88, shoes: 0x5d6b80, head: 0x5a2d1e },
  },
  deepward: {
    label: 'Player (Deepward)', style: 'round',
    dims: { ankle: 0.06, shin: 0.4, thigh: 0.42, pelvisDrop: 0.05, pelvisHalf: 0.1, waist: 0.05, chest: 0.28, neck: 0.1, footLen: 0.25, footW: 0.11, footH: 0.08, handR: 0.05 },
    radius: { pelvis: 0.12, torso: 0.15, chestX: 0.15, chestZ: 0.11, neck: 0.05, shoulder: 0.055, upperArm: 0.055, forearm: 0.045, thigh: 0.085, shin: 0.07 },
    colours: { body: 0x2f4a6b, legs: 0x3a3028, skin: 0xe2a982, shoes: 0x2b1d14, head: 0x3a2a22 },
  },
};

const Y = new THREE.Vector3(0, 1, 0), ZERO = new THREE.Vector3();
// Unit primitives, shared by every figure: a cylinder of radius 1 and height 1 (centred), a sphere of radius 1, a cube of side 1
const CYL = new THREE.CylinderGeometry(1, 1, 1, 14), SPH = new THREE.SphereGeometry(1, 16, 12), BOX = new THREE.BoxGeometry(1, 1, 1);

// One set of materials per colour scheme (cached, so a rebuild reuses them)
const materialCache = new Map();
function materialsFor(colours) {
  const key = JSON.stringify(colours);
  if (!materialCache.has(key)) {
    const m = {};
    for (const [part, c] of Object.entries(colours)) m[part] = new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, metalness: 0.05 });
    m.head.emissive = new THREE.Color(0x0b4a52); m.head.roughness = 0.4; m.head.metalness = 0.1;
    materialCache.set(key, m);
  }
  return materialCache.get(key);
}

// A segment from a to b (both in the frame of `parent`), with radius r (a half-size for box-style figures)
function tube(parent, a, b, r, mat, box) {
  const d = b.clone().sub(a), len = d.length();
  if (len < 1e-6) return null;
  const m = new THREE.Mesh(box ? BOX : CYL, mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(Y, d.normalize());
  if (box) m.scale.set(2 * r, len, 2 * r); else m.scale.set(r, len, r);
  parent.add(m);
  return m;
}

// Returns { root, hips, j, hipsRest, joints, headTop, tilt: null } - the same shape the viewer uses for a custom mesh
export function buildFigure(factors = {}, preset = PRESETS.default) {
  const D = { ...DIMS, ...preset.dims }, R = { ...RADIUS, ...preset.radius }, C = { ...COLOURS, ...preset.colours };
  const box = preset.style === 'box', M = materialsFor(C);
  const f = (id, k) => factors[id]?.[k] ?? 1;
  const ankle = D.ankle, shin = D.shin * f('shin', 'length'), thigh = D.thigh * f('thigh', 'length');
  const waist = D.waist * f('torso', 'length'), chest = D.chest * f('chest', 'length'), neck = D.neck * f('neck', 'length');
  const upper = D.upper * f('upperArm', 'length'), fore = D.fore * f('forearm', 'length');
  const pelvisX = D.pelvisHalf * f('pelvis', 'width'), shoulderX = D.shoulderHalf * f('shoulder', 'length');
  const kneeY = ankle + shin, hipY = kneeY + thigh, hipsY = hipY + D.pelvisDrop, torsoY = hipsY + waist, neckBase = torsoY + chest;
  const elbowY = neckBase - upper, wristY = elbowY - fore;

  // joints in absolute rest positions, for both sides (Left = +x as in Nexus). The shoulders hang from the neck base.
  const joints = { hips: [0, hipsY, 0], torso: [0, torsoY, 0], head: [0, neckBase, 0] };
  for (const [s, sx] of [['L', 1], ['R', -1]]) {
    joints['hip' + s] = [sx * pelvisX, hipY, 0];
    joints['knee' + s] = [sx * pelvisX, kneeY, 0];
    joints['ank' + s] = [sx * pelvisX, ankle, 0];
    joints['sh' + s] = [sx * shoulderX, neckBase, 0];
    joints['el' + s] = [sx * shoulderX, elbowY, 0];
    joints['wr' + s] = [sx * shoulderX, wristY, 0];
  }

  const root = new THREE.Group(), j = {};
  for (const b of BONES) { j[b] = new THREE.Group(); j[b].name = b; }
  for (const b of BONES) {
    if (PARENT[b]) { const p = PARENT[b]; j[b].position.fromArray(joints[b].map((v, i) => v - joints[p][i])); j[p].add(j[b]); }
    else { j[b].position.fromArray(joints[b]); root.add(j[b]); }
  }
  const r = (part) => R[part] * f(part, 'width');

  // The hips and the waist: the tube from a joint's parent to the joint, hung from the parent
  const seg = (owner, rad, mat) => tube(j[PARENT[owner]], ZERO, j[owner].position, rad, mat, box);
  seg('torso', r('torso'), M.body);
  for (const s of ['L', 'R']) {
    seg('hip' + s, r('pelvis'), M.legs);
    seg('knee' + s, r('thigh'), M.legs);
    seg('ank' + s, r('shin'), M.legs);
    seg('el' + s, r('upperArm'), M.body);
    seg('wr' + s, r('forearm'), M.body);
    // the shoulder: a bar from the neck base out to the shoulder joint, its thickness front to back is the shoulder width
    tube(j.torso, new THREE.Vector3(0, chest, 0), j['sh' + s].position, r('shoulder'), M.body, box);
    // hand: an ellipsoid (or cube) at the wrist, pointing down the hand
    const hw = D.handR * f('hand', 'width'), hl = D.handR * f('hand', 'length');
    const hand = new THREE.Mesh(box ? BOX : SPH, M.skin);
    if (box) hand.scale.set(2 * hw, 2 * hl, 2 * hw); else hand.scale.set(hw, hl, hw);
    hand.position.set(0, -hl * 0.8, 0); j['wr' + s].add(hand);
    // foot: a block at the ankle pointing forward (+z)
    const fl = D.footLen * f('foot', 'length'), fw = D.footW * f('foot', 'width'), fh = D.footH * f('foot', 'height');
    const foot = new THREE.Mesh(BOX, M.shoes); foot.scale.set(fw, fh, fl); foot.position.set(0, -fh / 2, fl / 2 - 0.04); j['ank' + s].add(foot);
  }

  // the chest: from the waist up to the neck base, its width (side) and depth (front to back) set separately
  const cx = R.chestX * f('chest', 'width'), cz = R.chestZ * f('chest', 'depth');
  const torsoBlock = new THREE.Mesh(box ? BOX : CYL, M.body);
  if (box) torsoBlock.scale.set(2 * cx, chest, 2 * cz); else torsoBlock.scale.set(cx, chest, cz);
  torsoBlock.position.set(0, chest / 2, 0); j.torso.add(torsoBlock);

  // the neck: a short tube up from the neck base, and the head sits on top of it
  tube(j.head, ZERO, new THREE.Vector3(0, neck, 0), R.neck * f('neck', 'width'), M.body, box);
  const hwid = D.headR * f('head', 'width'), hlen = D.headR * f('head', 'length');
  const head = new THREE.Mesh(box ? BOX : SPH, M.head);
  if (box) head.scale.set(2 * hwid, 2 * hlen, 2 * hwid); else head.scale.set(hwid, hlen, hwid);
  head.position.set(0, neck + hlen, 0); j.head.add(head);

  const headTop = neckBase + neck + 2 * hlen;
  return { kind: 'figure', root, hips: j.hips, j, hipsRest: joints.hips[1], joints, headTop, tilt: null };
}
