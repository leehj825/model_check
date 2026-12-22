// 민초/난민 룩: 갈라진 갈색 무명 천, 잿빛 망토, 산발, 등에 지닌 짐가방. 각 룩은 { idle, attack, colours, gear(j, D, C) }.
const THREE = globalThis.THREE;   // three.js is a global in the viewer
import { add, box, cone, cylinder, sphere, torus, PAL } from './unitParts.js';

// 난민: 갈라진 갈색 무명 천+수선, 잿빛 망토, 산발, 등에 지닌 짐가방. 무기는 없다.
function refugeeGear(j, D, C) {
  // 산발 (머리 뒤로 넘어간 머리카락 2갈래)
  add(j.head, cone(0.07, 0.16, 4), C.hair, D.headR * 0.4, D.neck + D.headR + 0.02, -0.06, 0.5, 0, 0.3);
  add(j.head, cone(0.07, 0.16, 4), C.hair, -D.headR * 0.4, D.neck + D.headR + 0.02, -0.06, 0.5, 0, -0.3);

  // 갈라진 갈색 무명 천 + 수선 (몸통)
  add(j.torso, box(D.chest * 1.0, D.chest * 1.0, D.chest * 0.56), C.body, 0, D.chest * 0.52, 0.01);
  add(j.torso, box(0.1, 0.14, 0.05), C.patch, D.chest * 0.3, D.chest * 0.4, 0.28, 0.1, 0, 0.2);
  add(j.torso, box(0.08, 0.1, 0.05), C.patch, -D.chest * 0.28, D.chest * 0.2, 0.28, -0.1, 0, 0);
  add(j.torso, cylinder(0.18, 0.18, 0.05, 8), PAL.leather, 0, 0.04, 0);

  // 잿빛 망토 (양 어깨 + 몸통 뒤 -z)
  add(j.shL, cone(0.12, 0.2, 6), C.shawl, 0, 0.02, 0, 0, 0, 0);
  add(j.shR, cone(0.12, 0.2, 6), C.shawl, 0, 0.02, 0, 0, 0, 0);
  add(j.torso, box(0.46, 0.6, 0.05), C.shawl, 0, D.chest * 0.42, -0.24, 0.16, 0, 0);

  // 등에 지닌 짐가방 (몸통 뒤 -z): 소품 묶음 + 끈
  const sack = new THREE.Group();
  add(sack, sphere(0.13, 0), C.patch, 0, 0, 0);
  add(sack, torus(0.08, 0.02, 6, 12), PAL.leather, 0, 0.1, 0, -Math.PI / 2);
  sack.position.set(0.06, D.chest * 0.5, -0.3);
  j.torso.add(sack);
}

export const CIVILIAN_LOOKS = {
  refugee: {
    idle: 'idle',
    attack: 'stab',
    colours: { body: 0x7a5a3a, legs: 0x4a3a2a, hair: 0x4a3020, patch: 0x8a7a5a, shawl: 0x8a8a80, shoes: 0x3a2e22 },
    gear: refugeeGear,
  },
};
