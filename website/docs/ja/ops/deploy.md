---
sidebar_position: 2
sidebar_label: "デプロイ"
title: "デプロイエンジン"
description: "明示的なデプロイフック、ターゲットの同時実行、検証、およびリカバリ"
slug: "/ja/docs/ops/deploy"
locale: "ja"
canonicalId: "ops/deploy"
canonicalSha256: "e05bd0ee7d6358a1"
---

# デプロイエンジン {#deployment-engine}

`Deployer` はターゲット識別子のリストに対してフックを調整します。フックはデプロイおよびあらゆるトラフィック切り替えを実行します。ターゲット名だけでは SSH 接続は選択されません。その `Command` が明示的にアダプターを指定しない限り、`ctx.exec` はローカルで実行されます。

## 基本的な使い方 {#basic-usage}

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com', 'web-2.example.com'],
  strategy: 'rolling', maxConcurrent: 1, abortOnFirstFailure: true,
  timeout: 120_000,
  hooks: {
    deploy: async ctx => {
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.version],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
    rollback: async ctx => {
      if (!ctx.previousVersion) throw new Error('No previous version recorded');
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.previousVersion],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
  },
});

const result = await deployer.deploy('v1.2.3');
console.log(result.success, result.targets);
```

この例の `deployctl` はアプリケーション独自のデプロイコマンドです。Xec はトランスポート、キャンセル、実行結果を所有し、アプリケーションはリリースをアクティブにする方法を定義します。

## 戦略 {#strategies}

| 戦略 | スケジューリング |
| --- | --- |
| `rolling` | 最大 `maxConcurrent` 個のターゲット。デフォルトの上限は 1 です。 |
| `canary` | まず最初のターゲットを 1 回デプロイして検証し、その後残りのターゲットに順次展開します。 |
| `all-at-once` | すべてのターゲットを同時に開始します。 |
| `blue-green` | 同様の同時実行フックスケジューリング。プロビジョニングとトラフィック切り替えは引き続きフック側の明示的な責務です。 |

`strategy` は必須です。`abortOnFirstFailure` を指定すると、ローリングスケジューリングは失敗後に新しいターゲットの受け入れを停止しますが、すでに実行中のすべてのターゲットの完了は待機します。試行されなかったターゲットは `skipped: true` および `success: false` として記録されます。

## ヘルスチェック {#health-checks}

カスタムの `verify` フックが置き換えない限り、設定されたヘルスチェックはデプロイフックの後に実行されます。URL とコマンドの両方が指定されている場合は、両方が合格する必要があります。`retries` は試行回数をカウントし、`interval` は失敗した試行間の遅延時間です。

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com'], strategy: 'rolling',
  healthCheck: { url: 'https://{{target}}/health', timeout: 5000, retries: 3, interval: 1000 },
  hooks: {
    deploy: async ctx => {
      await ctx.exec`deployment-tool --target ${ctx.target} --version ${ctx.version}`;
    },
  },
});
console.log(await deployer.deploy('v1.2.3'));
```

`healthCheck.command` は信頼されたローカルシェルソースです。クォートされていない `{{target}}` プレースホルダーは、シェルクォートされた引数に置き換えられます。このプレースホルダーを追加のシェルクォートで囲まないでください。より複雑なチェックには、`verify` と通常の `ctx.exec` テンプレートまたはリテラル引数ベクターを優先して使用してください。

## フック {#hooks}

| フック | タイミング |
| --- | --- |
| `beforeDeploy` | ターゲットのデプロイ前。 |
| `deploy` | 必須のデプロイアクション。 |
| `verify` | オプションの検証。false を返すとターゲットは失敗します。 |
| `afterDeploy` | 検証成功後。 |
| `rollback` | ターゲットの失敗後に行う明示的なリカバリ。 |
| `onError` | リカバリ完了後のエラーハンドリング。 |

コンテキストには `target`、`version`、`previousVersion`、`attempt`、`signal`、`exec`、`healthCheck()`、`log()` が含まれます。テンプレートは置換されたデータをエスケープします。文字列コマンドは信頼されたシェルソースとして引き続きサポートされます。どちらの形式もコアの `ExecutionResult` の Promise を返し、予期しない非ゼロ終了時には拒否されます。

開始されたすべての `ctx.exec` コマンドは、フック操作が完了する前にジョインされます。予想される非ゼロ結果には `throwOnNonZeroExit: false` を指定した `Command` を使用してください。デプロイ設定の `env` と `cwd` はローカルのフックコマンドに適用されます。

## ロールバック {#rollback}

ターゲットが失敗すると、元の操作が完了した後にのみ、設定されたロールバックフックが呼び出されます。リカバリには新しい期限付きキャンセルスコープが渡されます。`rolledBack: true` はそのフックが正常に完了したことを意味し、`rollbackError` と `handlerError` はリカバリまたはエラーハンドラーの失敗を公開します。

明示的な `deployer.rollback()` メソッドは、デプロイフックを通じて最後の既知の正常な（known-good）バージョンを再デプロイします。デプロイ成功後であればその前の成功バージョンが、デプロイ失敗後であれば最後の成功バージョンが対象となります。バージョン履歴はメモリ内に保持されるため、初回のデプロイが失敗した場合には復元可能な既知の正常バージョンは存在しません。

## 結果 {#result}

`success` はすべてのターゲットで成功した結果を得る必要があります。`targets` は設定された順序を保持し、エラー、所要時間、およびリカバリフィールドを含みます。`summary` は合計ターゲット数、成功ターゲット数、失敗数、および成功したロールバックフック数を集計します。

## キャンセル {#cancellation}

`deploy(version, { signal })` および `rollback({ signal })` は `AbortSignal` を受け付けます。コアコマンドはキャンセルとターゲットごとの期限（`timeout`、デフォルト 5 分）を継承します。カスタムフックは非同期処理に `ctx.signal` を渡す必要があります。操作はフックのクリーンアップとネイティブコマンドの完了を待機するため、それらが実行中のまま成功を返すことはありません。
