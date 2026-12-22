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
import { ASHENOATH_IDS } from './builders/ashenoath/index.js';
export const PRESETS = {
  default: { label: 'Default', limb: 'round', body: 'round', head: 'sphere', hands: 'sphere', taper: {} },
  stranger: {
    label: 'Stranger (Nexus)', builder: 'stranger', limb: 'square', body: 'box', head: 'box', hands: 'box', taper: { thigh: 0.85, shin: 0.8, upperArm: 0.85, forearm: 0.8 },
    dims: { ankle: 0, shin: 0.42, thigh: 0.42, pelvisDrop: 0, pelvisHalf: 0.1, waist: 0.1, chest: 0.5, neck: 0.1, shoulderHalf: 0.2, upper: 0.34, fore: 0.32, headR: 0.15, handR: 0.055, footLen: 0.31, footW: 0.17, footH: 0.09 },
    radius: { pelvis: 0.13, torso: 0.2, chestX: 0.2, chestZ: 0.14, neck: 0.06, shoulder: 0.07, upperArm: 0.06, forearm: 0.051, thigh: 0.075, shin: 0.064 },
    colours: { body: 0x3e6068, legs: 0x36494e, skin: 0xd8b498, shoes: 0x1e2224, head: 0xb09a7c },
  },
  vending: {
    label: 'Player (Vending Machine Tycoon)', builder: 'vending', limb: 'box', body: 'box', head: 'box', hands: 'box', taper: {},
    dims: { ankle: 0.05, shin: 0.3, thigh: 0.35, pelvisDrop: 0, pelvisHalf: 0.13, waist: 0.37, chest: 0.13, neck: 0.08, shoulderHalf: 0.36, upper: 0.32, fore: 0.3, headR: 0.29, handR: 0.075, footLen: 0.3, footW: 0.26, footH: 0.1 },
    radius: { pelvis: 0.26, torso: 0.27, chestX: 0.27, chestZ: 0.15, neck: 0.1, shoulder: 0.075, upperArm: 0.075, forearm: 0.075, thigh: 0.13, shin: 0.13 },
    colours: { body: 0xffca28, legs: 0x4b4036, skin: 0xe2b88e, shoes: 0x2e241c, head: 0x3e2723 },
  },
  leader: {
    label: 'Leader (Nightfall Settlement)', builder: 'leader', limb: 'round', body: 'round', head: 'sphere', hands: 'sphere', taper: { thigh: 0.74, shin: 0.72, upperArm: 0.85, forearm: 0.8 },
    dims: { ankle: 0.11, shin: 0.44, thigh: 0.46, pelvisDrop: 0.08, pelvisHalf: 0.145, waist: 0.06, chest: 0.4, neck: 0.1, shoulderHalf: 0.21, upper: 0.27, fore: 0.2, headR: 0.103, handR: 0.055 },
    radius: { pelvis: 0.13, torso: 0.16, chestX: 0.17, chestZ: 0.12, neck: 0.06, shoulder: 0.067, upperArm: 0.066, forearm: 0.054, thigh: 0.134, shin: 0.093 },
    colours: { body: 0x8fa0bb, legs: 0x3a2a22, skin: 0xe7ae88, shoes: 0x5d6b80, head: 0x5a2d1e },
  },
  spider: { label: 'Spider (Deepward)', creature: 'spider' },
  wolf: { label: 'Wolf (Deepward)', creature: 'wolf' },
  boar: { label: 'Boar (Deepward)', creature: 'boar' },
  mimic: { label: 'Mimic (Deepward)', creature: 'mimic' },
  deepward: {
    label: 'Player (Deepward)', builder: 'deepward', clips: 'deepward', limb: 'round', body: 'round', head: 'sphere', hands: 'sphere', taper: { thigh: 0.8, shin: 0.83 },
    dims: { ankle: 0.06, shin: 0.4, thigh: 0.42, pelvisDrop: 0.05, pelvisHalf: 0.1, waist: 0.05, chest: 0.28, neck: 0.1, footLen: 0.25, footW: 0.11, footH: 0.08, handR: 0.05 },
    radius: { pelvis: 0.12, torso: 0.15, chestX: 0.15, chestZ: 0.11, neck: 0.05, shoulder: 0.055, upperArm: 0.055, forearm: 0.045, thigh: 0.085, shin: 0.07 },
    colours: { body: 0x2f4a6b, legs: 0x3a3028, skin: 0xe2a982, shoes: 0x2b1d14, head: 0x3a2a22 },
  },
};

