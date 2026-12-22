// Reduces one mesh with meshoptimizer, keeping its uvs (used by vehicles_pack_to_cmf.py).
//   node tools/simplify_mesh.mjs <in.bin> <out.bin>      (MESHOPT=/path/to/meshoptimizer/index.js when the package is not installed here)
// in.bin:  uint32 vertices, uint32 indices, uint32 target indices, float32 positions (3 each), float32 uvs (2 each), uint32 indices
// out.bin: uint32 vertices, uint32 indices, float32 positions, float32 uvs, uint32 indices   (compacted)
import fs from 'node:fs';
const { MeshoptSimplifier } = await import(process.env.MESHOPT ? 'file://' + process.env.MESHOPT : 'meshoptimizer');
await MeshoptSimplifier.ready;
const b = fs.readFileSync(process.argv[2]);
const nv = b.readUInt32LE(0), ni = b.readUInt32LE(4), target = b.readUInt32LE(8);
const pos = new Float32Array(b.buffer.slice(b.byteOffset + 12, b.byteOffset + 12 + nv * 12));
const uv = new Float32Array(b.buffer.slice(b.byteOffset + 12 + nv * 12, b.byteOffset + 12 + nv * 20));
const idx = new Uint32Array(b.buffer.slice(b.byteOffset + 12 + nv * 20, b.byteOffset + 12 + nv * 20 + ni * 4));
const want = Math.min(ni, Math.max(3, Math.floor(target / 3) * 3));
const [out] = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, uv, 2, [1.5, 1.5], null, want, 0.5, []);
const remap = new Map(); const np = [], nu = [], ni2 = [];
for (const i of out) {
  let j = remap.get(i);
  if (j === undefined) { j = remap.size; remap.set(i, j); np.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); nu.push(uv[i * 2], uv[i * 2 + 1]); }
  ni2.push(j);
}
const head = Buffer.alloc(8); head.writeUInt32LE(remap.size, 0); head.writeUInt32LE(ni2.length, 4);
fs.writeFileSync(process.argv[3], Buffer.concat([head, Buffer.from(new Float32Array(np).buffer), Buffer.from(new Float32Array(nu).buffer), Buffer.from(new Uint32Array(ni2).buffer)]));
