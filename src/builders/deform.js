// Sizes a built figure with the custom mesh's region edits (src/limbs.js). The game's figure is a set of rigid meshes, each
// hung from a joint, so each mesh moves with the joint it belongs to: its vertices go through the same move as the skin of
// a custom mesh, with the mesh's joint as the only bone it belongs to. The named joints move with the same edits, so the
// clips play on the resized body. Works in the rest pose (all joints at rest), which is how the figure is built.
import { BONES } from '../rig.js';
import { makeMover } from '../limbs.js';

const THREE = globalThis.THREE;   // three.js is loaded as a global (vendor/three.min.js) in the viewer

// rig: a built figure after finish() (root, j, joints, headTop). edits: the custom mesh's edits (see viewer MESH_PARTS).
export function deformRig(rig, edits = {}) {
  if (!Object.keys(edits).length) return rig;
  const named = new Map();
  for (const b of BONES) if (rig.j[b]) named.set(rig.j[b], b);
  const ownerOf = obj => { for (let o = obj; o; o = o.parent) if (named.has(o)) return named.get(o); return 'hips'; };
  const move = makeMover({ joints: rig.joints, headTop: rig.headTop }, edits);

  // the joints first: each named joint's new rest position, from the same move as the custom mesh
  const J = {};
  for (const b of BONES) J[b] = move(rig.joints[b], set => (set.has(b) ? 1 : 0));

  // the meshes: their vertices go to rest space, through the move, and back into the mesh's own frame
  rig.root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  rig.root.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh) return;
    const owner = ownerOf(o.parent), M = o.matrixWorld.clone(), Mi = M.clone().invert();
    const geo = o.geometry.clone(), pos = geo.attributes.position;
    const w = set => (set.has(owner) ? 1 : 0);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(M);
      const q = move([v.x, v.y, v.z], w);
      v.set(q[0], q[1], q[2]).applyMatrix4(Mi);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true;
    if (geo.attributes.normal) geo.computeVertexNormals();
    geo.computeBoundingBox(); geo.computeBoundingSphere();   // a clone keeps the old bounds, which would be wrong for culling and for measuring
    o.geometry = geo;
  });

  // the joint positions in their parents' frames: the parents' rest rotations are zero, so positions add up
  const worldNew = obj => {
    if (named.has(obj)) return J[named.get(obj)];
    if (!obj.parent) return [0, 0, 0];
    const pw = worldNew(obj.parent);
    return [pw[0] + obj.position.x, pw[1] + obj.position.y, pw[2] + obj.position.z];
  };
  for (const b of BONES) {
    if (!rig.j[b]) continue;
    const pw = worldNew(rig.j[b].parent);
    rig.j[b].position.set(J[b][0] - pw[0], J[b][1] - pw[1], J[b][2] - pw[2]);
  }
  rig.root.updateMatrixWorld(true);
  rig.joints = J;
  rig.headTop = new THREE.Box3().setFromObject(rig.root).max.y;
  return rig;
}
