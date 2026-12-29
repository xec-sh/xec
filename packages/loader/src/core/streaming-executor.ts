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
  /** Optional positive UTF-8 byte limit per line, excluding the newline. */
  maxLineBytes?: number;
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
  onEvent: (event: StreamEvent) => void | Promise<void>,
  iterator?: { signal: AbortSignal; release(): void }
): Promise<StreamingResult> {
  const { signal, timeout = 0, maxLineBytes } = options;
  if (signal?.aborted) throw new Error('Execution aborted');
  if (!Number.isInteger(timeout) || timeout < 0 || timeout > 2_147_483_647) {
    throw new RangeError('Script timeout must be an integer between 0 and 2147483647ms');
  }
  if (maxLineBytes !== undefined && (!Number.isSafeInteger(maxLineBytes) || maxLineBytes < 1)) {
    throw new RangeError('maxLineBytes must be a positive safe integer');
  }
  const absolutePath = path.resolve(scriptPath);
  await fs.access(absolutePath);
  if (signal?.aborted) throw new Error('Execution aborted');
  iterator?.signal.throwIfAborted();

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
      iterator?.signal.removeEventListener('abort', close);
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
      iterator?.release();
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
    const drains = Promise.all((['stdout', 'stderr'] as const).map(type =>
      processLines(child[type], line => onEvent({ type, line, timestamp: Date.now() }),
        () => stopping || settled, maxLineBytes).catch(fail)
    ));
    // "close" can precede delivery of a final line to a slow iterator.
    child.once('close', (code, termination) => {
      void drains.then(() => finish(code, termination));
    });
    if (timeout) {
      timeoutId = setTimeout(() => fail(new Error(`Script execution timed out after ${timeout}ms`)), timeout);
    }
    signal?.addEventListener('abort', abort, { once: true });
    iterator?.signal.addEventListener('abort', close, { once: true });
    if (signal?.aborted) abort();
    if (iterator?.signal.aborted) close();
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
export function streamLines(
  scriptPath: string,
  options: StreamingExecutionOptions = {}
): AsyncGenerator<StreamEvent> {
  const closed = new AbortController();
  const iterator = readLines(scriptPath, options, closed);
  // Native async generators queue return/throw behind an outstanding next().
  // Signal the owned runtime now, even when a silent script has no next line.
  const finish = iterator.return.bind(iterator);
  const fail = iterator.throw.bind(iterator);
  iterator.return = value => { closed.abort(); return finish(value); };
  iterator.throw = error => { closed.abort(); return fail(error); };
  return iterator;
}

async function* readLines(
  scriptPath: string,
  options: StreamingExecutionOptions,
  closed: AbortController
): AsyncGenerator<StreamEvent> {
  const events: { event: StreamEvent; resume(): void }[] = [];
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
  const release = () => {
    for (const queued of events) queued.resume();
    events.length = 0;
    wake();
  };
  // Each pipe awaits acceptance before parsing its next line, so at most
  // one stdout event and one stderr event are queued at any time.
  const execution = runStreaming(scriptPath, options, event => new Promise<void>(resume => {
    events.push({ event, resume });
    wake();
  }), { signal: closed.signal, release }).catch((error: unknown) => {
    // An explicit return during the path check cancels before spawn.
    if (!closed.signal.aborted || error !== closed.signal.reason) throw error;
  });
  // Observe rejection even if the consumer is currently processing a line.
  void execution.then(completed, completed);
  try {
    while (!closed.signal.aborted && (!done || events.length)) {
      if (options.signal?.aborted) throw new Error('Execution aborted');
      const queued = events.shift();
      if (queued) {
        queued.resume();
        yield queued.event;
      } else {
        await new Promise<void>(resolve => { resolveWait = resolve; });
      }
    }
  } finally {
    closed.abort();
    await execution;
  }
}

/** Decode UTF-8 across chunk boundaries and apply backpressure between lines. */
async function processLines(
  stream: Readable,
  handler: (line: string) => void | Promise<void>,
  stopped: () => boolean,
  maxLineBytes?: number
): Promise<void> {
  let buffer = '';
  let bytes = 0;
  stream.setEncoding('utf8');
  for await (const chunk of stream) {
    if (typeof chunk !== 'string') throw new TypeError('Expected UTF-8 script output');
    let start = 0;
    while (start < chunk.length && !stopped()) {
      const end = chunk.indexOf('\n', start);
      const fragment = end < 0 ? chunk.slice(start) : chunk.slice(start, end);
      if (maxLineBytes !== undefined) {
        bytes += Buffer.byteLength(fragment);
        if (bytes > maxLineBytes) throw new RangeError(`Script output line exceeds ${maxLineBytes} bytes`);
      }
      buffer += fragment;
      if (end < 0) break;
      if (buffer) {
        const accepted = handler(buffer);
        if (accepted) await accepted;
      }
      buffer = '';
      bytes = 0;
      start = end + 1;
    }
  }
  if (buffer && !stopped()) await handler(buffer);
}
