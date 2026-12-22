// 보스 룩: 오그르/잿빛 기사/잿빛 영주. 각 룩은 { idle, attack, colours, dims?, gear(j, D, C) }.
const THREE = globalThis.THREE;   // three.js is a global in the viewer
import { add, box, cone, cylinder, sphere, torus, PAL } from './unitParts.js';

// 오그르: 넓은 몸통, 큰 배, 작은 머리+아킬, 가죽 주머니, 거대한 스파이크 클럽.
function ogreGear(j, D, C) {
  // 큰 배 (몸통 앞 +z)
  add(j.torso, sphere(0.3), C.body, 0, D.chest * 0.3, 0.14);
  // 넓은 가슴판
  add(j.torso, box(D.chest * 1.4, D.chest * 0.9, D.chest * 0.7), C.body, 0, D.chest * 0.5, 0);
  // 아킬 (머리 양옆)
  add(j.head, cone(0.03, 0.13, 4), PAL.bone, D.headR * 0.35, D.neck + D.headR - 0.05, D.headR * 0.78, 0.3, 0, 0.4);
  add(j.head, cone(0.03, 0.13, 4), PAL.bone, -D.headR * 0.35, D.neck + D.headR - 0.05, D.headR * 0.78, 0.3, 0, -0.4);
  // 가죽 주머니 (골반)
  add(j.hips, cone(0.3, 0.5, 8), C.loincloth, 0, D.chest * 0.35, 0, 0, 0, Math.PI);
  add(j.hips, torus(0.24, 0.035, 6, 16), C.leather, 0, D.chest * 0.55, 0, -Math.PI / 2);
  // 거대한 스파이크 클럽 (오른손): 나무 자루 + 돌머리 + 스파이크
  const club = new THREE.Group();
  add(club, cylinder(0.05, 0.06, 1.1, 6), PAL.wood, 0, 0.5, 0);
  add(club, sphere(0.18), C.leather, 0, 1.05, 0);
  add(club, cone(0.05, 0.14, 4), PAL.iron, 0.14, 1.1, 0, 0, 0, Math.PI / 2);
  add(club, cone(0.05, 0.14, 4), PAL.iron, -0.14, 1.1, 0, 0, 0, -Math.PI / 2);
  add(club, cone(0.05, 0.14, 4), PAL.iron, 0, 1.22, 0, Math.PI, 0, 0);
  club.rotation.x = 0.6;
  j.wrR.add(club);
}

// 잿빛 기사: 검은 판금, 뿔 달린 풀헬멧+보라 발광 눈틈, 찢어진 검은 망토, 거대 검.
function ashKnightGear(j, D, C) {
  // 가슴 판금
  add(j.torso, box(D.chest * 1.2, D.chest * 0.95, D.chest * 0.66), C.armor, 0, D.chest * 0.52, 0.01);
  add(j.torso, torus(0.2, 0.03, 6, 16), C.armor2, 0, D.chest * 0.6, 0.04, -Math.PI / 2);
  // 어깨 갑옷
  add(j.shL, sphere(0.14), C.armor, 0, 0.02, 0);
  add(j.shR, sphere(0.14), C.armor, 0, 0.02, 0);
  // 뿔 달린 풀헬멧 + 발광 눈틈 (머리)
  add(j.head, sphere(D.headR * 1.15), C.helm, 0, D.neck + D.headR, 0);
  add(j.head, cone(0.03, 0.18, 4), C.armor2, D.headR * 0.5, D.neck + D.headR + 0.06, 0, 0, 0, 0.4);
  add(j.head, cone(0.03, 0.18, 4), C.armor2, -D.headR * 0.5, D.neck + D.headR + 0.06, 0, 0, 0, -0.4);
  add(j.head, box(D.headR * 0.7, D.headR * 0.12, D.headR * 0.1), C.glow, 0, D.neck + D.headR + 0.02, D.headR * 0.95);
  // 찢어진 검은 망토 (몸통 뒤 -z)
  add(j.torso, box(0.52, 0.7, 0.05), C.cape, 0, D.chest * 0.4, -0.26, 0.22, 0, 0);
  // 거대 검 (오른손): 긴 검자 + 금색 횡수 + 넓은 검신
  const blade = new THREE.Group();
  add(blade, cylinder(0.035, 0.035, 0.2, 6), C.grip, 0, -0.06, 0);
  add(blade, box(0.26, 0.06, 0.08), C.armor2, 0, 0.04, 0);
  add(blade, box(0.07, 0.8, 0.03), C.blade, 0, 0.44, 0.02, 0.12, 0, 0);
  add(blade, cone(0.035, 0.14, 4), C.blade, 0, 0.88, 0.06, 0.12, 0, 0);
  blade.rotation.x = 1.1;
  j.wrR.add(blade);
}

