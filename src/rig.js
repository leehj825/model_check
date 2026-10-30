// The Nexus rig: 15 joints, parents first. Every character (custom mesh or built in code) binds to these joints,
// so the clips in src/mocap.js drive any of them unchanged.
export const BONES = ['hips', 'torso', 'head', 'hipL', 'kneeL', 'ankL', 'hipR', 'kneeR', 'ankR', 'shL', 'elL', 'wrL', 'shR', 'elR', 'wrR'];

export const PARENT = {
  torso: 'hips', head: 'torso', hipL: 'hips', kneeL: 'hipL', ankL: 'kneeL', hipR: 'hips', kneeR: 'hipR', ankR: 'kneeR',
  shL: 'torso', elL: 'shL', wrL: 'elL', shR: 'torso', elR: 'shR', wrR: 'elR',
};

// The limb segments that can be resized, by name -> the joint at the far end of the segment.
// A segment runs from its joint's parent to the joint: 'thighL' is hipL -> kneeL.
export const SEGMENTS = {
  pelvisL: 'hipL', thighL: 'kneeL', shinL: 'ankL', shoulderL: 'shL', upperArmL: 'elL', forearmL: 'wrL',
  pelvisR: 'hipR', thighR: 'kneeR', shinR: 'ankR', shoulderR: 'shR', upperArmR: 'elR', forearmR: 'wrR',
  torso: 'torso', neck: 'head',
};
