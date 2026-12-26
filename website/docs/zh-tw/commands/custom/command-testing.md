---
title: "指令測試"
description: "透過 Vitest、公開 Xec API 與真實 CLI 驗證動態指令"
slug: "/zh-tw/docs/commands/custom/command-testing"
locale: "zh-tw"
canonicalId: "commands/custom/command-testing"
canonicalSha256: "2109ad49e2d9b2d1"
source_files:
  - apps/xec/test/globals-parity.test.ts
  - packages/testing/src/index.ts
  - packages/testing/src/helpers/ssh-test-helpers.ts
---

# 指令測試 {#command-testing}

使用 Vitest 測試應用程式邏輯，接著呼叫已安裝的 CLI 來驗證指令探索、引數解析、輸出與結束狀態。`@xec-sh/testing` 提供可拋棄式的 SSH 與 Kubernetes 測試設備及二進位檔案偵測功能。它不會匯出指令模擬物件、`createTestConfig`、`captureOutput` 或替代的測試執行器。

## 實作參考 {#implementation-reference}

公開匯出位於 `packages/testing/src/index.ts`。CLI 本身的 `apps/xec/test/globals-parity.test.ts` 示範了如何測試建置後的進入點。應用程式應測試其公開的 `.xec/commands` 合約，而不應匯入私有的 CLI 指令類別。

## 測試架構 {#testing-architecture}

### 測試結構 {#test-structure}

