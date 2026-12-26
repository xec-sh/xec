---
title: "コマンドのテスト"
description: "Vitest、Xec の公開 API、実際の CLI を通じて動的コマンドを検証します"
slug: "/ja/docs/commands/custom/command-testing"
locale: "ja"
canonicalId: "commands/custom/command-testing"
canonicalSha256: "2109ad49e2d9b2d1"
source_files:
  - apps/xec/test/globals-parity.test.ts
  - packages/testing/src/index.ts
  - packages/testing/src/helpers/ssh-test-helpers.ts
---

# コマンドのテスト {#command-testing}

Vitest でアプリケーションロジックをテストし、インストールされた CLI を呼び出してコマンドの検出、引数の解析、出力、終了ステータスを検証します。`@xec-sh/testing` は使い捨ての SSH および Kubernetes フィクスチャとバイナリ検出機能を提供します。コマンドモック、`createTestConfig`、`captureOutput`、あるいは代替テストランナーはエクスポートされません。

## 実装リファレンス {#implementation-reference}

公開エクスポートは `packages/testing/src/index.ts` にあります。CLI 自身の `apps/xec/test/globals-parity.test.ts` は、ビルド済みエントリーポイントをテストする方法を示しています。アプリケーションは、非公開の CLI コマンドクラスをインポートせずに、公開 `.xec/commands` コントラクトをテストする必要があります。

## テストアーキテクチャ {#testing-architecture}

### テスト構成 {#test-structure}

