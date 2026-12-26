---
title: "TypeScript 配置"
description: "Xec 脚本的 TypeScript 配置、公共类型与校验"
slug: "/zh/docs/scripting/basics/typescript-setup"
locale: "zh"
canonicalId: "scripting/basics/typescript-setup"
canonicalSha256: "a52807b6e2a2a272"
---

# Xec 脚本的 TypeScript 配置 {#typescript-configuration-for-xec-scripts}

Xec 可以直接加载 TypeScript 脚本。转译使脚本能够直接执行；`tsc --noEmit` 则在执行前单独负责校验类型。

## 零配置 TypeScript {#zero-configuration-typescript}

```bash
xec run script.js
xec run script.ts
```

脚本加载器支持 `.ts`、`.mts` 以及 JavaScript 扩展名。脚本并非 JSX 渲染环境。

## 内置类型定义 {#built-in-type-definitions}

请直接使用包提供的公共类型，而不要在本地重复编写接口：

```typescript
import { $, type ProcessPromise, type ExecutionResult } from '@xec-sh/core';

const pending: ProcessPromise = $`node --version`;
const result: ExecutionResult = await pending;
console.log(result.stdout);
```

## 创建 TypeScript 项目 {#creating-a-typescript-project}

### 基本配置 {#basic-setup}

请在脚本项目中声明直接导入的包。全局安装的 CLI 不会将其 TypeScript 类型声明暴露给不相关的项目。

```bash
npm init -y
npm pkg set type=module
npm config set registry=https://registry.omnitron.dev/ --location=project
npm install --save-exact @xec-sh/core@0.13.10 @xec-sh/ops@0.13.10
npm install --save-exact --save-dev @xec-sh/cli@0.13.10 typescript @types/node
```

在 `tsconfig.json` 中使用支持 ESM 的模块解析方式：

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["scripts/**/*.ts", "xec-env.d.ts"],
  "exclude": ["node_modules", "dist"]
}
```

创建包含下一节导入语句的 `xec-env.d.ts`，然后进行校验并运行：

```bash
npx tsc --noEmit
npx xec run scripts/inspect.ts
```

## 全局上下文的类型定义 {#type-definitions-for-global-context}

```typescript
import '@xec-sh/cli/globals';
```

这会加载与 Xec 测试中针对真实 CLI 所校验的相同声明：

- `$`：本地可调用的核心（Core）引擎。
- `$target`：用于 `xec run`、`xec on` 或 `xec in` 的已选定引擎。
- `$targetInfo`：加载器的 `TargetInfo` 元数据；`name` 和 `type` 为必填项。
- `args` 与 `argv`：脚本参数及调用上下文。
- `use` 与 `x`：动态模块加载辅助函数。
- Ops 工具集，包括 `fs`、`path`、`glob`、`which`、`sleep`、`retry`、`within`、`parseArgs`、`log`、`prism` 和 `kit`。
- `Xec` 类型命名空间及其公共核心/配置类型。

`__filename` 和 `__dirname` 在运行时注入，并由 Node 类型声明提供。`fetch` 由运行时提供。`$config`、`chalk`、`_` 和 `dayjs` 均不是 Xec 的全局变量，请显式导入应用依赖，不要在包声明之外另行维护第二份 `declare global` 列表。

```typescript
import '@xec-sh/cli/globals';
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(target.type, target.name);
await $target`node --version`;
```

这些声明描述的是由 Xec 执行的脚本。导入声明文件并不会将全局变量注入到普通的 `node` 执行环境中。

## 高级类型模式 {#advanced-type-patterns}

### 自定义命令构建器 {#custom-command-builders}

请使用现有的已配置引擎，而不要引入另一个命令构建器类。每次配置调用都会返回一个执行上下文：

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

const build: CallableExecutionEngine = $.cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30_000);
await build`npm run build`;
```

### 结果类型守卫 {#result-type-guards}

