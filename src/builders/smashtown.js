// The Smash Town hero, ported from Smash Town's src/characters.ts (the humanoid rig and the box parts of its instanced renderer), so the
// geometry is the game's: about 1.85 m tall with the hair, blocky, hung from the same 15 joints as the Nexus rig (the game's rig was made to match this library's).
// The colours are the hero's start look in the game (red hoodie, jeans, white sneakers, dark hair, no cap). In the game each part is one box
// of an instanced mesh; here each is a mesh under its joint.
const THREE = globalThis.THREE;   // three.js is loaded as a global (vendor/three.min.js) in the viewer

export const HIPS_Y = 0.83;

// [joint, parent, rest offset from the parent]: parents first, Left = +x (as in the game and in rig.js)
const RIG = [
  ['hips', null, [0, HIPS_Y, 0]], ['torso', 'hips', [0, 0.14, 0]], ['head', 'torso', [0, 0.5, 0]],
  ['hipL', 'hips', [0.12, 0, 0]], ['kneeL', 'hipL', [0, -0.4, 0]], ['ankL', 'kneeL', [0, -0.38, 0]],
  ['hipR', 'hips', [-0.12, 0, 0]], ['kneeR', 'hipR', [0, -0.4, 0]], ['ankR', 'kneeR', [0, -0.38, 0]],
  ['shL', 'torso', [0.3, 0.5, 0]], ['elL', 'shL', [0, -0.3, 0]], ['wrL', 'elL', [0, -0.3, 0]],
  ['shR', 'torso', [-0.3, 0.5, 0]], ['elR', 'shR', [0, -0.3, 0]], ['wrR', 'elR', [0, -0.3, 0]],
];

// The hero's look in the game (Humans: shirt, pants, skin, shoe, hair)
export const LOOK = { shirt: 0xd93636, pants: 0x2a4a8a, skin: 0xe0ac69, shoe: 0xffffff, hair: 0x2a1a10, belt: 0x3a3a3a };

// [joint, centre in the joint's space, size, colour]: the game's MESHES table (the cap, umbrella and weapons are left out)
function parts(L) {
  const p = [];
  p.push(['hips', [0, -0.02, 0], [0.3, 0.2, 0.2], L.pants]);                                                   // pelvis
  p.push(['torso', [0, -0.07, 0], [0.28, 0.14, 0.19], L.shirt], ['torso', [0, 0.25, 0], [0.4, 0.5, 0.23], L.shirt],
         ['torso', [0, 0.44, 0], [0.62, 0.12, 0.2], L.shirt], ['torso', [0, -0.1, 0], [0.31, 0.06, 0.21], L.belt]);   // torso, shoulders, belt
  p.push(['head', [0, 0.03, 0], [0.09, 0.06, 0.09], L.skin], ['head', [0, 0.2, 0], [0.26, 0.28, 0.26], L.skin]);          // neck, head
  p.push(['head', [0, 0.34, -0.01], [0.28, 0.1, 0.28], L.hair], ['head', [0, 0.22, -0.12], [0.28, 0.22, 0.06], L.hair]);  // hair
  for (const s of ['L', 'R']) {
    p.push(['sh' + s, [0, -0.15, 0], [0.12, 0.3, 0.12], L.shirt]);                                             // upper arm
    p.push(['el' + s, [0, -0.15, 0], [0.1, 0.3, 0.1], L.skin], ['el' + s, [0, -0.34, 0], [0.11, 0.1, 0.11], L.skin]);   // forearm and hand
    p.push(['hip' + s, [0, -0.2, 0], [0.16, 0.4, 0.16], L.pants]);                                             // thigh
    p.push(['knee' + s, [0, -0.19, 0], [0.14, 0.38, 0.14], L.pants]);                                          // shin
    p.push(['ank' + s, [0, -0.015, 0.06], [0.13, 0.07, 0.26], L.shoe]);                                        // foot
  }
  return p;
}

const BOX = new THREE.BoxGeometry(1, 1, 1);

// The hero as a rig for the viewer (root, hips, j, hipsRest). `look` overrides any of the colours (shirt, pants, skin, shoe, hair, belt).
export function buildSmashTownHero(look = {}) {
  const L = { ...LOOK, ...look };
  const root = new THREE.Group();
  const j = {};
  for (const [name, parent, off] of RIG) {
    const g = new THREE.Group();
    g.position.set(off[0], off[1], off[2]);
    (parent ? j[parent] : root).add(g);
    j[name] = g;
  }
  const mats = new Map();
  const mat = (c) => { if (!mats.has(c)) mats.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, metalness: 0, flatShading: true })); return mats.get(c); };
  for (const [joint, c, s, color] of parts(L)) {
    const m = new THREE.Mesh(BOX, mat(color));
    m.scale.set(s[0], s[1], s[2]);
    m.position.set(c[0], c[1], c[2]);
    j[joint].add(m);
  }
  return { root, hips: j.hips, j, hipsRest: HIPS_Y, dispose() { for (const m of mats.values()) m.dispose(); } };
}
