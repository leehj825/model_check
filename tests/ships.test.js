import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startParts, mergeParts, longAxis } from '../src/ships.js';

// Two small parts: a triangle at the origin and a triangle 2 m along x
const ship = {
  name: 'Test ship', texture: 'data:image/png;base64,AA==', size: [6, 2, 3],
  parts: [
    { position: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]), normal: Float32Array.from([0, 0, 1, 0, 0, 1, 0, 0, 1]), uv: Float32Array.from([0, 0, 1, 0, 0, 1]), index: Uint32Array.from([0, 1, 2]) },
    { position: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]), normal: Float32Array.from([0, 0, 1, 0, 0, 1, 0, 0, 1]), uv: Float32Array.from([0, 0, 1, 0, 0, 1]), index: Uint32Array.from([0, 1, 2]) },
  ],
};

test('every part starts shown, at its place', () => {
  const parts = startParts(ship);
  assert.equal(parts.length, 2);
  assert.ok(parts.every(p => p.visible && p.offset.every(v => v === 0)));
});

test('the ship length runs along x here', () => {
  assert.equal(longAxis(ship), 0);
  assert.equal(longAxis({ ...ship, size: [2, 2, 9] }), 2);
});

test('merge joins the shown parts, moves them by their offsets, and drops hidden ones', () => {
  const entries = startParts(ship);
  entries[1].offset = [2, 0, 0];
  const m = mergeParts(ship, entries);
  assert.equal(m.nv, 6);
  assert.equal(m.nt, 2);
  assert.deepEqual(Array.from(m.index), [0, 1, 2, 3, 4, 5]);
  assert.equal(m.position[9], 2);                 // the second part's first vertex, moved 2 m along x
  assert.equal(m.position[0], 0);
  const one = mergeParts(ship, entries.map((e, i) => ({ ...e, visible: i === 0 })));
  assert.equal(one.nv, 3);
  assert.equal(mergeParts(ship, entries.map(e => ({ ...e, visible: false }))), null);
});

test('a copy of a part adds its vertices again', () => {
  const entries = startParts(ship);
  entries.push({ ...entries[0], id: 'c1', offset: [0, 0, 1] });
  const m = mergeParts(ship, entries);
  assert.equal(m.nv, 9);
  assert.equal(m.position[8 * 3 + 2], 1);         // the copy's last vertex sits 1 m up in z
});

test('a named part takes its name from the list, the rest keep their number', () => {
  const named = { ...ship, parts: ship.parts.map((p, i) => ({ ...p, name: 'tripo_part_' + i })) };
  const parts = startParts(named, { tripo_part_1: 'Sail (guess) 1' });
  assert.equal(parts[1].name, 'Sail (guess) 1');
  assert.equal(parts[0].name, 'Part 1');
});
