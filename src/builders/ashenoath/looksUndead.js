// 적/언데드 룩: 고블린주술사(깃털관·보라천·뼈 지팡이)·해골(가느다란 뼈·갈비뼈·녹슨검)·방패수(두꺼운갑·폐쇄투구·타워방패·짧은창). 각 룩은 { idle, attack, colours, dims?, gear(j, D, C) }.
const THREE = globalThis.THREE;   // three.js is a global in the viewer
import { add, box, cone, cylinder, sphere, PAL } from './unitParts.js';

// 고블린 주술사: 큰 뾰족 귀, 머리 위 깃털 관, 보라 망토, 오른손 뼈 지팡이. 작고 마나를 다루는 시전자.
function goblinShamanGear(j, D, C) {
  // 큰 뾰족 귀 (머리 양 옆)
  add(j.head, cone(0.05, 0.2, 4), C.skin, D.headR * 0.7, D.neck + D.headR + 0.02, 0, 0, 0, -1.5);
  add(j.head, cone(0.05, 0.2, 4), C.skin, -D.headR * 0.7, D.neck + D.headR + 0.02, 0, 0, 0, 1.5);

  // 깃털 관 (머리): 보라 깃털 세 개가 위·양옆으로 솟음
  add(j.head, cone(0.03, 0.26, 4), C.feather, 0.07, D.neck + D.headR + 0.14, 0.01, 0, 0, 0.35);
  add(j.head, cone(0.03, 0.26, 4), C.feather, -0.07, D.neck + D.headR + 0.14, 0.01, 0, 0, -0.35);
  add(j.head, cone(0.03, 0.3, 4), C.feather, 0, D.neck + D.headR + 0.18, 0.02, 0, 0, 0);

  // 보라 천 망토 (몸통 + 골반 치마)
  add(j.torso, box(D.chest * 1.0, D.chest * 0.9, D.chest * 0.56), C.cloth, 0, D.chest * 0.5, 0.01);
  add(j.hips, cone(0.22, 0.5, 6), C.cloth, 0, D.chest * 0.35, 0, 0, 0, Math.PI);
  add(j.torso, cylinder(0.2, 0.2, 0.06, 8), PAL.bone, 0, 0.05, 0);

  // 뼈 지팡이 (오른손): 나무 자루 + 머리뼈 장식
  const staff = new THREE.Group();
  add(staff, cylinder(0.025, 0.03, 1.0, 6), PAL.wood, 0, 0.46, 0);
  add(staff, sphere(0.07), PAL.bone, 0, 1.0, 0);
  add(staff, cone(0.04, 0.12, 4), PAL.bone, 0, 1.12, 0);
  j.wrR.add(staff);
}

// 해골: 온몸 뼈색, 검은 눈알窪, 갈비뼈, 오른손 녹슨 검.
function skeletonGear(j, D, C) {
  // 검은 눈알窪 (머리): 두 개의 어두운 구멍
  add(j.head, box(D.headR * 0.3, D.headR * 0.24, D.headR * 0.1), PAL.eye, D.headR * 0.3, D.neck + D.headR + D.headR * 0.05, D.headR * 0.6);
  add(j.head, box(D.headR * 0.3, D.headR * 0.24, D.headR * 0.1), PAL.eye, -D.headR * 0.3, D.neck + D.headR + D.headR * 0.05, D.headR * 0.6);

  // 갈비뼈 (몸통): 얇은 뼈 세 줄 + 중앙 흉골
  add(j.torso, box(D.chest * 0.92, 0.04, 0.05), C.body, 0, D.chest * 0.62, D.chest * 0.3, -0.12, 0, 0);
  add(j.torso, box(D.chest * 0.86, 0.04, 0.05), C.body, 0, D.chest * 0.5, D.chest * 0.3, -0.12, 0, 0);
  add(j.torso, box(D.chest * 0.8, 0.04, 0.05), C.body, 0, D.chest * 0.38, D.chest * 0.3, -0.12, 0, 0);
  add(j.torso, box(0.03, D.chest * 0.5, 0.03), C.body, 0, D.chest * 0.5, D.chest * 0.32);

  // 녹슨 검 (오른손): 손잡이 + 녹슨 횡수 + 녹슨 검신
  const sword = new THREE.Group();
  add(sword, cylinder(0.025, 0.03, 0.14, 5), C.wood, 0, -0.06, 0);
  add(sword, box(0.16, 0.04, 0.05), C.rust, 0, 0.03, 0);
  add(sword, box(0.04, 0.5, 0.02), C.rust, 0, 0.3, 0.02, 0.12, 0, 0);
  sword.rotation.x = 1.1;
  j.wrR.add(sword);
}

