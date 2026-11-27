/**
 * Module Worker for off-main-thread chunk geometry generation.
 * Only pure modules are imported here, so no import map is needed.
 */

import { createTerrainSampler } from '../noise/terrainHeight.js';
import { buildChunkData } from './chunkData.js';

let sampler = null;

self.onmessage = (event) => {
  const msg = event.data || {};
  try {
    if (!sampler || msg.rebuild) {
      sampler = createTerrainSampler(msg.settings || {});
    }

    const data = buildChunkData(msg.cx, msg.cz, msg.size, msg.segments, sampler);
    self.postMessage(
      { id: msg.id, generation: msg.generation, cx: msg.cx, cz: msg.cz, data },
      [data.positions.buffer, data.normals.buffer, data.uvs.buffer, data.indices.buffer]
    );
  } catch (error) {
    self.postMessage({
      id: msg.id,
      generation: msg.generation,
      cx: msg.cx,
      cz: msg.cz,
      error: (error && error.message) || String(error)
    });
  }
};
