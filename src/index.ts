import { dirname, isAbsolute, resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { parse, print } from '@swc/core';
import type { ModuleItem } from '@swc/core';

function localImportPath(filename: string, specifier: string): string | undefined {
  if (!isAbsolute(specifier) && !/^\.\.?[/\\]/.test(specifier)) return;

  const path = resolve(dirname(filename), specifier);
  if (/\.(?:[cm]?ts|tsx)$/.test(path)) return path;
  if (/\.(?:[cm]?js|jsx)$/.test(path)) return path.replace(/\.([cm]?)js(x?)$/, '.$1ts$2');
  return `${path}.ts`;
}

export async function flat(entryPoint: string): Promise<string> {
  const visited = new Set<string>();
  const scripts: string[] = [];

  async function visit(filename: string): Promise<void> {
    if (visited.has(filename)) return;
    visited.add(filename);

    const source = await readFile(filename, 'utf-8');
    const ast = await parse(source, { syntax: 'typescript', tsx: filename.endsWith('.tsx') });
    const body: ModuleItem[] = [];

    for (const node of ast.body) {
      if (node.type === 'ImportDeclaration') {
        const dependency = localImportPath(filename, node.source.value);
        if (dependency) {
          await visit(dependency);
          continue;
        }
      }
      body.push(node.type === 'ExportDeclaration' ? node.declaration : node);
    }

    ast.body = body;
    const { code } = await print(ast);
    scripts.push(code);
  }

  await visit(resolve(entryPoint));
  return scripts.join('\n');
}