真实的结果对象已经携带了状态信息。`ok` 要求同时满足退出成功且未收到终止信号：

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function report(result: ExecutionResult): void {
  if (result.ok) console.log(result.stdout);
  else console.error(result.exitCode, result.signal, result.cause, result.stderr);
}
report(await $`npm test`.nothrow());
```

### 泛型命令包装器 {#generic-command-wrappers}

共享的重试辅助函数接收一个工厂函数，并保留其推断出的结果类型。对同一个 `ProcessPromise` 重复执行 `await` 不会重复执行命令。

```typescript
import { $ } from '@xec-sh/core';
import { retry } from '@xec-sh/ops';

const result = await retry(
  () => $`curl --fail https://api.example.com/health`,
  { maxAttempts: 3, initialDelay: 1000 },
);
console.log(result.stdout);
```

仅对可接受重复副作用的操作进行重试。状态未知的远程变更需要执行对账检查，而不是自动重放。

## 模块导入与 NPM 包 {#module-imports-and-npm-packages}

### 带类型的动态导入 {#dynamic-imports-with-types}

常规的动态导入会保留包导出的类型：

```typescript
const { join } = await import('node:path');
const output = join(process.cwd(), 'dist');
console.log(output);
```

`use()` 可以在运行时解析本地或远程模块。它无法为未声明的远程包凭空生成编译期声明。当脚本需要静态类型检查时，请安装并锁定该包；避免虚构仅靠猜测远程 API 的环境接口（ambient interface）。

在已发布的 0.13.0 源码中，缺失的裸导入（bare import）会在本地直接失败。加载器不会向 CDN 泄露内部包名，也不会拉取同名的公共包。远程解析必须使用显式 URL 或远程前缀（例如 `npm:`）。这些模块由应用自行选择，并非 Xec 自身的运行时依赖。

### 远程模块完整性 {#remote-module-integrity}

拉取的模块会以当前进程的权限执行。加载器会在执行前校验远程字节，并将其摘要记录在模块锁文件（lockfile）中。这一完整性校验并不对模块行为进行沙箱隔离。

| 模式 | 行为 |
| --- | --- |
| `lockfile` | 首次拉取时记录摘要，并要求后续获取的字节与之匹配。 |
| `strict` | 要求必须存在先前已记录的 URL/摘要。 |
| `off` | 仅禁用摘要检查；协议和主机策略依然适用。不适用于受信任的构建或部署输入。 |

```typescript
import { ModuleLoader } from '@xec-sh/loader';

