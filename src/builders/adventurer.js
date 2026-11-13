// The adventurer: the 13-bone blocky body of the game Claymation (a 0.5 head at 0.8 size, a 0.47 by 0.6 torso, 0.7 long arms and
// legs, 1.9 tall, with a backpack and a bedroll), painted in code (adventurer_skin.js) with the banded leather helmet and face
// from the game's skin sheet (data/skins/). Its bones are those of the vending figure, named as the Nexus rig, so the clips drive it.
import { bodyMaterials, headMaterials } from './adventurer_skin.js';
const THREE = globalThis.THREE;   // three.js is loaded as a global (vendor/three.min.js) in the viewer

const HIP_HEIGHT = 0.7;
const HEAD_SCALE = 0.8;   // the head bone shrinks the head toward the neck, as in the game
const BODY = new THREE.BoxGeometry(1, 1, 1);

// [name, parent, offset]: parents first. Left is +x, as the clips expect.
const RIG = [
  ['hips', null, [0, HIP_HEIGHT, 0]], ['spine', 'hips', [0, 0.35, 0]], ['head', 'spine', [0, 0.35, 0]],
  ['shoulderL', 'spine', [0.33, 0.35, 0]], ['shoulderR', 'spine', [-0.33, 0.35, 0]],
  ['elbowL', 'shoulderL', [0, -0.35, 0]], ['elbowR', 'shoulderR', [0, -0.35, 0]], ['handL', 'elbowL', [0, -0.3, 0]], ['handR', 'elbowR', [0, -0.3, 0]],
  ['hipL', 'hips', [0.115, -0.02, 0]], ['hipR', 'hips', [-0.115, -0.02, 0]], ['kneeL', 'hipL', [0, -0.34, 0]], ['kneeR', 'hipR', [0, -0.34, 0]],
];
// the Nexus names of the same joints
const NEXUS = { spine: 'torso', shoulderL: 'shL', shoulderR: 'shR', elbowL: 'elL', elbowR: 'elR', handL: 'wrL', handR: 'wrR' };

// Parts: [bone, centre in the bone's space, size, kind of part]. The kinds are painted in skin.js.
function parts() {
  const p = [];
  const add = (bone, c, s, kind) => p.push([bone, c, s, kind]);
  add('hips', [0, 0.02, 0], [0.44, 0.2, 0.26], 'pelvis');
  add('spine', [0, 0.05, 0], [0.47, 0.6, 0.26], 'torso');
  add('spine', [0, 0.1, -0.22], [0.34, 0.42, 0.18], 'pack'); // the backpack
  for (const [shoulder, elbow, hand, hip, knee] of [['shoulderL', 'elbowL', 'handL', 'hipL', 'kneeL'], ['shoulderR', 'elbowR', 'handR', 'hipR', 'kneeR']]) {
    add(shoulder, [0, -0.175, 0], [0.22, 0.38, 0.22], 'sleeve');
    add(elbow, [0, -0.15, 0], [0.19, 0.32, 0.19], 'arm');
    add(hand, [0, -0.05, 0], [0.18, 0.14, 0.19], 'hand');
    add(hip, [0, -0.17, 0], [0.22, 0.36, 0.23], 'thigh');
    add(knee, [0, -0.14, 0], [0.21, 0.26, 0.22], 'shin');
    add(knee, [0, -0.27, 0.03], [0.23, 0.14, 0.31], 'boot');
  }
  return p;
}

// The adventurer as a rig for the viewer (root, hips, j, hipsRest).
export function buildAdventurer() {
  const bones = {};
  const root = new THREE.Group();
  for (const [name, parent, off] of RIG) {
    const g = new THREE.Group();
    g.position.set(off[0], off[1], off[2]);
    (parent ? bones[parent] : root).add(g);
    bones[name] = g;
  }
  const skin = bodyMaterials();
  for (const [bone, c, size, kind] of parts()) {
    const mesh = new THREE.Mesh(BODY, skin[kind]);
    mesh.scale.set(size[0], size[1], size[2]);
    mesh.position.set(c[0], c[1], c[2]);
    bones[bone].add(mesh);
  }
  const roll = new THREE.Mesh(BODY, skin.roll);   // the backpack's bedroll, across the top
  roll.scale.set(0.4, 0.14, 0.14);
  roll.position.set(0, 0.36, -0.24);
  bones.spine.add(roll);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), headMaterials());
  head.position.set(0, 0.25, 0);
  bones.head.add(head);
  bones.head.scale.setScalar(HEAD_SCALE);
  const j = {};
  for (const [name] of RIG) j[NEXUS[name] ?? name] = bones[name];
  for (const s of ['L', 'R']) { const a = new THREE.Group(); a.position.set(0, -0.3, 0); j['knee' + s].add(a); j['ank' + s] = a; }   // no ankle bones: an empty joint at the bottom of each knee for the overlay
  return { root, hips: bones.hips, j, hipsRest: HIP_HEIGHT, dispose() {} };
}