// 방패수: 두꺼운 흉갑·어깨갑, 폐쇄 투구(망사 슬릿), 왼손 타워 방패(문장), 오른손 짧은 창.
function shieldGuardGear(j, D, C) {
  // 두꺼운 흉갑 + 상부 흉갑 (몸통)
  add(j.torso, box(D.chest * 1.3, D.chest * 1.0, D.chest * 0.72), C.armor, 0, D.chest * 0.55, 0.02);
  add(j.torso, box(D.chest * 1.22, 0.06, D.chest * 0.68), C.helmet, 0, D.chest * 0.66, 0.02);

  // 어깨 갑옷
  add(j.shL, sphere(0.15), C.armor, 0, 0.02, 0);
  add(j.shR, sphere(0.15), C.armor, 0, 0.02, 0);

  // 폐쇄 투구 + 망사 슬릿 (머리)
  add(j.head, sphere(D.headR * 1.06), C.helmet, 0, D.neck + D.headR + 0.02, 0);
  add(j.head, box(D.headR * 1.5, 0.03, D.headR * 0.5), PAL.eye, 0, D.neck + D.headR + 0.06, D.headR * 0.58);

  // 큰 타워 방패 (왼손): 방패판 + 문장 테두리 + 금 방패대
  const shield = new THREE.Group();
  add(shield, box(0.34, 0.7, 0.06), C.armor, 0, 0, 0);
  add(shield, box(0.36, 0.72, 0.02), C.emblem, 0, 0, 0.04);
  add(shield, sphere(0.07), PAL.gold, 0, 0.05, 0.06);
  shield.rotation.y = Math.PI / 2;
  j.wrL.add(shield);

  // 짧은 창 (오른손): 나무 자루 + 강철 창끝
  const spear = new THREE.Group();
  add(spear, cylinder(0.02, 0.02, 0.8, 6), PAL.wood, 0, 0.34, 0);
  add(spear, cone(0.05, 0.16, 4), PAL.steel, 0, 0.86, 0);
  j.wrR.add(spear);
}

const SMALL = { shin: 0.26, thigh: 0.26, headR: 0.2, shoulderHalf: 0.16 };
const BULKY = { shin: 0.34, thigh: 0.34, headR: 0.18, shoulderHalf: 0.28, chest: 0.42 };

export const UNDEAD_LOOKS = {
  goblin_shaman: {
    idle: 'idleStaff',
    attack: 'cast',
    dims: SMALL,
    colours: { body: 0x5a7a2a, legs: 0x3a3018, skin: 0x7aa83a, hair: 0x2a3a1a, eye: 0xf0d020, cloth: 0x6a4ac0, feather: 0xb070d0 },
    gear: goblinShamanGear,
  },
  skeleton: {
    idle: 'idle',
    attack: 'slash',
    dims: { shin: 0.3, thigh: 0.3, headR: 0.16, shoulderHalf: 0.16, chest: 0.32 },
    colours: { body: 0xd8ccb0, legs: 0xc8bca0, skin: 0xd8ccb0, shoes: 0xa89878, hair: 0xc8bca0, rust: 0x9a5a2a, wood: 0x5a4028 },
    gear: skeletonGear,
  },
  shield_guard: {
    idle: 'idleSword',
    attack: 'slash',
    dims: BULKY,
    colours: { body: 0x8a8a5a, legs: 0x5a5a4a, skin: PAL.skin, hair: 0x3a3a2a, armor: 0x9a9a6a, helmet: 0x6a6a4a, emblem: 0xc0302c },
    gear: shieldGuardGear,
  },
};
