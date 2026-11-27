import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeUrlState, decodeUrlState, updateUrlHash, buildShareUrl } from '../js/utils/urlState.js';

const sample = {
  seed: 'Orbit_12345',
  biome: 'desert',
  octaves: 5,
  heightScale: 48,
  ridged: 0.25,
  island: true,
  waterLevel: 0,
  quality: 'medium',
  cameraMode: 'walk',
  wireframe: false
};

test('encode/decode roundtrip preserves shared settings', () => {
  globalThis.window = { location: { hash: encodeUrlState(sample) } };
  const decoded = decodeUrlState();
  assert.equal(decoded.seed, sample.seed);
  assert.equal(decoded.biome, sample.biome);
  assert.equal(decoded.island, true);
  assert.equal(decoded.wireframe, false);
  assert.equal(decoded.quality, 'medium');
  assert.equal(decoded.cameraMode, 'walk');
  assert.equal(decoded.octaves, 5);
  delete globalThis.window;
});

test('invalid numbers are ignored', () => {
  globalThis.window = { location: { hash: '#o=not-a-number&s=ok' } };
  const decoded = decodeUrlState();
  assert.equal(decoded.octaves, undefined);
  assert.equal(decoded.seed, 'ok');
  delete globalThis.window;
});

test('updateUrlHash and buildShareUrl produce shareable URLs', () => {
  let written = '';
  globalThis.window = { location: { hash: '' }, history: { replaceState: (_a, _b, hash) => { written = hash; } } };
  globalThis.history = globalThis.window.history;
  updateUrlHash(sample);
  assert.ok(written.startsWith('#s=Orbit_12345'));

  const url = buildShareUrl(sample, 'https://example.com/app/?x=1');
  assert.ok(url.startsWith('https://example.com/app/?x=1#'));
  delete globalThis.window;
  delete globalThis.history;
});
