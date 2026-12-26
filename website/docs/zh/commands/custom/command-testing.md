---
title: "命令测试"
description: "通过 Vitest、Xec 公共 API 以及真实 CLI 验证动态命令"
slug: "/zh/docs/commands/custom/command-testing"
locale: "zh"
canonicalId: "commands/custom/command-testing"
canonicalSha256: "2109ad49e2d9b2d1"
source_files:
  - apps/xec/test/globals-parity.test.ts
  - packages/testing/src/index.ts
  - packages/testing/src/helpers/ssh-test-helpers.ts
---

# 命令测试 {#command-testing}

先使用 Vitest 测试应用逻辑，再调用已安装的 CLI 来验证命令发现、参数解析、输出与退出状态。`@xec-sh/testing` 提供一次性的 SSH 和 Kubernetes 测试夹具（fixture）以及二进制文件检测功能，但不会导出命令 mock、`createTestConfig`、`captureOutput` 或替代的测试运行器。

## 实现参考 {#implementation-reference}

公共导出位于 `packages/testing/src/index.ts`。CLI 本身的 `apps/xec/test/globals-parity.test.ts` 展示了如何测试已构建的入口点。应用应直接测试其公共 `.xec/commands` 契约，而不要导入私有的 CLI 命令类。

## 测试架构 {#testing-architecture}

### 测试结构 {#test-structure}

