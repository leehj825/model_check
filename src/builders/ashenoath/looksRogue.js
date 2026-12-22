// 파티 도적 룩: 깊은 후드·붉은 목가리개·가죽 벨트 주머니·양손 단검. 각 룩은 { idle, attack, colours, gear(j, D, C) }.
const THREE = globalThis.THREE;   // three.js is a global in the viewer
import { add, box, cone, cylinder, sphere, torus, PAL } from './unitParts.js';

// 도적: 검은 슬레이트 옷에 깊은 후드, 입가린 붉은 가리개, 가죽 벨트+주머니, 등 뒤 짧은 망토, 양손 단검.
function rogueGear(j, D, C) {
  // 깊은 후드 + 가리개 + 갈색 머리 (머리)
  add(j.head, sphere(D.headR * 1.12, 0), PAL.hairBrown, 0, D.neck + D.headR, 0);
  add(j.head, cone(0.21, 0.3, 6), C.hood, 0, D.neck + D.headR + 0.04, -0.04, 0.3, 0, 0);
  add(j.head, box(0.3, 0.09, 0.06), C.scarf, 0, D.neck + D.headR - 0.08, 0.12, 0.1, 0, 0);

  // 슬레이트 상의 + 가죽 벨트 + 금 버클 (몸통)
  add(j.torso, box(D.chest * 1.06, D.chest * 0.96, D.chest * 0.58), C.body, 0, D.chest * 0.52, 0.01);
  add(j.torso, cylinder(0.19, 0.19, 0.07, 8), PAL.leather, 0, 0.04, 0);
  add(j.torso, box(0.08, 0.08, 0.05), PAL.gold, 0, 0.05, 0.2);
  add(j.torso, box(0.1, 0.1, 0.08), PAL.leather, 0.18, 0.0, 0.05);

  // 짧은 망토 (몸통 뒤 -z)
  add(j.torso, box(0.46, 0.4, 0.04), C.cape, 0, D.chest * 0.32, -0.23, 0.14, 0, 0);

  // 강철 어깨 패 (양 어깨)
  add(j.shL, sphere(0.1), PAL.iron, 0, 0.02, 0);
  add(j.shR, sphere(0.1), PAL.iron, 0, 0.02, 0);

  // 양손 단검: 손잡이 + 금 횡수 + 짧은 검신
  const mkDagger = () => {
    const g = new THREE.Group();
    add(g, cylinder(0.022, 0.024, 0.14, 6), PAL.leather, 0, -0.05, 0);
    add(g, box(0.12, 0.03, 0.04), PAL.gold, 0, 0.02, 0);
    add(g, cone(0.045, 0.34, 4), PAL.steel, 0, 0.2, 0.01, 0, 0, Math.PI / 2);
    return g;
  };
  const dl = mkDagger(); dl.rotation.z = 0.3; j.wrL.add(dl);
  const dr = mkDagger(); dr.rotation.z = -0.3; j.wrR.add(dr);
}

export const ROGUE_LOOKS = {
  rogue: {
    idle: 'idle',
    attack: 'stab',
    colours: {
      body: 0x404a58, legs: 0x2a2630, hood: 0x333a46,
      scarf: PAL.red, cape: 0x2c3340, hair: PAL.hairBrown, skin: PAL.skin,
    },
    gear: rogueGear,
  },
};