// The characters of Ashen Oath (built in code, with the game's own clips)
for (const id of ASHENOATH_IDS) PRESETS['ashenoath_' + id] = { ...PRESETS.vending, label: id.replace(/_/g, ' ') + ' (Ashen Oath)', builder: 'ashenoath_' + id, clips: 'ashenoath' };

// The adventurer from the game Claymation. Its proportions are its own; the sliders of the vending figure stand in for it in figure mode.
// Our own creatures (src/builders/creatures.js): five monsters and five animals, painted in code.
const OWN = [['hopper', 'Moss Hopper'], ['crawler', 'Crystal Crawler'], ['wisp', 'Gloom Wisp'], ['golem', 'Rust Golem'], ['imp', 'Pebble Imp'],
  ['cloudling', 'Cloudling'], ['thumper', 'Thumper'], ['thumper', 'Thumper (rosy)', 'rosy'], ['clockhen', 'Clockhen'], ['fox', 'Lantern Fox'], ['skywhale', 'Skywhale']];
for (const [own, label, variant] of OWN) PRESETS['own_' + (variant ? own + '_' + variant : own)] = { label: label + ' (Claymation)', own, variant };

PRESETS.adventurer = { ...PRESETS.vending, label: 'Adventurer (Claymation)', builder: 'adventurer' };
// The hero of the game Smash Town: a blocky 15-joint figure (src/builders/smashtown.js); the vending figure's sliders stand in for it in figure mode.
PRESETS.smashtown = { ...PRESETS.vending, label: 'Player (Smash Town)', builder: 'smashtown' };

const Y = new THREE.Vector3(0, 1, 0), ZERO = new THREE.Vector3();
// Unit primitives. A round part is a cylinder of radius 1 and height 1 (centred), a square part a four-sided one whose
// flat faces sit at 1, a box part a cube of side 1, a sphere a sphere of radius 1. Parts are scaled to their size.
const SPH = new THREE.SphereGeometry(1, 16, 12), BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 14);
const SQUARE = new THREE.CylinderGeometry(1, 1, 1, 4).rotateY(Math.PI / 4).scale(Math.SQRT2, 1, Math.SQRT2);
const taperCache = new Map();
// A tapered tube: the near end (-y) has radius 1, the far end (+y) has radius `taper`. Cached per shape and taper.
function tubeGeometry(shape, taper = 1) {
  if (shape === 'box') return BOX;
  const key = shape + ':' + taper.toFixed(3);
  if (!taperCache.has(key)) {
    const g = shape === 'square'
      ? new THREE.CylinderGeometry(taper, 1, 1, 4).rotateY(Math.PI / 4).scale(Math.SQRT2, 1, Math.SQRT2)
      : new THREE.CylinderGeometry(taper, 1, 1, 14);
    taperCache.set(key, g);
  }
  return taperCache.get(key);
}
const sizedFor = (shape, mesh, rx, ry, rz) => {
  if (shape === 'box') mesh.scale.set(2 * rx, 2 * ry, 2 * rz); else mesh.scale.set(rx, ry, rz);
  return mesh;
};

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

