import type { Readable } from 'node:stream';

import * as path from 'node:path';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, 'bin/xec');
const CLI = path.join(ROOT, 'dist/main.js');

/**
 * What the entry point owes the operating system.
 *
 * `run()` does the work and returns; the signal handlers and the
 * dispose-then-exit shutdown lived behind a main-module check that the
 * shipped shim can never satisfy — it starts the process as `bin/xec`, and
 * the check compared that against `dist/main.js`. So Ctrl+C did nothing to
 * the binary anybody actually runs, and a command holding a pooled
 * connection never ended.
 */
describe('the entry point ends the process', () => {
  /** Windows has no way to deliver SIGINT to another process. */
  const signalsAreDelivered = process.platform !== 'win32';

  interface Run {
    code: number | null;
    signal: string | null;
    stdout: string;
    stderr: string;
    gaveUp: boolean;
  }

  const runUntilExit = (file: string, args: string[], afterMs?: number): Promise<Run> =>
    new Promise(resolve => {
      const child = spawn(process.execPath, [file, ...args], {
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let stdout = '';
      let stderr = '';
      let gaveUp = false;
      child.stdout.on('data', chunk => { stdout += String(chunk); });
      child.stderr.on('data', chunk => { stderr += String(chunk); });

      const giveUp = setTimeout(() => { gaveUp = true; child.kill('SIGKILL'); }, 25_000);
      if (afterMs !== undefined) setTimeout(() => child.kill('SIGINT'), afterMs);

      child.on('exit', (code, signal) => {
        clearTimeout(giveUp);
        resolve({ code, signal, stdout, stderr, gaveUp });
      });
    });

  it.each(['18.20.0', '20.19.0', '22.17.9'])('rejects Node %s before loading the CLI', async version => {
    const { engines } = JSON.parse(await readFile(path.join(ROOT, 'package.json'), 'utf8'));
    const preload = `Object.defineProperty(process.versions,'node',{value:${JSON.stringify(version)}})`;
    const result = spawnSync(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(preload)}`, BIN, '--version'], { encoding: 'utf8', timeout: 5000 });
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain(`Xec requires Node.js ${engines.node}`);
  });

  it.each(['22.18.0', '23.0.0', '24.13.0'])('accepts the supported Node version %s', version => {
    const preload = `Object.defineProperty(process.versions,'node',{value:${JSON.stringify(version)}})`;
    const result = spawnSync(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(preload)}`, BIN, '--version'], { encoding: 'utf8', timeout: 5000 });
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('stops on Ctrl+C, through the shim users invoke', async () => {
    const result = await runUntilExit(BIN, ['run', '-e', 'await sleep(20000)'], 1500);

    // Whatever the platform's mechanism, the interrupt must end it — not
    // the SIGKILL the harness falls back to twenty-five seconds later,
    // which is exactly what a process ignoring the interrupt looks like.
    expect(result.gaveUp).toBe(false);

    if (signalsAreDelivered) {
      // 128 + SIGINT.
      expect(result.signal).toBeNull();
      expect(result.code).toBe(130);
    }
  }, 40_000);

  it('runs when the built file is the program', async () => {
    // The check was `import.meta.url === `file://${process.argv[1]}``, and
    // on Windows argv[1] is `D:\\a\\...` while the URL is
    // `file:///D:/a/...`. They never matched, so this printed nothing at
    // all — silently, with exit code 0.
    const { code, stdout } = await runUntilExit(CLI, ['--version']);

    expect(code).toBe(0);
    expect(stdout.trim()).toMatch(/^\d+\.\d+\.\d+/);
  }, 40_000);

  it('loads a built-in command through a URL, not a path', async () => {
    // Dynamic import was given `join(commandsDir, name + '.js')`, which is a
    // path. Node accepts one on POSIX and rejects it on Windows, where `D:`
    // reads as a scheme — so every built-in command failed to load there and
    // the CLI could do nothing but print help. Reading the source keeps the
    // rule checkable from any platform.
    const source = await readFile(path.join(ROOT, 'dist/main.js'), 'utf8');

    expect(source).not.toMatch(/import\(join\(/);
    expect(source).toMatch(/import\(pathToFileURL\(/);
  });

  it('drains both pipes before reporting the script exit code to a slow reader', async () => {
    const bytes = 1024 * 1024;
    const script = [
      `process.stdout.write('o'.repeat(${bytes}))`,
      `process.stderr.write('e'.repeat(${bytes}))`,
      'process.exitCode = 7',
    ].join('\n');
    const child = spawn(process.execPath, [BIN, '--quiet', 'run', '-e', script], {
      stdio: ['ignore', 'pipe', 'pipe'], signal: AbortSignal.timeout(20_000),
    });
    const readSlowly = async (stream: Readable) => {
      const chunks: Buffer[] = [];
      for await (const chunk of stream) {
        chunks.push(chunk);
        await delay(8);
      }
      return Buffer.concat(chunks);
    };
    const [[code], stdout, stderr] = await Promise.all([once(child, 'close'), readSlowly(child.stdout), readSlowly(child.stderr)]);
    expect(code).toBe(7);
    expect(stdout.equals(Buffer.alloc(bytes, 'o'))).toBe(true);
    expect(stderr.equals(Buffer.alloc(bytes, 'e'))).toBe(true);
  });

  it('exits on its own when the command is done', async () => {
    const result = await runUntilExit(BIN, ['run', '-e', 'await $`echo done`']);

    expect(result.gaveUp).toBe(false);
    // Compared as one string so a failure carries the reason rather than
    // just the number.
    expect(`${result.code} ${result.stderr}`.trim()).toBe('0');
  }, 40_000);
});
