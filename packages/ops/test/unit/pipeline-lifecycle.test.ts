import { it, vi, expect, describe } from 'vitest';
import { setImmediate } from 'node:timers/promises';

import { Pipeline, type PipelineEvent } from '../../src/pipeline/index.js';

describe('pipeline execution lifecycle', () => {
  it('validates the entire graph before executing an independent step', async () => {
    let executed = false;
    const pipeline = Pipeline.create('invalid')
      .step('independent', { run: async () => { executed = true; } })
      .step('dependent', { run: 'echo never', dependsOn: ['missing'] });
    await expect(pipeline.run()).rejects.toThrow('unknown step missing');
    expect(executed).toBe(false);
    await expect(Pipeline.create('cycle').step('a', { run: 'true', dependsOn: ['b'] })
      .step('b', { run: 'true', dependsOn: ['a'] }).run()).rejects.toThrow('Circular');
  });

  it.each([
    { retry: { maxAttempts: Number.MAX_SAFE_INTEGER + 1 } },
    { retry: { maxAttempts: 2, delay: 2_147_483_648 } },
    { timeout: 0 },
    { timeout: 0.25 },
    { timeout: 2_147_483_648 },
  ])('rejects limits that cannot be scheduled before starting any step (%j)', async config => {
    const run = vi.fn(async () => {});
    const pipeline = Pipeline.create('limits').step('first', { run }).step('invalid', { run, ...config });
    await expect(pipeline.run()).rejects.toThrow(/Invalid (retry policy|timeout)/);
    expect(run).not.toHaveBeenCalled();
  });

  it.each([Number.NaN, Infinity, -1, 2_147_483_648, '25d', '', '2fortnights'])(
    'rejects invalid command timeout %j before any independent step', async timeout => {
      const run = vi.fn(async () => {});
      const execute = vi.fn(async () => ({ exitCode: 0, stdout: '', stderr: '' }));
      const pipeline = Pipeline.create('command-limits')
        .step('first', { run })
        .step('last', { run: { command: 'embedded', timeout }, timeout: 100 });
      await expect(pipeline.run({}, { execute })).rejects.toThrow(/Invalid command timeout.*last/);
      expect(run).not.toHaveBeenCalled();
      expect(execute).not.toHaveBeenCalled();
    }
  );

  it.each([0, '0ms', 0.25, '1.5s', '2 minutes', '2147483647ms'])(
    'preserves a Core duration timeout %j on a command', async timeout => {
      const execute = vi.fn(async () => ({ exitCode: 0, stdout: '', stderr: '' }));
      const result = await Pipeline.create('duration')
        .step('run', { run: { command: 'embedded', timeout }, timeout: 100 })
        .run({}, { execute });
      expect(result.success).toBe(true);
      expect(execute).toHaveBeenCalledWith(expect.objectContaining({ timeout }));
    }
  );

  it('propagates a failed dependency through reverse-declared steps exactly once', async () => {
    const ran: string[] = [];
    const completed: string[] = [];
    const result = await Pipeline.create('reverse')
      .step('report', { dependsOn: ['publish'], continueOnError: true, run: async () => { ran.push('report'); } })
      .step('publish', { dependsOn: ['test'], run: async () => { ran.push('publish'); } })
      .step('test', { dependsOn: ['build'], run: async () => { ran.push('test'); } })
      .step('build', { run: async () => { ran.push('build'); throw new Error('build failed'); } })
      .run({}, { onEvent: event => { if (event.type === 'step-complete') completed.push(event.step); } });
    expect(result.status).toBe('failed');
    expect(result.summary).toEqual({ total: 4, passed: 1, failed: 1, skipped: 2 });
    expect(result.steps.map(step => step.name)).toEqual(['report', 'publish', 'test', 'build']);
    expect(ran).toEqual(['build', 'report']);
    expect(completed).toEqual(['build', 'test', 'publish', 'report']);
  });

  it('runs independent work concurrently and waits for dependencies', async () => {
    const order: string[] = [];
    let release!: () => void;
    const barrier = new Promise<void>(resolve => { release = resolve; });
    const result = await Pipeline.create('parallel')
      .step('a', { run: async () => { order.push('a-start'); await barrier; order.push('a-end'); } })
      .step('b', { run: async () => { order.push('b'); release(); } })
      .step('c', { run: async () => { order.push('c'); }, dependsOn: ['a', 'b'] })
      .run({}, { concurrency: 2 });
    expect(result.status).toBe('success');
    expect(order).toEqual(['a-start', 'b', 'a-end', 'c']);
    expect(result.steps.map(s => s.name)).toEqual(['a', 'b', 'c']);
  });

  it('streams both outputs without blocking the host event loop', async () => {
    const events: PipelineEvent[] = [];
    let ticked = false;
    const timer = setTimeout(() => { ticked = true; }, 10);
    try {
      const result = await Pipeline.create('stream').step('node', {
        run: { command: process.execPath, args: ['-e', 'process.stdout.write("start");setTimeout(()=>{process.stderr.write("warning");process.stdout.write("end")},80)'] },
      }).run({}, { onEvent: event => { events.push(event); } });
      expect(ticked).toBe(true);
      expect(result.steps[0]?.stdout).toBe('startend');
      expect(result.steps[0]?.stderr).toBe('warning');
      expect(events[0]?.type).toBe('step-start');
      expect(events.at(-1)?.type).toBe('step-complete');
      expect(events.filter(e => e.type === 'step-output').length).toBeGreaterThan(1);
    } finally { clearTimeout(timer); }
  });

  it('retains a bounded output tail without failing a verbose command', async () => {
    let streamed = 0;
    const result = await Pipeline.create('verbose').step('node', {
      run: { command: process.execPath, args: ['-e', 'process.stdout.write("x".repeat(2*1024*1024)+"END")'] },
    }).run({}, { outputLimit: 1024, onEvent: event => { if (event.type === 'step-output') streamed += Buffer.byteLength(event.text); } });
    expect(result.success).toBe(true);
    expect(streamed).toBe(2 * 1024 * 1024 + 3);
    expect(Buffer.byteLength(result.steps[0]!.stdout)).toBeLessThanOrEqual(1024);
    expect(result.steps[0]?.stdout.endsWith('END')).toBe(true);
    expect(result.steps[0]?.outputTruncated).toBe(true);
  });

  it('retains complete UTF-8 characters within the byte limit for returned output', async () => {
    const result = await Pipeline.create('utf8').step('callback', {
      run: async () => ({ exitCode: 0, stdout: 'x\uFFFD', stderr: '😀a' }),
    }).run({}, { outputLimit: 3 });
    expect(result.steps[0]).toMatchObject({ success: true, stdout: '\uFFFD', stderr: 'a', outputTruncated: true });
  });

  it.each([
    { limit: 2, stdout: '', stderr: '', truncated: true },
    { limit: 3, stdout: '', stderr: '\uFFFD', truncated: true },
    { limit: 4, stdout: '😀', stderr: '\uFFFD', truncated: false },
  ])('flushes incomplete UTF-8 within a $limit-byte limit and keeps stream precedence', async expected => {
    const observed = { stdout: '', stderr: '' };
    const result = await Pipeline.create('utf8').step('stream', { run: 'embedded' }).run({}, {
      outputLimit: expected.limit,
      execute: async ({ stdout, stderr }) => {
        if (typeof stdout !== 'object' || typeof stderr !== 'object') throw new Error('Expected output streams');
        const bytes = Buffer.from('😀');
        stdout.write(bytes.subarray(0, 2));
        stdout.write(bytes.subarray(2));
        stderr.write(bytes.subarray(0, 2));
        return { exitCode: 0, stdout: 'fallback', stderr: 'fallback' };
      },
      onEvent: event => { if (event.type === 'step-output') observed[event.stream] += event.text; },
    });
    expect(observed).toEqual({ stdout: '😀', stderr: '\uFFFD' });
    expect(result.steps[0]).toMatchObject({
      success: true, stdout: expected.stdout, stderr: expected.stderr, outputTruncated: expected.truncated,
    });
  });

  it('cancels a live process before reporting completion and skips dependents', async () => {
    const controller = new AbortController();
    let pid: number | undefined;
    let dependentRan = false;
    const result = await Pipeline.create('abort').step('long', {
      run: { command: process.execPath, args: ['-e', 'console.log("ready");setInterval(()=>{},1000)'], onSpawn: child => { pid = child.pid; } },
    }).step('dependent', { run: async () => { dependentRan = true; }, dependsOn: ['long'] })
      .run({}, { signal: controller.signal, onEvent: event => {
        if (event.type === 'step-output' && event.text.includes('ready')) controller.abort();
      } });
    expect(result.status).toBe('cancelled');
    expect(result.success).toBe(false);
    expect(result.steps[0]?.cancelled).toBe(true);
    expect(dependentRan).toBe(false);
    expect(pid).toBeTypeOf('number');
    expect(() => process.kill(pid!, 0)).toThrow();
  });

  it('does not start anything for an already aborted run', async () => {
    let ran = false;
    const result = await Pipeline.create('aborted').step('never', { run: async () => { ran = true; } })
      .run({}, { signal: AbortSignal.abort() });
    expect(result.status).toBe('cancelled');
    expect(ran).toBe(false);
  });

  it('honours cancellation from the context even with a separate run signal', async () => {
    const run = vi.fn(async () => {});
    const result = await Pipeline.create('context').step('never', { run })
      .run({ signal: AbortSignal.abort() }, { signal: new AbortController().signal });
    expect(result.status).toBe('cancelled');
    expect(run).not.toHaveBeenCalled();
  });

  it.each(['function', 'command'])('checks cancellation after the start observer before dispatching a %s', async kind => {
    const controller = new AbortController();
    const execute = vi.fn(async () => ({ exitCode: 0, stdout: '', stderr: '' }));
    const result = await Pipeline.create('start').step('never', {
      run: kind === 'command' ? 'embedded' : execute,
      retry: { maxAttempts: 2 }, continueOnError: true,
    }).run({}, {
      signal: controller.signal, execute,
      onEvent: async event => {
        if (event.type !== 'step-start') return;
        await setImmediate();
        controller.abort();
      },
    });
    expect(execute).not.toHaveBeenCalled();
    expect(result.status).toBe('cancelled');
    expect(result.steps[0]).toMatchObject({ success: false, cancelled: true, attempts: 1 });
    expect(result.steps[0]?.continued).toBeUndefined();
  });

  it('keeps dependency decisions independent of edits to completion events', async () => {
    const dependent = vi.fn(async () => {});
    const result = await Pipeline.create('snapshot')
      .step('first', { run: async () => ({ exitCode: 1, stdout: 'original', stderr: '' }) })
      .step('dependent', { run: dependent, dependsOn: ['first'] })
      .run({}, { onEvent: event => {
        if (event.type === 'step-complete') {
          event.result.success = true;
          event.result.stdout = 'edited';
        }
      } });
    expect(dependent).not.toHaveBeenCalled();
    expect(result.status).toBe('failed');
    expect(result.steps[0]).toMatchObject({ success: false, stdout: 'original' });
    expect(result.steps[1]?.skipped).toBe(true);
  });

  it('retains a failed matrix variant when deciding dependent readiness', async () => {
    let ran = false;
    const result = await Pipeline.create('matrix-failure').step('matrix', {
      matrix: { CASE: ['bad', 'good'] }, run: async ctx => { if (ctx.env.CASE === 'bad') throw new Error('bad variant'); },
    }).step('dependent', { run: async () => { ran = true; }, dependsOn: ['matrix'] }).run();
    expect(result.success).toBe(false);
    expect(ran).toBe(false);
    expect(result.steps.at(-1)?.skipped).toBe(true);
  });

  it('settles both output observers before step completion and preserves the first failure', async () => {
    const order: string[] = [];
    const failure = new Error('stderr write failed');
    const run = Pipeline.create('observer').step('stream', { run: 'embedded' }).run({}, {
      execute: async ({ stdout, stderr }) => {
        if (typeof stdout !== 'object' || typeof stderr !== 'object') throw new Error('Expected output streams');
        stdout.write('slow');
        stderr.write('fast');
        return { exitCode: 0, stdout: '', stderr: '' };
      },
      onEvent: async event => {
        if (event.type === 'step-complete') order.push('complete');
        if (event.type !== 'step-output') return;
        if (event.stream === 'stderr') throw failure;
        await setImmediate();
        order.push('stdout');
        throw new Error('later stdout failure');
      },
    });
    await expect(run).rejects.toBe(failure);
    expect(order).toEqual(['stdout', 'complete']);
  });

  it('waits for in-flight output and closes both streams if the adapter closes one prematurely', async () => {
    const closed = new Set<string>();
    const order: string[] = [];
    const result = await Pipeline.create('premature').step('stream', { run: 'embedded' }).run({}, {
      execute: async ({ stdout, stderr }) => {
        if (typeof stdout !== 'object' || typeof stderr !== 'object') throw new Error('Expected output streams');
        stdout.once('close', () => closed.add('stdout'));
        stderr.once('close', () => closed.add('stderr'));
        stdout.write('pending');
        stdout.destroy();
        stderr.write('warning');
        return { exitCode: 0, stdout: '', stderr: '' };
      },
      onEvent: async event => {
        if (event.type === 'step-complete') order.push('complete');
        if (event.type !== 'step-output' || event.stream !== 'stdout') return;
        await setImmediate();
        order.push('stdout');
      },
    });
    expect(result.status).toBe('failed');
    expect(result.steps[0]).toMatchObject({ success: false, stderr: 'warning' });
    expect(closed).toEqual(new Set(['stdout', 'stderr']));
    expect(order).toEqual(['stdout', 'complete']);
  });

  it('rejects an observer failure on the last decoded bytes even when execution throws', async () => {
    const failure = new Error('final journal write failed');
    const run = Pipeline.create('final').step('stream', { run: 'embedded' }).run({}, {
      execute: async ({ stdout }) => {
        if (typeof stdout !== 'object') throw new Error('Expected stdout');
        stdout.write(Buffer.from([0xe2]));
        throw new Error('execution failed');
      },
      onEvent: event => {
        if (event.type === 'step-output' && event.text === '\uFFFD') throw failure;
      },
    });
    await expect(run).rejects.toBe(failure);
  });

  it('cancels when a streaming observer fails instead of dropping the failure', async () => {
    let pid: number | undefined;
    const failure = new Error('journal unavailable');
    await expect(Pipeline.create('observer').step('long', {
      run: { command: process.execPath, args: ['-e', 'console.log("ready");setInterval(()=>{},1000)'], onSpawn: child => { pid = child.pid; } },
    }).run({}, { onEvent: event => { if (event.type === 'step-output') throw failure; } })).rejects.toBe(failure);
    expect(pid).toBeTypeOf('number');
    expect(() => process.kill(pid!, 0)).toThrow();
  });

  it('dispatches only declared variables while local callbacks retain their host environment', async () => {
    const marker = 'XEC_TEST_HOST_ONLY';
    vi.stubEnv(marker, 'local-only');
    try {
      const result = await Pipeline.create('target-env').env({ GLOBAL: 'global', ORDER: 'global' })
        .step('observer', { run: async ctx => { expect(ctx.env[marker]).toBe('local-only'); } })
        .step('remote', {
          matrix: { MATRIX: ['one'] }, env: { STEP: 'step', ORDER: 'step' },
          run: { adapter: 'ssh', command: 'true', env: { COMMAND: 'command', ORDER: 'command' } },
        }).run({ env: { RUN: 'run', ORDER: 'run' } }, {
          execute: async command => {
            expect(command.env).toEqual({ GLOBAL: 'global', RUN: 'run', MATRIX: 'one', STEP: 'step', COMMAND: 'command', ORDER: 'command' });
            return { exitCode: 0, stdout: '', stderr: '' };
          },
        });
      expect(result.status).toBe('success');
    } finally { vi.unstubAllEnvs(); }
  });

  it.each([
    { signal: 'SIGTERM' }, { ok: false }, { aborted: true },
  ])('rejects a zero exit code with a conflicting execution result (%j)', async outcome => {
    const dependent = vi.fn(async () => {});
    const execute = vi.fn(async () => ({ exitCode: 0, stdout: 'partial', stderr: '', ...outcome }));
    const result = await Pipeline.create('termination')
      .step('run', { run: 'embedded' })
      .step('next', { run: dependent, dependsOn: ['run'] })
      .run({}, { execute });
    expect(result.success).toBe(false);
    expect(result.steps[0]).toMatchObject({ exitCode: 0, stdout: 'partial', success: false });
    if ('signal' in outcome) expect(result.steps[0]?.signal).toBe(outcome.signal);
    expect(dependent).not.toHaveBeenCalled();
  });

  it('does not retry or continue a command cancelled independently of the run', async () => {
    const execute = vi.fn(async () => ({ exitCode: 0, stdout: '', stderr: '', aborted: true }));
    const result = await Pipeline.create('aborted-command')
      .step('run', { run: 'embedded', continueOnError: true, retry: { maxAttempts: 2, delay: 0 } })
      .run({}, { execute });
    expect(result.success).toBe(false);
    expect(result.steps[0]).toMatchObject({ success: false, cancelled: true, attempts: 1 });
    expect(result.steps[0]?.continued).toBeUndefined();
    expect(execute).toHaveBeenCalledOnce();
  });

  it.each([false, true])('preserves cancellation after a premature close (observer failure: %s)', async fail => {
    const failure = new Error('observer failed');
    const output = vi.fn();
    const execute = vi.fn(async ({ stdout }: import('@xec-sh/core').Command) => {
      if (typeof stdout !== 'object') throw new Error('Expected stdout');
      stdout.write('pending');
      stdout.destroy();
      return { exitCode: 0, stdout: '', stderr: 'last', aborted: true, signal: 'SIGTERM' };
    });
    const pending = Pipeline.create('aborted-command')
      .step('run', { run: 'embedded', continueOnError: true, retry: { maxAttempts: 2, delay: 0 } })
      .run({}, {
        execute,
        onEvent: async event => {
          if (event.type !== 'step-output') return;
          await setImmediate();
          output(event.text);
          if (fail) throw failure;
        },
      });
    if (fail) await expect(pending).rejects.toBe(failure);
    else {
      const result = await pending;
      expect(result.status).toBe('failed');
      expect(result.steps[0]).toMatchObject({
        success: false, cancelled: true, attempts: 1, exitCode: 0, signal: 'SIGTERM',
        stdout: 'pending', stderr: 'last', error: 'Execution aborted',
      });
      expect(result.steps[0]?.continued).toBeUndefined();
    }
    expect(output).toHaveBeenCalledWith('pending');
    expect(execute).toHaveBeenCalledOnce();
  });

  it.each(['before', 'start', 'resolve', 'reject', 'delay'])(
    'honours a command-local abort at %s without cancelling independent work', async phase => {
      const controller = new AbortController();
      if (phase === 'before') controller.abort();
      const execute = vi.fn(async () => {
        if (phase === 'delay') {
          void setImmediate().then(() => controller.abort());
          throw new Error('retryable');
        }
        controller.abort();
        if (phase === 'reject') throw new Error('interrupted');
        return { exitCode: 0, stdout: '', stderr: '' };
      });
      const other = vi.fn(async () => {});
      const dependent = vi.fn(async () => {});
      const result = await Pipeline.create('command-signal')
        .step('run', {
          run: { command: 'embedded', signal: controller.signal },
          continueOnError: true, retry: { maxAttempts: 2, delay: phase === 'delay' ? 200 : 0 },
        })
        .step('after', { dependsOn: ['run'], run: dependent })
        .step('other', { run: other })
        .run({}, {
          execute,
          onEvent: event => {
            if (phase === 'start' && event.type === 'step-start' && event.step === 'run') controller.abort();
          },
        });
      expect(result.status).toBe('failed');
      expect(result.steps[0]).toMatchObject({ success: false, cancelled: true, attempts: 1 });
      expect(execute).toHaveBeenCalledTimes(phase === 'before' || phase === 'start' ? 0 : 1);
      expect(dependent).not.toHaveBeenCalled();
      expect(other).toHaveBeenCalledOnce();
    }
  );

  it('allows a host to provide its existing execution engine', async () => {
    const result = await Pipeline.create('embedded').step('inspect', { run: 'inspect' }).run({}, {
      execute: async command => {
        expect(command.command).toBe('inspect');
        return { exitCode: 0, stdout: 'host result', stderr: 'host warning' };
      },
    });
    expect(result.steps[0]?.stdout).toBe('host result');
    expect(result.steps[0]?.stderr).toBe('host warning');
  });
});
