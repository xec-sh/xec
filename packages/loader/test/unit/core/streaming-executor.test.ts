import * as os from 'node:os';
import * as path from 'node:path';
import { promises as fs } from 'node:fs';
import { getEventListeners } from 'node:events';

import { streamLines, streamExecute } from '../../../src/core/streaming-executor.js';

/**
 * Both streaming entry points run the script in a child process. A failure to
 * spawn the runtime must reach the caller — the async iterator used to swallow
 * it and simply end, so a missing runtime looked identical to a script that
 * produced no output and exited cleanly.
 */
describe('streaming-executor: error surfacing', () => {
  let tempDir: string;
  let script: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'xec-stream-'));
    script = path.join(tempDir, 'ok.mjs');
    await fs.writeFile(script, `console.log('hello-from-child');`);
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('streamLines throws when the runtime cannot be spawned', async () => {
    const drain = async () => {
       
      for await (const _ of streamLines(script, { runtime: '/no/such/runtime-xyz' })) {
        // no events are expected; the spawn fails
      }
    };

    await expect(drain()).rejects.toThrow();
  });

  it('streamExecute rejects when the runtime cannot be spawned', async () => {
    await expect(
      streamExecute(script, { runtime: '/no/such/runtime-xyz' })
    ).rejects.toThrow();
  });

  it('streamLines yields the child output line by line', async () => {
    const lines: string[] = [];
    for await (const event of streamLines(script)) {
      if (event.type === 'stdout') lines.push(event.line);
    }

    expect(lines).toContain('hello-from-child');
  });

  it('drains the last lines and releases the caller signal on both success and spawn failure', async () => {
    const { signal } = new AbortController();
    const lines: string[] = [];
    await fs.writeFile(script, 'process.stdout.write("first\\nlast"); process.stderr.write("warning");');
    await streamExecute(script, { signal, onEvent: event => lines.push(event.line) });
    expect(lines.sort()).toEqual(['first', 'last', 'warning']);
    expect(getEventListeners(signal, 'abort')).toHaveLength(0);
    await expect(streamExecute(script, { signal, runtime: '/no/such/runtime-xyz' })).rejects.toThrow();
    expect(getEventListeners(signal, 'abort')).toHaveLength(0);
  });

  it('rejects cancellation before touching the script or launching a runtime', async () => {
    const missing = path.join(tempDir, 'missing.mjs');
    const signal = AbortSignal.abort();
    await expect(streamExecute(missing, { signal })).rejects.toThrow('Execution aborted');
    await expect(streamLines(missing, { signal }).next()).rejects.toThrow('Execution aborted');
  });

  it('applies the deadline to an iterator waiting for its first line', async () => {
    await fs.writeFile(script, 'setTimeout(() => console.log("late"), 300);');
    await expect(streamLines(script, { timeout: 20 }).next()).rejects.toThrow('timed out after 20ms');
  });

  it('discards already buffered lines after the consumer aborts', async () => {
    await fs.writeFile(script, 'process.stdout.write("one\\ntwo\\n"); setTimeout(() => {}, 2500);');
    const controller = new AbortController();
    const lines: string[] = [];
    const consume = async () => {
      for await (const event of streamLines(script, { signal: controller.signal })) {
        lines.push(event.line);
        controller.abort();
      }
    };
    await expect(consume()).rejects.toThrow('Execution aborted');
    expect(lines).toEqual(['one']);
  });

  it('joins the runtime and preserves a synchronous callback failure', async () => {
    await fs.writeFile(script, 'console.log(process.pid); setTimeout(() => {}, 3500);');
    const failure = new Error('observer failed');
    const { signal } = new AbortController();
    let pid: number | undefined;
    await expect(streamExecute(script, {
      signal,
      onStdout: line => { pid = Number(line); throw failure; },
    })).rejects.toBe(failure);
    expect(pid).toBeGreaterThan(0);
    expect(() => process.kill(pid!, 0)).toThrow();
    expect(getEventListeners(signal, 'abort')).toHaveLength(0);
  });

  it.each([NaN, Infinity, -1, 2_147_483_648])('rejects an unschedulable deadline (%s)', async timeout => {
    await expect(streamExecute(script, { timeout })).rejects.toThrow(RangeError);
    await expect(streamLines(script, { timeout }).next()).rejects.toThrow(RangeError);
  });

  it.each(['abort callback', 'abort iterator', 'break'])('joins the runtime on %s', async action => {
    // The finite fallback prevents a leaked fixture process even if cleanup regresses.
    await fs.writeFile(script, `
      process.on('SIGTERM', () => {});
      console.log(process.pid);
      setTimeout(() => process.exit(1), 3500);
    `);
    const controller = new AbortController();
    const options = { signal: controller.signal };
    let pid: number | undefined;
    if (action === 'abort callback') {
      await expect(streamExecute(script, { ...options, onStdout: line => {
        pid = Number(line);
        controller.abort();
      } })).rejects.toThrow('Execution aborted');
    } else {
      const consume = async () => {
        for await (const event of streamLines(script, options)) {
          pid = Number(event.line);
          if (action === 'break') break;
          controller.abort();
        }
      };
      if (action === 'break') await consume();
      else await expect(consume()).rejects.toThrow('Execution aborted');
    }
    expect(pid).toBeGreaterThan(0);
    expect(() => process.kill(pid!, 0)).toThrow();
    expect(getEventListeners(controller.signal, 'abort')).toHaveLength(0);
  });
});
