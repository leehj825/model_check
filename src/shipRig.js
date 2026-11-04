// A ship as a viewer rig: one mesh per part, all with the ship's one texture. A copied part shares its source's geometry,
// so a second sail costs no more vertices. Changes to shown parts, places or the selection only update the meshes (syncShip).
const THREE = globalThis.THREE;   // three.js is loaded as a global (vendor/three.min.js) in the viewer

export function buildShipRig(ship) {
  const root = new THREE.Group();
  const map = ship.texture ? new THREE.TextureLoader().load(ship.texture) : null;
  if (map) { map.flipY = false; map.encoding = THREE.sRGBEncoding; }   // glTF textures are not flipped
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  const hi = mat.clone();                                                // the selected part glows a little
  hi.emissive = new THREE.Color(0x3ff0ff); hi.emissiveIntensity = 0.35;
  return { kind: 'ship', static: true, ship, prop: { label: ship.name }, root, mat, hi, geos: new Map(), meshes: new Map(), j: {}, joints: {}, tilt: null, hipsRest: 0, headTop: 0 };
}

// Makes the rig show the entries: adds the new ones, removes the deleted ones, and sets each one's visibility, place and look
export function syncShip(rig, entries, selected = null) {
  const keep = new Set(entries.map(e => e.id));
  for (const [id, m] of rig.meshes) if (!keep.has(id)) { rig.root.remove(m); rig.meshes.delete(id); }
  for (const e of entries) {
    let m = rig.meshes.get(e.id);
    if (!m) {
      if (!rig.geos.has(e.src)) {
        const p = rig.ship.parts[e.src], g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(p.position, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(p.normal, 3));
        g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2));
        g.setIndex(new THREE.BufferAttribute(p.index, 1));
        rig.geos.set(e.src, g);
      }
      m = new THREE.Mesh(rig.geos.get(e.src), rig.mat);
      rig.root.add(m); rig.meshes.set(e.id, m);
    }
    m.visible = e.visible;
    m.position.fromArray(e.offset);
    m.material = e.id === selected ? rig.hi : rig.mat;
  }
}
