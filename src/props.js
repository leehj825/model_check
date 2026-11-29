// Static props: the Nightfall Settlement buildings and structures (data/props/structures.js), as the game draws them.
// Their meshes are not skinned, so they have no bones and no motion. The viewer shows them in the Props mode.
import STRUCT from '../data/props/structures.js';

const THREE = globalThis.THREE;   // three.js is loaded as a global (vendor/three.min.js) in the viewer

export const PROPS = {
  well: 'Well', smith: 'Blacksmith', range: 'Archery range', tent: 'Tent',
  tree: 'Tree', campfire: 'Campfire', fence: 'Fence', wall: 'Wall',
};

// The meshes of one prop, decoded as the game decodes them: positions in metres, normals, UVs and indices (plain arrays)
export function propData(key) {
  const d = STRUCT.parts[key];
  if (!d) throw new Error(`no prop "${key}"`);
  const bytes = (s) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  const p = new Int16Array(bytes(d.pos).buffer), uv = new Uint16Array(bytes(d.uv).buffer), nr = new Int8Array(bytes(d.nor).buffer);
  const position = new Float32Array(d.n * 3), normal = new Float32Array(d.n * 3), uvs = new Float32Array(d.n * 2);
  for (let i = 0; i < d.n * 3; i++) { position[i] = p[i] / 1000; normal[i] = nr[i] / 127; }
  for (let i = 0; i < d.n * 2; i++) uvs[i] = uv[i] / 65535;
  return { name: PROPS[key] || key, nv: d.n, position, normal, uv: uvs, index: new Uint16Array(bytes(d.idx).buffer), texture: STRUCT.tex[d.t] };
}

// A prop as a rig for the viewer: a static mesh with its texture (flipped, as the game draws it)
export function buildProp(key) {
  return propRig(propData(key), key);
}

// A static .cmf model (decoded by cmf.js) as a prop
// gltfUv: the uvs are glTF's (v = 0 at the top of the image, as .cmf says), not this viewer's own props'
export function buildPropFromModel(model, key, gltfUv = false) {
  return propRig({ name: model.name, nv: model.nv, position: model.position, normal: model.normal, uv: model.uv, index: model.index, texture: model.textures?.base || '' }, key, gltfUv);
}

function propRig(d, key, gltfUv = false) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(d.position, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(d.normal, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
  geo.setIndex(new THREE.BufferAttribute(d.index, 1));
  const tex = new THREE.TextureLoader().load(d.texture);
  tex.flipY = !gltfUv; tex.encoding = THREE.sRGBEncoding;
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0, side: THREE.DoubleSide }));
  const root = new THREE.Group();
  root.add(mesh);
  geo.computeBoundingBox();
  return { kind: 'prop', static: true, prop: { key, label: d.name, nv: d.nv, texture: d.texture, geometry: geo }, root, propMesh: mesh, j: {}, joints: {}, tilt: null, hipsRest: 0, headTop: geo.boundingBox.max.y };
}