配置[项目注册表](../../introduction/installation.md#project-installation)，并安装辅助包及其所需的 Vitest 运行器。

```bash
npm install --save-exact --save-dev @xec-sh/testing@0.13.10 vitest@^5.1.0
npx vitest run
```

该运行器要求 Node `^22.12.0 || ^24.0.0 || >=26.0.0`；运行 Xec CLI 同样需要 Node 22.18 或更高版本。请将示例放入普通的 `*.test.ts` 文件中。

```typescript
import { describe, expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

describe('fixture names', () => {
  it('rejects shell syntax in a container name', () => {
    expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
  });
});
```

## 单元测试 {#unit-testing}

### 测试命令逻辑 {#testing-command-logic}

将解析逻辑与业务规则保留在应用函数中。测试其可观测的结果或错误，避免把实现代码复制到断言中。

### Mock 依赖项 {#mocking-dependencies}

需要隔离测试时，请注入应用依赖。应 mock 实际的可调用契约，而不是在 `$` 上虚构方法或伪造 Xec 目标。

```typescript
import { expect, it, vi } from 'vitest';

async function readiness(read: () => Promise<string>) {
  return (await read()).trim() === 'ready';
}

it('reports an unavailable service', async () => {
  const read = vi.fn(async () => 'starting');
  expect(await readiness(read)).toBe(false);
  expect(read).toHaveBeenCalledOnce();
});
```

## 集成测试 {#integration-testing}

### 使用真实执行进行测试 {#testing-with-real-execution}

`describeSSH` 会选择指定名称的测试夹具、在必要时启动它，并注册 Vitest 生命周期钩子。下面的示例是一个集成测试：它依赖 Docker，并使用了辅助包中的 `alpine-apk` 测试夹具。

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH command', () => {
  it('preserves the remote command result', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    const result = await target`printf fixture-ready`;
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('fixture-ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### 使用 Docker 进行测试 {#testing-with-docker}

`dockerManager` 用于管理包内具名的 SSH 容器测试夹具；它并非通用的 `DockerTestContainer` 构造函数。对于应用容器，请调用普通的 Xec Docker API，并自行管理测试所创建的确切资源。

当测试套件被禁用或 Docker 不可用时，`describeSSH` 可能会跳过测试。请检查运行器的跳过计数：被跳过的集成测试不能作为传输层正常工作的证明。`SKIP_SSH_DOCKER_TESTS=true` 会显式禁用这些测试夹具。默认情况下它们会被保留以便复用；设置 `STOP_CONTAINERS_AFTER_TESTS=true` 可请求清理由此管理器启动的测试夹具。

## 测试工具 {#test-utilities}

### 配置辅助工具 {#configuration-helpers}

为应用测试夹具使用公共 `Configuration` 类型。在测试真实 CLI 时，请编写一个私有的 `.xec/config.yaml`，并将工作目录设置为该私有项目。切勿将测试夹具的清理操作指向开发者的活跃项目。

```typescript
import type { Configuration } from '@xec-sh/ops';

const fixture: Configuration = {
  version: '1.0',
  tasks: { inspect: { command: 'printf fixture-ready' } },
};
```

### Mock 目标 {#mock-targets}

执行策略测试请优先使用公共 Core mock 适配器，传输行为测试则应使用真实的隔离目标。Mock 无法验证 SSH 主机密钥校验、远程取消或真实文件的保留情况。

### 输出捕获 {#output-capture}

在 CLI 边界捕获子进程的 stdout/stderr。以下示例解析测试项目中安装的 CLI，并仅运行一个本地表达式：

```typescript
import { expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, join } from 'node:path';

it('exposes the default local target through the real CLI', async () => {
  const require = createRequire(import.meta.url);
  const cli = join(dirname(require.resolve('@xec-sh/cli/package.json')), 'bin/xec');
  const result = await promisify(execFile)(process.execPath, [
    cli, 'run', '-e', 'console.log($targetInfo.type)',
  ]);
  expect(result.stdout.trim()).toBe('local');
  expect(result.stderr).toBe('');
});
```

## 错误测试 {#error-testing}

### 测试错误条件 {#testing-error-conditions}

同时断言 Promise 拒绝（rejection）及其原因。对于故意返回 `ExecutionResult` 的失败场景，请检查 `exitCode`、`stderr` 和 `cause`。`.nothrow()` 并不代表命令执行成功。

### 退出码验证 {#exit-code-verification}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains a failed command status', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

## 标志测试 {#flag-testing}

### 测试命令标志 {#testing-command-flags}

使用有效、缺失和无效参数来测试公共命令。检查 `--help` 是否准确描述了已注册的选项。对于 `--dry-run`，应断言应用预期的副作用并未发生；仅打印执行计划不足以证明处于试运行状态。

## 性能测试 {#performance-testing}

### 测试命令性能 {#testing-command-performance}

在隔离的基准测试中使用 `performance.now()` 测量重复执行耗时。避免在并发运行的单元测试套件中设置严格的挂钟时间阈值。

### 内存使用测试 {#memory-usage-testing}

在持续工作负载下追踪内存变化，并在比较保留资源之前等待清理完成。单次 `process.memoryUsage()` 的差值并不能证明存在内存泄漏。

## 测试覆盖率 {#test-coverage}

### 覆盖率要求 {#coverage-requirements}

覆盖成功路径、拒绝的输入、命令失败以及取消操作。传输层测试还需要覆盖精确的目标选择、流完成以及自有资源的清理。

### 覆盖率报告 {#coverage-reports}

```bash
npm install --save-dev @vitest/coverage-v8
npx vitest run --coverage
```

### 覆盖率配置 {#coverage-configuration}

使用与所安装的 Vitest 版本兼容的覆盖率提供程序版本。将单元测试覆盖率与真实 SSH、Docker 或 Kubernetes 行为的验证证据分开管理。

## 最佳实践 {#best-practices}

### 测试组织 {#test-organization}

确保测试夹具仅归单次测试运行私有，并让所有进程所有者等待终止完成。至少通过标准公共路径测试一次，而不要只调用内部代码。

### 测试数据 {#test-data}

使用合成凭据和小型测试夹具。切勿在清理测试中复用生产数据库、密钥或容器名称。

### 异步测试 {#async-testing}

等待每一个操作和清理 Promise 完成。立即为流和长时运行进程附加拒绝处理程序，而不是等无关操作完成后再处理。

## 常见测试模式 {#common-testing-patterns}

### 参数化测试 {#parameterized-tests}

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it.each(['fixture-one', 'fixture_two'])('accepts fixture %s', name => {
  expect(() => validateShellName(name, 'container')).not.toThrow();
});
```

### 快照测试 {#snapshot-testing}

对稳定的用户可见执行计划或帮助文本进行快照测试。排除随机 ID、时间戳和密钥；直接断言重要的状态和目标字段。

### Spy 与 Mock 模式 {#spy-and-mock-patterns}

每次测试后还原 Vitest spy。使用 mock 验证集成边界，同时保留针对其背后行为的真实 CLI 或传输层测试。

## 故障排查 {#troubleshooting}

### 常见问题 {#common-issues}

- 未定义的 `describe` 或 `it`：在测试文件中从 `vitest` 导入它们。
- 缺失测试夹具：检查 Docker 可用性及运行器的跳过原因。
- 测试套件挂起：检查是否存在未等待的流、子进程和清理 Promise。
- 在运行器之外导入了 `@xec-sh/testing`：请使用 Vitest 执行该文件。

### 调试策略 {#debug-strategies}

```bash
npx vitest run test/command.test.ts --reporter=verbose
```

## 相关主题 {#related-topics}

- [创建命令](./creating-commands.md)
- [命令结构](./command-structure.md)
- [CLI 参考](../cli-reference.md)
