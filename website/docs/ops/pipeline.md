---
sidebar_position: 3
sidebar_label: Pipeline
title: CI/CD Pipeline Engine
description: Sequential and parallel step execution with the Pipeline class
---

# Pipeline Engine {#pipeline-engine}

Define multi-step CI/CD pipelines with dependency DAG, matrix builds, conditional execution, and retry.

## Basic Pipeline {#basic-pipeline}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .env({ NODE_ENV: 'test' })
  .step('install', { run: 'pnpm install' })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['lint', 'test'] })
  .run();

console.log(result.summary); // { total: 4, passed: 4, failed: 0, skipped: 0 }
```

## Features {#features}

### Dependencies {#dependencies}
Steps run only when their dependencies complete:

```typescript
import { Pipeline } from '@xec-sh/ops';

await Pipeline.create('build')
  .step('a', { run: 'echo a' })
  .step('b', { run: 'echo b', dependsOn: ['a'] })
  .step('c', { run: 'echo c', dependsOn: ['a'] })  // b and c can run in parallel
  .step('d', { run: 'echo d', dependsOn: ['b', 'c'] }) // waits for both
  .run({}, { concurrency: 2 });
```

### Matrix Builds {#matrix-builds}
Run the same step for each combination of parameters. Matrix values become environment variables. Select the matching runtime or remote target explicitly in the command when a variant needs a different Node version or operating system.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('test', {
    run: 'pnpm test',
    matrix: {
      node: ['22', '24'],
      os: ['linux', 'macos'],
    },
  })
  // Creates four parameter combinations on the current executor.
  .run();
```

### Command environment {#command-environment}

By default, commands receive variables declared on the pipeline, run, matrix
variant, step and command, in that order. Use a step's `env` to pass a value to
an SSH target. Local commands also inherit the local process environment.
Conditions and function steps execute locally and can read host variables
through `ctx.env`.

The **0.13.0 API** adds `envMode: 'replace'` to a
local `Command` object. Only that command's `env` is passed to the child; omitted
`env` means an empty map. Pipeline/run/matrix/step variables, engine defaults,
ambient variables and `preferLocal` PATH additions are excluded. Supply `PATH`
explicitly when resolving executables by name. A shell or launched tool may
create its own variables; this controls process input, not an OS sandbox.
Remote adapters reject replacement rather than claim to clear an SSH session,
container or pod's environment. This is a library command option, not a YAML
task field. Default merge behavior is unchanged.

### Conditional Execution {#conditional-execution}
Skip steps based on runtime conditions:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('deploy', {
    run: 'pnpm deploy',
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'feature' }); // skipped
```

### Retry {#retry}
The current source validates every step before dispatch. Use a positive safe
integer for the attempt count, a positive integer for the step timeout in
milliseconds and a nonnegative retry delay. A command's own `run.timeout`
overrides the step timeout and accepts Core durations such as `'1.5s'`.
Zero on the command disables its deadline. The maximum timeout or delay
is 2,147,483,647 ms.

Retry only steps whose effects are safe to repeat. This policy repeats a failed step; it does not reconcile an uncertain earlier remote effect:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('e2e', {
    run: 'pnpm test:e2e',
    retry: { maxAttempts: 3, delay: 5000 },
  })
  .run();
```

### Continue on Error {#continue-on-error}
Use `continueOnError` only when failure is acceptable. A step with this
option can run after a failed dependency. If its own attempts fail, the
pipeline records `continued: true` with the error and treats the step as
successful for dependency checks. Cancellation still stops execution.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('lint', {
    run: 'pnpm lint',
    continueOnError: true,
  })
  .run();
```

### Function Steps {#function-steps}
Use TypeScript functions instead of shell commands:

```typescript
import * as fs from 'node:fs/promises';
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('validate', {
    run: async (ctx) => {
      const config = JSON.parse(await fs.readFile('config.json', { encoding: 'utf8', signal: ctx.signal }));
      if (!config.version) throw new Error('Missing version');
    },
  })
  .run();
```

## Context {#context}

Pipeline context is available in conditions and function steps:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('release')
  .env({ CI: 'true' })
  .step('deploy', {
    run: async (ctx) => {
      console.log(ctx.env['CI']);        // 'true'
      console.log(ctx.branch);        // from run() options
      console.log(ctx.outputs);       // step outputs
    },
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'main', commit: 'abc123' });
```

