# Xec

TypeScript scripting and automation across local processes, SSH hosts, Docker containers, and Kubernetes pods. Use the same execution API in scripts, project commands, and deployment workflows.

[Documentation](https://xec.sh/docs/introduction/what-is-xec) · [Getting started](https://xec.sh/docs/introduction/quick-start) · [Examples](packages/core/examples) · [MIT license](LICENSE)

Security and privacy are engineering requirements: explicit targets and effects,
verified SSH identities, controlled diagnostics and reviewable release artifacts.
See the [security and privacy contract](website/docs/introduction/security-and-privacy.md)
for the implementation boundary and the remaining external dependencies.

## Get started

Use Node.js 22.18.0 or later. [registry.omnitron.dev](https://registry.omnitron.dev/)
serves Xec, Kysera and Omnitron packages and proxies public npm dependencies.
You can install them without signing in. For project installs, add the following
to the project's `.npmrc` and commit it with the lockfile. Keep any private
scopes assigned to their authorized registry.

```ini
registry=https://registry.omnitron.dev/
@xec-sh:registry=https://registry.omnitron.dev/
```

In a Git repository with a `package.json` and at least one commit, save the
example below as `check.ts`. Use npm to install the CLI and Core, then run it.

```sh
npm install --save-dev --save-exact @xec-sh/cli@0.13.6
npm install --save-exact @xec-sh/core@0.13.6
npx xec --help
npx xec run check.ts
```

```typescript
// check.ts — also runs as a module with @xec-sh/core installed.
import { $ } from '@xec-sh/core';

try {
  const revision = await $`git rev-parse --short HEAD`.text();
  const result = await $.exec(process.execPath, {
    args: ['--version'],
    shell: false,
  });
  console.log({ revision, runtime: result.stdout.trim() });
} finally {
  await $.dispose();
}
```

See the [installation guide](https://xec.sh/docs/introduction/installation#project-installation)
for pnpm 12, CI and global installs. Each library declares its runtime
requirements in its package manifest. Core and Kit also have Bun and Deno
coverage. Local shell syntax remains platform-specific.

## One execution model

- **Targets:** `$`, `$.ssh(...)`, `$.docker(...)`, and `$.k8s(...)` share command composition and structured results.
- **Control:** working directories, environment variables, deadlines, cancellation scopes, bounded parallel work, and explicit cleanup.
- **Output:** captured text and bytes, streamed lines with backpressure, and diagnostic errors with credential masking.
- **SSH:** connections, SFTP, host-key verification, tunnels, and shell sessions through Xec APIs. The transport stays internal.
- **Workflows:** project configuration, dynamic CLI commands, TypeScript scripts, pipelines, and resumable package releases.
- **Terminal UI:** typed prompts, tables, progress, accessible output, and shared cancellation behavior.

Xec can orchestrate a workspace runner such as Turborepo. Keep the package graph and build cache with that runner; use Xec for the surrounding workflow. Deployed state, permissions, and reconciliation belong to the infrastructure controller.

## Packages

| Package | Responsibility |
| --- | --- |
| [@xec-sh/core](packages/core) | Command execution, target adapters, results and process lifetimes |
| [@xec-sh/ssh](packages/ssh) | SSH connections, channels, SFTP and forwarding |
| [@xec-sh/linux-fs](packages/linux-fs) | Atomic no-replace file publication and tree verification on Linux |
| [@xec-sh/cli](apps/xec) | The `xec` command and project integration |
| [@xec-sh/ops](packages/ops) | Pipelines, deployment strategies, configuration, and release tooling |
| [@xec-sh/kit](packages/kit) | Terminal UI components and formatting |
| [@xec-sh/loader](packages/loader) | TypeScript execution, module loading, watching, and REPL |
| [@xec-sh/testing](packages/testing) | Vitest helpers and SSH/Kubernetes fixtures |

Docker and Kubernetes operations require their respective `docker` and `kubectl` programs. SSH uses the owned `@xec-sh/ssh` package and does not require a system SSH client.

## Develop

The checkout includes the [registry configuration](#private-packages).
Use the pnpm version in `packageManager` and install Bun for Kit. A full
build also needs Zig 0.15.2 for the Linux helpers. The root
dependencies pin the published Xec CLI. It can run the repository's `.xec`
commands and tasks before the candidate CLI is built. Turbo owns the package
graph and cache.

```sh
corepack enable
pnpm install --frozen-lockfile
pnpm exec xec inspect tasks
pnpm exec xec verify
pnpm exec xec verify --ci --dry-run
pnpm build
pnpm --filter @xec-sh/core test:unit
pnpm --filter @xec-sh/kit test
pnpm exec xec run check:ssh
pnpm typecheck
pnpm lint
pnpm docs:check
```

`pnpm verify` runs the same offline checks as `pnpm exec xec verify`. They
type-check project automation and exercise the command and managed publisher
with local fixtures. `--ci` adds build and release fixtures that require Bun,
Git and registry read access. `--dry-run` prints the selected steps as JSON.
Each step has a deadline. Failure or cancellation stops the queue.

`check:ssh` runs the SSH contracts, native transport checks and packed security checks through one Xec task. A failed step stops the task on every platform.

Integration suites have explicit infrastructure requirements. See [contributor instructions](AGENTS.md), [testing helpers](packages/testing), and the [release workflow](https://xec.sh/docs/ops/release).

<a id="private-packages"></a>

### Registry access

The workspace sends package requests to the Omnitron registry. Public reads
require no credentials. Private packages from other sources need their own
scope mappings. Keep credentials out of Git, build images and untrusted jobs.
The [CI bootstrap](.github/registry.ts) verifies the pnpm archive against
the lockfile before running it. Publishing requires a separate identity.

Dependency checks send only locked names and versions to the [OSV API](https://google.github.io/osv.dev/post-v1-querybatch/).
A finding or an incomplete response fails the check.

### Publish a tagged batch

Choose an unused `VERSION` and run `--prepare` from a clean checkout.
Review the commit, local tag and archive digests. Only the publisher can
upload these archives. For a manual upload, use a dedicated npm profile.
Registry-only publication needs the exact local tag and read access to `origin`.
The remote tag may be absent. A conflicting tag blocks the upload. These
commands leave remote Git refs unchanged.

```sh
pnpm exec xec release "$VERSION" --prepare
pnpm exec xec release "$VERSION" --resume --registry-only
```

For an interrupted publication, repeat the second command with the same
version and sealed archives. Verify the downloaded bytes before announcing
the release.

For a stable release on a managed Omnitron controller, replace the second
command with the managed upload.

```sh
pnpm exec xec release "$VERSION" --resume --registry-only --managed-registry
```

Only the upload of an approved `@xec-sh` archive receives a temporary publisher
configuration. This mode requires the installed controller and its publisher
role. CI, other workspaces, unscoped packages and alternate registries are refused.
Use `--dry-run` to inspect the plan without contacting the publisher.
