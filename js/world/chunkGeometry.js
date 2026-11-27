/**
 * Three.js wrapper around the pure chunk data builder.
 */

import * as THREE from 'three';
import { buildChunkData } from './chunkData.js';

/**
 * Apply generated typed arrays to a (possibly pooled) geometry.
 * @param {THREE.BufferGeometry} geom Geometry to fill
 * @param {{positions: Float32Array, normals: Float32Array, uvs: Float32Array, indices: Uint32Array}} data
 * @returns {THREE.BufferGeometry}
 */
export function applyChunkData(geom, data) {
  geom.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
  geom.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(data.uvs, 2));
  geom.setIndex(new THREE.BufferAttribute(data.indices, 1));
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

/**
 * Synchronous convenience builder (used when Workers are unavailable).
 */
export function buildChunkGeometry(targetGeom, cx, cz, size, segments, sampler) {
  const data = buildChunkData(cx, cz, size, segments, sampler);
  return applyChunkData(targetGeom || new THREE.BufferGeometry(), data);
}
