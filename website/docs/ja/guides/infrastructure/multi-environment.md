---
sidebar_position: 3
title: "マルチ環境での作業"
description: "ローカル、SSH、Docker、Kubernetes ターゲット間で型付きステップを共有します"
slug: "/ja/docs/guides/infrastructure/multi-environment"
locale: "ja"
canonicalId: "guides/infrastructure/multi-environment"
canonicalSha256: "21625d0d71af98a5"
---

# マルチ環境での作業 {#working-across-environments}

Xec は、ローカルプロセス、SSH ホスト、Docker コンテナ、および Kubernetes Pod 全体で単一のコマンドインターフェースを使用します。コマンドステップを共有し、呼び出し元でそのターゲットを選択します。各例では、指定されたホスト、コンテナ、および Pod が既に存在し、呼び出し元がそれらにアクセスできることを前提としています。

## ステップはエンジンを受け取る関数 {#a-step-is-a-function-that-takes-an-engine}

共有ステップに必要なのは、呼び出し可能なコマンドインターフェースだけです。ターゲットコンテキストは、SSH 転送や Kubernetes ログなどの追加操作を公開します。

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

async function diskFree(target: CommandTarget): Promise<string> {
  return target`df -Pk /`.text();
}

await diskFree($);
await diskFree($.ssh('deploy@web-1'));
await diskFree($.docker('api'));
await diskFree($.k8s({ pod: 'api-pod', namespace: 'prod', context: 'production' }));
```

## 複数のターゲットに対する単一ステップの実行 {#running-one-step-against-many-targets}

`parallel` は宣言された同時実行数の上限で遅延コマンドを開始し、それらの結果を待機します。読み取り専用のフリートプローブにより、1 回の実行ですべてのターゲットを検査できます。

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2', 'web-3', 'web-4'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

console.log(`${outcome.succeeded.length} active, ${outcome.failed.length} failed`);
```

デフォルトの `stopOnError: false` では、reject されたコマンドと返された非ゼロ結果の両方が収集されます。`.nothrow()` を使用すると、失敗したコマンドの結果を検査用に保持できます。

### 失敗したターゲットの特定 {#naming-which-target-failed}

`results` は入力の順序を保持します。失敗には実行結果、またはコマンドが完了する前に発生したエラーが含まれる場合があります。

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, result] of outcome.results.entries()) {
  if (result instanceof Error) {
    console.error(hosts[index], result.message);
  } else if (!result.ok) {
    console.error(hosts[index], result.exitCode, result.stderr);
  }
}
```

### 最初の異常ターゲットでの停止 {#stopping-at-the-first-bad-target}

順次ロールアウトには、同時実行数 1 で `stopOnError` を使用してください。既に開始されたコマンドは完了まで待機されます。上限によって開始タイミングを制御できるよう、入力コマンドは遅延評価のままにしておいてください。

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const rollout = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`).cd('/srv/app')`./deploy.sh`.nothrow()),
  { maxConcurrent: 1, stopOnError: true }
);

if (rollout.failed.length > 0) {
  throw new Error(`Stopped after ${rollout.succeeded.length} successful deployments`);
}
```

## 不安定なステップのリトライ {#retrying-a-flaky-step}

`retry` は `isRetryable` を使用してコマンド結果を分類します。この例では、選択された curl の失敗に対して読み取り専用の準備状態リクエストを繰り返します。リモートの結果が不明な SSH 接続断は、検査のために呼び出し元に伝播されます。

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
try {
  await retry(
    () => web`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`,
    {
      maxRetries: 5,
      initialDelay: 500,
      maxDelay: 4000,
      isRetryable: result => [7, 22, 28].includes(result.exitCode),
    }
  );
} catch (error) {
  if (error instanceof RetryError) {
    console.error(`Readiness failed after ${error.attempts} attempts`);
    console.error(error.lastResult.stderr);
  }
  throw error;
}
```

状態を変更する操作については、再実行を決定する前に前回の試行の結果とそのべき等性コントラクトを確認してください。

## 相互に依存するステージ {#stages-that-depend-on-each-other}

短いスクリプトでは、`await` によって順序が明示的になります。SSH のパブリック転送メソッドは、そのターゲット設定と接続処理を共有します。

```typescript
import { $ } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
await $`npm ci`;
await $`npm run build`;
await web`mkdir -p /srv/app/candidate`;
await web.uploadDirectory('./dist', '/srv/app/candidate');
await web`test -f /srv/app/candidate/index.html`;
```

再利用可能なビルドグラフには、`dependsOn`、同時実行数、マトリックス、およびキャッシュ設定を備えた Xec タスクを使用してください。アプリケーションのデプロイには、共通のデプロイ操作を使用し、アプリケーションのヘルスチェックおよびロールバック手順を定義してください。[タスク設定](../../configuration/tasks/overview.md)、[デプロイ操作](../../ops/deploy.md)

## ターゲット間での設定の共有 {#sharing-configuration-between-targets}

設定済みのターゲットを一度作成し、それを必要とするステップに渡します。

```typescript
import { $ } from '@xec-sh/core';

export const web = (host: string) =>
  $.ssh(`deploy@${host}`).with({
    defaultCwd: '/srv/app',
    defaultEnv: { NODE_ENV: 'production' },
    timeout: '5m',
  });

console.log(await web('web-1')`node --version`.text());
```

`within()` は、その同時実行タスクを含め、非同期操作に対して設定をスコープ設定します。

```typescript
import { $, within } from '@xec-sh/core';

await within({ defaultEnv: { DEPLOY_ID: 'candidate-42' } }, async () => {
  await Promise.all([
    $`node -e 'console.log(process.env.DEPLOY_ID)'`,
    $`node --version`,
  ]);
});
```

## この仕組みでは提供されないもの {#what-this-does-not-give-you}

アプリケーション固有のリカバリーには、依然として宣言された手順とヘルスチェックが必要です。完了したコマンドが証明するのは、自身の終了ステータスのみです。ロールアウトを承認済みとして記録する前に、デプロイされたバージョンとサービス状態を検証してください。永続的なコントローラーは、独自のアプリケーションレジストリとリカバリーポリシーを所有しながら、これらのコマンド、タスク、およびデプロイ API の上に構築できます。