const options: ConstructorParameters<typeof ModuleLoader>[0] = {
  cacheDir: '.xec/module-cache',
  integrity: {
    mode: 'strict',
    allowedHosts: ['esm.sh'],
    lockfilePath: './module-lock.json',
  },
};
const loader = new ModuleLoader(options);
```

请将 `module-lock.json` 及其同级的 `module-lock.json.pins/` 目录与经过评审的发布输入一同保存。在已发布的 0.13.0 中，该 JSON 文件是一个 v2 存储描述符；目录中的每个文件都将一个规范化的 URL 固定到精确的 UTF-8 字节（包括开头的 BOM）。并发写入方可以添加不同的 pin，但不能替换现有的摘要。URL 标识包含查询参数；存储的诊断 URL 会省略凭据和查询参数值。

发生不匹配后，请先审查预期的上游源码，然后再更改信任输入。为了消除错误而直接删除 pin 会导致下次使用时直接接受新代码。旧版的源码转换锁和可变的 v2 快照会被原样拒绝；在显式创建不可变存储之前，请先审查其源码。

HTTP 获取在重试、重定向和响应体读取之间共享同一个截止时间。每一跳都必须满足主机策略；自定义请求头仅保留在原始源站，并绕过共享响应缓存。每个源码的大小上限为 8 MiB，包括没有 `Content-Length` 的响应。原生图（native graph）准备阶段的默认限制为 30 秒、128 个 URL、总源码 32 MiB 以及最多 4 个并发拉取。可通过配置加载器的 `graph` 选项来设置不同的上限。

### 原生模块图 {#native-module-graphs}

已发布的 0.13.0 加载器会在求值入口模块之前准备好所有字面量远程依赖。原生 ESM 保留了循环引用、实时绑定（live bindings）、默认导出和顶层 `await`。不良依赖会在模块产生副作用之前失败。纯 JavaScript 不会被打包或重写；TypeScript/JSX 则使用共享的转换器。

远程图要求依赖为 HTTP(S) ESM 模块或显式的 `node:` 内置模块。裸包名、CommonJS、import attributes 和静态资源均会被拒绝。提供方前缀用于选择 URL，并不会将任意包转换为受支持的 ESM。请使用经过评审的 ESM 端点。JSR 包元数据和 `export-map` 解析尚未实现。

使用 `ModuleLoader.prepare(specifier, { signal })` 可以在不求值的情况下验证远程目标。对于计算得到的动态导入，请在调用导出函数之前先准备所有可能的目标。未准备的目标会直接以 `MODULE_NOT_PREPARED` 失败，而不会发起网络请求。运行时错误包装可能会保留消息内容而不保留自定义错误码。

`ModuleGraph` 同样管理本地命令图。它需要原生的同步 `module.registerHooks`（Node 22.15 或更高版本且具备该能力）。原生测试覆盖 Node 22/24 与 Deno 2.9.8。Node 20 和 Bun 会在拉取前就拒绝创建图；现有的脚本 API 仍保持其声明的运行时支持。

请保持加载器或图处于存活状态直至其导出的回调完成，然后再调用 `dispose()`。销毁操作会拒绝正在进行的准备或求值任务。`AbortSignal` 可以取消准备阶段并排空请求，但无法中断已在执行的 JavaScript 或顶层 `await`。当执行本身需要硬截止时间时，请使用进程隔离。

在同一个所有者上重复导入会共享相同的命名空间和副作用。`clearCache()` 会清除 HTTP 响应，同时保留 pin、调用方文件和存活的模块标识；如果存在活跃的模块操作，该方法会拒绝执行。`cache: false` 会禁用响应缓存，但仍保留该原生标识。销毁操作不会卸载运行时的 ESM 注册表；如需无限制地重新加载，请使用全新的进程。

独立的 `ModuleExecutor` 默认使用 ESM，如需 CommonJS/UMD 则必须显式选择。执行错误绝不会自动切换为其他格式重试。内联求值需要一个可写的工作目录，以使导入保持其相对于项目的语义。

### NPM 包类型 {#npm-package-types}

请使用平台原生的 `fetch`，并在运行时校验外部数据。仅靠类型断言并不能校验 JSON：

```typescript
interface ApiResponse { id: number; name: string }

function isApiResponse(value: unknown): value is ApiResponse {
  if (typeof value !== 'object' || value === null) return false;
  return 'id' in value && typeof value.id === 'number'
    && 'name' in value && typeof value.name === 'string';
}

async function fetchData(): Promise<ApiResponse> {
  const response = await fetch('https://api.example.com/data');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const value: unknown = await response.json();
  if (!isApiResponse(value)) throw new Error('Invalid API response');
  return value;
}
```

## 配置类型 {#configuration-types}

### 类型化的配置访问 {#typed-configuration-access}

显式加载公共配置 API，并使用其实际的配置类型：

```typescript
import { config, type Configuration } from '@xec-sh/ops';

await config.load();
const targets = config.get<Configuration['targets']>('targets');
const production = targets?.hosts?.production;
if (production) console.log(production.host);
```

具名目标按 `hosts`、`containers` 和 `pods` 分组存放。它们并不是扁平映射，且 `$targetInfo.config` 仅包含当前所选目标的配置。

## 结合类型的错误处理 {#error-handling-with-types}

### 自定义错误类型 {#custom-error-types}

在添加应用上下文时，请保留原始错误原因（`cause`）：

```typescript
import { $, CommandError } from '@xec-sh/core';

