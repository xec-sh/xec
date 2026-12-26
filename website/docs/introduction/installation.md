---
title: Installation
description: Install a reproducible project CLI or use Xec libraries directly
keywords: [install, setup, npm, pnpm, global, local]
---

# Installation {#installation}

For a shared repository, install the CLI as an exact development dependency and
commit the package-manager lockfile. Engineers, CI and agents then use the same
published release. A global installation is useful for ad hoc terminal work.

## System requirements {#system-requirements}

- The **CLI requires Node.js 22.18.0 or later**. Core and SSH require
  Node.js 20.19.0 or later; other library floors are in their manifests; importing a library does not lower the CLI requirement.
- Linux, macOS and Windows are supported targets. The current main unit-test
  workflow runs on Linux and Windows; that is not a claim that every native
  target is tested on every OS in each CI run.
- Use npm or pnpm. A contributing checkout uses the version in `packageManager`.
- SSH needs a reachable server, credentials and a host-key policy. The
  `@xec-sh/ssh` package handles connections without a system OpenSSH client.
- Docker operations need a reachable Docker daemon and Docker CLI. Kubernetes
  operations need `kubectl`, a context and suitable cluster permissions.

The CLI loads TypeScript; running it does not require a global `tsx` or
`ts-node` installation. Execution is not type checking: use your project's
TypeScript check separately.

## Project installation {#project-installation}

Start in the directory containing `package.json`. For a new project, create
it with `npm init -y`. Choose the configuration for your package manager.

The Omnitron registry serves `@xec-sh/*`, `@kysera/*` and `@omnitron-dev/*`
and proxies public third-party dependencies. You can read package metadata
and download archives without an account or token.

If your project also uses private packages, keep their scopes assigned to
an authorized registry before changing the default.

For npm, set the default registry and the three scopes in the project's `.npmrc`.

```ini
registry=https://registry.omnitron.dev/
@xec-sh:registry=https://registry.omnitron.dev/
@kysera:registry=https://registry.omnitron.dev/
@omnitron-dev:registry=https://registry.omnitron.dev/
```

For pnpm 12, merge this entry into `pnpm-workspace.yaml` at the project root.
The `"@"` entry selects the default registry for other dependencies.

```yaml
registries:
  https://registry.omnitron.dev/:
    scopes: ["@", "@omnitron-dev", "@xec-sh", "@kysera"]
```

Commit the token-free project configuration with your manifest and lockfile.
Use the same files in CI.

These examples pin the CLI to Xec 0.13.10. Select a published version
that meets your project's dependency policy. Install it locally with npm.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
npx xec --help
```

Or use pnpm 12.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec --version
```

Use `npm ci` or `pnpm install --frozen-lockfile` to reproduce the installation.

After you define the [catalog check](../guides/automation/first-automation.md),
you can keep an existing `npm run check` entry point. The local executable
is already on `PATH` inside package scripts.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

Make the task call the test runner directly. Calling `npm run check` inside
this task would start it again. If every caller already uses `xec run check`,
omit the alias. Use `pnpm exec xec inspect tasks` to discover configured tasks
and `pnpm exec xec --help` for built-ins and project commands.

