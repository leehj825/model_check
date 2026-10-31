// The Nexus rig: 15 joints, parents first. Every character (custom mesh or built in code) binds to these joints,
// so the clips in src/mocap.js drive any of them unchanged.
export const BONES = ['hips', 'torso', 'head', 'hipL', 'kneeL', 'ankL', 'hipR', 'kneeR', 'ankR', 'shL', 'elL', 'wrL', 'shR', 'elR', 'wrR'];

export const PARENT = {
  torso: 'hips', head: 'torso', hipL: 'hips', kneeL: 'hipL', ankL: 'kneeL', hipR: 'hips', kneeR: 'hipR', ankR: 'kneeR',
  shL: 'torso', elL: 'shL', wrL: 'elL', shR: 'torso', elR: 'shR', wrR: 'elR',
};

// The finger joints, for models whose skeleton has hands (the Mixamo-style models): three per finger, from the wrist out.
// They are not in BONES: a model without them has the 15 joints only. Their names: indexL1 (index finger, left, first joint).
export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
export const FINGER_BONES = [];
for (const side of ['L', 'R']) for (const f of FINGERS) for (let k = 1; k <= 3; k++) {
  const name = f + side + k;
  FINGER_BONES.push(name);
  PARENT[name] = k === 1 ? 'wr' + side : f + side + (k - 1);
}
// The finger joints of one side ('L' or 'R') that a model has
export const fingersOf = (side) => FINGER_BONES.filter(b => b[b.length - 2] === side);

// The limb segments that can be resized, by name -> the joint at the far end of the segment.
// A segment runs from its joint's parent to the joint: 'thighL' is hipL -> kneeL.
export const SEGMENTS = {
  pelvisL: 'hipL', thighL: 'kneeL', shinL: 'ankL', shoulderL: 'shL', upperArmL: 'elL', forearmL: 'wrL',
  pelvisR: 'hipR', thighR: 'kneeR', shinR: 'ankR', shoulderR: 'shR', upperArmR: 'elR', forearmR: 'wrR',
  torso: 'torso', neck: 'head',
};