class DeploymentError extends Error {
  constructor(readonly stage: string, cause: unknown) {
    super(`Deployment failed during ${stage}`, { cause });
    this.name = 'DeploymentError';
  }
}

async function build(): Promise<void> {
  try { await $`npm run build`; }
  catch (error) { throw new DeploymentError('build', error); }
}

try { await build(); }
catch (error) {
  if (error instanceof DeploymentError && error.cause instanceof CommandError) {
    console.error(error.stage, error.cause.exitCode);
  }
  throw error;
}
```

## IDE 集成 {#ide-integration}

### VS Code 配置 {#vs-code-setup}

请使用项目安装的 TypeScript，并采用与 CI 相同的 `tsconfig.json`。对于标准的 TypeScript 包，工作区 SDK 位于 `node_modules/typescript/lib`。如果使用编译器别名或原生编译器，请配置编辑器支持的 SDK，而不是假定该路径必然存在。

无需经过 Shell 包装层的间接跳转，即可直接调试本地 CLI 安装：

```json
{
  "version": "0.2.0",
  "configurations": [{
    "type": "node",
    "request": "launch",
    "name": "Debug Xec Script",
    "program": "${workspaceFolder}/node_modules/@xec-sh/cli/bin/xec",
    "args": ["run", "${file}"],
    "skipFiles": ["<node_internals>/**"],
    "console": "integratedTerminal"
  }]
}
```

## 测试 TypeScript 脚本 {#testing-typescript-scripts}

### 单元测试 {#unit-testing-with-jest}

相同的应用函数可以在所选的测试运行器中进行测试。Xec 发布的夹具辅助工具依赖 **Vitest**，因此此处示例均使用该运行器：

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it('rejects unsafe fixture names', () => {
  expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
});
```

### 集成测试 {#integration-testing}

测试真实的执行 API，而不要伪造 `ProcessPromise`：

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('reports a real child exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

有关 CLI 边界测试和隔离的 SSH 测试，请参阅[命令测试](../../commands/custom/command-testing.md)。请保持集成测试跳过原因可见。

## 最佳实践 {#best-practices}

1. 在执行带有副作用的脚本之前先校验类型。
2. 直接导入公共类型，而不要维护副本或宽泛的 `any` 声明。
3. 在收窄类型之前先校验用户输入和外部 JSON。
4. 等待异步操作和资源清理完成；保留取消状态和错误原因。
5. 将部署、发布和重试逻辑保留在现有的共享 API 中。

## 完整 TypeScript 示例 {#complete-typescript-example}

使用 `pnpm exec xec release VERSION --prepare --dry-run` 配合[工作区发布命令](../../ops/release.md#use-the-library-in-another-workspace)来检查一次发布。一个实用的 TypeScript 扩展是对实际归档包执行项目专属检查。假设目录包（catalog package）即使未在 `exports` 中列出，也必须附带一个 Schema 文件。

将以下内容保存为 `.xec/lib/verify-catalog.ts`。此示例使用 Xec 0.13.10 中提供的经校验的包相对文件列表。请将 `@xec-sh/ops` 与 CLI 一并锁定为精确的工作区开发依赖。

```typescript
import type { PrepareReleaseOptions } from '@xec-sh/ops/release';

export const verifyCatalog: NonNullable<PrepareReleaseOptions['verifyArtifact']> =
  async ({ artifact, files }) => {
    if (artifact.name === '@example/catalog' && !files.has('schema.json')) {
      throw new Error('Missing schema.json in ' + artifact.name);
    }
  };
```

在命令中从 `../lib/verify-catalog.ts` 导入 `verifyCatalog`，并在 `workspaceRelease` 中设置 `verifyArtifact: verifyCatalog`。Xec 在此之前已经检查过清单并列出了归档包内容，路径中已省略 `package/` 前缀。

通过在临时工作区中将 `schema.json` 从包的 `files` 列表中排除来进行测试。即使源文件存在，准备阶段也应当拒绝该归档包。
