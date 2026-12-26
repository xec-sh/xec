import type { ReleaseArtifact } from '@xec-sh/ops/release';

import { fileURLToPath } from 'node:url';
import { workspaceRelease } from '@xec-sh/cli/release';
import { omnitronRegistry } from '@xec-sh/ops/release';

import { checkSSHSecurity } from '../lib/ssh-security.js';
import { checkLinuxFsArchive } from '../lib/linux-fs-archive.ts';

// Acceptance needs both archives from the same isolated workspace.
const pairs = new Map<string, Map<string, ReleaseArtifact>>();

export const command = workspaceRelease({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  repository: 'xec-sh/xec',
  scope: '@xec-sh',
  registry: omnitronRegistry,
  requiredPackages: ['@xec-sh/core', '@xec-sh/ssh'],
  requiredCI: { workflow: 'test.yml', branch: 'main' },
  async verifyArtifact({ workspace, artifact, run }) {
    if (artifact.name === '@xec-sh/linux-fs') {
      await checkLinuxFsArchive(workspace, artifact.file, run);
      return;
    }
    if (artifact.name !== '@xec-sh/core' && artifact.name !== '@xec-sh/ssh') return;
    const pair = pairs.get(workspace) ?? new Map<string, ReleaseArtifact>();
    pair.set(artifact.name, artifact);
    const core = pair.get('@xec-sh/core');
    const ssh = pair.get('@xec-sh/ssh');
    if (!core || !ssh) {
      pairs.set(workspace, pair);
      return;
    }
    pairs.delete(workspace);
    console.log(JSON.stringify(await checkSSHSecurity(workspace, {
      coreArchive: core.file, sshArchive: ssh.file, run,
    })));
  },
});
