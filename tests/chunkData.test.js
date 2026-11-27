import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChunkData } from '../js/world/chunkData.js';

const sampler = { getHeight: (x, z) => x * 0.05 + z * 0.02 };

test('chunk data contains the expected vertex and index counts', () => {
  const segments = 8;
  const data = buildChunkData(2, -3, 80, segments, sampler);
  const gridVerts = (segments + 1) * (segments + 1);
  const skirtVerts = 4 * (segments + 1);
  const expectedIndices = (segments * segments + 4 * segments) * 6;

  assert.equal(data.positions.length, (gridVerts + skirtVerts) * 3);
  assert.equal(data.normals.length, (gridVerts + skirtVerts) * 3);
  assert.equal(data.uvs.length, (gridVerts + skirtVerts) * 2);
  assert.equal(data.indices.length, expectedIndices);
});

test('generated normals are unit length and indices are in range', () => {
  const data = buildChunkData(0, 0, 80, 10, sampler);
  const vertexCount = data.positions.length / 3;
  for (let i = 0; i < vertexCount; i++) {
    const length = Math.hypot(data.normals[i * 3], data.normals[i * 3 + 1], data.normals[i * 3 + 2]);
    assert.ok(Math.abs(length - 1) < 1e-5, `normal ${i} length ${length}`);
    assert.ok(Number.isFinite(data.positions[i * 3 + 1]));
  }
  for (const index of data.indices) {
    assert.ok(index >= 0 && index < vertexCount);
  }
});
