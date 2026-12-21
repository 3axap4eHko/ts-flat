#!/usr/bin/env node
import { resolve, basename } from 'node:path';
import { access, mkdir, copyFile, writeFile } from 'node:fs/promises';
import FastGlob from 'fast-glob';
import { flat } from '../build/index.js';

const { glob } = FastGlob;

const patterns = process.argv.slice(2);
const output = patterns.pop();
if (!output || !patterns.length || patterns.some(pattern => !pattern)) {
  console.error('Usage: ts-flat-dir <pattern...> <output-dir>');
  process.exit(1);
}

try {
  const outputDir = resolve(output);
  const files = await glob(patterns, { absolute: true });
  const destinations = new Map();

  for (const file of files) {
    const destination = resolve(outputDir, basename(file));
    const previous = destinations.get(destination);
    if (previous) {
      throw new Error(`Inputs ${previous} and ${file} have the same output filename: ${destination}`);
    }
    destinations.set(destination, file);
  }

  await mkdir(outputDir, { recursive: true });
  await Promise.all(Array.from(destinations, async ([destination, file]) => {
    if (await access(destination).then(() => true, () => false)) {
      console.error(`Filename ${destination} already exists`);
    }
    if (/\.d\.[cm]?ts$/.test(file)) {
      await copyFile(file, destination);
    } else {
      await writeFile(destination, await flat(file));
    }
  }));
} catch (error) {
  console.error(`ts-flat-dir: ${error.message}`);
  process.exitCode = 1;
}
