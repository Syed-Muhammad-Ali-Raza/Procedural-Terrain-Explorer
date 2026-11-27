/**
 * Infinite chunk streaming coordinator: LODs, view distance, async generation queue, and pooling.
 * Geometry is built in a module Worker when available, with a synchronous fallback.
 */

import { Chunk } from './Chunk.js';
import { ObjectPool } from '../utils/pool.js';
import { buildChunkData } from './chunkData.js';

export class ChunkManager {
  constructor(scene, terrainMaterial, sampler, vegManager, config, biome) {
    this.scene = scene;
    this.material = terrainMaterial;
    this.sampler = sampler;
    this.vegManager = vegManager;
    this.config = config;
    this.biome = biome;

    this.chunkSize = config.chunkSize || 80;
    this.viewDistance = config.viewDistance || 4;
    this.lodSegments = [56, 28, 14];
    this.maxPerFrame = config.maxChunksPerFrame || 2;

    this.activeChunks = new Map();
    this.pending = new Map();
    this.buildQueue = [];
    this.chunkPool = new ObjectPool(
      () => new Chunk(this.chunkSize, this.material),
      (chunk) => chunk.hide()
    );

    this.lastCamChunkX = Infinity;
    this.lastCamChunkZ = Infinity;
    this.isRegenerating = false;
    this.generation = 0;
    this.workerGeneration = -1;
    this.nextTaskId = 1;
    this.worker = this.createWorker();
  }

  createWorker() {
    if (typeof Worker === 'undefined') return null;
    try {
      const worker = new Worker(new URL('./chunkWorker.js', import.meta.url), { type: 'module' });
      worker.onmessage = (event) => this.handleWorkerResult(event.data);
      worker.onerror = () => this.disableWorker();
      return worker;
    } catch {
      return null;
    }
  }

  disableWorker() {
    if (this.worker) this.worker.terminate();
    this.worker = null;
    // Requeue in-flight work for synchronous generation.
    for (const task of this.pending.values()) task.dispatched = false;
    this.buildQueue = [...this.pending.values()].sort((a, b) => a.distSq - b.distSq);
  }

  setQuality(lodSegments, viewDistance) {
    this.lodSegments = lodSegments;
    this.viewDistance = viewDistance;
    this.regenerateAll();
  }

  setBiome(biome) {
    this.biome = biome;
    this.material.updateBiome(biome);
    this.regenerateAll();
  }

  update(cameraPos) {
    if (!cameraPos) return;
    const cx = Math.floor(cameraPos.x / this.chunkSize);
    const cz = Math.floor(cameraPos.z / this.chunkSize);

    if (cx !== this.lastCamChunkX || cz !== this.lastCamChunkZ || this.isRegenerating) {
      this.lastCamChunkX = cx;
      this.lastCamChunkZ = cz;
      this.isRegenerating = false;
      this.planChunks(cx, cz);
    }

    this.processQueue();
  }

  chooseLod(distSq, currentLod) {
    // Hysteresis prevents LOD thrashing at chunk boundaries.
    if (currentLod === 0) return distSq > 12 ? 1 : 0;
    if (currentLod === 1) {
      if (distSq > 16) return 2;
      if (distSq < 2) return 0;
      return 1;
    }
    if (currentLod === 2) return distSq < 8 ? 1 : 2;
    return distSq > 9 ? 2 : distSq > 3 ? 1 : 0;
  }

