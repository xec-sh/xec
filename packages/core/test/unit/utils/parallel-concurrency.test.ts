import type { ProcessPromise } from '../../../src/index.js';

import { PassThrough } from 'node:stream';

import { $, parallel } from '../../../src/index.js';

/**
 * Each real child announces readiness, then waits for its input. Release a
 * full group together so a serial scheduler cannot pass. Count all live
 * children independently of the barrier to catch an ignored limit, even
 * when some children take longer to initialise on Windows.
 */
async function checkWidth(
  width: number,
  run: (commands: ProcessPromise[]) => ReturnType<typeof parallel>
): Promise<void> {
  const waiting: Array<() => void> = [];
  const ids = ['one', 'two', 'three', 'four', 'five', 'six'];
  // A shared deadline only bounds cleanup if a group cannot fill.
  const signal = AbortSignal.timeout(20_000);
  let active = 0;
  let peak = 0;
  const commands = ids.map(id => {
    const stdin = new PassThrough();
    return $.exec(process.execPath, {
      args: ['-e', 'process.stdout.write("ready:"); process.stdin.pipe(process.stdout)'],
      shell: false,
      signal,
      stdin,
      onSpawn({ stdout }) {
        if (!stdout) throw new Error('Expected piped stdout from the local child');
        peak = Math.max(peak, ++active);
        stdout.once('end', () => { active--; });
        stdout.once('data', () => {
          waiting.push(() => stdin.end(id));
          if (waiting.length === width) {
            for (const release of waiting.splice(0)) release();
          }
        });
      },
    }).nothrow();
  });

  const result = await run(commands);
  expect(peak).toBe(width);
  expect(active).toBe(0);
  expect(result.failed).toEqual([]);
  expect(result.results).toHaveLength(ids.length);
  expect(result.succeeded.map(item => item.stdout)).toEqual(ids.map(id => 'ready:' + id));
}

describe('parallel honours its concurrency limit', () => {
  it('limits with the documented option name and call shape', async () => {
    await checkWidth(2, commands => parallel(commands, { maxConcurrent: 2 }));
  }, 30_000);

  it('accepts the older option spelling', async () => {
    await checkWidth(2, commands => parallel(commands, { maxConcurrency: 2 }));
  }, 30_000);

  it('still accepts an explicit engine', async () => {
    await checkWidth(3, commands => parallel(commands, $, { maxConcurrent: 3 }));
  }, 30_000);

  it('runs everything at once when no limit is given', async () => {
    await checkWidth(6, commands => parallel(commands, {}));
  }, 30_000);

  it('returns a result for every command with a single worker', async () => {
    await checkWidth(1, commands => parallel(commands, { maxConcurrent: 1 }));
  }, 30_000);
});