設定[專案登錄檔](../../introduction/installation.md#project-installation)，並安裝該輔助套件及其所需的 Vitest 執行器。

```bash
npm install --save-exact --save-dev @xec-sh/testing@0.13.10 vitest@^5.1.0
npx vitest run
```

執行器需要 Node `^22.12.0 || ^24.0.0 || >=26.0.0`；執行 Xec CLI 也需要 Node 22.18 或更新版本。請將範例放入一般的 `*.test.ts` 檔案中。

```typescript
import { describe, expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

describe('fixture names', () => {
  it('rejects shell syntax in a container name', () => {
    expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
  });
});
```

## 單元測試 {#unit-testing}

### 測試指令邏輯 {#testing-command-logic}

將解析與商業規則保留在應用程式函式中。測試其可觀察到的結果或錯誤；避免將實作內容複製到斷言中。

### 模擬相依性 {#mocking-dependencies}

在需要隔離時注入應用程式相依性。模擬實際的可呼叫合約，而不是在 `$` 或假造的 Xec 目標上自行發明方法。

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

## 整合測試 {#integration-testing}

### 使用真實執行環境測試 {#testing-with-real-execution}

`describeSSH` 會選取具名的測試設備、在必要時啟動它，並註冊 Vitest 生命週期掛鉤。下方範例是一個整合測試：它需要 Docker，並使用該輔助套件的 `alpine-apk` 測試設備。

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

### 使用 Docker 測試 {#testing-with-docker}

`dockerManager` 管理的是套件中具名的 SSH 容器測試設備；它並非通用的 `DockerTestContainer` 建構函式。對於應用程式容器，請呼叫一般的 Xec Docker API，並由您的測試自行管理所建立的準確資源。

停用的測試套件或無法使用的 Docker 可能會被 `describeSSH` 略過。請檢查執行器的略過次數：被略過的整合測試並不代表傳輸層運作正常。`SKIP_SSH_DOCKER_TESTS=true` 會明確停用這些測試設備。預設情況下它們會被保留以供重複使用；`STOP_CONTAINERS_AFTER_TESTS=true` 則會要求清理由此管理員啟動的測試設備。

## 測試公用程式 {#test-utilities}

### 組態輔助工具 {#configuration-helpers}

對應用程式測試設備使用公開的 `Configuration` 型別。在測試真實 CLI 時，請寫入私有的 `.xec/config.yaml`，並將其工作目錄設為該私有專案。切勿將測試設備的清理動作指向開發人員使用中的專案。

```typescript
import type { Configuration } from '@xec-sh/ops';

const fixture: Configuration = {
  version: '1.0',
  tasks: { inspect: { command: 'printf fixture-ready' } },
};
```

### 模擬目標 {#mock-targets}

執行策略測試建議使用公開的 Core 模擬配接器，而傳輸行為則應使用真實的隔離目標。模擬物件無法驗證 SSH 主機金鑰驗證、遠端取消或實際檔案的保留狀況。

### 輸出擷取 {#output-capture}

在 CLI 邊界處擷取子處理程序的 stdout/stderr。此範例解析測試專案中安裝的 CLI，且僅執行本機運算式：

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

## 錯誤測試 {#error-testing}

### 測試錯誤條件 {#testing-error-conditions}

同時斷言拒絕（rejection）及其原因。對於刻意回傳 `ExecutionResult` 的失敗情況，請檢查 `exitCode`、`stderr` 與 `cause`。`.nothrow()` 並不代表指令執行成功。

### 結束代碼驗證 {#exit-code-verification}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains a failed command status', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

## 旗標測試 {#flag-testing}

### 測試指令旗標 {#testing-command-flags}

使用可接受、遺漏與無效的引數測試公開指令。檢查 `--help` 是否描述了已註冊的選項。對於 `--dry-run`，請斷言應用程式預期的副作用並未發生；僅印出計畫不足以證明乾跑（dry run）有生效。

## 效能測試 {#performance-testing}

### 測試指令效能 {#testing-command-performance}

在隔離的基準測試中使用 `performance.now()` 測量重複執行的時間。避免在同時執行的單元測試套件中使用嚴格的時鐘時間（wall-clock）門檻。

### 記憶體用量測試 {#memory-usage-testing}

在持續的工作負載下追蹤記憶體，並在比較保留資源之前等待清理完成。單次 `process.memoryUsage()` 的差異並不足以證明記憶體洩漏。

## 測試覆蓋率 {#test-coverage}

### 覆蓋率要求 {#coverage-requirements}

涵蓋成功、拒絕的輸入、指令失敗與取消操作。傳輸測試還需要驗證精確的目標選取、串流完成與自有資源的清理。

### 覆蓋率報告 {#coverage-reports}

```bash
npm install --save-dev @vitest/coverage-v8
npx vitest run --coverage
```

### 覆蓋率組態 {#coverage-configuration}

使用與您所安裝的 Vitest 相容的覆蓋率提供者版本。將單元測試覆蓋率與真實 SSH、Docker 或 Kubernetes 行為的驗證證據分開保存。

## 最佳實務 {#best-practices}

### 測試組織 {#test-organization}

將測試設備保留為單次測試執行私有，並讓所有處理程序擁有者等待終止完成。至少透過標準公開路徑測試一次，而不要只呼叫內部程式碼。

### 測試資料 {#test-data}

使用合成憑證與小型的測試設備。切勿在清理測試中重複使用正式環境的資料庫、密鑰或容器名稱。

### 非同步測試 {#async-testing}

等待每一個操作與清理 Promise。請立即為串流與長時間執行的處理程序附加拒絕處理常式，而不要等到其他無關操作完成後才附加。

## 常見測試模式 {#common-testing-patterns}

### 參數化測試 {#parameterized-tests}

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it.each(['fixture-one', 'fixture_two'])('accepts fixture %s', name => {
  expect(() => validateShellName(name, 'container')).not.toThrow();
});
```

### 快照測試 {#snapshot-testing}

對穩定的使用者可見計畫或說明文字進行快照測試。排除隨機 ID、時間戳記與密鑰；直接斷言重要的狀態與目標欄位。

### Spy 與 Mock 模式 {#spy-and-mock-patterns}

每次測試後還原 Vitest spy。使用 mock 驗證您的整合邊界，同時保留真實的 CLI 或傳輸測試來驗證其背後的行為。

## 疑難排解 {#troubleshooting}

### 常見問題 {#common-issues}

- 未定義 `describe` 或 `it`：在測試檔案中從 `vitest` 匯入它們。
- 找不到測試設備：檢查 Docker 可用性與執行器的略過原因。
- 測試套件卡住：檢查是否有未 await 的串流、子處理程序或清理 Promise。
- 在執行器之外匯入 `@xec-sh/testing`：請使用 Vitest 執行該檔案。

### 除錯策略 {#debug-strategies}

```bash
npx vitest run test/command.test.ts --reporter=verbose
```

## 相關主題 {#related-topics}

- [建立指令](./creating-commands.md)
- [指令結構](./command-structure.md)
- [CLI 參考](../cli-reference.md)
