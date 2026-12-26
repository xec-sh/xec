import type { Command } from 'commander';

import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { auditPnpmLock } from '@xec-sh/ops/audit';
import { releaseCommand } from '@xec-sh/ops/release';

import { resolveTypeScriptCompiler } from '../lib/typescript-compiler.js';

const root = fileURLToPath(new URL('../../', import.meta.url));

interface Check {
  name: string;
  command: string;
  args: string[];
  timeoutMs: number;
}

function plan(ci: boolean) {
  const steps: Check[] = [
    {
      name: 'project-types',
      command: process.execPath,
      args: [resolveTypeScriptCompiler(root), '--project', '.xec/tsconfig.json'],
      timeoutMs: 120_000,
    },
  ];
  const contracts = (name: string, file: string) =>
    steps.push({ name, command: process.execPath, args: ['--test', file], timeoutMs: 180_000 });
  contracts('verification', '.xec/tests/verify.test.js');
  contracts('first-automation', '.xec/tests/first-automation.test.js');
  if (ci) {
    contracts('package-build', '.xec/tests/package-build.test.js');
    contracts('repository-bootstrap', '.xec/tests/repository-bootstrap.test.js');
  }
  return { mode: ci ? 'ci' : 'local', steps };
}

/** The published executor inherits the CLI cancellation scope and drains each child before returning. */
export async function runChecks(steps: readonly Check[], signal?: AbortSignal): Promise<void> {
  for (const { name, command: executable, args, timeoutMs } of steps) {
    signal?.throwIfAborted();
    console.log(`[verify] ${name}`);
    await releaseCommand(root, executable, args, {
      signal,
      timeoutMs,
      outputLimit: 64 * 1024,
      onEvent: async (event) => {
        if (event.type !== 'command-output') return;
        const stream = process[event.stream];
        if (!stream.write(event.text)) await once(stream, 'drain');
      },
    });
  }
}

export function command(program: Command): void {
  program
    .command('verify')
    .description('Check repository automation with the pinned published Xec before building the candidate')
    .addOption(program.createOption('--audit', 'Check locked packages against OSV').conflicts('ci'))
    .option('--ci', 'Include the package build and release fixtures (requires Bun, pnpm, Git and registry read access)')
    .option('--dry-run', 'Print the ordered checks as JSON without running them')
    .allowUnknownOption(false)
    .allowExcessArguments(false)
    .action(async (options: { audit?: boolean; ci?: boolean; dryRun?: boolean }) => {
      if (options.audit) {
        if (options.dryRun) console.log(JSON.stringify({ source: 'pnpm-lock.yaml', service: 'OSV' }));
        else console.log('OSV verified ' + await auditPnpmLock(await readFile(new URL('../../pnpm-lock.yaml', import.meta.url), 'utf8')) + ' locked versions');
        return;
      }
      const checks = plan(options.ci === true);
      if (options.dryRun) {
        console.log(JSON.stringify(checks, null, 2));
        return;
      }
      await runChecks(checks.steps);
    });
}
