// The adventurer: the 13-bone blocky body of the game Claymation (a 0.5 head, a 0.47 by 0.6 torso, 0.7 long arms and legs, 1.9 tall
// with a backpack), painted from skin sheets. Each LOOK is a set of pictures in data/skins/sets.js (made by tools/make_gear.py
// from data/skins/source/): adventurer, base, leather, iron, heavy and mage. Every face of every box is its own picture, so the
// body needs no colours. The bones are the same as the vending figure's, named as the Nexus rig, so the clips drive it.
import { SETS } from '../../data/skins/sets.js';
const THREE = globalThis.THREE;   // three.js is loaded as a global (vendor/three.min.js) in the viewer

export const ADVENTURER_LOOKS = Object.keys(SETS);
const HIP_HEIGHT = 0.7;
const HEAD_SCALE = 0.8;   // the head bone shrinks the head toward the neck (as in the game)

let loader = null;
const cache = new Map();
function texture(look, name) {
  const key = look + '/' + name;
  if (!cache.has(key)) {
    loader = loader || new THREE.TextureLoader();
    const t = loader.load('data:image/jpeg;base64,' + ((SETS[look] && SETS[look][name]) || SETS.adventurer[name]));
    if ('sRGBEncoding' in THREE) t.encoding = THREE.sRGBEncoding;
    cache.set(key, t);
  }
  return cache.get(key);
}
// A little self-light, so the painting stays readable in shade
const material = (map) => new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.18 });
const six = (look) => (px, nx, py, ny, pz, nz) => [px, nx, py, ny, pz, nz].map((n) => material(texture(look, n)));

// The hands of the adventurer and the plain base look: skin with a leather cuff and finger lines, drawn here
function handMap() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 64, 64); gr.addColorStop(0, '#f0b98a'); gr.addColorStop(1, '#cf9066');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  g.fillStyle = '#9a6531'; g.fillRect(2, 2, 60, 24); g.fillStyle = '#5f3b1c'; g.fillRect(2, 20, 60, 6);
  g.strokeStyle = '#2a1a10'; g.lineWidth = 2; g.strokeRect(2, 2, 60, 24);
  for (const x of [22, 42]) { g.strokeStyle = 'rgba(80,40,20,.55)'; g.beginPath(); g.moveTo(x, 34); g.lineTo(x, 58); g.stroke(); }
  g.lineWidth = 4; g.strokeStyle = '#2a1a10'; g.strokeRect(2, 2, 60, 60);
  const t = new THREE.CanvasTexture(c);
  if ('sRGBEncoding' in THREE) t.encoding = THREE.sRGBEncoding;
  return t;
}

function materials(look) {
  const s = six(look);
  const m = {
    pelvis: s('belt_front', 'belt_front', 'thigh_front_l', 'thigh_front_l', 'belt_front', 'belt_back'),
    torso: s('torso_left', 'torso_right', 'torso_top', 'torso_bottom', 'torso_front', 'torso_right'),
    pack: s('pack_left', 'pack_right', 'pack_top', 'pack_top', 'pack_front', 'pack_front'),
  };
  for (const side of ['l', 'r']) {
    m['sleeve_' + side] = s('sleeve_' + side, 'sleeve_' + side, 'arm_top', 'arm_bottom', 'sleeve_' + side, 'sleeve_' + side);
    m['arm_' + side] = s(...Array(6).fill('forearm_' + side));
    m['hand_' + side] = look === 'adventurer' || look === 'base'
      ? Array.from({ length: 6 }, () => material(handMap()))
      : s('hand_' + side, 'hand_' + side, 'forearm_' + side, 'forearm_' + side, 'hand_' + side, 'hand_' + side);
    for (const part of ['thigh', 'shin', 'boot']) {
      const f = (view) => part + '_' + view;
      m[part + '_' + side] = side === 'l'
        ? s(f('back_l'), f('front_l'), f('front_l'), f('back_l'), f('front_l'), f('back_l'))
        : s(f('front_r'), f('back_r'), f('front_r'), f('back_r'), f('front_r'), f('back_r'));
    }
  }
  m.head = s('head_left', 'head_right', 'head_top', 'head_bottom', 'head_front', 'head_left');
  return m;
}

// [name, parent, offset]: parents first. Left is +x, as the clips expect.
const RIG = [
  ['hips', null, [0, HIP_HEIGHT, 0]], ['torso', 'hips', [0, 0.35, 0]], ['head', 'torso', [0, 0.35, 0]],
  ['shL', 'torso', [0.33, 0.35, 0]], ['shR', 'torso', [-0.33, 0.35, 0]],
  ['elL', 'shL', [0, -0.35, 0]], ['elR', 'shR', [0, -0.35, 0]], ['wrL', 'elL', [0, -0.3, 0]], ['wrR', 'elR', [0, -0.3, 0]],
  ['hipL', 'hips', [0.115, -0.02, 0]], ['hipR', 'hips', [-0.115, -0.02, 0]], ['kneeL', 'hipL', [0, -0.34, 0]], ['kneeR', 'hipR', [0, -0.34, 0]],
];
// [bone, centre in the bone's space, size, kind of part]
function parts() {
  const p = [['hips', [0, 0.02, 0], [0.44, 0.2, 0.26], 'pelvis'], ['torso', [0, 0.05, 0], [0.47, 0.6, 0.26], 'torso'], ['torso', [0, 0.1, -0.22], [0.34, 0.42, 0.18], 'pack']];
  for (const [s, sh, el, wr, hip, knee] of [['l', 'shL', 'elL', 'wrL', 'hipL', 'kneeL'], ['r', 'shR', 'elR', 'wrR', 'hipR', 'kneeR']]) {
    p.push([sh, [0, -0.175, 0], [0.22, 0.38, 0.22], 'sleeve_' + s], [el, [0, -0.15, 0], [0.19, 0.32, 0.19], 'arm_' + s], [wr, [0, -0.05, 0], [0.18, 0.14, 0.19], 'hand_' + s],
      [hip, [0, -0.17, 0], [0.22, 0.36, 0.23], 'thigh_' + s], [knee, [0, -0.14, 0], [0.21, 0.26, 0.22], 'shin_' + s], [knee, [0, -0.27, 0.03], [0.23, 0.14, 0.31], 'boot_' + s]);
  }
  return p;
}

// The adventurer wearing one look, as a rig for the viewer (root, hips, j, hipsRest).
export function buildAdventurer(look = 'adventurer') {
  const mats = materials(look);
  const root = new THREE.Group();
  const j = {};
  for (const [name, parent, off] of RIG) {
    const g = new THREE.Group();
    g.position.set(off[0], off[1], off[2]);
    (parent ? j[parent] : root).add(g);
    j[name] = g;
  }
  const box = new THREE.BoxGeometry(1, 1, 1);
  for (const [bone, c, size, kind] of parts()) {
    const mesh = new THREE.Mesh(box, mats[kind]);
    mesh.scale.set(size[0], size[1], size[2]);
    mesh.position.set(c[0], c[1], c[2]);
    j[bone].add(mesh);
  }
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), mats.head);
  head.position.set(0, 0.25, 0);
  j.head.add(head);
  j.head.scale.setScalar(HEAD_SCALE);
  for (const s of ['L', 'R']) { const a = new THREE.Group(); a.position.set(0, -0.3, 0); j['knee' + s].add(a); j['ank' + s] = a; }   // no ankle bones: an empty joint at the bottom of each knee for the overlay
  return { root, hips: j.hips, j, hipsRest: HIP_HEIGHT, dispose() {} };
}
