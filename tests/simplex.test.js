import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimplex } from '../js/noise/simplex.js';

test('simplex noise is deterministic for a given seed', () => {
  const a = createSimplex('seed-42');
  const b = createSimplex('seed-42');
  for (let i = 0; i < 20; i++) {
    const x = i * 1.37;
    const y = i * -0.83;
    assert.equal(a.noise2D(x, y), b.noise2D(x, y));
  }
});

test('different seeds produce different fields', () => {
  const a = createSimplex('alpha');
  const b = createSimplex('beta');
  let different = false;
  for (let i = 0; i < 20 && !different; i++) {
    different = a.noise2D(i * 0.71, i * 1.13) !== b.noise2D(i * 0.71, i * 1.13);
  }
  assert.ok(different);
});

test('noise output stays finite and bounded', () => {
  const simplex = createSimplex('bounds');
  for (let i = 0; i < 50; i++) {
    const value = simplex.noise2D(i * 2.3, i * -1.7);
    assert.ok(Number.isFinite(value));
    assert.ok(Math.abs(value) <= 1.5, `unexpected value ${value}`);
  }
});
