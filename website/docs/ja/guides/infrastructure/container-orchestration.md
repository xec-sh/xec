---
sidebar_position: 2
title: "コンテナオーケストレーション"
description: "Xec を通じて Docker サービスと Kubernetes ワークロードを管理する"
slug: "/ja/docs/guides/infrastructure/container-orchestration"
locale: "ja"
canonicalId: "guides/infrastructure/container-orchestration"
canonicalSha256: "8d6935488d524f93"
---

# コンテナオーケストレーション {#container-orchestration}

## 課題 {#problem}

コンテナのデプロイでは、アーティファクトの選択、サービスのライフサイクル、およびアプリケーションのレディネス（準備完了状態）を組み合わせる必要があります。Xec は共有のコマンド API および Docker サービス API を提供しており、スクリプトでこれらの操作を明示的に保ちつつ結果を検証できるようにします。

## 前提条件 {#prerequisites}

- Xec CLI とその公開パッケージ
- Docker の例を実行するための稼働中の Docker デーモン
- Kubernetes の例を実行するための `kubectl` と認可された kubeconfig
- 例に適合するアプリケーションイメージ、マニフェスト、およびヘルスチェック

## 解決策 {#solution}

### ステップ 1: Docker コンテナ管理 {#step-1-docker-container-management}

公開されている流暢な（fluent）API で候補コンテナを宣言します。一意な名前を付け、起動前にアプリケーションのヘルスチェックを設定してください。この例では、イメージがポート 3000 で HTTP を提供し、`fetch` をサポートする Node.js を含んでいることを想定しています。

```typescript
import { $ } from '@xec-sh/core';

const candidate = $.docker().ephemeral('registry.example.com/myapp:1.2.3')
  .name('myapp-candidate')
  .autoRemove(false)
  .ports(['127.0.0.1:8081:3000'])
  .env({ NODE_ENV: 'production' })
  .command(['node', 'dist/index.js'])
  .healthcheck(
    'node -e "fetch(\'http://127.0.0.1:3000/health\').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"',
    { interval: '5s', timeout: '3s', retries: 3 }
  );

await candidate.start();
await candidate.waitForReady(60_000);
const status = await candidate.status();
if (!status.running || status.healthy !== true) throw new Error('Candidate is not ready');
console.log(status.containers);
```

候補コンテナがレディネスチェックに合格し、宣言されたトラフィック切り替えが成功するまで、アクティブなサービスは維持してください。同じライフサイクルインターフェースを通じて既存のサービスを検査または制御するには、`$.docker().container(name)` を使用します。

### ステップ 2: Docker Compose ワークフロー {#step-2-docker-compose-workflows}

Compose ファイルはサービスの依存関係、ボリューム、およびヘルスチェックを管理します。ビルド、起動、コマンド実行、ログ取得全体を通して一貫した 1 つのプロジェクト名を指定してください。

```typescript
import { $, retry } from '@xec-sh/core';

const compose = $.docker().compose('compose.yaml').withProject('myproject');
await compose.build();
await compose.up();
await retry(() => compose.exec('database', 'pg_isready -U postgres'), {
  maxRetries: 15,
  initialDelay: 1000,
  maxDelay: 1000,
  isRetryable: result => result.exitCode === 1 || result.exitCode === 2,
});
await compose.exec('app', 'npm run migrate');
await compose.exec('app', 'curl --fail --silent --show-error --max-time 5 http://localhost:3000/health');
console.log(await compose.ps());
```

レディネスコマンドはサービス自体をテストします。`compose ps` に名前が表示されているだけでは、準備完了状態もデプロイされたアプリケーションバージョンも証明されません。ブルーグリーンデプロイでは、それぞれに専用の Compose プロジェクトを与え、候補を検証したうえでアプリケーションの設定済みルーターを通じてトラフィックを切り替えてください。

### ステップ 3: Kubernetes デプロイ {#step-3-kubernetes-deployments}

コンテキストと名前空間を明示し、共有のコマンドエンジン経由でクラスター操作を実行します。`$.k8s()` は Pod 実行、ファイル転送、ログ取得、ポートフォワーディングを提供します。

```typescript
import { $ } from '@xec-sh/core';

const cluster = ['--context', 'staging', '--namespace', 'myapp'];
await $.exec('kubectl', {
  args: [...cluster, 'apply', '-f', 'k8s/staging/'],
  shell: false,
  timeout: '2m',
});
await $.exec('kubectl', {
  args: [...cluster, 'rollout', 'status', 'deployment/myapp', '--timeout=120s'],
  shell: false,
  timeout: '130s',
});
const pods = await $.exec('kubectl', {
  args: [...cluster, 'get', 'pods', '-l', 'app=myapp', '-o', 'json'],
  shell: false,
}).json<{ items: { metadata: { name: string } }[] }>();
if (pods.items.length === 0) throw new Error('Deployment has no matching pods');
for (const pod of pods.items) {
  const target = $.k8s({ pod: pod.metadata.name, namespace: 'myapp', context: 'staging' });
  await target`node --version`;
}
```

