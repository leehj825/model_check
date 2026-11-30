// Triangles that the model_check viewer stretches too far in the given poses: node tools/find_stretched.cjs "<chip name>" out.json clip:t clip:t ...
// (a pose where a coat or a bag is dragged by a hand shows up as long thin triangles). Needs playwright and the viewer's files served from this folder.
const { chromium } = require('playwright'); const http = require('node:http'); const fs = require('node:fs'); const path = require('node:path');
const root = path.resolve(__dirname, '..');
const mime = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); r.end(d); } }); }).listen(0);
const port = srv.address().port;
const [chip, outFile, ...poses] = process.argv.slice(2);
(async () => {
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1100, height: 750 } });
await p.goto(`http://localhost:${port}/index.html`); await p.waitForTimeout(3500);
await p.getByRole('button', { name: chip, exact: true }).first().click(); await p.waitForTimeout(800);
const all = new Set();
for (const pose of poses) {
  const [clip, t] = pose.split(':');
  const tris = await p.evaluate(([clip, t, ratio]) => {
    const m = globalThis.__modelCheck, s = m.state(); s.clip = clip; s.t = +t; s.playing = false;
    return new Promise((res) => setTimeout(() => {
      const mesh = m.rig().mesh, geo = mesh.geometry, pos = geo.attributes.position, idx = geo.index.array, V = mesh.position.constructor, a = new V();
      const posed = new Float32Array(pos.count * 3), rest = new Float32Array(pos.array);
      for (let i = 0; i < pos.count; i++) { a.fromBufferAttribute(pos, i); mesh.boneTransform(i, a); posed[i * 3] = a.x; posed[i * 3 + 1] = a.y; posed[i * 3 + 2] = a.z; }
      const L = (arr, i, j) => Math.hypot(arr[i * 3] - arr[j * 3], arr[i * 3 + 1] - arr[j * 3 + 1], arr[i * 3 + 2] - arr[j * 3 + 2]);
      const out = [];
      for (let t3 = 0; t3 < idx.length; t3 += 3) {
        let bad = false;
        for (const [i, j] of [[idx[t3], idx[t3 + 1]], [idx[t3 + 1], idx[t3 + 2]], [idx[t3 + 2], idx[t3]]]) { const r1 = L(posed, i, j); if (r1 > 0.15 && r1 / (L(rest, i, j) + 1e-4) > ratio) bad = true; }
        if (bad) out.push(t3 / 3);
      }
      res(out);
    }, 500));
  }, [clip, t, +(process.env.RATIO || 2.5)]);
  tris.forEach((x) => all.add(x)); console.log(pose, tris.length);
}
fs.writeFileSync(outFile, JSON.stringify([...all].sort((x, y) => x - y)));
console.log('triangles to drop:', all.size);
await b.close(); srv.close();
})();
