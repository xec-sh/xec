import { createRequire } from 'node:module';
import { isDeepStrictEqual } from 'node:util';
import { join, resolve, dirname, isAbsolute } from 'node:path';
import { lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs';

// A cached compiler is usable only if the launcher, executable and standard
// library match the workspace installation. Never substitute by version alone.
function sameFiles(source, cached) {
  if (source === cached) return true;
  const entries = (dir) => readdirSync(dir).filter((name) => name !== 'node_modules').sort();
  const names = entries(source);
  if (!isDeepStrictEqual(names, entries(cached))) return false;
  return names.every((name) => {
    const a = join(source, name);
    const b = join(cached, name);
    const left = lstatSync(a);
    const right = lstatSync(b);
    if (left.isDirectory()) return right.isDirectory() && sameFiles(a, b);
    return left.isFile() && right.isFile() && left.size === right.size && readFileSync(a).equals(readFileSync(b));
  });
}

function compilerDirectory(manifest, cacheRoot, name) {
  const local = dirname(realpathSync(manifest));
  if (!cacheRoot) return local;
  if (!isAbsolute(cacheRoot)) throw new Error('XEC_TYPESCRIPT_CACHE_ROOT must be absolute');
  const cached = dirname(realpathSync(createRequire(join(cacheRoot, 'package.json')).resolve(`${name}/package.json`)));
  const platform = `@typescript/typescript-${process.platform}-${process.arch}`;
  const native = (dir) => dirname(realpathSync(createRequire(join(dir, 'package.json')).resolve(`${platform}/package.json`)));
  if (!sameFiles(local, cached) || !sameFiles(native(local), native(cached))) {
    throw new Error('Cached TypeScript compiler differs from the workspace installation');
  }
  return cached;
}

/** Resolve the compiler declared by this workspace, including aliased TypeScript packages. */
export function resolveTypeScriptCompiler(root, cacheRoot = process.env.XEC_TYPESCRIPT_CACHE_ROOT) {
  const require = createRequire(join(root, 'package.json'));
  for (const name of ['@typescript/native', 'typescript']) {
    let manifest;
    try { manifest = require.resolve(`${name}/package.json`); }
    catch (error) { if (error.code === 'MODULE_NOT_FOUND') continue; throw error; }
    const { bin, optionalDependencies } = JSON.parse(readFileSync(manifest, 'utf8'));
    const entry = typeof bin === 'string' ? bin : bin?.tsc ?? bin?.tsc6;
    if (entry) {
      const platform = `@typescript/typescript-${process.platform}-${process.arch}`;
      return resolve(compilerDirectory(manifest, optionalDependencies?.[platform] && cacheRoot, name), entry);
    }
  }
  throw new Error('No TypeScript compiler declared by this workspace could be resolved');
}