[プロジェクトレジストリ](../../introduction/installation.md#project-installation) を構成し、ヘルパーパッケージと必須の Vitest ランナーをインストールします。

```bash
npm install --save-exact --save-dev @xec-sh/testing@0.13.10 vitest@^5.1.0
npx vitest run
```

ランナーには Node `^22.12.0 || ^24.0.0 || >=26.0.0` が必要です。Xec CLI の実行には Node 22.18 以降も必要となります。サンプルコードは通常の `*.test.ts` ファイルに記述してください。

```typescript
import { describe, expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

describe('fixture names', () => {
  it('rejects shell syntax in a container name', () => {
    expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
  });
});
```

## ユニットテスト {#unit-testing}

### コマンドロジックのテスト {#testing-command-logic}

引数解析やビジネスルールはアプリケーション関数内に保持します。観察可能な結果やエラーをテストし、アサーションの中に実装ロジックをコピーすることは避けてください。

### 依存関係のモック化 {#mocking-dependencies}

分離が必要な場合はアプリケーションの依存関係を注入します。`$` や偽の Xec ターゲットに独自のメソッドを生やすのではなく、実際に呼び出し可能なコントラクトをモックしてください。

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

## 統合テスト {#integration-testing}

### 実際の実行によるテスト {#testing-with-real-execution}

`describeSSH` は指定されたフィクスチャを選択し、必要に応じて起動して、Vitest のライフサイクルフックを登録します。以下の例は統合テストであり、Docker を必要とし、ヘルパーの `alpine-apk` フィクスチャを使用します。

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

### Docker を使用したテスト {#testing-with-docker}

`dockerManager` はパッケージの名前付き SSH コンテナフィクスチャを管理するものであり、汎用的な `DockerTestContainer` コンストラクタではありません。アプリケーションコンテナを扱う場合は、通常の Xec Docker API を呼び出し、テストが作成した正確なリソースをテスト自身が所有・管理してください。

スイートが無効化されている場合や Docker が利用できない場合、`describeSSH` によってテストがスキップされることがあります。ランナーのスキップ件数を確認してください。スキップされた統合テストはトランスポートが動作することの証拠にはなりません。`SKIP_SSH_DOCKER_TESTS=true` を設定すると、これらのフィクスチャを明示的に無効化できます。フィクスチャはデフォルトでは再利用のために保持されます。このマネージャーが起動したフィクスチャのクリーンアップを要求するには、`STOP_CONTAINERS_AFTER_TESTS=true` を設定します。

## テストユーティリティ {#test-utilities}

### 設定ヘルパー {#configuration-helpers}

アプリケーションフィクスチャには公開の `Configuration` 型を使用します。実際の CLI をテストする場合はプライベートな `.xec/config.yaml` を書き込み、作業ディレクトリをそのプライベートプロジェクトに設定してください。開発者が作業中のプロジェクトに対してフィクスチャのクリーンアップを実行しないよう注意してください。

```typescript
import type { Configuration } from '@xec-sh/ops';

const fixture: Configuration = {
  version: '1.0',
  tasks: { inspect: { command: 'printf fixture-ready' } },
};
```

### モックターゲット {#mock-targets}

実行ポリシーのテストには公開されている Core モックアダプターを優先的に使用し、トランスポートの動作には分離された実際のターゲットを使用してください。モックでは SSH ホスト鍵の検証、リモートキャンセル、実ファイルの保持を実証することはできません。

### 出力のキャプチャ {#output-capture}

CLI 境界で子プロセスの stdout/stderr をキャプチャします。この例では、テストプロジェクトにインストールされた CLI を解決し、ローカル式のみを実行します。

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

## エラーテスト {#error-testing}

### エラー条件のテスト {#testing-error-conditions}

Promise の拒否（rejection）とその理由の両方をアサートします。意図的に `ExecutionResult` を返す失敗については、`exitCode`、`stderr`、および `cause` を確認してください。`.nothrow()` を付けても、コマンドが成功したことを意味するわけではありません。

### 終了コードの検証 {#exit-code-verification}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains a failed command status', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

## フラグのテスト {#flag-testing}

### コマンドフラグのテスト {#testing-command-flags}

受け入れられる引数、必須引数の欠落、無効な引数のそれぞれで公開コマンドを実行して検証します。`--help` に登録されたオプションが説明されていることを確認します。`--dry-run` については、アプリケーションが意図した副作用が発生しなかったことをアサートしてください。計画を表示しただけではドライランの証明にはなりません。

## パフォーマンステスト {#performance-testing}

### コマンドパフォーマンスのテスト {#testing-command-performance}

分離されたベンチマーク環境で `performance.now()` を使用して繰り返し実行を計測します。並列実行されるユニットテストスイート内で厳格な実時間（wall-clock）しきい値を設けることは避けてください。

### メモリ使用量のテスト {#memory-usage-testing}

持続的なワークロード全体でメモリを追跡し、保持されているリソースを比較する前にクリーンアップの完了を待機（`await`）してください。`process.memoryUsage()` の 1 回の差分だけではメモリリークの証明にはなりません。

## テストカバレッジ {#test-coverage}

### カバレッジ要件 {#coverage-requirements}

成功、不正入力の拒否、コマンド失敗、キャンセルを網羅します。トランスポートテストでは、正確なターゲット選択、ストリームの完了、および所有リソースのクリーンアップも必要です。

### カバレッジレポート {#coverage-reports}

```bash
npm install --save-dev @vitest/coverage-v8
npx vitest run --coverage
```

### カバレッジ設定 {#coverage-configuration}

インストール済みの Vitest と互換性のあるカバレッジプロバイダーバージョンを使用してください。ユニットテストのカバレッジは、実際の SSH、Docker、または Kubernetes の動作に関する検証証拠とは分けて管理してください。

## ベストプラクティス {#best-practices}

### テストの構成 {#test-organization}

フィクスチャは各テスト実行ごとにプライベートに保ち、すべてのプロセス所有者が終了を待機するようにします。内部コードを呼び出すだけでなく、標準の公開パスも少なくとも 1 回はテストしてください。

### テストデータ {#test-data}

合成された認証情報と小さなフィクスチャを使用します。クリーンアップテストで本番のデータベース、シークレット、コンテナ名を絶対に再利用しないでください。

### 非同期テスト {#async-testing}

すべての操作とクリーンアップの Promise を `await` します。ストリームや長時間実行プロセスに対する拒否ハンドリングは、無関係な操作が完了するのを待たずに即座にアタッチしてください。

## 一般的なテストパターン {#common-testing-patterns}

### パラメータ化テスト {#parameterized-tests}

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it.each(['fixture-one', 'fixture_two'])('accepts fixture %s', name => {
  expect(() => validateShellName(name, 'container')).not.toThrow();
});
```

### スナップショットテスト {#snapshot-testing}

ユーザーが視認する安定した計画出力やヘルプテキストをスナップショットします。ランダムな ID、タイムスタンプ、シークレットは除外し、重要なステータスやターゲットフィールドは直接アサートしてください。

### スパイとモックのパターン {#spy-and-mock-patterns}

各テストの後に Vitest のスパイを復元します。モックを使用して統合境界を検証し、その背後にある実際の動作については実際の CLI またはトランスポートテストを残してください。

## トラブルシューティング {#troubleshooting}

### 一般的な問題 {#common-issues}

- `describe` や `it` が未定義になる：テストファイル内で `vitest` からインポートしてください。
- フィクスチャが見つからない：Docker が利用可能か、またランナーのスキップ理由を確認してください。
- スイートがハングする：未待機（unawaited）のストリーム、子プロセス、クリーンアップ Promise を確認してください。
- `@xec-sh/testing` がランナー外でインポートされた：Vitest を使用してファイルを実行してください。

### デバッグ戦略 {#debug-strategies}

```bash
npx vitest run test/command.test.ts --reporter=verbose
```

## 関連トピック {#related-topics}

- [コマンドの作成](./creating-commands.md)
- [コマンド構造](./command-structure.md)
- [CLI リファレンス](../cli-reference.md)
