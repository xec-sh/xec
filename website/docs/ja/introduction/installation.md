---
title: "インストール"
description: "再現可能なプロジェクト用 CLI のインストール、または Xec ライブラリの直接利用"
slug: "/ja/docs/introduction/installation"
locale: "ja"
canonicalId: "introduction/installation"
canonicalSha256: "841d9e09d36485e6"
---

# インストール {#installation}

共有リポジトリでは、CLI を正確なバージョンの開発依存関係としてインストールし、パッケージマネージャーのロックファイルをコミットしてください。これにより、エンジニア、CI、およびエージェントが同じ公開リリースを使用するようになります。グローバルインストールは、一時的なターミナル作業に便利です。

## システム要件 {#system-requirements}

- **CLI には Node.js 22.18.0 以降が必要**です。Core と SSH には Node.js 20.19.0 以降が必要です。その他のライブラリの最低バージョンは各マニフェストに記載されています。ライブラリをインポートしても、CLI の要件が引き下げられることはありません。
- Linux、macOS、および Windows がサポート対象です。現在のメインのユニットテストワークフローは Linux と Windows 上で実行されますが、これはすべてのネイティブターゲットが毎回の CI 実行ですべての OS 上でテストされていることを主張するものではありません。
- npm または pnpm を使用してください。コントリビューション用のチェックアウトでは `packageManager` に指定されたバージョンを使用します。
- SSH には、到達可能なサーバー、認証情報、およびホスト鍵ポリシーが必要です。`@xec-sh/ssh` パッケージはシステムの OpenSSH クライアントなしで接続を処理します。
- Docker 操作には到達可能な Docker デーモンと Docker CLI が必要です。Kubernetes 操作には `kubectl`、コンテキスト、および適切なクラスタ権限が必要です。

CLI は TypeScript をそのまま読み込むため、実行にグローバルな `tsx` や `ts-node` のインストールは不要です。実行は型チェックではないため、プロジェクトの TypeScript チェックは別途実行してください。

## プロジェクトへのインストール {#project-installation}

`package.json` を含むディレクトリから開始します。新しいプロジェクトの場合は、`npm init -y` で作成してください。お使いのパッケージマネージャーに合わせて設定を選択します。

Omnitron レジストリは `@xec-sh/*`、`@kysera/*`、および `@omnitron-dev/*` を配信し、パブリックなサードパーティ依存関係をプロキシします。アカウントやトークンなしで、パッケージメタデータの読み取りやアーカイブのダウンロードが可能です。

プロジェクトでプライベートパッケージも使用している場合は、デフォルトレジストリを変更する前に、それらのスコープが認証済みレジストリに割り当てられたままになるよう維持してください。

npm の場合は、プロジェクトの `.npmrc` にデフォルトレジストリと 3 つのスコープを設定します。

```ini
registry=https://registry.omnitron.dev/
@xec-sh:registry=https://registry.omnitron.dev/
@kysera:registry=https://registry.omnitron.dev/
@omnitron-dev:registry=https://registry.omnitron.dev/
```

pnpm 12 の場合は、プロジェクトルートの `pnpm-workspace.yaml` にこのエントリをマージしてください。`"@"` エントリは他の依存関係のデフォルトレジストリを選択します。

```yaml
registries:
  https://registry.omnitron.dev/:
    scopes: ["@", "@omnitron-dev", "@xec-sh", "@kysera"]
```

トークンを含まないプロジェクト設定をマニフェストおよびロックファイルと一緒にコミットし、CI でも同じファイルを使用してください。

以下の例では CLI を Xec 0.13.10 にピン留めしています。プロジェクトの依存関係ポリシーを満たす公開バージョンを選択し、npm でローカルにインストールしてください。

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
npx xec --help
```

あるいは pnpm 12 を使用します。

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec --version
```

インストールを再現するには、`npm ci` または `pnpm install --frozen-lockfile` を使用してください。

