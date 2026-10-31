// Two pieces for each hand of a built figure, hung from its wrist: the thumb (on the forward side of the palm) and the other
// four fingers (a block below the palm). Each piece has its own joint, so it can be posed separately later. The figure's
// hands stay as the game made them; these are added to them.
const THREE = globalThis.THREE;   // three.js is loaded as a global (vendor/three.min.js) in the viewer

const BLOCK = new THREE.BoxGeometry(1, 1, 1);

// The default hand: about the size of the figure's own default hands
export const DEFAULT_HAND = { w: 0.1, l: 0.1, dy: -0.02 };

// rig: a built figure (j with the wrists). colour: the skin colour. hand: { w, l, dy } in metres: the width and length of the
// hand, and where its top sits relative to the wrist (positive is up the arm). Adds joints thumbL / fingersL and thumbR / fingersR.
export function addHandPieces(rig, colour, hand = DEFAULT_HAND) {
  const mat = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.7, metalness: 0.02 });
  const { w, l, dy } = hand;
  for (const s of ['L', 'R']) {
    const wr = rig.j['wr' + s];
    if (!wr) continue;
    const thumb = new THREE.Group(); thumb.name = 'thumb' + s; wr.add(thumb);
    const fingers = new THREE.Group(); fingers.name = 'fingers' + s; wr.add(fingers);
    // the other four fingers: a block whose top is at dy, hanging down l
    const f = new THREE.Mesh(BLOCK, mat); f.scale.set(w, l * 0.8, w * 0.7); f.position.set(0, dy - l * 0.4, 0); fingers.add(f);
    // the thumb: a narrower block on the forward side of the palm
    const t = new THREE.Mesh(BLOCK, mat); t.scale.set(w * 0.4, l * 0.6, w * 0.4); t.position.set(0, dy - l * 0.3, w * 0.5); thumb.add(t);
    rig.j['thumb' + s] = thumb; rig.j['fingers' + s] = fingers;
  }
  return rig;
}