## Observable, cancellable execution {#observable-cancellable-execution}

Commands use the asynchronous Xec engine. Set `concurrency` explicitly to run
independent step groups in parallel; its default is one. Matrix variants share
their group's slot and run sequentially. The entire graph is validated before
execution: duplicate names, unknown dependencies and cycles are errors.

```typescript
import { Pipeline } from '@xec-sh/ops';

const controller = new AbortController();
const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck' })
  .step('tests', { run: 'pnpm test' })
  .run({}, {
    concurrency: 2,
    signal: controller.signal,
    outputLimit: 64 * 1024,
    onEvent: async (event) => {
      // step-start, step-output and step-complete, with timestamps and attempts.
      // Await your journal here: observer failures cancel and reject the run.
      console.log(event);
    },
  });
console.log(result.status); // success | failed | cancelled
```

Each step retains a bounded UTF-8 output tail per stream; `outputTruncated` says
whether content was omitted. Stream observers receive all chunks with
backpressure. A verbose command does not fail merely because its retained log
is full. Persist or redact output in the host according to its own policy.

**In the current source**, a failed step propagates skips through dependents declared
before it. The retained tail contains only complete characters and can be
empty when the final character exceeds the byte limit. The two output streams
can notify observers concurrently. Step completion waits for both streams
and their outstanding callbacks, even if one stream closes prematurely.
The first observer error rejects the run. A completion observer receives a
snapshot. Editing it does not change the recorded output or dependency checks.
Cancellation through the context or run options during an awaited `step-start`
observer prevents dispatch of that attempt.

String commands use a shell. A `Command` object defaults to direct execution,
so use `{ command: process.execPath, args: ['script.mjs', userInput] }` when values
must remain data. `execute` can supply the host's existing Xec engine.
When a host returns a full Core result, the current source checks `ok`,
`signal` and `aborted` as well as the exit code. A termination signal is
retained on the step even when an output stream closes early. A command that reports cancellation does not retry
or continue as a successful step. A `Command` object's own `signal` applies
before dispatch, during execution and throughout retry delays. Aborting that
signal cancels the step and leaves independent steps eligible to run.

Cancellation stops admission of further steps and waits for active executors.
Function steps must cooperate with `ctx.signal`; a JavaScript function cannot
be forcibly terminated safely inside its host. For user-authored scripts use
the separate process API below. Remote cancellation signals the SSH channel;
it cannot guarantee that a remote job which daemonized or ignored signals has
stopped. Verify its state before retrying effects. Retries require idempotent
steps. `cache` remains a reserved field and does not cache execution.

## TypeScript scripts in a separate process {#typescript-scripts-in-a-separate-process}

```typescript
import { Pipeline, prepareScript } from '@xec-sh/ops';

const script = await prepareScript(
  'const result = await $target`uname -s`; console.log(result.stdout);',
  { cwd: process.cwd(), params: { environment: 'staging' } },
);
try {
  const result = await Pipeline.create('inspect')
    .step('script', { run: script.command, timeout: 30_000 })
    .run();
  if (!result.success) throw new Error(result.steps[0]?.stderr);
} finally {
  await script.dispose();
}
```

`prepareScript` compiles TypeScript through the existing loader and supplies a
command for Xec, without evaluating the source in the caller. Scripts receive
`$`, `$target`, `params`, `args`, `argv`, `__filename` and `__dirname`.
`$` addresses the local host. With `target: { type: 'ssh', host, username,
hostKeyChecking: 'strict' }`, `$target` addresses that SSH host, while script
orchestration and JavaScript filesystem operations remain local.

Source is held in a private temporary directory beneath `cwd`, allowing normal
project module resolution. Dependencies must already be installed. Always call
`dispose()` after the command settles, including cancellation; a host crash may
leave its temporary directory for administrative cleanup. Parameters and SSH
credentials travel over stdin, not command arguments. No credential file is
created. This is process isolation, **not a security sandbox**: the script has
the invoking OS user's authority. Agent-written or untrusted code requires an
external sandbox and a separately authorized execution boundary.
