import test from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../js/utils/state.js';

test('get, set, and snapshot', () => {
  const state = createState({ a: 1, b: 2 });
  assert.equal(state.get('a'), 1);
  state.set('a', 5);
  assert.equal(state.get('a'), 5);
  assert.deepEqual(state.snapshot(), { a: 5, b: 2 });
});

test('setMultiple supports silent updates', () => {
  let calls = 0;
  const state = createState({ a: 1, b: 2 });
  state.subscribe('*', () => calls++);
  state.setMultiple({ a: 3, b: 4 }, false);
  assert.equal(calls, 0);
  assert.deepEqual(state.snapshot(), { a: 3, b: 4 });
});

test('subscriptions can be removed and never block other listeners', () => {
  const state = createState({ value: 0 });
  let first = 0;
  let second = 0;
  const unsubscribe = state.subscribe('value', () => { throw new Error('listener failed'); });
  const originalError = console.error;
  console.error = () => {};
  state.subscribe('value', (v) => { second = v; });
  state.set('value', 7);
  console.error = originalError;
  assert.equal(second, 7);

  unsubscribe();
  state.subscribe('value', (v) => { first = v; });
  state.set('value', 9);
  assert.equal(first, 9);
});
