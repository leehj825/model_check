// 파티 마도사·성직자 룩: 지팡이/망치 장비로 완성. 각 룩은 { idle, attack, colours, gear(j, D, C) }.
const THREE = globalThis.THREE;   // three.js is a global in the viewer
import { add, box, cone, cylinder, sphere, torus, PAL } from './unitParts.js';

// 마도사: 보라 망토(허리에서 퍼지는 치마), 높은 뾰족 모자+금 밴드, 오른손 나무 지팡이(파란 수정).
function mageGear(j, D, C) {
  // 보라 망토 치마 (골반에서 허벅지 덮음)
  add(j.hips, cone(0.24, 0.6, 8), C.robe, 0, D.chest * 0.4, 0, 0, 0, Math.PI);
  add(j.hips, torus(0.22, 0.03, 6, 16), PAL.gold, 0, D.chest * 0.6, 0, -Math.PI / 2);

  // 높은 뾰족 모자 + 금 밴드 + 챙 (머리)
  add(j.head, cone(0.2, 0.34, 6), C.robe, 0, D.neck + D.headR + 0.12, 0.03);
  add(j.head, torus(0.13, 0.025, 6, 16), PAL.gold, 0, D.neck + D.headR + 0.02, 0, -Math.PI / 2);
  add(j.head, cone(0.26, 0.03, 8), PAL.gold, 0, D.neck + D.headR + 0.03, 0, 0, 0, Math.PI);

  // 지팡이 (오른손): 나무 자루 + 파란 수정 (PAL.gem)
  const staff = new THREE.Group();
  add(staff, cylinder(0.025, 0.03, 1.1, 6), PAL.wood, 0, 0.48, 0);
  add(staff, cone(0.05, 0.1, 6), PAL.gem, 0, 1.05, 0);
  add(staff, sphere(0.05), PAL.gem, 0, 1.0, 0);
  j.wrR.add(staff);
}

// 성직자: 하양/크림 로브, 금 어깨 스틸, 금 관, 금발, 오른손 망치/태양 지팡이, 골반에 붉은 책.
function clericGear(j, D, C) {
  // 크림 로브 치마 + 금 허리띠 (골반)
  add(j.hips, cone(0.24, 0.58, 8), C.robe, 0, D.chest * 0.38, 0, 0, 0, Math.PI);
  add(j.hips, cylinder(0.2, 0.2, 0.07, 8), PAL.gold, 0, D.chest * 0.6, 0);

  // 금 관 + 금발 (머리)
  add(j.head, torus(0.13, 0.028, 6, 16), PAL.gold, 0, D.neck + D.headR + 0.06, 0, -Math.PI / 2);
  add(j.head, sphere(D.headR * 0.95), C.hair, 0, D.neck + D.headR + 0.02, 0);

  // 금 어깨 스틸 (양 어깨)
  add(j.shL, sphere(0.11), PAL.gold, 0, 0, 0);
  add(j.shR, sphere(0.11), PAL.gold, 0, 0, 0);

  // 망치 (오른손): 손잡이 + spiked 머릿돌
  const mace = new THREE.Group();
  add(mace, cylinder(0.025, 0.025, 0.4, 6), PAL.wood, 0, 0.1, 0);
  add(mace, sphere(0.075), PAL.gold, 0, 0.33, 0);
  add(mace, cone(0.03, 0.1, 4), PAL.gold, 0.09, 0.33, 0, 0, 0, Math.PI / 2);
  add(mace, cone(0.03, 0.1, 4), PAL.gold, -0.09, 0.33, 0, 0, 0, -Math.PI / 2);
  mace.rotation.x = 0.5;
  j.wrR.add(mace);

  // 붉은 책 (골반)
  add(j.hips, box(0.18, 0.22, 0.05), PAL.red, 0.12, D.chest * 0.3, 0.14, 0, 0, 0.2);
}

export const CASTER_LOOKS = {
  mage: {
    idle: 'idleStaff',
    attack: 'cast',
    colours: { body: 0x6a4ac0, robe: 0x5a3fb0, legs: 0x2a2350, hair: PAL.hairWhite, skin: PAL.skin },
    gear: mageGear,
  },
  cleric: {
    idle: 'idleStaff',
    attack: 'cast',
    colours: { body: 0xe8e0c0, robe: 0xf4f0e4, legs: 0xb8a870, hair: PAL.hairBlond, skin: PAL.skin },
    gear: clericGear,
  },
};
