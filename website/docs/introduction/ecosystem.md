---
sidebar_position: 5
sidebar_label: Ecosystem
title: The Xec Ecosystem
description: Overview of the Xec ecosystem — packages, architecture, and integrations
---

# The Xec Ecosystem {#the-xec-ecosystem}

Xec separates command execution, SSH connections, operations, script loading,
terminal UI and test infrastructure into packages with explicit owners. The
CLI composes those capabilities for project automation. These examples use
Xec 0.13.10. The SSH package first shipped in 0.13.0.

## Architecture {#architecture}

The packages form layers: a thin CLI on top of the operations library, which builds on the execution engine and the other foundation packages. Arrows point from each package to what it depends on; `@xec-sh/testing` stands alone — it is used only by test suites.

```mermaid
flowchart TD
    subgraph FOUNDATION["Foundation packages"]
        CORE["@xec-sh/core<br/>Shell execution engine"]
        LOADER["@xec-sh/loader<br/>Script loading, modules"]
        KIT["@xec-sh/kit<br/>TUI/CLI components"]
        TESTING["@xec-sh/testing<br/>Test utilities"]
    end
    CLI["@xec-sh/cli<br/>Thin CLI wrapper"] --> OPS["@xec-sh/ops<br/>DevOps operations library"]
    CORE --> SSH["@xec-sh/ssh<br/>Connections and channels"]
    OPS --> CORE
    OPS --> LOADER
    OPS --> KIT
    LOADER --> KIT
```

## Packages {#packages}

