// Hand poses for models that have finger joints (the 15 rig joints plus thumbL1..pinkyR3, see rig.js). The clips drive only the 15 body
// joints, so the fingers are posed here: each pose says how far each finger closes (0 stretched out, 1 curled tight). The fingers hang down
// the hand and close toward the palm, which faces the body; the joints turn about z, the left hand the other way round from the right.
// The same numbers drive the hero's hands in Smash Town (src/hero.ts).
import { FINGERS } from './rig.js';
const THREE = globalThis.THREE;   // three.js is loaded as a global (vendor/three.min.js) in the viewer

// How far each joint of a finger turns at full curl (radians), knuckle first
const JOINT_ANGLES = { thumb: [0.35, 0.5, 0.4], index: [1.1, 1.3, 0.9], middle: [1.1, 1.3, 0.9], ring: [1.1, 1.3, 0.9], pinky: [1.15, 1.25, 0.85] };

const all = (v, over = {}) => ({ thumb: v, index: v, middle: v, ring: v, pinky: v, ...over });
// name -> label and the curl of each finger
export const HAND_POSES = {
  open: { label: 'Open', curl: all(0) },
  relaxed: { label: 'Relaxed', curl: all(0.3) },
  fist: { label: 'Fist', curl: all(1, { thumb: 0.9 }) },
  grip: { label: 'Grip (a pistol or a bat)', curl: all(0.85, { thumb: 0.7 }) },
  point: { label: 'Point', curl: all(1, { index: 0, thumb: 0.8 }) },
  peace: { label: 'Peace', curl: all(1, { index: 0, middle: 0, thumb: 0.8 }) },
  thumbsUp: { label: 'Thumbs up', curl: all(1, { thumb: 0 }) },
  ok: { label: 'OK', curl: all(0.05, { index: 0.7, thumb: 0.7 }) },
  rock: { label: 'Rock on', curl: all(1, { index: 0, pinky: 0, thumb: 0.8 }) },
};

const AXIS = new THREE.Vector3(0, 0, 1);

// True if the rig has the finger joints of this side
export const hasFingers = (rig, side) => !!rig.j['index' + side + '1'];

// Sets the finger joints of one side ('L' or 'R') to a pose (a name from HAND_POSES, or null for the model's own rest pose) scaled by amount (0 to 1)
export function applyHand(rig, side, pose, amount = 1) {
  const p = pose && HAND_POSES[pose];
  for (const f of FINGERS) for (let k = 1; k <= 3; k++) {
    const joint = rig.j[f + side + k];
    if (!joint) continue;
    const curl = p ? p.curl[f] * amount : 0;
    joint.quaternion.setFromAxisAngle(AXIS, (side === 'L' ? -1 : 1) * JOINT_ANGLES[f][k - 1] * curl);
  }
}
