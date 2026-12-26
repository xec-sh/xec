---
sidebar_position: 3
sidebar_label: Philosophy
title: Philosophy & Design Principles
description: Decide what belongs in a test, a task or a command and how to handle execution failures.
---

# Philosophy & Design Principles {#philosophy--design-principles}

A store accepts free samples but rejects fractional cents. Where should
that rule live? Put it in the catalog test. Give the test a stable name
with an Xec task. Developers and CI can now run `xec run check` without
reimplementing the rule.

## Core philosophy {#core-philosophy}

### Write once, execute anywhere {#write-once-execute-anywhere}

Xec gives local, SSH, Docker and Kubernetes commands a common execution
API. A target still determines which programs, files and permissions are
available. To reproduce a result, carry the same inputs and tools to each
destination.

## Design principles {#design-principles}

### 1. Start small {#1-simplicity-without-sacrifice}

A named task with one `command` is enough to run a test. Introduce
TypeScript when the next action depends on the result.

### 2. Keep data separate from commands {#2-safety-by-default}

Use an argument array for values such as filenames. Check which files
the caller may select before passing them to a program.

### 3. Compose existing tools {#3-composability}

Let the test runner report assertions and the build tool order packages.
Xec coordinates the operations that cross those boundaries.

### 4. Make runs reproducible {#4-predictable-behavior}

Commit the task, test and lockfile together. Document the working
directory and the required runtime.

### 5. Make the next step clear {#5-developer-ergonomics}

Name a failed rule and the affected item. “Invalid price for mug” tells
the catalog editor where to look.

### 6. Add capabilities as needed {#6-progressive-enhancement}

Add a task parameter when the store gains a second catalog. Add a
[custom command](../commands/custom/creating-commands.md) when callers
need their own flags and help.

### 7. Stop on required failures {#7-fail-fast-fail-clearly}

A failed catalog check must prevent publication. An optional report
can have a different policy. Make that choice visible at the call site.

### 8. Clean up owned resources {#8-resource-management}

Register cleanup when you acquire a resource. Close an engine you own
after its commands settle. Leave a shared engine to its owner.

### 9. Reuse the public interface {#9-extensibility}

Use [Kit](../kit/index.md) for a terminal picker and
[Ops](../ops/pipeline.md) for dependent steps. Keep project-specific
choices in the project.

### 10. Measure before adding concurrency {#10-performance-consciousness}

Time the individual checks. Run independent checks together only when
they have enough memory and separate output paths.

## The Xec way {#the-xec-way}

### Choose the executable {#think-in-commands-not-apis}

The [first automation](../guides/automation/first-automation.md) uses a
task. When an existing Node application needs to run that same test,
it can call Core directly. This standalone example runs from the project
root with `@xec-sh/core` installed.

```typescript
import { $ } from '@xec-sh/core';

try {
  const result = await $.execute({
    command: process.execPath,
    args: ['--test', 'test/catalog.test.mjs'],
    shell: false,
  });
  process.stdout.write(result.stdout);
} finally {
  await $.dispose();
}
```

### Compose one operation at a time {#compose-dont-complicate}

The example uses the current Node executable and the same test file.
The business rule has a single implementation.

### Know the defaults {#trust-the-defaults}

A nonzero exit rejects the command by default. Let that rejection
propagate when the caller requires success.

### Handle expected exits {#handle-errors-explicitly}

If a tool documents a nonzero status as an expected answer, use
`.nothrow()` and inspect the result. Handle other failures separately.
See [error handling](../core/execution-engine/features/error-handling.md).

### Check types and behavior {#leverage-type-safety}

TypeScript can check the options you pass to Core. Run the command
against a known failure to test the policy you built around it.

## Common mistakes {#anti-patterns-to-avoid}

### Giving two tools the same job {#dont-fight-the-abstraction}

If CI repeats the commands in a task, a local fix can leave CI behind.
Have CI invoke the task directly.

### Losing a failure {#dont-ignore-errors}

A catch block that logs and returns can let a release continue after
a failed check. Preserve the failure when adding context.

### Starting cleanup too early {#dont-assume-synchronous-behavior}

A rejected promise can leave other work running. Wait for every writer
to settle before deleting its workspace.

### Trusting arbitrary input {#dont-bypass-security-features}

A program can treat a filename beginning with `-` as an option even
when no shell runs. Validate inputs and use an end-of-options marker
where the executable supports one.

## Conclusion {#conclusion}

Start with a [working check](../guides/automation/first-automation.md).
Use the [workflow guide](../guides/automation/workflow-design.md) to
decide when to add a target, a build graph or a deployment step.
