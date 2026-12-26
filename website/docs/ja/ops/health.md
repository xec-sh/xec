---
sidebar_position: 5
sidebar_label: "ヘルスチェック"
title: "ヘルスチェックフレームワーク"
description: "明示的なキャンセルに対応した非同期 HTTP、TCP、コマンド、カスタムチェック"
slug: "/ja/docs/ops/health"
locale: "ja"
canonicalId: "ops/health"
canonicalSha256: "3c5364b479a33a79"
---

# ヘルスチェックフレームワーク {#health-check-framework}

`HealthChecker` は宣言された観測項目を評価し、各チェックの結果を返します。チェックはデフォルトで並行実行されます。`run({ sequential: true })` を指定すると宣言順に実行されます。

## 使い方 {#usage}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, timeout: 5000 })
  .tcp('db.example.com', 5432, { timeout: 3000 })
  .command({ command: 'docker', args: ['ps', '--format', '{{.Names}}'], shell: false }, { contains: 'api' })
  .run();
console.log(report.healthy, report.checks);
```

## チェックの種類 {#check-types}

### HTTP {#http}

`http(url, options)` はレスポンスステータスを `status` (デフォルトは 200) と比較します。オプションの `contains` を指定するとレスポンスボディも検査します。`method`、`headers`、`body` は fetch に渡されます。タイムアウトはレスポンスヘッダーおよびボディの読み取りを含み、デフォルトは 10 秒です。

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, contains: '"ok":true', timeout: 5000 })
  .run();
console.log(report.summary);
```

### TCP {#tcp}

`tcp(host, port, { timeout })` は TCP 接続を確立できるかどうかを報告します。サービスの認証やプロトコルの検証は行いません。チェックが完了する前にソケットは閉じられます。デフォルトのタイムアウトは 5 秒です。

### コマンド {#command}

`command(source, options)` は信頼できるシェルソース、またはリテラル `args` を持つコアの `Command` を受け取ります。このコマンドは共通の非同期 Xec 実行エンジンを使用します。デフォルトの期限は 10 秒です。

`exitCode` (デフォルトは 0) とオプションの `contains` の両方が一致する必要があります。非ゼロのステータスを期待値とすることはできますが、出力述語をバイパスすることはありません。キャンセルされたコマンドやシグナルで終了したコマンドは正常とはみなされません。述語は正確なプロトコル出力を読み取り、診断メッセージはサニタイズされた状態に保たれます。

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .command({ command: 'git', args: ['rev-parse', '--is-inside-work-tree'], shell: false }, {
    exitCode: 0, contains: 'true', timeout: 5000, cwd: process.cwd(),
  }).run();
console.log(report.healthy);
```

コマンドオプションでは `env`、`cwd`、`signal` も指定できます。設定やユーザー由来の値を含む場合は、文字列補間されたシェル文字列よりも引数ベクターを優先してください。

### カスタム {#custom}

カスタムチェックは boolean、またはそのメッセージを伴う正常結果を表す文字列を返します。また、実行時のオプションのキャンセルシグナルを受け取ります。カスタムの非同期処理はキャンセルに協調して動作する必要があります。

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .custom('version', async signal => {
    const response = await fetch('https://api.example.com/version', { signal });
    if (!response.ok) { await response.body?.cancel(); return false; }
    return (await response.text()).startsWith('1.');
  }).run({ signal: AbortSignal.timeout(5000) });
console.log(report.healthy);
```

## 正常になるまで待機 {#wait-until-healthy}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const checker = HealthChecker.create().tcp('127.0.0.1', 8080);
const report = await checker.waitUntilHealthy({ timeout: 60_000, interval: 1000 });
console.log(report.summary);
```

ポーリングでは、実行中のチェックやリトライ遅延を含めて 1 つの全体期限を使用します。期限経過後に無制限の追加チェックを行うことはありません。呼び出し元の `signal` はポーリングおよび実行中のコマンドをキャンセルします。キャンセルされた場合、通常の異常観測結果として偽装するのではなく、実行を拒否 (reject) します。

## レポート構造 {#report-structure}

レポートには `healthy`、`timestamp`、合計 `duration`、順序付きの `checks`、および正常・異常件数のサマリーが含まれます。各チェックは `name`、`healthy`、`duration`、および任意の `message` または `error` を持ちます。空のチェッカーには観測項目がないため、レポートを準備完了の根拠として扱う前に、レディネスポリシーで必要なチェックを宣言してください。