Configure the [project registry for pnpm 12](./installation.md#project-installation)
before using these examples. The same URL serves Xec and public dependencies.

### @xec-sh/core {#xec-shcore}
The shell execution engine. Use it to run commands locally, over SSH, in Docker containers, or on Kubernetes pods.

```bash
pnpm add --save-exact @xec-sh/core@0.13.10
```

```typescript
import { $, configure } from '@xec-sh/core';

// Local execution
const result = await $`echo "Hello, world!"`;

// SSH
const $ssh = $.ssh({ host: 'server.example.com', username: 'deploy' });
await $ssh`docker-compose up -d`;

// Docker
const $docker = $.docker({ container: 'my-app' });
await $docker`npm run build`;

// Kubernetes
const $k8s = $.k8s({ pod: 'api-server', namespace: 'production' });
await $k8s`cat /var/log/app.log`;

// Utilities
import { echo, sleep, glob, kill, parseDuration } from '@xec-sh/core';
await sleep('5s');
echo`Build complete!`;
const files = await glob('src/**/*.ts');
```

### @xec-sh/ssh {#xec-shssh}

```bash
pnpm add --save-exact @xec-sh/ssh@0.13.10
```

The owned SSH client: host trust, cryptography, connection leases, channels,
SFTP and forwarding. Core delegates these mechanics to it. Applications such
as terminals and file managers can use it independently of command execution.
See [the SSH library guide](../ssh/overview.md) and
[comparison with ssh2](../ssh/comparison.md) for the SSH API.

### @xec-sh/linux-fs {#xec-shlinux-fs}

```bash
pnpm add --save-exact @xec-sh/linux-fs@0.13.10
```

This optional package publishes a synced regular file on Linux x64 and arm64. `renameNoReplace` takes an open directory handle and two names in that directory. An existing destination returns `EEXIST`. A failed directory sync reports that publication already occurred. Callers can use that distinction to reconcile a record after an interruption.

`describeLinuxTree` records a trusted source tree before delivery. `linuxTreeVerifierPath` locates the independent static verifier for x64 or arm64. A receiving administrator can verify a complete staged Linux tree before running an installer. The verifier checks ownership, permissions, content and internal symbolic links. Keep the verifier outside the transfer and authenticate it separately.

### @xec-sh/ops {#xec-shops}
The DevOps operations library. Use it standalone in any project — no CLI required.

```bash
pnpm add --save-exact @xec-sh/ops@0.13.10
```

```typescript
import { Deployer, HealthChecker, Pipeline, Workflow, Discovery } from '@xec-sh/ops';

// Deploy with health checks
const deployer = Deployer.create({
  name: 'api',
  targets: ['web-1', 'web-2'],
  strategy: 'rolling',
  hooks: {
    deploy: async (ctx) => { await ctx.exec`docker pull myapp:${ctx.version}`; },
    verify: async (ctx) => ctx.healthCheck(),
  },
});
await deployer.deploy('v1.2.3');

// CI/CD Pipeline
const result = await Pipeline.create('ci')
  .step('test', { run: 'pnpm test', matrix: { node: ['22', '24'] } })
  .step('build', { run: 'pnpm build', dependsOn: ['test'] })
  .step('deploy', { run: 'pnpm deploy', dependsOn: ['build'], condition: ctx => ctx.branch === 'main' })
  .run({ branch: 'main' });

// Health checks
const report = await HealthChecker.create()
  .http('https://api.example.com/health')
  .tcp('db.example.com', 5432)
  .command('docker ps', { contains: 'my-service' })
  .run();

// Infrastructure discovery
const targets = await Discovery.create()
  .docker({ label: 'env=prod' })
  .kubernetes({ namespace: 'production' })
  .scan();

// Configuration management
import { ConfigurationManager } from '@xec-sh/ops';
const config = new ConfigurationManager({
  projectRoot: '/my/project',
  configDirName: '.myapp',       // Custom config dir
  envPrefix: 'MYAPP_',           // Custom env prefix
});
```

### @xec-sh/kit {#xec-shkit}
TUI components for building CLI interfaces — prompts, spinners, tables, colors.

```bash
pnpm add --save-exact @xec-sh/kit@0.13.10
```

```typescript
import { text, select, confirm, spinner, prism, table, date } from '@xec-sh/kit';

const name = await text({ message: 'Project name?' });
const framework = await select({
  message: 'Framework?',
  options: [
    { value: 'next', label: 'Next.js' },
    { value: 'nuxt', label: 'Nuxt' },
  ],
});
const s = spinner();
s.start('Installing...');
// ...
s.stop('Done!');
```

### @xec-sh/loader {#xec-shloader}
Script loading, module resolution, REPL, TypeScript transformation.

```bash
pnpm add --save-exact @xec-sh/loader@0.13.10
```

```typescript
import { ScriptExecutor, ModuleLoader, startREPL, FileWatcher, PluginManager } from '@xec-sh/loader';

// Execute TypeScript scripts
const executor = new ScriptExecutor();
await executor.executeScript('./deploy.ts');

// Watch mode
const watcher = new FileWatcher('./src', { extensions: ['.ts'] });
watcher.on('change', (event) => console.log(`Changed: ${event.relativePath}`));
watcher.start();

// Plugin system
const plugins = new PluginManager();
plugins.register({
  name: 'alias',
  resolveSpecifier: (spec) => spec.startsWith('@/') ? spec.replace('@/', './src/') : undefined,
});
```

### @xec-sh/testing {#xec-shtesting}
Vitest helpers for Docker/SSH/Kubernetes test environments. Vitest 5.1 is a
required peer; run the following in a `*.test.ts` file with `pnpm exec vitest run`.

```bash
pnpm add --save-exact -D @xec-sh/testing@0.13.10 vitest@^5.1.0
```

```typescript
import { it } from 'vitest';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH Tests', () => {
  it('should execute on remote', async () => {
    const config = getSSHConfig('ubuntu-apt');
    // ...
  });
});
```

### @xec-sh/cli {#xec-shcli}
The xec command-line tool — a thin wrapper over `@xec-sh/ops`.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec run deploy.ts
pnpm exec xec on server-1 "docker-compose up -d"
pnpm exec xec in my-container "npm test"
```

## When to Use Which Package {#when-to-use-which-package}

| Use Case | Package |
|----------|---------|
| SSH channels, file transfer and connection ownership | `@xec-sh/ssh` |
| Shell scripting in TypeScript | `@xec-sh/core` |
| DevOps automation library | `@xec-sh/ops` |
| Building CLI tools | `@xec-sh/kit` |
| Script/module loading | `@xec-sh/loader` |
| Test infrastructure | `@xec-sh/testing` |
| Ready-to-use CLI | `@xec-sh/cli` |

## Key Design Principles {#key-design-principles}

1. **Library-first** — All functionality is in libraries (`core`, `ops`), CLI is just a thin wrapper
2. **Zero vendor lock-in** — Use any package independently
3. **Type-safe** — Full TypeScript with strict mode, no `any` in public APIs
4. **Cross-runtime** — Works on Node.js, Bun, Deno
5. **Composable** — Mix and match packages as needed
6. **Production-ready** — Connection pooling, retry policies, health checks, secret management
