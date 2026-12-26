import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Command } from 'commander';
import { execFileSync } from 'node:child_process';
import { it, vi, expect, describe } from 'vitest';
import { rm, mkdtemp, readdir, writeFile } from 'node:fs/promises';

import { workspaceRelease } from '../src/release.js';

const policy = {
  root: '/never-open-for-invalid-options',
  scope: '@sample',
  repository: 'sample/project',
  requiredCI: { workflow: 'ci.yml', branch: 'main' },
};

function invoke(args: string[], options = policy) {
  const cli = new Command().exitOverride().configureOutput({ writeErr: () => {} });
  workspaceRelease(options)(cli);
  return cli.parseAsync(['release', ...args], { from: 'user' });
}

describe('declarative workspace releases', () => {
  it('requires CI even for untyped project commands', async () => {
    const invalid = { ...policy, requiredCI: undefined } as unknown as typeof policy;
    await expect(invoke(['1.2.3', '--ship'], invalid)).rejects.toThrow(/CI workflow/);
  });

  it.each([
    ['--prepare', '--ship'], ['--ship', '--github-only'], ['--list-packages', '--prepare'],
    ['--resume', '--push'], ['--workspace', '.', '--ship'], ['--prepare', '--managed-registry'],
    ['--registry-only'], ['--skip-github'], ['--ship', '--offline'], ['--push', '--notes-from', 'HEAD'],
  ])('rejects incompatible or partial publication options %# before discovery', async (...args) => {
    await expect(invoke(['1.2.3', ...args])).rejects.toThrow(/only|requires|applies|managed-registry|unknown option/);
  });

  it('plans a real pnpm workspace without writing a tag, lock or archive', async () => {
    const root = await mkdtemp(join(tmpdir(), 'xec-workspace-plan-'));
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
    try {
      await writeFile(join(root, 'pnpm-workspace.yaml'), 'packages: []\n');
      await writeFile(join(root, 'package.json'), JSON.stringify({ name: '@sample/lib', version: '1.2.2' }));
      git('init', '-q');
      git('add', '.');
      git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'initial');
      const files = await readdir(root);
      await invoke(['1.2.3', '--prepare', '--dry-run'], { ...policy, root });
      expect(JSON.parse(String(log.mock.lastCall?.[0]))).toMatchObject({
        version: '1.2.3', mode: 'prepare', packages: [{ name: '@sample/lib' }], blockers: [],
      });
      await expect(invoke(['1.2.3', '--push'], { ...policy, root })).rejects.toThrow(/--yes/);
      await expect(invoke(['1.2.3', '--prepare', '--yes'], { ...policy, root, scope: '@other' })).rejects.toThrow(/scope/);
      expect(await readdir(root)).toEqual(files);
      expect(git('tag', '--list')).toBe('');
      expect(git('status', '--porcelain')).toBe('');
    } finally {
      log.mockRestore();
      await rm(root, { recursive: true, force: true });
    }
  }, 60_000);
});
