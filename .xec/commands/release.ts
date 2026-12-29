import { fileURLToPath } from 'node:url';
import { workspaceRelease } from '@xec-sh/cli/release';
import { omnitronRegistry } from '@xec-sh/ops/release';

import { checkSSHSecurity } from '../lib/ssh-security.js';
import { checkPackedMaps } from '../lib/packaged-maps.ts';
import { checkLinuxFsArchive } from '../lib/linux-fs-archive.ts';

export const command = workspaceRelease({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  repository: 'xec-sh/xec',
  scope: '@xec-sh',
  registry: omnitronRegistry,
  requiredPackages: ['@xec-sh/core', '@xec-sh/ssh'],
  requiredCI: {
    workflow: 'test.yml', branch: 'main',
    jobs: ['unit', 'windows', 'linux-fs-consumer (ubuntu-24.04)', 'linux-fs-consumer (ubuntu-24.04-arm)'],
  },
  async verifyArtifact({ workspace, artifact, files, run, signal }) {
    // Older drivers could silently ignore the batch callback.
    if (!files) throw new Error('Use the pinned Xec release driver with batch verification');
    await checkPackedMaps(artifact.file, files, run, signal);
    if (artifact.name === '@xec-sh/linux-fs') await checkLinuxFsArchive(workspace, artifact.file, run);
  },
  async verifyArtifacts({ workspace, artifacts, run }) {
    const core = artifacts.find(item => item.name === '@xec-sh/core');
    const ssh = artifacts.find(item => item.name === '@xec-sh/ssh');
    if (!core || !ssh || core.version !== ssh.version) throw new Error('Missing matching Core and SSH archives');
    console.log(JSON.stringify(await checkSSHSecurity(workspace, {
      coreArchive: core.file, sshArchive: ssh.file, run,
    })));
  },
});
