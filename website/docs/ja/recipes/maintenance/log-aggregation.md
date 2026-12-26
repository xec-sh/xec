---
title: "ログ集約"
description: "Xec で設定されたターゲットを通じてログを検査・相関分析する"
slug: "/ja/docs/recipes/maintenance/log-aggregation"
locale: "ja"
canonicalId: "recipes/maintenance/log-aggregation"
canonicalSha256: "4000ad360e6f2b9f"
source_files:
  - apps/xec/src/commands/logs.ts
  - packages/ops/src/config/target-resolver.ts
---

# ログ集約 {#log-aggregation}

## 課題 {#problem}

インシデントはローカルファイル、SSH ホスト、Docker コンテナ、Kubernetes Pod にまたがることがあります。運用担当者には、デプロイスクリプト内にアプリケーションのロギングシステムを再構築することなく、明示的なソース選択と有用なタイムスタンプが必要です。

## 解決策 {#solution}

検査には Xec の `logs` コマンドを使用します。永続的な配信、保持、アラートは別途設定されたコレクターとストレージサービスが担います。ストリームを表示できたことは、すべてのレコードが永続ストレージに到達した証拠にはなりません。

## クイック例 {#quick-example}

```bash
xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps
xec logs containers.app --tail 100 --timestamps
xec logs pods.api --tail 100 --timestamps
```

## 完全なログ集約レシピ {#complete-log-aggregation-recipes}

### 設定 {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    web-1:
      type: ssh
      host: web-1.example.com
      user: observer
    web-2:
      type: ssh
      host: web-2.example.com
      user: observer
  containers:
    app:
      type: docker
      container: app-container
  pods:
    api:
      type: kubernetes
      pod: api-server
      namespace: production
      context: production-cluster
tasks:
  follow-logs:
    command: xec run scripts/follow-logs.ts
  setup-logging:
    command: xec run scripts/setup-logging.ts
```

ターゲットの認証情報と読み取り権限は別途プロビジョニングしてください。Docker および Kubernetes のログコマンドは、対応するクライアントを持つコントローラー上で実行され、ターゲットコンテナ内では実行されません。

### マルチソースログ集約 {#multi-source-log-aggregation}

範囲を限定したインシデントビューを取得するには、クォートされたターゲットパターンを使用します。

```bash
xec logs 'hosts.web-*' /var/log/app.log --tail 100 --aggregate --prefix
```

集約は認識されたタイムスタンプを並べ替えますが、時刻同期を捏造することはありません。認識できるタイムスタンプを持たない行は、元のソースに関連付けられたままになります。マルチターゲット検査では成功した出力を保持しつつ、選択されたいずれかのソースが失敗した場合はコマンドを失敗させます。完全なカバレッジを主張する前に、各ソースの診断情報を確認してください。

厳密なスクリプトの場合は、宣言されたソースごとに 1 つのコマンドを await します。単一ターゲットの失敗はコマンドを拒否します。

```typescript
// scripts/collect-logs.ts
await $`xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps`;
await $`xec logs containers.app --tail 100 --timestamps`;
await $`xec logs pods.api --tail 100 --timestamps`;
```

同じソースを追跡し続けるには、共有の実行ライフサイクルに 3 つの CLI プロセスすべてを所有させます。

```typescript
// scripts/follow-logs.ts
await $.parallel.all([
  $`xec logs hosts.web-1 /var/log/app.log --follow --prefix`,
  $`xec logs containers.app --follow --prefix`,
  $`xec logs pods.api --follow --prefix`
], { maxConcurrency: 3 });
```

### 集中ロギングスタックのセットアップ {#setup-centralized-logging-stack}

レビュー済みのデプロイ宣言をアプリケーション内に保持します。コレクターとストレージのイメージを固定し、リッスンアドレスを制限し、認証を設定し、ヘルスチェックと永続ボリュームをそこで定義します。Xec はその宣言を起動して検証します。

```typescript
// scripts/setup-logging.ts
await $`docker compose -f observability/compose.yaml config --quiet`;
await $`docker compose -f observability/compose.yaml up -d --wait --wait-timeout 120`;
// This project-owned command sends a unique probe and verifies it in the store.
await $`npm run verify:log-delivery`;
```

`up --wait` は宣言されたコンテナヘルスチェックを検証します。エンドツーエンドの取り込みを確立できるのはアプリケーションの配信プローブのみです。Xec によって ELK や Loki の設定が暗黙的に生成されることはありません。

### ログ分析とアラート {#log-analysis-and-alerting}

すでに取得済みのアプリケーション NDJSON ファイルについては、カウントする前に各レコードを検証してください。この例では件数のみを報告し、機密性の高い可能性のあるログメッセージを別サービスへ転送しません。

```typescript
// scripts/analyze-logs.ts
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

const file = args[0];
if (!file) throw new Error('Pass an application NDJSON log file');
const input = createReadStream(file, { encoding: 'utf8' });
const lines = createInterface({ input, crlfDelay: Infinity });
const counts = new Map<string, number>();
let records = 0;
try {
  for await (const line of lines) {
    if (!line.trim()) continue;
    const record: unknown = JSON.parse(line);
    if (!record || typeof record !== 'object' || !('level' in record) || typeof record.level !== 'string') {
      throw new Error(`Invalid structured record after ${records} accepted records`);
    }
    counts.set(record.level, (counts.get(record.level) ?? 0) + 1);
    records++;
  }
} finally {
  lines.close();
  input.destroy();
}
console.log(JSON.stringify({ records, counts: Object.fromEntries(counts) }));
```

アラートのしきい値、通知用認証情報、重複排除は監視システムに属します。不正な形式のファイルがあった場合、観測されたエラー件数を暗黙的に減らすのではなく、この分析を失敗させます。

## 使用例 {#usage-examples}

```bash
xec logs hosts.web-1 /var/log/app.log --grep ERROR --context 3
xec logs pods.api --previous --tail 100
xec follow-logs
xec run scripts/analyze-logs.ts .observations/app.ndjson
```

## ベストプラクティス {#best-practices}

- ソース、タイムスタンプ、相関 ID を含む構造化アプリケーションレコードを使用する。
- イベントのタイムスタンプと取り込み時刻を区別し、時刻の不確実性を記録する。
- 保持ポリシーやマスキングポリシーは、アドホックなシェルクリーンアップではなくコレクター・ストア側に置く。
- ロギングデプロイを受け入れる前に、一意のプローブを用いて配信を検証する。
- インシデントクエリの範囲を制限し、ログの読み取りアクセスを制限する。

## トラブルシューティング {#troubleshooting}

### ログ量が多い場合 {#high-log-volume}

コレクターのバックプレッシャー、取り込み遅延、ディスク使用量を検査してください。サポートされている設定を通じてアプリケーションのログレベルを変更してください。実行中のライターがまだ所有しているファイルを圧縮したり削除したりしないでください。

```bash
docker compose -f observability/compose.yaml ps
docker compose -f observability/compose.yaml logs --tail 100
```

### ログが欠落している場合 {#missing-logs}

まず特定の 1 つのソースを確認し、次にコレクター、最後にストレージクエリを確認してください。失敗したソース、不正なタイムスタンプ、および空の成功クエリは異なる観測結果です。インシデントレポートではその区別を維持してください。

## 関連トピック {#related-topics}

- [ヘルスチェック](health-checks.md)
- [バックアップとリストア](backup-restore.md)
- [GitHub Actions 統合](../integration/github-actions.md)
