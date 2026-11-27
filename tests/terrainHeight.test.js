import test from 'node:test';
import assert from 'node:assert/strict';
import { createTerrainSampler } from '../js/noise/terrainHeight.js';

const settings = {
  seed: 'test-world',
  octaves: 4,
  frequency: 0.01,
  heightScale: 40,
  ridged: 0.2,
  warp: 10,
  waterLevel: 0
};

test('heights are deterministic and cached consistently', () => {
  const sampler = createTerrainSampler(settings);
  const first = sampler.getHeight(123.45, -67.89);
  assert.equal(sampler.getHeight(123.45, -67.89), first);
  assert.equal(sampler.getHeight(123.456, -67.89), sampler.getHeight(123.456, -67.89));
});

test('rebuild with a new seed changes the terrain', () => {
  const sampler = createTerrainSampler(settings);
  const before = sampler.getHeight(250, 130);
  sampler.rebuild({ seed: 'another-world' });
  const after = sampler.getHeight(250, 130);
  assert.notEqual(before, after);
});

test('normals are unit length and slope is finite', () => {
  const sampler = createTerrainSampler(settings);
  const normal = sampler.getNormal(42, 84);
  const length = Math.hypot(normal.x, normal.y, normal.z);
  assert.ok(Math.abs(length - 1) < 1e-6, `normal length ${length}`);
  assert.ok(Number.isFinite(sampler.getSlope(42, 84)));
});

test('island mode lowers distant terrain', () => {
  const flat = { ...settings, seed: 'flat', octaves: 1, ridged: 0, warp: 0, heightScale: 1 };
  const sampler = createTerrainSampler({ ...flat, island: false });
  const near = sampler.getHeight(10, 10);
  sampler.rebuild({ island: true, islandRadius: 100 });
  assert.ok(sampler.getHeight(1000, 1000) < near);
});