// A part from a to b (both in the frame of `parent`). rNear is its radius at a, taper the ratio of the radius at b to it.
function tube(parent, a, b, rNear, mat, shape, taper = 1) {
  const d = b.clone().sub(a), len = d.length();
  if (len < 1e-6) return null;
  const m = new THREE.Mesh(tubeGeometry(shape, taper), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(Y, d.normalize());     // local +y points from a to b, so the far end (b) is the tapered end
  sizedFor(shape, m, rNear, len, rNear);
  parent.add(m);
  return m;
}

// Returns { root, hips, j, hipsRest, joints, headTop, tilt: null } - the same shape the viewer uses for a custom mesh
export function buildFigure(factors = {}, preset = PRESETS.default) {
  const D = { ...DIMS, ...preset.dims }, R = { ...RADIUS, ...preset.radius }, C = { ...COLOURS, ...preset.colours };
  const limb = preset.limb || 'round', body = preset.body || 'round', hands = preset.hands || 'sphere', headShape = preset.head || 'sphere';
  const taper = preset.taper || {}, M = materialsFor(C);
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
  const t = (part) => taper[part] ?? 1;

  // The waist: from the hips up to the waist joint
  tube(j.hips, ZERO, j.torso.position, r('torso'), M.body, body);
  for (const s of ['L', 'R']) {
    // the hip, thigh and shin (tapered), hung from the joint each starts at
    tube(j.hips, ZERO, j['hip' + s].position, r('pelvis'), M.legs, limb);
    tube(j['hip' + s], ZERO, j['knee' + s].position, r('thigh'), M.legs, limb, t('thigh'));
    tube(j['knee' + s], ZERO, j['ank' + s].position, r('shin'), M.legs, limb, t('shin'));
    // the arm: the upper arm and forearm (tapered), and the shoulder bar from the neck base out to the shoulder joint
    tube(j.torso, new THREE.Vector3(0, chest, 0), j['sh' + s].position, r('shoulder'), M.body, limb);
    tube(j['sh' + s], ZERO, j['el' + s].position, r('upperArm'), M.body, limb, t('upperArm'));
    tube(j['el' + s], ZERO, j['wr' + s].position, r('forearm'), M.body, limb, t('forearm'));
    // hand: a sphere (or a block) at the wrist, hanging down the hand
    const hw = D.handR * f('hand', 'width'), hl = D.handR * f('hand', 'length');
    const hand = new THREE.Mesh(hands === 'box' ? BOX : SPH, M.skin);
    sizedFor(hands, hand, hw, hl, hw);
    hand.position.set(0, -hl * 0.8, 0); j['wr' + s].add(hand);
    // foot: a block at the ankle pointing forward (+z)
    const fl = D.footLen * f('foot', 'length'), fw = D.footW * f('foot', 'width'), fh = D.footH * f('foot', 'height');
    const foot = new THREE.Mesh(BOX, M.shoes); foot.scale.set(fw, fh, fl); foot.position.set(0, -fh / 2, fl / 2 - 0.04); j['ank' + s].add(foot);
  }

  // the chest: from the waist up to the neck base, its width (side) and depth (front to back) set separately
  const cx = R.chestX * f('chest', 'width'), cz = R.chestZ * f('chest', 'depth');
  const chestMesh = new THREE.Mesh(tubeGeometry(body), M.body);
  sizedFor(body, chestMesh, cx, chest, cz);
  chestMesh.position.set(0, chest / 2, 0); j.torso.add(chestMesh);

  // the neck: a short tube up from the neck base, and the head sits on top of it
  tube(j.head, ZERO, new THREE.Vector3(0, neck, 0), R.neck * f('neck', 'width'), M.body, body);
  const hwid = D.headR * f('head', 'width'), hlen = D.headR * f('head', 'length');
  const head = new THREE.Mesh(headShape === 'box' ? BOX : SPH, M.head);
  sizedFor(headShape, head, hwid, hlen, hwid);
  head.position.set(0, neck + hlen, 0); j.head.add(head);

  const headTop = neckBase + neck + 2 * hlen;
  return { kind: 'figure', root, hips: j.hips, j, hipsRest: joints.hips[1], joints, headTop, tilt: null };
}
