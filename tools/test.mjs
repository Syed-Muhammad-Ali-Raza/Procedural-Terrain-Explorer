/**
 * Cross-platform test runner: works on Windows and Linux without shell glob expansion.
 */

import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const testsDir = join(root, 'tests');
const files = (await readdir(testsDir))
  .filter((name) => name.endsWith('.test.js'))
  .sort()
  .map((name) => join('tests', name));

const result = spawnSync(process.execPath, ['--test', ...files], {
  cwd: root,
  stdio: 'inherit'
});

process.exit(result.status ?? 1);
