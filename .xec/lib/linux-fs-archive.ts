import type { ReleaseCommand } from '@xec-sh/ops/release';

import { constants } from 'node:fs';
import { $, fs, path } from '@xec-sh/ops';

/** Qualify the exact tarball supplied to the release verifier. */
export async function checkLinuxFsArchive(workspace: string, archive: string, run: ReleaseCommand) {
  await $.withTempDir(async consumer => {
    const destination = 'node_modules/@xec-sh/linux-fs';
    const installed = path.join(consumer, destination);
    await fs.ensureDir(installed);
    // The archive and output may be on different drives. Give tar only names
    // relative to its own working directory on every platform.
    const tar = './received.tgz';
    await fs.copyFile(archive, path.join(consumer, tar));
    const binaries = ['rename-noreplace', 'verify-tree'];
    const members = ['package.json', 'dist/index.js', 'dist/index.d.ts', 'dist/tree.js', 'dist/tree.d.ts',
      ...binaries.flatMap(name => ['dist/' + name + '-x64', 'dist/' + name + '-arm64'])];
    for (const member of members) {
      const row = (await run(consumer, 'tar', ['-tvf', tar, 'package/' + member])).trim();
      const mode = binaries.some(name => member.startsWith('dist/' + name + '-')) ? /^-rwxr-xr-x[ +@]/ : /^-rw[-x]r[-w][-x]r[-w][-x][ +@]/;
      if (row.includes('\n') || !mode.test(row)) throw new Error('Unexpected archive member or mode: ' + member);
    }
    await run(consumer, 'tar', ['-xf', tar, '-C', destination, '--strip-components=1', ...members.map(m => 'package/' + m)]);
    const pkg = path.join(workspace, 'packages/linux-fs');
    const manifest = await fs.readJson(path.join(installed, 'package.json'));
    if (manifest.publishConfig?.executableFiles !== undefined) throw new Error('Unexpected pack-only settings in Linux archive');
    if (manifest.exports?.['.']?.import !== './dist/index.js' || manifest.type !== 'module')
      throw new Error('Unexpected Linux filesystem archive entry point');
    for (const member of members.slice(1)) {
      const packed = await fs.readFile(path.join(installed, member));
      if (!packed.equals(await fs.readFile(path.join(pkg, member)))) throw new Error('Packed content differs: ' + member);
    }
    for (const name of binaries) for (const [arch, machine] of [['x64', 62], ['arm64', 183]] as const) {
      const member = 'dist/' + name + '-' + arch;
      const file = path.join(installed, member);
      const content = await fs.readFile(file);
      if (content.length < 64 || content.subarray(0, 6).toString('hex') !== '7f454c460201' ||
          content.readUInt16LE(18) !== machine) {
        throw new Error('Invalid packed Linux helper for ' + arch);
      }
      const offset = Number(content.readBigUInt64LE(32));
      const width = content.readUInt16LE(54);
      const count = content.readUInt16LE(56);
      if (width !== 56 || offset < 64 || !count || offset + width * count > content.length)
        throw new Error('Missing ELF program headers: ' + member);
      let loaded = false;
      for (let i = 0; i < count; i++) {
        const type = content.readUInt32LE(offset + i * width);
        if (type === 2 || type === 3) throw new Error('Packaged Linux helper must be static: ' + member);
        if (type === 1) loaded = true;
      }
      if (!loaded) throw new Error('Unusable Linux helper: ' + member);
      if (process.platform !== 'win32') await fs.access(file, constants.X_OK);
    }
    const tests = ['rename.test.mjs', 'tree.test.mjs'];
    for (const test of tests) await fs.copyFile(path.join(pkg, 'test', test), path.join(consumer, test));
    await run(consumer, process.execPath, ['--test', ...tests]);
  }, { prefix: 'xec-linux-fs-consumer-' });
}
