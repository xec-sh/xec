/**
 * Streaming script executor for large scripts and real-time output.
 *
 * Instead of buffering entire output, streams stdout/stderr line-by-line
 * to user-provided handlers. Ideal for long-running deployment scripts,
 * log processing, and CI/CD pipelines.
 *
 * @module @xec-sh/loader/core/streaming-executor
 */

import * as path from 'node:path';
import * as fs from 'node:fs/promises';
import { Readable } from 'node:stream';
import { spawn } from 'node:child_process';

/**
 * Options for streaming execution
 */
export interface StreamingExecutionOptions {
  /** Working directory */
  cwd?: string;
  /** Environment variables */
  env?: Record<string, string>;
  /** Integer runtime deadline in milliseconds, 0 (disabled) to 2147483647. */
  timeout?: number;
  /** AbortSignal for cancellation */
  signal?: AbortSignal;
  /** Custom node/bun/deno binary path */
  runtime?: string;
  /** Additional runtime flags (e.g., --experimental-specifier-resolution) */
  runtimeFlags?: string[];
}

/**
 * Streaming output event
 */
export interface StreamEvent {
  type: 'stdout' | 'stderr';
  line: string;
  timestamp: number;
}

/**
 * Streaming execution result
 */
export interface StreamingResult {
  exitCode: number | null;
  signal: NodeJS.Signals | null;
  duration: number;
}

/**
 * Execute a script with streaming output.
 *
 * @example
 * ```typescript
 * const result = await streamExecute('./deploy.ts', {
 *   onStdout: (line) => console.log('[deploy]', line),
 *   onStderr: (line) => console.error('[deploy:err]', line),
 *   timeout: 300_000, // 5 minutes
 * });
 *
 * if (result.exitCode !== 0) {
 *   throw new Error(`Deploy failed with code ${result.exitCode}`);
 * }
 * ```
 */
export async function streamExecute(
  scriptPath: string,
  options: StreamingExecutionOptions & {
    onStdout?: (line: string) => void;
    onStderr?: (line: string) => void;
    onEvent?: (event: StreamEvent) => void;
  } = {}
): Promise<StreamingResult> {
  return runStreaming(scriptPath, options, event => {
    if (event.type === 'stdout') options.onStdout?.(event.line);
    else options.onStderr?.(event.line);
    options.onEvent?.(event);
  });
}

/** Both public APIs own the runtime they spawn until its pipes and process have closed. */
async function runStreaming(
  scriptPath: string,
  options: StreamingExecutionOptions,
  onEvent: (event: StreamEvent) => void,
  iteratorClosed?: AbortSignal
): Promise<StreamingResult> {
  const { signal, timeout = 0 } = options;
  if (signal?.aborted) throw new Error('Execution aborted');
  if (!Number.isInteger(timeout) || timeout < 0 || timeout > 2_147_483_647) {
    throw new RangeError('Script timeout must be an integer between 0 and 2147483647ms');
  }
  const absolutePath = path.resolve(scriptPath);
  await fs.access(absolutePath);
  if (signal?.aborted) throw new Error('Execution aborted');

  const isTS = absolutePath.endsWith('.ts') || absolutePath.endsWith('.tsx');
  const args = [...(options.runtimeFlags ?? []), ...(isTS ? ['--import', 'tsx'] : []), absolutePath];
  const startTime = Date.now();
  const child = spawn(options.runtime ?? process.execPath, args, {
    cwd: options.cwd ?? path.dirname(absolutePath),
    env: { ...process.env, ...options.env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  return new Promise<StreamingResult>((resolve, reject) => {
    let timeoutId: NodeJS.Timeout | undefined;
    let forceId: NodeJS.Timeout | undefined;
    let cleanupId: NodeJS.Timeout | undefined;
    let stopping = false;
    let settled = false;
    let failure: { error: unknown } | undefined;

    const finish = (exitCode: number | null, termination: NodeJS.Signals | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      clearTimeout(forceId);
      clearTimeout(cleanupId);
      signal?.removeEventListener('abort', abort);
      iteratorClosed?.removeEventListener('abort', close);
      if (failure) reject(failure.error);
      else resolve({ exitCode, signal: termination, duration: Date.now() - startTime });
    };
    const terminate = (termination: NodeJS.Signals) => {
      // child.killed only confirms delivery of a signal, not that the runtime exited.
      if (child.pid && child.exitCode === null && child.signalCode === null) {
        try { child.kill(termination); }
        catch (error) { failure ??= { error }; }
      }
    };
    const close = () => {
      if (settled || stopping) return;
      stopping = true;
      clearTimeout(timeoutId);
      terminate('SIGTERM');
      forceId = setTimeout(() => terminate('SIGKILL'), 1000);
      cleanupId = setTimeout(() => {
        // An inherited pipe can stay open beyond the direct runtime's lifetime.
        child.stdout.destroy();
        child.stderr.destroy();
        child.unref();
        failure = { error: new Error('Script cleanup unconfirmed', { cause: failure?.error }) };
        finish(child.exitCode, child.signalCode);
      }, 2000);
    };
    const fail = (error: unknown) => {
      failure ??= { error };
      close();
    };
    const abort = () => fail(new Error('Execution aborted'));
    child.on('error', fail);
    // "exit" may precede the last stdout/stderr data and unterminated line.
    child.once('close', finish);
    for (const type of ['stdout', 'stderr'] as const) {
      child[type].on('error', fail);
      processLines(child[type], line => {
        if (stopping || settled) return;
        try { onEvent({ type, line, timestamp: Date.now() }); }
        catch (error) { fail(error); }
      });
    }
    if (timeout) {
      timeoutId = setTimeout(() => fail(new Error(`Script execution timed out after ${timeout}ms`)), timeout);
    }
    signal?.addEventListener('abort', abort, { once: true });
    iteratorClosed?.addEventListener('abort', close, { once: true });
    if (signal?.aborted) abort();
    if (iteratorClosed?.aborted) close();
  });
}

/**
 * Create an async iterable that streams script output line-by-line.
 *
 * @example
 * ```typescript
 * for await (const event of streamLines('./process.ts')) {
 *   if (event.type === 'stdout') {
 *     console.log(event.line);
 *   }
 * }
 * ```
 */
export async function* streamLines(
  scriptPath: string,
  options: StreamingExecutionOptions = {}
): AsyncGenerator<StreamEvent> {
  const events: StreamEvent[] = [];
  const closed = new AbortController();
  let done = false;
  let resolveWait: (() => void) | undefined;
  const wake = () => {
    resolveWait?.();
    resolveWait = undefined;
  };
  const completed = () => {
    done = true;
    wake();
  };
  const execution = runStreaming(scriptPath, options, event => {
    events.push(event);
    wake();
  }, closed.signal);
  // Observe rejection even if the consumer is currently processing a line.
  void execution.then(completed, completed);
  try {
    while (!done || events.length) {
      // One data chunk can enqueue several lines before the consumer cancels.
      if (options.signal?.aborted) throw new Error('Execution aborted');
      if (events.length) yield events.shift()!;
      else await new Promise<void>(resolve => { resolveWait = resolve; });
    }
  } finally {
    closed.abort();
    await execution;
  }
}

/**
 * Process a readable stream line-by-line.
 */
function processLines(stream: Readable, handler: (line: string) => void): void {
  let buffer = '';
  stream.setEncoding('utf-8');
  stream.on('data', (chunk: string) => {
    buffer += chunk;
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line) handler(line);
    }
  });
  stream.on('end', () => {
    if (buffer) handler(buffer);
  });
}
