import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { flat } from '../build/index.js';

async function fixture(t, files) {
  const parent = join(tmpdir(), 'agents');
  await mkdir(parent, { recursive: true });
  const root = await mkdtemp(join(parent, 'ts-flat-'));
  t.after(() => rm(root, { recursive: true, force: true }));

  for (const [name, source] of Object.entries(files)) {
    const filename = join(root, name);
    await mkdir(dirname(filename), { recursive: true });
    await writeFile(filename, source);
  }
  return root;
}

function cli(cwd, name, ...args) {
  const command = fileURLToPath(new URL(`../bin/${name}.js`, import.meta.url));
  const result = spawnSync(process.execPath, [command, ...args], { cwd, encoding: 'utf-8' });
  assert.ifError(result.error);
  return result;
}

test('flattens shared dependencies once and in initialization order', async t => {
  const root = await fixture(t, {
    'entry.ts': "import { item } from './item.js';\nimport { derived } from './derived';\nconst result = [item, derived];\n",
    'item.ts': "import { base } from './base.mjs';\nexport const item = base + 1;\n",
    'derived.ts': "import { item } from './item.ts';\nexport const derived = item + 1;\n",
    'base.mts': 'export const base = 1;\n',
  });

  const source = await flat(join(root, 'entry.ts'));
  assert.deepEqual(new Function(`${source}\nreturn result;`)(), [2, 3]);
});

test('keeps bare imports and parses TSX without changing template contents', async t => {
  const root = await fixture(t, {
    'entry.tsx': "import { sep } from 'node:path';\nimport { value } from './value.jsx';\nconst result = <div>{sep}{value}</div>;\n",
    'value.tsx': 'export const value = `before\n;after`;\n',
  });

  const source = await flat(join(root, 'entry.tsx'));
  assert.match(source, /import \{\s*sep\s*\} from ['"]node:path['"]/);
  assert.match(source, /`before\n;after`/);
  assert.match(source, /<div>\{sep\}\{value\}<\/div>/);
});

test('single-file CLI writes output and reports missing arguments', async t => {
  const root = await fixture(t, { 'entry.ts': 'export const value = 42;\n' });
  const success = cli(root, 'ts-flat', './entry.ts', './output.ts');
  assert.equal(success.status, 0, success.stderr);
  assert.equal(await readFile(join(root, 'output.ts'), 'utf-8'), 'const value = 42;\n');

  const failure = cli(root, 'ts-flat', './entry.ts');
  assert.equal(failure.status, 1);
  assert.match(failure.stderr, /Usage: ts-flat /);
});

test('directory CLI applies exclusions and copies declarations verbatim', async t => {
  const declaration = 'export  declare const x:  number;\n';
  const root = await fixture(t, {
    'src/main.ts': 'export const value = 42;\n',
    'src/main.test.ts': 'excluded source',
    'src/types.d.ts': declaration,
  });

  const result = cli(root, 'ts-flat-dir', 'src/**/*.ts', '!src/**/*.test.ts', './output');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual((await readdir(join(root, 'output'))).sort(), ['main.ts', 'types.d.ts']);
  assert.equal(await readFile(join(root, 'output/types.d.ts'), 'utf-8'), declaration);
});

test('directory CLI rejects conflicting input basenames before creating outputs', async t => {
  const root = await fixture(t, {
    'src/one/main.ts': 'export const one = 1;\n',
    'src/two/main.ts': 'export const two = 2;\n',
  });

  const result = cli(root, 'ts-flat-dir', 'src/**/*.ts', './output');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /same output filename/);
  await assert.rejects(readdir(join(root, 'output')), { code: 'ENOENT' });
});