readinessProbe および livenessProbe はバージョン管理されたマニフェスト内に記述します。また、ロールアウトが完了した際も、前のバージョンを廃止する前にアプリケーションの受け入れチェックに合格する必要があります。

### ステップ 4: ハイブリッドオーケストレーション {#step-4-hybrid-orchestration}

共有プローブはローカルの Docker ターゲットと Kubernetes ターゲットの両方で動作できます。失敗したワークロードをオペレーターが特定できるよう、結果にはターゲット識別子を保持してください。

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = [
  { name: 'local/myapp', exec: $.docker('myapp') },
  { name: 'staging/myapp-0', exec: $.k8s({ pod: 'myapp-0', namespace: 'myapp', context: 'staging' }) },
];
const result = await parallel(
  targets.map(target => target.exec`curl --fail --silent --show-error --max-time 5 http://localhost:3000/health`.nothrow()),
  { maxConcurrent: 2 }
);
for (const [index, observation] of result.results.entries()) {
  console.log(targets[index]?.name, observation instanceof Error ? observation.message : observation.exitCode);
}
if (result.failed.length) throw new AggregateError(result.failed, 'Workload checks failed');
```

周辺のビルドグラフには Xec タスクを、アプリケーション固有の有効化やロールバックにはデプロイフックを使用してください。[タスク](../../configuration/tasks/overview.md)、[デプロイ操作](../../ops/deploy.md)

### ステップ 5: コンテナレジストリ管理 {#step-5-container-registry-management}

スコープが限定されたレジストリ認証情報は標準入力経由で渡してください。公開前にイメージを検証し、リリースの記録とともにそのダイジェストを保持してください。

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const registry = 'registry.example.com';
const image = `${registry}/myapp:1.2.3`;
const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');
await $.exec('docker', {
  args: ['login', registry, '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
});
await $.docker().build('.', image).execute();
await $`trivy image --exit-code 1 --severity CRITICAL ${image}`;
await $.docker().run`push ${image}`;
console.log(await $.docker().run`image inspect ${image} --format '{{json .RepoDigests}}'`.text());
```

アクティブなリリースとロールバック参照を基準にレジストリのリテンションを設定してください。イメージの廃止は新しいイメージを公開する操作とは別に行います。

## ベストプラクティス {#best-practices}

- イメージバージョンを固定し、レジストリのダイジェストを記録する。
- 各ワークロードにリソース制限とレディネスチェックを宣言する。
- 外部アクセスが不要な場合は、ローカルのテストポートをループバックにバインドする。
- Kubernetes のコンテキストと名前空間を明示的に保つ。
- 受け入れが完了するまで前のリリースを保持する。
- 変更操作を再試行する前に、コマンドの失敗内容と部分的な結果を検査する。

## よくある落とし穴 {#common-pitfalls}

`unhealthy` という状態には `healthy` という文字列が含まれています。構造化されたヘルス値を厳密に比較するか、fluent サービスの `status()` と `waitForReady()` を使用してください。アプリケーションのレディネスはプロセスの存在確認とは切り離して扱ってください。

## トラブルシューティング {#troubleshooting}

### 問題: コンテナが起動に失敗する {#issue-container-fails-to-start}

```typescript
import { $ } from '@xec-sh/core';

const container = $.docker().container('myapp-candidate');
console.log(await container.logs({ tail: 50 }));
console.log(await container.status());
```

### 問題: Pod が Pending のまま進まない {#issue-pod-stuck-in-pending}

```bash
kubectl --context staging -n myapp describe pod myapp-0
kubectl --context staging -n myapp get events --sort-by=.lastTimestamp
kubectl --context staging -n myapp get pvc
```

### 問題: イメージのプルエラー {#issue-image-pull-errors}

```typescript
import { $ } from '@xec-sh/core';

const image = 'registry.example.com/myapp:1.2.3';
await $.docker().pull(image);
await $`kubectl --context staging -n myapp describe pod myapp-0`;
```

Pod のイベントと設定されている imagePullSecret の参照を確認してください。認証情報の内容が診断出力に含まれないようにしてください。

### 問題: サービスディスカバリが失敗する {#issue-service-discovery-failing}

```bash
kubectl --context staging -n myapp get services
kubectl --context staging -n myapp get endpointslices
kubectl --context staging -n myapp get networkpolicies
```

## 関連ガイド {#related-guides}

- [サーバー管理](./server-management.md)
- [複数環境での作業](./multi-environment.md)
- [エラーハンドリング](../advanced/error-handling.md)