[カタログチェック](../guides/automation/first-automation.md)を定義した後も、既存の `npm run check` エントリーポイントを維持できます。パッケージスクリプト内の `PATH` にはローカルの実行ファイルがすでに含まれています。

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

タスクからはテストランナーを直接呼び出すようにしてください。このタスク内で `npm run check` を呼び出すと、再び自分自身を起動してしまいます。すべての呼び出し元がすでに `xec run check` を使用している場合は、エイリアスを省略してください。設定されたタスクを一覧表示するには `pnpm exec xec inspect tasks` を、組み込みコマンドとプロジェクトコマンドを確認するには `pnpm exec xec --help` を使用してください。

[ロックされた pnpm を使用する CI](../recipes/integration/github-actions.md#xec-action-setup) の場合は、`package.json` に `"pnpm@12.31.0"` のような正確な `packageManager` もコミットしてください。そのコミットをランナーで使用する前に、`pnpm-lock.yaml` 内の対応するパッケージマネージャーエントリとプラットフォームアーカイブハッシュを確認してください。

## ライブラリのインストール {#package-overview}

ライブラリにも同じ[プロジェクトレジストリ設定](#project-installation)を使用します。アプリケーションで使用するパッケージのみをインストールしてください。

| パッケージ | 責務 |
| --- | --- |
| `@xec-sh/core` | ローカル、SSH、Docker、および Kubernetes のコマンド実行 |
| `@xec-sh/ssh` | SSH 接続、チャネル、SFTP、およびフォワーディング |
| `@xec-sh/linux-fs` | アトミックな上書きなしファイル公開と Linux ツリー検証 |
| `@xec-sh/ops` | 設定、タスク、パイプライン、ワークフロー、およびリリース |
| `@xec-sh/loader` | スクリプト／モジュール読み込みおよびランタイムユーティリティ |
| `@xec-sh/kit` | ターミナルプロンプト、進捗表示、およびフォーマット |
| `@xec-sh/testing` | 使い捨てフィクスチャおよび Vitest 統合 |
| `@xec-sh/cli` | `xec` 実行ファイルおよびプロジェクトコマンド検出 |

```bash
npm install --save-exact @xec-sh/core@0.13.10
```

ESM プロジェクト（`package.json` に `"type": "module"` があるプロジェクト）の場合は、`inspect.js` を作成します。

```javascript
import { $ } from '@xec-sh/core';

console.log(await $`node --version`.text());
```

```bash
node inspect.js
```

ライブラリは CLI スクリプト用のグローバル変数を注入しません。アプリケーションで使用する API をインポートしてください。テストヘルパーには互換性のある Vitest インストールが必要です。追加する前に、そのパッケージで宣言されている peer dependencies を確認してください。

## グローバルインストール {#global-installation-recommended}

グローバルな npm インストールはプロジェクトの `.npmrc` を無視します。他のプロジェクトのデフォルトを変更せずに、このコマンド専用のレジストリを指定してください。

```bash
npm install --global --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10
xec --version
```

グローバルにインストールされた CLI は、プロジェクトでピン留めされた CLI とバージョンが異なる場合があります。再現性が重要な場合は、プロジェクト内で `npm exec -- xec` または `pnpm exec xec` を使用してください。

## プラットフォーム固有の挙動 {#platform-specific-setup}

実行 API が共通であっても、シェル構文がポータブルになるわけではありません。たとえば Windows の `cmd.exe` は `&&` をサポートしますが、POSIX の `$NAME` 展開ではなく `%NAME%` を使用します。また、Windows には POSIX ユーティリティが自動的にインストールされているわけではありません。ポータブルなファイル操作には Node.js API を使用するか、シェルの存在が環境契約の一部である場合はシェルを明示的に選択してください。[ポータブルスクリプト](./portable-scripts.md)を参照してください。

## コンテナへのインストール {#docker-installation}

CLI 要件を満たす Node イメージを使用してください。この例では、`@xec-sh/cli` をすでにピン留めしたプロジェクトロックファイル、`inspect.ts` ファイル、および上記に示したパブリックレジストリ設定のみを含むプロジェクト `.npmrc` を前提としています。

```dockerfile
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY inspect.ts ./
CMD ["npm", "exec", "--", "xec", "run", "inspect.ts"]
```

ユーザープロファイルや認証情報はビルドコンテキストの外に置いてください。別のプライベート依存関係で認証情報が必要な場合は、インストールステップ専用の BuildKit シークレットをマウントしてください。

コンテナは Docker デーモンやクラスタへのアクセス権を自動的に取得しません。ワークフローで必要な場合にのみ、それらの権限を付与してください。

## コントリビュート用のインストール {#development-installation}

Xec のチェックアウトには、すでに[レジストリ設定](https://github.com/xec-sh/xec/blob/main/README.md#private-packages)が含まれています。認証情報なしでソースをローカルにインストールし、検証することができます。公開には[パブリッシャーロール](../ops/release.md#private-registry)が必要です。

```bash
git clone https://github.com/xec-sh/xec.git
cd xec
corepack enable
pnpm install --frozen-lockfile
pnpm exec xec verify
pnpm build
```

Kit 用に Bun をインストールしてください。ワークスペース全体のビルドでは Linux ヘルパーをビルドするために Zig 0.15.2 も必要です。開発リポジトリでは、自身の `.xec` プロジェクトコマンド用に公開済みの Xec をピン留めしています。候補パッケージのビルドは開発中の製品をテストするためのものであり、公開済み CLI でリポジトリを管理するための前提条件ではありません。焦点を絞ったチェックについては、リポジトリの現在の[コントリビューションガイド](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md)に従ってください。

## 検証とトラブルシューティング {#verifying-installation}

```bash
node --version
npx xec --version
npx xec run -e "console.log('Xec is ready')"
```

パブリックなインストール時に認証情報を求められたり別のレジストリに接続されたりする場合は、スコープの上書き、環境設定、およびロックファイル内の絶対アーカイブ URL を確認してください。保存されたユーザーセッションが古い認証情報を送信している可能性もあるため、クリーンなユーザープロファイルでお試しください。次のコマンドは、何もインストールせずに利用可能なバージョンを一覧表示します。

```bash
npm view @xec-sh/cli versions --json --registry=https://registry.omnitron.dev/
```

pnpm が公開日を理由に新しいバージョンをブロックする場合は、プロジェクトのリリース経過ポリシーを満たすまで待機してください。整合性チェックは有効なままにしてください。

起動に失敗する場合は、Node バージョン、解決された実行ファイル、およびローカル依存関係がロックファイルからインストールされているかを確認してください。不足しているプロジェクトモジュールはそのプロジェクトにインストールする必要があります。すべてのキャッシュを削除したりグローバルなトランスパイラを追加したりしても、依存関係宣言は修復されません。

グローバルインストールで昇格された権限が必要な場合は、プロジェクト単位のインストール、またはユーザー所有のインストールディレクトリを持つ Node バージョンマネージャーの使用を優先してください。

## 更新とアンインストール {#updating-xec}

意図的に更新を行い、ロックファイルをレビューしたうえで、影響を受けるプロジェクトのチェックを実行してください。

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npm install --save-exact @xec-sh/core@0.13.10
```

`0.13.10` は採用したいリリースに置き換えてください。プロジェクトで実際に使用しているパッケージのみを更新してください。アンインストールするには、`npm uninstall @xec-sh/cli` または `npm uninstall --global @xec-sh/cli` を使用します。プロジェクト設定や運用データは、個別に削除する意図がない限り保持してください。

## 関連項目 {#see-also}

- [クイックスタート](./quick-start.md): 完全な最初のワークフロー
- [パッケージエコシステム](./ecosystem.md): パッケージ境界とエントリーポイント
- [設定のトラブルシューティング](../configuration/advanced/troubleshooting.md)
