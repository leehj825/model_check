// 로우폴리 유닛 파트 헬퍼 (캐시된 기하/재질 + add / team ring)
const THREE = globalThis.THREE;   // three.js is a global in the viewer

const geoCache = {};
function cached(key, factory) {
  if (!geoCache[key]) geoCache[key] = factory();
  return geoCache[key];
}

export function box(w, h, d) {
  return cached(`box ${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
}
export function cone(r, h, seg = 5) {
  return cached(`cone ${r},${h},${seg}`, () => new THREE.ConeGeometry(r, h, seg));
}
export function cylinder(rt, rb, h, seg = 6) {
  return cached(`cyl ${rt},${rb},${h},${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
}
export function sphere(r, seg = 0) {
  return cached(`sphere ${r},${seg}`, () => new THREE.IcosahedronGeometry(r, seg));
}
export function torus(r, tube, rs = 6, ts = 16, arc = Math.PI * 2) {
  return cached(`torus ${r},${tube},${rs},${ts},${arc}`, () => new THREE.TorusGeometry(r, tube, rs, ts, arc));
}

const matCache = new Map();
function mat(color) {
  let m = matCache.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, flatShading: true, emissive: color, emissiveIntensity: 0.28 });
    matCache.set(color, m);
  }
  return m;
}

export function add(group, geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(geo, mat(color));
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  group.add(mesh);
  return mesh;
}

export const TEAM_RING = Object.freeze({ player: 0xffd84a, enemy: 0xff4a4a });

export function addTeamRing(group, team) {
  const ring = add(group, torus(0.38, 0.04), TEAM_RING[team] ?? TEAM_RING.enemy, 0, 0.03, 0, -Math.PI / 2);
  ring.userData.ring = true;
  return ring;
}

export function shade(color, f) {
  return new THREE.Color(color).multiplyScalar(f).getHex();
}

// 부위별 고정 색 (팀/직업 색과 별개로 쓰는 재질 팔레트)
export const PAL = Object.freeze({
  skin: 0xf0c29a, skinTan: 0xc98d62, eye: 0x1c1a22,
  hairBrown: 0x5a3820, hairRed: 0xb4501e, hairBlond: 0xe6c25a, hairWhite: 0xe8e6e0, hairBlack: 0x26222a,
  steel: 0xc4ccd6, iron: 0x6c7480, gold: 0xe8b62c, bone: 0xe4d8b4,
  leather: 0x7a4a28, wood: 0x9a6a3a, white: 0xf4f0e4, red: 0xc0302c, gem: 0x40e0ff,
});
