import { dirname, isAbsolute, resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { parse, print } from '@swc/core';
import type { ImportDeclaration, ImportSpecifier, ModuleItem } from '@swc/core';

function localImportPath(filename: string, specifier: string): string | undefined {
  if (!isAbsolute(specifier) && !/^\.\.?[/\\]/.test(specifier)) return;

  const path = resolve(dirname(filename), specifier);
  if (/\.(?:[cm]?ts|tsx)$/.test(path)) return path;
  if (/\.(?:[cm]?js|jsx)$/.test(path)) return path.replace(/\.([cm]?)js(x?)$/, '.$1ts$2');
  return `${path}.ts`;
}

function importedName(specifier: ImportSpecifier): string | null {
  switch (specifier.type) {
    case 'ImportDefaultSpecifier': return 'default';
    case 'ImportNamespaceSpecifier': return null;
    case 'ImportSpecifier': return specifier.imported?.value ?? specifier.local.value;
  }
}

function keepImport(declaration: ImportDeclaration, bindings: Set<string>): boolean {
  if (declaration.specifiers.length === 0) return true;

  const attributes = 'with' in declaration ? declaration.with : declaration.asserts;
  const phase = 'phase' in declaration ? declaration.phase : undefined;
  const request = JSON.stringify(
    [declaration.source.value, phase, attributes, declaration.typeOnly],
    (key, value) => key === 'span' || key === 'ctxt' || key === 'raw' ? undefined : value,
  );

  declaration.specifiers = declaration.specifiers.filter(specifier => {
    const typeOnly = specifier.type === 'ImportSpecifier' && specifier.isTypeOnly;
    const binding = JSON.stringify([request, importedName(specifier), specifier.local.value, typeOnly]);
    if (bindings.has(binding)) return false;
    bindings.add(binding);
    return true;
  });
  return declaration.specifiers.length > 0;
}

export async function flat(entryPoint: string): Promise<string> {
  const visited = new Set<string>();
  const bindings = new Set<string>();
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

    ast.body = body.filter(node => node.type !== 'ImportDeclaration' || keepImport(node, bindings));
    const { code } = await print(ast);
    scripts.push(code);
  }

  await visit(resolve(entryPoint));
  return scripts.join('\n');
}
