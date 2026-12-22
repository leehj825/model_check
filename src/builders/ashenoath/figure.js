// 코드에서 짓는 15관절 인물: 각 관절에 원시 형태를 걸어서 src/core/mocap.js 클립이 그대로 구동한다.
const THREE = globalThis.THREE;   // three.js is a global in the viewer
import { BONES, PARENT } from '../../rig.js';
import { add, box, cylinder, sphere, PAL } from './unitParts.js';

const DIMS = {
  ankle: 0.1, shin: 0.34, thigh: 0.34, pelvisDrop: 0.06, pelvisHalf: 0.11, waist: 0.06, chest: 0.36, neck: 0.07,
  shoulderHalf: 0.21, upper: 0.27, fore: 0.24, headR: 0.17, handR: 0.06, footLen: 0.24, footW: 0.12, footH: 0.08,
};
const R = { pelvis: 0.1, torso: 0.15, chestX: 0.18, neck: 0.06, shoulder: 0.07, upperArm: 0.065, forearm: 0.055, thigh: 0.085, shin: 0.07 };
const Y = new THREE.Vector3(0, 1, 0);

export function buildFigure(look = {}) {
  const D = { ...DIMS, ...look.dims };
  const C = { body: 0x6a7a90, legs: 0x4a3a2a, skin: PAL.skin, shoes: 0x2e241c, hair: PAL.hairBrown, ...look.colours };

  const ankle = D.ankle, kneeY = ankle + D.shin, hipY = kneeY + D.thigh;
  const hipsY = hipY + D.pelvisDrop, torsoY = hipsY + D.waist, neckBase = torsoY + D.chest;
  const elbowY = neckBase - D.upper, wristY = elbowY - D.fore;

  // 절대 휴식 좌표 (Left = +x, 바라보는 방향 +z). 각 관절을 절대값으로 잡았다가 상대 offset 으로 바꾼다.
  const joints = { hips: [0, hipsY, 0], torso: [0, torsoY, 0], head: [0, neckBase, 0] };
  for (const [s, sx] of [['L', 1], ['R', -1]]) {
    joints['hip' + s] = [sx * D.pelvisHalf, hipY, 0];
    joints['knee' + s] = [sx * D.pelvisHalf, kneeY, 0];
    joints['ank' + s] = [sx * D.pelvisHalf, ankle, 0];
    joints['sh' + s] = [sx * D.shoulderHalf, neckBase, 0];
    joints['el' + s] = [sx * D.shoulderHalf, elbowY, 0];
    joints['wr' + s] = [sx * D.shoulderHalf, wristY, 0];
  }

  const root = new THREE.Group();
  const j = {};
  for (const b of BONES) { j[b] = new THREE.Group(); j[b].name = b; }
  for (const b of BONES) {
    const p = PARENT[b];
    if (p) { j[b].position.set(joints[b][0] - joints[p][0], joints[b][1] - joints[p][1], joints[b][2] - joints[p][2]); j[p].add(j[b]); }
    else { j[b].position.fromArray(joints[b]); root.add(j[b]); }
  }

  // 부모 관절에서 자식 관절까지 원기둥을 매운다 (가벼운 타퍼: 아래가 두꺼움).
  const bone = (parent, child, r, color, taper = 0.78) => {
    const dir = child.position.clone(), h = dir.length();
    if (h < 1e-6) return;
    const m = add(parent, cylinder(taper * r, r, h, 6), color, dir.x / 2, dir.y / 2, dir.z / 2);
    m.quaternion.setFromUnitVectors(Y, dir.normalize());
  };

  // 몸통과 골반
  bone(j.hips, j.torso, R.torso, C.body, 0.85);
  for (const s of ['L', 'R']) {
    bone(j.hips, j['hip' + s], R.pelvis, C.legs, 0.85);
    bone(j['hip' + s], j['knee' + s], R.thigh, C.legs, 0.82);
    bone(j['knee' + s], j['ank' + s], R.shin, C.legs, 0.78);
    bone(j.torso, j['sh' + s], R.shoulder, C.body, 0.85);
    bone(j['sh' + s], j['el' + s], R.upperArm, C.body, 0.8);
    bone(j['el' + s], j['wr' + s], R.forearm, C.body, 0.75);
  }

  // 흉부(어깨 기저부에서 목 기저부까지), 목, 머리
  add(j.torso, box(R.chestX * 2, D.chest, R.chestX * 1.4), C.body, 0, D.chest / 2, 0);
  add(j.head, cylinder(R.neck, R.neck, D.neck, 6), C.body, 0, D.neck / 2, 0);
  const headTop = neckBase + D.neck + 2 * D.headR;
  add(j.head, sphere(D.headR), C.hair, 0, D.neck + D.headR, 0);
  add(j.head, sphere(D.headR * 0.82), C.skin, 0, D.neck + D.headR, 0.03);
  add(j.head, box(D.headR * 0.4, D.headR * 0.16, D.headR * 0.1), PAL.eye, D.headR * 0.3, D.neck + D.headR + D.headR * 0.1, D.headR * 0.7);
  add(j.head, box(D.headR * 0.4, D.headR * 0.16, D.headR * 0.1), PAL.eye, -D.headR * 0.3, D.neck + D.headR + D.headR * 0.1, D.headR * 0.7);

  // 손과 발
  for (const s of ['L', 'R']) {
    add(j['wr' + s], sphere(D.handR), C.skin, 0, -D.handR * 0.7, 0);
    const fl = D.footLen, fw = D.footW, fh = D.footH;
    add(j['ank' + s], box(fw, fh, fl), C.shoes, 0, -fh / 2, fl / 2 - 0.04);
  }

  look.gear?.(j, D, C);
  return { root, hips: j.hips, j, hipsRest: joints.hips[1], dims: D, headTop };
}