For [CI with locked pnpm](../recipes/integration/github-actions.md#xec-action-setup),
also commit an exact `packageManager` such as `"pnpm@12.31.0"` in
`package.json`. Review the corresponding package manager entry and platform
archive hashes in `pnpm-lock.yaml` before using that commit on runners.

## Library installation {#package-overview}

Use the same [project registry settings](#project-installation) for libraries.
Install only the packages your application uses.

| Package | Responsibility |
| --- | --- |
| `@xec-sh/core` | Local, SSH, Docker and Kubernetes command execution |
| `@xec-sh/ssh` | SSH connections, channels, SFTP and forwarding |
| `@xec-sh/linux-fs` | Atomic no-replace file publication and Linux tree verification |
| `@xec-sh/ops` | Configuration, tasks, pipelines, workflows and releases |
| `@xec-sh/loader` | Script/module loading and runtime utilities |
| `@xec-sh/kit` | Terminal prompts, progress and formatting |
| `@xec-sh/testing` | Disposable fixtures and Vitest integration |
| `@xec-sh/cli` | The `xec` executable and project command discovery |

```bash
npm install --save-exact @xec-sh/core@0.13.10
```

For an ESM project (`"type": "module"` in `package.json`), create `inspect.js`:

```javascript
import { $ } from '@xec-sh/core';

console.log(await $`node --version`.text());
```

```bash
node inspect.js
```

The library does not inject CLI script globals. Import the APIs used by your
application. Testing helpers require a compatible Vitest installation; consult
that package's declared peer dependencies before adding it.

## Global installation {#global-installation-recommended}

Global npm installs ignore the project `.npmrc`. Set the registry for this
command without changing the default for other projects.

```bash
npm install --global --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10
xec --version
```

A globally installed CLI can differ from a project's pinned CLI. Use
`npm exec -- xec` or `pnpm exec xec` inside a project when reproducibility matters.

## Platform behavior {#platform-specific-setup}

Shell syntax is not portable merely because the execution API is shared.
For example, Windows `cmd.exe` supports `&&` but uses `%NAME%` rather than POSIX
`$NAME` expansion. POSIX utilities are not automatically installed on Windows.
Use Node.js APIs for portable file operations or select a shell explicitly when
its presence is part of your environment contract. See
[portable scripts](./portable-scripts.md).

## Container installation {#docker-installation}

Use a Node image meeting the CLI requirement. This example assumes a project
lockfile that already pins `@xec-sh/cli`, an `inspect.ts` file and a project
`.npmrc` containing only the public registry settings shown above.

```dockerfile
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY inspect.ts ./
CMD ["npm", "exec", "--", "xec", "run", "inspect.ts"]
```

Keep user profiles and credentials out of the build context. If a separate
private dependency needs credentials, mount a dedicated BuildKit secret for
the install step.

A container does not gain Docker-daemon or cluster access automatically. Grant
those capabilities only when the workflow requires them.

## Contributing installation {#development-installation}

The Xec checkout already includes its
[registry configuration](https://github.com/xec-sh/xec/blob/main/README.md#private-packages).
You can install and verify the source locally without credentials.
Publishing requires a [publisher role](../ops/release.md#private-registry).

```bash
git clone https://github.com/xec-sh/xec.git
cd xec
corepack enable
pnpm install --frozen-lockfile
pnpm exec xec verify
pnpm build
```

Install Bun for Kit. Full workspace builds also require Zig 0.15.2 to build
the Linux helpers. The development repository pins a published Xec for its own `.xec` project
commands. Building candidate packages tests the product being developed; it is
not a prerequisite for the published CLI to manage the repository. Follow the
repository's current [contribution guide](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md)
for focused checks.

## Verify and troubleshoot {#verifying-installation}

```bash
node --version
npx xec --version
npx xec run -e "console.log('Xec is ready')"
```

If a public install asks for credentials or contacts another registry, inspect
scope overrides, environment settings and absolute archive URLs in the lockfile.
A saved user session can also send stale credentials. Try a clean user profile.
The following command lists available versions without installing anything.

```bash
npm view @xec-sh/cli versions --json --registry=https://registry.omnitron.dev/
```

If pnpm blocks a new version because of its publication date, wait until
it meets your project's release age policy. Keep integrity checks enabled.

If startup fails, check the Node version, the resolved executable and whether
the local dependencies were installed from the lockfile. A missing project
module should be installed in that project; clearing every cache or adding a
global transpiler does not repair its dependency declaration.

If a global install requires elevated privileges, prefer a project installation
or a Node version manager with a user-owned installation directory.

## Updating and uninstalling {#updating-xec}

Update deliberately, review the lockfile and run the affected project checks:

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npm install --save-exact @xec-sh/core@0.13.10
```

Replace `0.13.10` with the release you intend to adopt. Only update packages your
project actually uses. To uninstall, use `npm uninstall @xec-sh/cli` or
`npm uninstall --global @xec-sh/cli`; keep project configuration and operational
data unless you independently intend to remove them.

## See also {#see-also}

- [Quick start](./quick-start.md): a complete first workflow.
- [Package ecosystem](./ecosystem.md): package boundaries and entry points.
- [Configuration troubleshooting](../configuration/advanced/troubleshooting.md).
