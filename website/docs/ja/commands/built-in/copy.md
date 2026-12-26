---
title: "copy"
description: "ターゲット間でファイルやディレクトリをコピーする"
slug: "/ja/docs/commands/built-in/copy"
locale: "ja"
canonicalId: "commands/built-in/copy"
canonicalSha256: "5b38083cf450e5d7"
---

# copy {#copy}

ターゲット間（ローカル、SSH ホスト、Docker コンテナ、Kubernetes Pod）でファイルやディレクトリをコピーします。

## 構文 {#synopsis}

```bash
xec copy [options] <source> <destination>
xec cp [options] <source> <destination>  # Alias
```

## 説明 {#description}

`copy` コマンドは、Xec 環境内の異なるターゲット間でファイルやディレクトリを転送します。ローカルファイルシステム、SSH ホスト、Docker コンテナ、Kubernetes Pod の任意の組み合わせ間でのコピーをサポートしています。

## 引数 {#arguments}

- `<source>` - `[target:]path` 形式のコピー元パス
- `<destination>` - `[target:]path` 形式のコピー先パス

### パス形式 {#path-format}

パスは次のように指定できます。
- `path` - ローカルパス（相対パスまたは絶対パス）
- `local:path` - 明示的なローカルパス
- `hosts.name:path` - SSH ホストのパス
- `containers.name:path` - Docker コンテナのパス
- `pods.name:path` - Kubernetes Pod のパス

## オプション {#options}

### 共通オプション {#common-options}

- `-o, --output <format>` - 出力形式: `text`（デフォルト）、`json`、`yaml`、`csv`
- `-c, --config <path>` - 設定ファイルへのパス

### 一般オプション {#general-options}

- `-p, --profile <profile>` - 使用する設定プロファイル
- `-i, --interactive` - ファイルやオプションを選択するためのインタラクティブモード
- `-r, --recursive` - ディレクトリを再帰的にコピーする
- `--preserve` - ファイル属性（タイムスタンプ、パーミッション）を保持する
- `-f, --force` - 既存ファイルを強制的に上書きする
- `--parallel` - 複数ファイルを並列でコピーする
- `--max-concurrent <n>` - 最大同時コピー数（デフォルト: 4）
- `-v, --verbose` - 詳細出力を有効にする
- `-q, --quiet` - 出力を抑制する
- `--dry-run` - 実行せずにコピー操作をプレビューする

## 使用例 {#examples}

### 基本的なファイルコピー {#basic-file-copy}

ローカルからリモートへ単一のファイルをコピーします。

```bash
# Copy file to SSH host
xec copy ./config.json hosts.web-server:/etc/app/config.json

# Copy file from Docker container
xec copy containers.app:/app/data.csv ./backup/data.csv

# Copy file from Kubernetes pod
xec copy pods.database:/var/lib/mysql/backup.sql ./backups/
```

### ディレクトリのコピー {#directory-copy}

`-r` フラグを使用してディレクトリ全体をコピーします。

```bash
# Copy directory to Docker container
xec copy -r ./src containers.app:/app/src

# Copy directory from SSH host
xec copy -r hosts.backup:/var/backups/ ./local-backups/

# Copy with attribute preservation
xec copy -r --preserve ./build/ hosts.prod:/var/www/html/
```

### 複数ターゲット {#multiple-targets}

ワイルドカードを使用して複数のターゲットとの間でコピーします。

```bash
# Copy from all containers
xec copy containers.*:/app/config.json ./configs/{name}.json

# Copy to multiple SSH hosts
xec copy ./deploy.sh hosts.web-*:/tmp/deploy.sh

# Copy between multiple targets
xec copy containers.app:/data/* hosts.backup:/backup/app/
```

### ターゲット間のコピー {#cross-target-copy}

異なる種類のターゲット間で直接コピーします。

```bash
# From Docker to SSH
xec copy containers.db:/backup.sql hosts.backup:/var/backups/

# From SSH to Kubernetes
xec copy hosts.source:/data/* pods.processor:/input/

# From Kubernetes to Docker
xec copy pods.app:/logs/* containers.logstash:/data/
```

### 高度な使用方法 {#advanced-usage}

```bash
# Interactive mode - prompts for options
xec copy -i

# Parallel copy with concurrency limit
xec copy --parallel --max-concurrent 8 ./files/* hosts.storage:/data/

# Force overwrite existing files
xec copy -f ./config.new hosts.*:/etc/app/config.json

# Dry run to preview operations
xec copy --dry-run -r ./dist/ containers.app:/app/
```

## パターンとワイルドカード {#patterns-and-wildcards}

`copy` コマンドはさまざまなパターンマッチングをサポートしています。

- `*` - 任意の文字列に一致
- `?` - 任意の 1 文字に一致
- `{a,b,c}` - ブレース展開
- `**` - 再帰的一致（パス内で使用した場合）

```bash
# Copy all log files
xec copy hosts.server:/var/log/*.log ./logs/

# Copy specific file types
xec copy ./src/**/*.js containers.app:/app/src/

# Copy from multiple specific targets
xec copy {hosts.web1,hosts.web2}:/etc/nginx/nginx.conf ./configs/
```

## ターゲットの解決 {#target-resolution}

ターゲットは `.xec/config.yaml` から解決されます。

```yaml
targets:
  hosts:
    web-server:
      type: ssh
      host: 192.168.1.100
      username: deploy
  containers:
    app:
      type: docker
      container: my-app
  pods:
    database:
      type: k8s
      namespace: default
      pod: mysql-abc123
```

## パフォーマンスに関する考慮事項 {#performance-considerations}

- 複数ファイルの操作には `--parallel` を使用してください
- ネットワーク容量に応じて `--max-concurrent` を調整してください
- 大きなファイルはメモリに読み込まれず、ストリーミング処理されます
- 長時間の操作では進捗状況が表示されます

## エラーハンドリング {#error-handling}

このコマンドは一般的なエラーを適切に処理します。

- コピー元ファイルが見つからない
- コピー先のパーミッションが拒否された
- ネットワーク接続の問題
- ターゲットにアクセスできない
- ディスク容量不足

詳細なエラー情報を確認するには `-v, --verbose` を使用してください。

## セキュリティ上の注意 {#security-notes}

- パスワードよりも SSH 鍵認証を推奨します
- `--preserve` でファイルパーミッションが保持されます
- 失敗時には一時ファイルがクリーンアップされます
- 詳細モードでも機密データはログに記録されません

## 関連コマンド {#related-commands}

- [on](on.md) - SSH ホスト上でコマンドを実行する
- [in](in.md) - コンテナ／Pod 内でコマンドを実行する
- [watch](watch.md) - ファイルの変更を監視する

## 設定 {#configuration}

コマンドのデフォルト値は `.xec/config.yaml` で設定できます。

```yaml
commands:
  copy:
    recursive: true
    preserve: true
    maxConcurrent: 8
```

## 終了コード {#exit-codes}

- `0` - 成功
- `1` - 一般的なエラー
- `2` - 無効な引数
- `3` - コピー元が見つからない
- `4` - コピー先のエラー
- `5` - ネットワークエラー
