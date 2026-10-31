// Two pieces for each hand of a built figure, hung from its wrist: the thumb (on the forward side of the palm) and the other
// four fingers (a block below the palm). Each piece has its own joint, so it can be posed separately later. The figure's
// hands stay as the game made them; these are added to them.
const THREE = globalThis.THREE;   // three.js is loaded as a global (vendor/three.min.js) in the viewer

const BLOCK = new THREE.BoxGeometry(1, 1, 1);

// rig: a built figure (j with the wrists). colour: the skin colour. Adds joints thumbL / fingersL and thumbR / fingersR.
export function addHandPieces(rig, colour) {
  const mat = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.7, metalness: 0.02 });
  for (const s of ['L', 'R']) {
    const wr = rig.j['wr' + s];
    if (!wr) continue;
    const thumb = new THREE.Group(); thumb.name = 'thumb' + s; wr.add(thumb);
    const fingers = new THREE.Group(); fingers.name = 'fingers' + s; wr.add(fingers);
    const t = new THREE.Mesh(BLOCK, mat); t.scale.set(0.035, 0.07, 0.035); t.position.set(0, -0.045, 0.04); thumb.add(t);
    const f = new THREE.Mesh(BLOCK, mat); f.scale.set(0.07, 0.085, 0.055); f.position.set(0, -0.095, 0); fingers.add(f);
    rig.j['thumb' + s] = thumb; rig.j['fingers' + s] = fingers;
  }
  return rig;
}
