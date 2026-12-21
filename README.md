# TS Flat

Flattens a TypeScript project into a single output file by inlining local modules. Useful for creating single-file distributions, analyzing dependencies, or preparing code for environments that require a single file.

## Installation

```bash
npm install -g ts-flat
# or
npm install --save-dev ts-flat
```

## Usage

### CLI Commands

**Single file flattening:**
```bash
ts-flat src/index.ts dist/output.ts
```

**Multiple files with glob patterns:**
```bash
ts-flat-dir "src/**/*.ts" "!src/**/*.test.ts" dist/
```

### Programmatic API

```typescript
import { flat } from 'ts-flat';

const flattened = await flat('src/index.ts');
// Returns the flattened code as a string
```

## How It Works

1. Parses the entry file and follows static local imports in source order.
2. Emits each local dependency once. For imports without cycles, dependencies come before the files that import them.
3. Removes the inlined imports and strips `export` from named declarations. Imports from packages and Node built-ins stay in the output.

`ts-flat-dir` applies exclusions to the full set of matches, copies declaration files as-is, and reports an error when two inputs would write to the same output filename. It warns before replacing an existing output file.

## Limitations

- **TypeScript only**: All imported modules must be TypeScript files (`.ts`, `.mts`, `.cts`, `.tsx`)
- **Named exports only**: Only handles named export declarations (not `export default` or `export * from`)
- **Explicit local paths**: Directory imports and TypeScript path aliases are not resolved. Local imported names must match their declarations, and inlined files must have distinct top-level bindings.

## Development

Use `npm ci --ignore-scripts` to install the locked dependencies, `npm test` to build and test, and `npm pack --dry-run` to inspect the published files.

## Releases

Pushing a `v` tag that matches `package.json` on a commit in `master` history publishes to npm after the build and tests pass.

Run a manual dry run and inspect its status from the GitHub CLI.

```bash
gh workflow run 'Publish package' --ref master -f dry_run=true
gh run list --workflow 'Publish package'
```


## License

License [The MIT License](http://opensource.org/licenses/MIT)
Copyright (c) 2025 Ivan Zakharchanka

