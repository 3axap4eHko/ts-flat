#!/usr/bin/env node
import { resolve } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { flat } from '../build/index.js';

const [entryPoint, outputFile, ...extraArgs] = process.argv.slice(2);
if (!entryPoint || !outputFile || extraArgs.length) {
  console.error('Usage: ts-flat <entry> <output>');
  process.exit(1);
}

try {
  const output = await flat(entryPoint);
  await writeFile(resolve(outputFile), output);
} catch (error) {
  console.error(`ts-flat: ${error.message}`);
  process.exitCode = 1;
}
