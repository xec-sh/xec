import type { ReleaseCommand } from '@xec-sh/ops/release';

import { $ } from '@xec-sh/ops';
import { readFile } from 'node:fs/promises';
import { join, posix, dirname, basename } from 'node:path';

/** Xec ships adjacent TypeScript and Bun maps with package-relative source files. */
export async function checkPackedMaps(
  archive: string,
  files: ReadonlySet<string>,
  run: ReleaseCommand,
  signal?: AbortSignal
): Promise<void> {
  const outputs = [...files].filter((file) => file.startsWith('dist/') && /\.(?:js|d\.ts)$/.test(file));
  if (!outputs.some((file) => file.endsWith('.js')))
    throw new Error('Missing compiled JavaScript in ' + basename(archive));
  const fail = (file: string, reason: string): never => {
    throw new Error(`${basename(archive)}: ${file}: ${reason}`);
  };
  await $.withTempDir(
    async (directory) => {
      // Use only the packed dist and the driver's member list. Never fall back
      // to a source file from the producer or the repository checkout.
      await run(dirname(archive), 'tar', ['-xf', './' + basename(archive), '-C', directory, 'package/dist'], {
        signal,
      });
      const read = (file: string) => readFile(join(directory, 'package', file), { encoding: 'utf8', signal });
      const visited = new Set<string>();
      for (const file of outputs) {
        const text = (await read(file)).trimEnd();
        const footer = text.slice(text.lastIndexOf('\n') + 1);
        const target = footer.match(/^\/\/# sourceMappingURL=(.+)$/)?.[1];
        if (!target && file.endsWith('.d.ts')) continue;
        const map = file + '.map';
        if (target !== posix.basename(map) || !files.has(map)) fail(file, 'missing or incorrect adjacent source map');
        const data: unknown = JSON.parse(await read(map));
        if (
          !data ||
          typeof data !== 'object' ||
          !('version' in data) ||
          data.version !== 3 ||
          !('mappings' in data) ||
          typeof data.mappings !== 'string' ||
          ('sourceRoot' in data && data.sourceRoot !== '') ||
          ('file' in data && data.file !== posix.basename(file)) ||
          !('sources' in data) ||
          !Array.isArray(data.sources) ||
          !data.sources.length
        ) {
          throw new Error(`${basename(archive)}: ${map}: invalid source map`);
        }
        for (const source of data.sources) {
          if (typeof source !== 'string' || !source || source.includes('\\') || posix.isAbsolute(source)) {
            fail(map, 'expected a relative source path');
          }
          const resolved = posix.join(posix.dirname(map), source);
          if (!resolved.startsWith('src/') || !files.has(resolved)) {
            fail(map, 'missing packed source ' + resolved);
          }
        }
        visited.add(map);
      }
      for (const file of files) {
        if (file.startsWith('dist/') && file.endsWith('.map') && !visited.has(file)) fail(file, 'unreferenced map');
      }
    },
    { prefix: 'xec-package-maps-' }
  );
}
