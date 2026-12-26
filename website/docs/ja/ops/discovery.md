---
sidebar_position: 6
sidebar_label: "検出"
title: "インフラストラクチャの検出"
description: "Docker コンテナ、Kubernetes Pod、および TCP ターゲットの有界な非同期検出"
slug: "/ja/docs/ops/discovery"
locale: "ja"
canonicalId: "ops/discovery"
canonicalSha256: "c6dcf5c0891e3233"
---

# インフラストラクチャの検出 {#infrastructure-discovery}

`Discovery` は構成されたソースを読み取り、型付きのターゲット記述を返します。リテラルな引数ベクターを使用して、共通の Xec 実行エンジン経由でローカルの Docker および kubectl コマンドを実行します。リソースのデプロイや、後続コマンド向けのターゲットの自動選択は行いません。

## 使用方法 {#usage}

```typescript
import { Discovery } from '@xec-sh/ops';

const targets = await Discovery.create()
  .docker({ label: 'env=prod', status: 'running' })
  .kubernetes({ namespace: 'production', label: 'app=web', context: 'production' })
  .scan({ timeout: 30_000 });
console.log(targets);
```

## ソース {#sources}

### Docker {#docker}

オプションは `label`、`name`、`status`（`running`、`exited`、または `all`）、および `network` です。これらは個別の Docker フィルター引数になります。`exited` または `all` のコンテナを要求すると、停止中のコンテナもクエリに含まれます。

```typescript
import { Discovery } from '@xec-sh/ops';

const containers = await Discovery.create()
  .docker({ status: 'exited', label: 'managed-by=xec' })
  .scan();
console.log(containers.map(target => target.container));
```

### Kubernetes {#kubernetes}

オプションは `namespace`、`label`、`fieldSelector`、および `context` です。Discovery は Pod 一覧のレスポンスをパースし、名前空間、Pod ID、ラベル、フェーズ、ノード、およびコンテナ名を保持します。不正な形式のレスポンスは空のクラスタではなくエラーとして扱われます。

```typescript
import { Discovery } from '@xec-sh/ops';

const pods = await Discovery.create().kubernetes({
  namespace: 'production', context: 'prod-cluster',
  label: 'app=api', fieldSelector: 'status.phase=Running',
}).scan();
console.log(pods);
```

### SSH {#ssh}

`ssh({ hosts, port, timeout })` は、明示的に指定された各ホストへの TCP 接続性を調査します。デフォルトのポートは 22、ホストごとのタイムアウトは 2 秒です。CIDR 範囲の展開、SSH ハンドシェイクの実行、認証、またはホストキーの検証は行いません。したがって、検出に成功しても SSH コマンドが承認されることは証明されません。

```typescript
import { Discovery } from '@xec-sh/ops';

const hosts = await Discovery.create()
  .ssh({ hosts: ['10.0.1.1', '10.0.1.2'], port: 22, timeout: 2000 })
  .scan({ timeout: 10_000 });
console.log(hosts);
```

### カスタム {#custom}

カスタムソースは操作のキャンセルシグナルを受け取り、`DiscoveredTarget[]` を返します。返却する前に作業とクリーンアップを完了する必要があります。

```typescript
import { Discovery, type DiscoveredTarget } from '@xec-sh/ops';

const discovery = Discovery.create().custom('inventory', async signal => {
  const response = await fetch('https://inventory.example.com/targets', { signal });
  if (!response.ok) { await response.body?.cancel(); throw new Error(`Inventory HTTP ${response.status}`); }
  const records = await response.json() as Array<{ id: string; host: string }>;
  return records.map((record): DiscoveredTarget => ({ id: record.id, type: 'custom', host: record.host }));
});
console.log(await discovery.scan());
```

## グループ化された結果 {#grouped-results}

```typescript
import { Discovery } from '@xec-sh/ops';

const grouped = await Discovery.create().docker({ status: 'running' }).scanGrouped();
console.log(grouped.docker ?? []);
```

## キャンセルと失敗 {#cancellation-and-failures}

`scan` および `scanGrouped` は `timeout`（デフォルト 30 秒）、`signal`、`env`、および `cwd` を受け付けます。`env` によって特定のツールインストールを選択でき、Kubernetes の `context` によってクラスタを明示的に選択できます。コマンドとソケットは操作が返る前に完了します。

ソースは並行して実行されます。いずれかのソースが失敗した場合、Discovery は開始されたすべてのソースの完了を待ってから reject します。エラーの原因を確認してください。空の結果で成功した場合は、クエリされたソースに一致するターゲットがなかったことを意味します。存在しないバイナリ、権限エラー、ゼロ以外のコマンド終了、または不正な JSON が隠蔽されることはなくなりました。カスタムソースは渡されたシグナルと協調して動作する必要があります。

## ターゲット構造 {#target-structure}

すべてのターゲットには `id` と `type`（`docker`、`kubernetes`、`ssh`、または `custom`）が含まれます。ソースに応じて `host`、`port`、`container`、`pod`、`namespace`、`labels`、および `meta` も含まれる場合があります。ラベルを含むプロトコル値はそのまま保持され、エラーや診断イベントは別途サニタイズされます。