// 잿빛 영주: 검은 로브 치마, 불타는 왕관(주황/빨강 콘), 발광 눈, 긴 망토, 재의 구체 지팡이.
function ashLordGear(j, D, C) {
  // 검은 로브 치마 (골반)
  add(j.hips, cone(0.3, 0.7, 8), C.robe, 0, D.chest * 0.3, 0, 0, 0, Math.PI);
  add(j.hips, torus(0.24, 0.03, 6, 16), C.belt, 0, D.chest * 0.5, 0, -Math.PI / 2);
  // 발광 눈 (머리)
  add(j.head, box(D.headR * 0.4, D.headR * 0.18, D.headR * 0.12), C.eye, D.headR * 0.3, D.neck + D.headR + D.headR * 0.1, D.headR * 0.72);
  add(j.head, box(D.headR * 0.4, D.headR * 0.18, D.headR * 0.12), C.eye, -D.headR * 0.3, D.neck + D.headR + D.headR * 0.1, D.headR * 0.72);
  // 불타는 왕관 (머리 위): 주황/빨강 콘
  add(j.head, torus(0.13, 0.03, 6, 16), C.belt, 0, D.neck + D.headR + 0.14, 0, -Math.PI / 2);
  add(j.head, cone(0.035, 0.16, 4), C.flame, 0.1, D.neck + D.headR + 0.2, 0);
  add(j.head, cone(0.035, 0.16, 4), C.flame2, 0, D.neck + D.headR + 0.22, 0);
  add(j.head, cone(0.035, 0.16, 4), C.flame, -0.1, D.neck + D.headR + 0.2, 0);
  // 긴 망토 (몸통 뒤 -z)
  add(j.torso, box(0.5, 0.8, 0.05), C.cape, 0, D.chest * 0.3, -0.24, 0.16, 0, 0);
  // 재의 구체 지팡이 (오른손): 검은 자루 + 발광 구체
  const staff = new THREE.Group();
  add(staff, cylinder(0.03, 0.035, 1.2, 6), PAL.wood, 0, 0.5, 0);
  add(staff, sphere(0.08), C.glow, 0, 1.1, 0);
  add(staff, cone(0.04, 0.1, 4), C.flame, 0, 1.18, 0);
  j.wrR.add(staff);
}

export const BOSS_LOOKS = {
  ogre: {
    idle: 'idle',
    attack: 'slashHeavy',
    dims: { shin: 0.32, thigh: 0.32, headR: 0.13, shoulderHalf: 0.32, chest: 0.46 },
    colours: { body: 0x6a5a3a, legs: 0x3a2e1a, skin: 0x8a9a5a, hair: 0x3a3a2a, eye: PAL.eye, leather: PAL.leather, loincloth: 0x5a3a20, wood: PAL.wood },
    gear: ogreGear,
  },
  ash_knight: {
    idle: 'idleSword',
    attack: 'slashHeavy',
    dims: { shin: 0.34, thigh: 0.34, headR: 0.14, shoulderHalf: 0.28, chest: 0.42 },
    colours: { body: 0x2a2a30, legs: 0x1e1e24, skin: PAL.skin, hair: 0x1a1a1a, eye: PAL.eye, armor: 0x3a3a42, armor2: 0x50505a, helm: 0x2a2a30, glow: 0xff7a1a, cape: 0x1a1420, blade: PAL.steel, grip: PAL.leather },
    gear: ashKnightGear,
  },
  ash_lord: {
    idle: 'idleStaff',
    attack: 'cast',
    dims: { shin: 0.34, thigh: 0.34, headR: 0.15, shoulderHalf: 0.2, chest: 0.34 },
    colours: { body: 0x2a1a3a, legs: 0x1a1420, skin: PAL.skin, hair: PAL.hairBlack, eye: 0xff5a1a, robe: 0x2a1a3a, belt: PAL.gold, flame: 0xff7a1a, flame2: 0xc0302c, glow: 0xffa030, cape: 0x1a0e20, wood: PAL.wood },
    gear: ashLordGear,
  },
};
