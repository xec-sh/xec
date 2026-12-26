---
sidebar_position: 1
title: "ターゲットの概要"
description: "ローカルシェル、SSH ホスト、Docker コンテナ、Kubernetes Pod にわたる単一の実行 API"
slug: "/ja/docs/targets/overview"
locale: "ja"
canonicalId: "targets/overview"
canonicalSha256: "9d21a91d024815f6"
---

# ターゲットの概要 {#targets-overview}

ターゲット（target）とはコマンドが実行される場所のことです。Xec にはローカルマシン、SSH ホスト、Docker コンテナ、Kubernetes Pod の 4 つが組み込まれています。4 つすべてが同じテンプレートリテラル API の背後に配置されているため、実行場所が変わってもコマンドを実行するコードは変わりません。

```typescript
import { $ } from '@xec-sh/core';

await $`uptime`;                          // local machine
await $.ssh('deploy@web-1')`uptime`;      // SSH host
await $.docker('my-app')`uptime`;         // Docker container
await $.k8s('prod/api-7d9f')`uptime`;     // Kubernetes pod
```

各ターゲットは `@xec-sh/core` 内のアダプターとして実装されています。アダプターは遅延ロードされるため、Kubernetes に一切触れないスクリプトが Kubernetes アダプターの読み込みコストを払うことはありません。

## 4 つのターゲット {#the-four-targets}

### [ローカル](./local/overview.md) {#local}

デフォルトのターゲットです。Node、Bun、Deno で共通の `node:child_process` API を通じてスクリプトを実行しているマシン上でコマンドを実行するため、設定は不要です。このセクションでは、ローカル実行における[シェルの選択](./local/shell-config.md)や[トラブルシューティング](./local/troubleshooting.md)を扱います。

### [SSH](./ssh/overview.md) {#ssh}

`@xec-sh/ssh` が管理するプールされた接続越しに、リモートホスト上でコマンドを実行します。このセクションでは、多数ホストにわたる[接続設定](./ssh/connection-config.md)、[認証](./ssh/authentication.md)、[sudo とセキュリティ](./ssh/sudo-security.md)、[トンネリング](./ssh/tunneling.md)、および[バッチ操作](./ssh/batch-operations.md)を扱います。

### [Docker](./docker/overview.md) {#docker}

ローカルの `docker` CLI を呼び出すことでコンテナ内でコマンドを実行します。実行中のコンテナへの `exec` と、イメージから起動するエフェメラルな `run` の両方に対応しています。このセクションでは、[コンテナライフサイクル API](./docker/container-lifecycle.md)、[Compose 統合](./docker/compose-integration.md)、[ボリューム](./docker/volume-management.md)、および[ネットワーキング](./docker/networking.md)を扱います。

### [Kubernetes](./kubernetes/overview.md) {#kubernetes}

namespace、コンテナ、kubeconfig コンテキストを指定して `kubectl exec` 経由で Pod 内でコマンドを実行します。このセクションでは、[Pod 実行](./kubernetes/pod-execution.md)、[マルチコンテナ Pod](./kubernetes/multi-container.md)、[ポートフォワーディング](./kubernetes/port-forwarding.md)、[ログストリーミング](./kubernetes/log-streaming.md)、および[ファイル操作](./kubernetes/file-operations.md)を扱います。

## ターゲット間で共通していること {#what-stays-the-same-across-targets}

どのターゲットも同一の `ExecutionResult`（`stdout`、`stderr`、`exitCode`、`ok`）を返し、明示的にオプトアウトしない限り失敗時の例外スローも同じように動作します：

```typescript
const result = await $.ssh('deploy@web-1')`systemctl is-active nginx`.nothrow();
if (!result.ok) {
  console.error(`nginx is not active: ${result.stderr.trim()}`);
}
```

すべてのターゲットコンテキストは、コマンド実行前に同じチェーン可能な設定メソッドを受け付けます：

```typescript
const app = $.docker('my-app')
  .cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30000);

await app`npm run build`;
```

テンプレートに展開された値は、どのアダプターでもターゲットのシェルに合わせてエスケープされます。`$.transfer.copy` はローカル、SSH、Docker ターゲット間でファイルを移動します（Kubernetes には `kubectl cp` 上に構築された独自の[ファイル操作](./kubernetes/file-operations.md)があります）。インターフェースが統一されているため、エンジンを引数に取る関数は 4 つのうちどのターゲットに対しても変更なしで動作します。[複数環境での作業](../guides/infrastructure/multi-environment.md)ではまさにこの特性を活かし、マルチホストへのロールアウト、リトライ、ターゲットをまたいだパイプラインについて解説しています。

## CLI におけるターゲット {#targets-in-the-cli}

スクリプトでは上記のようにコード内でターゲットを選択します。CLI では `.xec/config.yaml` からターゲットを選択し、そこに名前付きターゲットとして接続詳細を定義します：

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
  containers:
    app:
      container: my-app
```

```bash
xec on hosts.production "systemctl status nginx"   # SSH host
xec in containers.app "npm test"                   # Docker container
```

すべてのターゲットタイプの完全な YAML スキーマについては、[ターゲットの設定](../configuration/targets/overview.md)を参照してください。
