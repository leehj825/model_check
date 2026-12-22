// 적/몬스터 룩: 곱슬(짧은 다리·큰 머리·긴 귀·단검)·오rc(굵은 몸·송곳니·양손 도끼)·곱슬궁수(빨간 모자·작은 활). 각 룩은 { idle, attack, colours, dims?, gear(j, D, C) }.
const THREE = globalThis.THREE;   // three.js is a global in the viewer
import { add, box, cone, cylinder, sphere, torus, PAL } from './unitParts.js';

// 곱슬: 큰 머리·긴 뾰족 귀·노란 눈, 갈라진 갈색 조끼, 오른손 둔한 단검.
function goblinGear(j, D, C) {
  // 긴 뾰족 귀 (머리 양 옆 +x/−x로 튀어나옴)
  add(j.head, cone(0.05, 0.2, 4), C.skin, D.headR * 0.7, D.neck + D.headR + 0.03, 0, 0, 0, -1.4);
  add(j.head, cone(0.05, 0.2, 4), C.skin, -D.headR * 0.7, D.neck + D.headR + 0.03, 0, 0, 0, 1.4);

  // 노란 눈 (기반 검은 눈 위에 덧둠)
  add(j.head, box(D.headR * 0.32, D.headR * 0.16, D.headR * 0.08), C.eye, D.headR * 0.32, D.neck + D.headR + D.headR * 0.1, D.headR * 0.78);
  add(j.head, box(D.headR * 0.32, D.headR * 0.16, D.headR * 0.08), C.eye, -D.headR * 0.32, D.neck + D.headR + D.headR * 0.1, D.headR * 0.78);

  // 갈라진 갈색 조끼 + 가죽 허리띠 (몸통)
  add(j.torso, box(D.chest * 0.96, D.chest * 0.9, D.chest * 0.54), C.body, 0, D.chest * 0.5, 0.01);
  add(j.torso, box(D.chest * 0.5, D.chest * 0.4, 0.04), C.patch, 0.16, D.chest * 0.36, 0.28, 0.1, 0, 0);
  add(j.torso, cylinder(0.19, 0.19, 0.06, 8), PAL.leather, 0, 0.04, 0);

  // 둔한 단검 (오른손)
  const knife = new THREE.Group();
  add(knife, cylinder(0.022, 0.028, 0.16, 5), PAL.leather, 0, -0.05, 0);
  add(knife, cone(0.05, 0.3, 4), PAL.iron, 0, 0.16, 0.01, 0, 0, Math.PI / 2);
  knife.rotation.x = 0.3;
  j.wrR.add(knife);
}

// 오rc: 굵은 몸통, 두 송곳니, 철 어깨 가시, 오른손 양손 도끼.
function orcGear(j, D, C) {
  // 두 송곳니 (턱 앞, 위·밖으로)
  add(j.head, cone(0.03, 0.13, 4), PAL.bone, D.headR * 0.35, D.neck + D.headR - 0.05, D.headR * 0.78, 0.5, 0, 0.2);
  add(j.head, cone(0.03, 0.13, 4), PAL.bone, -D.headR * 0.35, D.neck + D.headR - 0.05, D.headR * 0.78, 0.5, 0, -0.2);

  // 두꺼운 검은 가죽 갑옷 + 철 어깨 가시 (양 어깨)
  add(j.torso, box(D.chest * 1.12, D.chest * 0.98, D.chest * 0.62), C.body, 0, D.chest * 0.52, 0.01);
  add(j.shL, cone(0.05, 0.18, 4), PAL.iron, 0, 0.08, 0, 0, 0, -0.3);
  add(j.shR, cone(0.05, 0.18, 4), PAL.iron, 0, 0.08, 0, 0, 0, 0.3);

  // 양손 도끼 (오른손): 나무 자루 + 강철 도끼머리
  const axe = new THREE.Group();
  add(axe, cylinder(0.03, 0.036, 0.72, 6), PAL.wood, 0, 0.1, 0);
  add(axe, cone(0.14, 0.26, 6), PAL.steel, 0.13, 0.46, 0, 0, 0, -Math.PI / 2);
  axe.rotation.x = 0.4;
  j.wrR.add(axe);
}

// 곱슬궁수: 곱슬과 같으나 빨간 모자, 등 뒤 화살통, 왼손 작은 활.
function goblinArcherGear(j, D, C) {
  // 긴 귀 + 노란 눈 (곱슬과 동일)
  add(j.head, cone(0.05, 0.2, 4), C.skin, D.headR * 0.7, D.neck + D.headR + 0.03, 0, 0, 0, -1.4);
  add(j.head, cone(0.05, 0.2, 4), C.skin, -D.headR * 0.7, D.neck + D.headR + 0.03, 0, 0, 0, 1.4);
  add(j.head, box(D.headR * 0.32, D.headR * 0.16, D.headR * 0.08), C.eye, D.headR * 0.32, D.neck + D.headR + D.headR * 0.1, D.headR * 0.78);
  add(j.head, box(D.headR * 0.32, D.headR * 0.16, D.headR * 0.08), C.eye, -D.headR * 0.32, D.neck + D.headR + D.headR * 0.1, D.headR * 0.78);

  // 빨간 모자 (머리)
  add(j.head, cone(D.headR * 0.95, D.headR * 0.8, 6), C.cap, 0, D.neck + D.headR + 0.06, 0.01);

  // 조끼 + 등 뒤 화살통 + 화살 (몸통)
  add(j.torso, box(D.chest * 0.96, D.chest * 0.9, D.chest * 0.54), C.body, 0, D.chest * 0.5, 0.01);
  add(j.torso, cylinder(0.06, 0.06, 0.46, 6), PAL.leather, 0.1, D.chest * 0.4, -0.24, 0.3, 0, 0);
  add(j.torso, cone(0.03, 0.09, 3), PAL.steel, 0.1, D.chest * 0.64, -0.24, 0.3, 0, 0);

  // 작은 활 (왼손): 토러스 호 + 사발
  const bow = new THREE.Group();
  add(bow, torus(0.3, 0.025, 6, 12, Math.PI), PAL.wood, 0, 0, 0);
  add(bow, cylinder(0.006, 0.006, 0.6, 4), PAL.white, 0, 0, 0, 0, 0, Math.PI / 2);
  j.wrL.add(bow);
}

const G_DIMS = { shin: 0.26, thigh: 0.26, headR: 0.2, shoulderHalf: 0.18 };

export const GOBLIN_LOOKS = {
  goblin: {
    idle: 'idle',
    attack: 'stab',
    dims: G_DIMS,
    colours: { body: 0x6a4a2a, legs: 0x3a2a1a, skin: 0x6aa83a, hair: 0x3a5a1a, eye: 0xf0d020, patch: 0x4a3320 },
    gear: goblinGear,
  },
  orc: {
    idle: 'idle',
    attack: 'slashHeavy',
    dims: { shin: 0.36, thigh: 0.36, headR: 0.19, shoulderHalf: 0.3, chest: 0.4 },
    colours: { body: 0x3a3020, legs: 0x2a2218, skin: 0x4a7a2a, hair: 0x2a2a1a, eye: 0xd03020 },
    gear: orcGear,
  },
  goblin_archer: {
    idle: 'idle',
    attack: 'shoot',
    dims: G_DIMS,
    colours: { body: 0x6a4a2a, legs: 0x3a2a1a, skin: 0x7ab83a, hair: 0x3a5a1a, eye: 0xf0d020, cap: PAL.red },
    gear: goblinArcherGear,
  },
};
