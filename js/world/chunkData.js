/**
 * Pure chunk geometry data builder (no Three.js).
 * Shared by the main thread and the chunk generation worker.
 * Normals are derived from the already-sampled height grid: one height
 * evaluation per vertex instead of five.
 */

/**
 * @param {number} cx Chunk X coordinate
 * @param {number} cz Chunk Z coordinate
 * @param {number} size Chunk world size
 * @param {number} segments Grid resolution
 * @param {object} sampler Terrain sampler with getHeight(x, z)
 * @returns {{positions: Float32Array, normals: Float32Array, uvs: Float32Array, indices: Uint32Array}}
 */
export function buildChunkData(cx, cz, size, segments, sampler) {
  const grid = segments + 1;
  const gridVerts = grid * grid;
  const skirtVerts = 4 * grid;
  const totalVerts = gridVerts + skirtVerts;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  const startX = cx * size;
  const startZ = cz * size;
  const step = size / segments;

  // Sample heights once into a grid; normals reuse these values.
  const heights = new Float32Array(gridVerts);
  for (let j = 0; j < grid; j++) {
    const wz = startZ + j * step;
    for (let i = 0; i < grid; i++) {
      heights[j * grid + i] = sampler.getHeight(startX + i * step, wz);
    }
  }

  // Main grid vertices + analytical normals from neighbouring grid heights.
  for (let j = 0; j < grid; j++) {
    const row = j * grid;
    const wz = startZ + j * step;
    for (let i = 0; i < grid; i++) {
      const idx = row + i;
      const wx = startX + i * step;

      const left = heights[row + Math.max(0, i - 1)];
      const right = heights[row + Math.min(segments, i + 1)];
      const down = heights[Math.max(0, j - 1) * grid + i];
      const up = heights[Math.min(segments, j + 1) * grid + i];
      const spanX = (Math.min(segments, i + 1) - Math.max(0, i - 1)) * step;
      const spanZ = (Math.min(segments, j + 1) - Math.max(0, j - 1)) * step;

      let nx = left - right;
      let ny = spanX;
      let nz = down - up;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;

      positions[idx * 3] = wx;
      positions[idx * 3 + 1] = heights[idx];
      positions[idx * 3 + 2] = wz;
      normals[idx * 3] = nx / len;
      normals[idx * 3 + 1] = ny / len;
      normals[idx * 3 + 2] = nz / len;
      uvs[idx * 2] = i / segments;
      uvs[idx * 2 + 1] = j / segments;
    }
  }

  // Border skirts extruded downward, with outward-facing normals.
  const skirtDepth = 20.0;
  const skirtStart = gridVerts;
  const edges = [
    { indices: Array.from({ length: grid }, (_, i) => i), normal: [0, 0, -1] },
    { indices: Array.from({ length: grid }, (_, i) => segments * grid + i), normal: [0, 0, 1] },
    { indices: Array.from({ length: grid }, (_, i) => i * grid), normal: [-1, 0, 0] },
    { indices: Array.from({ length: grid }, (_, i) => i * grid + segments), normal: [1, 0, 0] }
  ];

  let sIdx = skirtStart;
  for (const edge of edges) {
    for (const src of edge.indices) {
      positions[sIdx * 3] = positions[src * 3];
      positions[sIdx * 3 + 1] = positions[src * 3 + 1] - skirtDepth;
      positions[sIdx * 3 + 2] = positions[src * 3 + 2];
      normals[sIdx * 3] = edge.normal[0];
      normals[sIdx * 3 + 1] = edge.normal[1];
      normals[sIdx * 3 + 2] = edge.normal[2];
      uvs[sIdx * 2] = uvs[src * 2];
      uvs[sIdx * 2 + 1] = uvs[src * 2 + 1];
      sIdx++;
    }
  }

  const totalIndices = (segments * segments + 4 * segments) * 6;
  const indices = new Uint32Array(totalIndices);
  let iIdx = 0;

  for (let j = 0; j < segments; j++) {
    for (let i = 0; i < segments; i++) {
      const a = j * grid + i;
      const b = a + 1;
      const c = (j + 1) * grid + i;
      const d = c + 1;
      indices[iIdx++] = a;
      indices[iIdx++] = c;
      indices[iIdx++] = b;
      indices[iIdx++] = b;
      indices[iIdx++] = c;
      indices[iIdx++] = d;
    }
  }

  // Skirt quads: [topA, topB] on the grid, [botA, botB] on the skirt ring.
  for (let e = 0; e < 4; e++) {
    const offset = skirtStart + e * grid;
    for (let i = 0; i < segments; i++) {
      let topA;
      let topB;
      let flip = false;
      if (e === 0) {
        topA = i;
        topB = i + 1;
      } else if (e === 1) {
        topA = segments * grid + i;
        topB = topA + 1;
        flip = true;
      } else if (e === 2) {
        topA = i * grid;
        topB = (i + 1) * grid;
        flip = true;
      } else {
        topA = i * grid + segments;
        topB = (i + 1) * grid + segments;
      }
      const botA = offset + i;
      const botB = offset + i + 1;
      if (flip) {
        indices[iIdx++] = topA;
        indices[iIdx++] = botA;
        indices[iIdx++] = topB;
        indices[iIdx++] = topB;
        indices[iIdx++] = botA;
        indices[iIdx++] = botB;
      } else {
        indices[iIdx++] = topA;
        indices[iIdx++] = topB;
        indices[iIdx++] = botA;
        indices[iIdx++] = topB;
        indices[iIdx++] = botB;
        indices[iIdx++] = botA;
      }
    }
  }

  return { positions, normals, uvs, indices };
}