  planChunks(centerCx, centerCz) {
    const vd = this.viewDistance;
    const desired = new Map();

    for (let dx = -vd; dx <= vd; dx++) {
      for (let dz = -vd; dz <= vd; dz++) {
        const distSq = dx * dx + dz * dz;
        if (distSq > vd * vd + 0.5) continue;

        const cx = centerCx + dx;
        const cz = centerCz + dz;
        const key = `${cx},${cz}`;
        const existing = this.activeChunks.get(key);
        const lod = this.chooseLod(distSq, existing ? existing.lod : null);
        desired.set(key, { key, cx, cz, lod, distSq, replace: Boolean(existing) });
      }
    }

    // Unload chunks outside the view and cancel their queued work.
    for (const [key, chunk] of this.activeChunks) {
      if (!desired.has(key)) {
        this.scene.remove(chunk.mesh);
        this.vegManager.removeChunk(chunk.cx, chunk.cz, this.scene);
        this.chunkPool.release(chunk);
        this.activeChunks.delete(key);
      }
    }
    for (const key of this.pending.keys()) {
      if (!desired.has(key)) this.pending.delete(key);
    }

    for (const [key, target] of desired) {
      const existing = this.activeChunks.get(key);
      if (existing && existing.lod === target.lod) continue;

      const queued = this.pending.get(key);
      if (queued) {
        // Not dispatched yet: refine its target. Otherwise the worker result
        // will be checked against the current view on arrival.
        if (!queued.dispatched) {
          queued.lod = target.lod;
          queued.distSq = target.distSq;
        }
        continue;
      }
      this.pending.set(key, { ...target, dispatched: false });
    }

    this.buildQueue = [...this.pending.values()].sort((a, b) => a.distSq - b.distSq);
  }

  processQueue() {
    let processed = 0;
    while (this.buildQueue.length > 0 && processed < this.maxPerFrame) {
      const task = this.buildQueue.shift();
      if (!this.pending.has(task.key) || task.dispatched) continue;

      const existing = this.activeChunks.get(task.key);
      if (existing && existing.lod === task.lod) {
        this.pending.delete(task.key);
        continue;
      }

      task.dispatched = true;
      const segments = this.lodSegments[task.lod];

      if (this.worker) {
        const id = this.nextTaskId++;
        task.id = id;
        this.worker.postMessage({
          id,
          generation: this.generation,
          rebuild: this.generation !== this.workerGeneration,
          settings: this.config,
          cx: task.cx,
          cz: task.cz,
          size: this.chunkSize,
          segments
        });
        this.workerGeneration = this.generation;
      } else {
        const data = buildChunkData(task.cx, task.cz, this.chunkSize, segments, this.sampler);
        this.applyResult(task, data);
      }
      processed++;
    }
  }

  handleWorkerResult(msg) {
    if (!msg || msg.generation !== this.generation) return;
    const key = `${msg.cx},${msg.cz}`;
    const task = this.pending.get(key);
    if (!task) return;
    this.pending.delete(key);

    if (msg.error) {
      console.error('Chunk generation failed:', msg.error);
      return;
    }
    this.applyResult(task, msg.data);
  }

  applyResult(task, data) {
    let chunk = this.activeChunks.get(task.key);
    const isNew = !chunk;

    if (chunk) {
      chunk.updateLOD(task.lod, data);
    } else {
      chunk = this.chunkPool.acquire();
      chunk.init(task.cx, task.cz, task.lod, data);
      this.scene.add(chunk.mesh);
      this.activeChunks.set(task.key, chunk);
    }

    if (isNew && task.lod <= 1) {
      this.vegManager.populateChunk(
        task.cx,
        task.cz,
        this.chunkSize,
        this.config.seed,
        this.sampler,
        this.biome,
        this.config.vegetationDensity || 1.0,
        this.scene
      );
    }
  }

  regenerateAll() {
    this.generation++;
    this.pending.clear();
    this.buildQueue.length = 0;

    for (const [, chunk] of this.activeChunks) {
      this.scene.remove(chunk.mesh);
      this.chunkPool.release(chunk);
    }
    this.activeChunks.clear();
    this.vegManager.clear(this.scene);
    this.lastCamChunkX = Infinity;
    this.lastCamChunkZ = Infinity;
    this.isRegenerating = true;
  }

  getActiveCount() {
    return this.activeChunks.size;
  }

  isGenerating() {
    return this.pending.size > 0;
  }

  dispose() {
    if (this.worker) this.worker.terminate();
    this.worker = null;
  }
}
