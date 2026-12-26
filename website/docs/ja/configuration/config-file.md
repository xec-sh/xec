---
title: "設定ファイル構造"
description: "設定フィールド、ソースの優先順位、実装済みのランタイム境界"
slug: "/ja/docs/configuration/config-file"
locale: "ja"
canonicalId: "configuration/config-file"
canonicalSha256: "609d5eb3fbf64b4f"
---

# 設定ファイル構造 {#configuration-file-structure}

プロジェクトファイルには、再利用可能な値、実行ターゲット、およびタスクを記述します。フォーマットバージョンは `version: '1.0'` であり、インストールされている Xec パッケージのバージョンとは独立しています。`name` と `description` は任意のメタデータです。

## ファイルの配置 {#file-location}

作業ディレクトリから遡って探索する際、まず `.xec/config.yaml` または `.xec/config.yml` を含む最も近い親ディレクトリが優先され、次に `workspaces` を持つ最も近い `package.json`、その次に最も近い `.git` ルートが参照されます。いずれも見つからない場合は、作業ディレクトリにフォールバックします。

選択されたルート内では、ルート直下の `xec.yaml` および `xec.yml` よりも `.xec/config.yaml` および `.xec/config.yml` が優先されます。作業ディレクトリがルートと異なる場合、作業ディレクトリの `.xec` 候補もルート直下のファイルより先に確認されます。最初に見つかったプロジェクトファイルのみが使用され、これらの候補すべてがマージされるわけではありません。

```bash
pnpm exec xec config validate
pnpm exec xec config --config .xec/preview.yaml validate
```

`--config` を明示的に指定すると、そのオプションをサポートするコマンドではプロジェクト探索が置き換えられます。一方、`XEC_CONFIG` は検出された設定に対してより優先度の高いファイルを追加します。いずれもグローバル、環境変数、プロファイルの各レイヤーを削除するものではありません。

## ルート構造 {#root-structure}

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example
targets:
  local:
    type: local
tasks:
  runtime:
    command: node --version
profiles:
  staging:
    vars:
      app:
        name: example-staging
```

### ファイル形式 {#file-format}

UTF-8 の YAML を使用し、文字列として保持する必要がある値はクォートしてください。インデントはスペース 2 つにするとマッピングが読みやすくなります。重複したマッピングキーは別個の設定レイヤーを表せないため避けてください。

## 変数 {#variables-section}

変数は再利用可能な設定データであり、文字列、数値、真偽値、配列、ネストされたオブジェクトを指定できます。

### 変数展開 {#variable-interpolation}

| 参照 | 意味 |
| --- | --- |
| `${vars.app.name}` または `${app.name}` | 設定変数 |
| `${env.HOME}` | プロセス環境変数 |
| `${env.DEPLOY_ENV:staging}` | リテラルフォールバック付きの環境変数 |
| `${params.message}` | 該当の呼び出し時に解決されるタスクパラメーター |
| `${secrets.api_key}` または `${secret:api_key}` | 選択されたシークレットプロバイダーからの値 |
| `${cmd:git rev-parse --short HEAD}` | 読み込み時シェルコマンドのトリム済み標準出力 |

フォールバックの区切り文字は Bash の `:-` ではなく `:` です。未解決の参照はエラーとなり、暗黙的に空の値に置き換えられることはありません。`env`、`params`、`cmd`、`secret` は予約済み名前空間であるため、設定変数名として使用しないでください。

### コマンド置換 {#command-substitution}

コマンド参照は実行可能な設定です。読み込む前に、[設定の信頼](../commands/built-in/config.md#configuration-trust) で正確なファイル内容をレビューし承認してください。コマンドが失敗すると読み込みも失敗します。`ConfigurationManager` を通じて保存する場合、解決済みのシークレットや標準出力をディスクに書き出すのではなく、元のテンプレートが保持されます。

現在のソースでは、パラメーター、環境変数オーバーライド、シークレット、コマンドの標準出力は終端データとして扱われ、新しいテンプレートとして再帰的に評価されることはありません。このセキュリティ修正は公開版の 0.12.0 より新しいものです。アップグレードするまでは、展開されるシェルコマンド定義に信頼できない値を渡さないでください。

## ターゲット {#targets-section}

```yaml
targets:
  defaults:
    timeout: 30000
  local:
    type: local
  hosts:
    staging:
      host: staging.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
      hostKeyChecking: strict
  containers:
    worker:
      container: existing-worker
  pods:
    api:
      namespace: staging
      selector: app=api
```

これらは宣言であり、この例自体はホスト、コンテナ、Pod を作成しません。他のターゲットと短縮名が重複する可能性がある場合は、`hosts.staging` のような修飾参照を使用してください。SSH 設定でのフィールド名は `user` ですが、プログラム上の Core API では `username` を使用します。接続前に検証済みのホスト鍵を確認してください。

実行タイムアウトは `targets.defaults.timeout` または特定のタスクに記述してください。ルートレベルの `timeout` や `XEC_TIMEOUT` 実行設定はありません。アダプター固有のデフォルト値は `targets.defaults.ssh`、`.docker`、または `.kubernetes` 配下に配置します。サポートされているフィールドについては [ターゲットリファレンス](./targets/overview.md) を参照してください。

## タスク {#tasks-section}

```yaml
tasks:
  runtime:
    command: node --version
  message:
    params:
      - name: text
        type: string
        default: Ready
    env:
      MESSAGE: ${params.text}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: message
        args:
          text: Checks completed
```

タスクには 1 つのコマンド、1 つのスクリプト、またはステップのリストを使用します。ステップではコマンド、スクリプト、または別の名前付きタスクを実行できます。任意の YAML キーからサポートされていない機能が使えると推測してはなりません。スケジューリング、タスクキャッシュ、イベントフック、自動ロールバックは設定タスクエグゼキューターには実装されていません。現在のソースでは、以前受け入れられていたこれらの宣言を明示的に拒否します。

タスクとステップのデフォルト値、ファンアウト、キャンセル、失敗ポリシーについては [タスクガイド](./tasks/simple-tasks.md) で詳しく説明しています。スクリプトでは Ops を通じてより高度なワークフローを実装できます。復旧コマンドが終了したことは復旧成功の証明にはなりません。成功を報告する前に事後条件を検証してください。

## プロファイル {#profiles-section}

```yaml
profiles:
  base:
    vars:
      environment: development
  staging:
    extends: base
    vars:
      environment: staging
    targets:
      local:
        type: local
        env:
          NODE_ENV: ${vars.environment}
```

プロファイルは `vars` と `targets` を上書きします。プロファイルを選択するには、`XEC_PROFILE=staging`、ライブラリの `profile` オプション、または CLI コマンドで宣言された `--profile` オプションを使用します。これは共通のルートフラグではなく、`xec run` は `XEC_PROFILE` を使用します。別ファイルの `.xec/profiles/staging.yaml` には、`profiles:` ラッパーなしでプロファイル本体を記述します。継承するプロファイルは存在している必要があり、その継承関係を明示的に保ってください。

## コマンドのデフォルト値 {#commands-section}

```yaml
commands:
  on:
    parallel: true
    maxConcurrent: 4
  logs:
    tail: 100
  docker:
    service:
      redis:
        port: '16379'
```

現在のソースでは、CLI をパースするのと同じ Commander オプションツリーに対してこれらを検証します。正規のコマンド名（`cp` ではなく `copy`）、キャメルケースのオプション名、実際のネストされたサブコマンド名を使用してください。設定された値はパーサーのデフォルト値を上書きしますが、`false`、`0`、空文字列を含む明示的な CLI 値が最優先されます。未知のキーがあると、所有する操作が開始される前に失敗します。

このセクションを使用するコマンドは、`on`、`in`、`copy`、`forward`、`watch`、`logs`、`docker` です。`config`、`profile`、`dryRun`、`output` などの呼び出し制御オプションはコマンドラインで選択する必要があります。`commands.defaults` のような包括設定はありません。これらの優先順位と検証の修正は npm 0.12.0 には含まれていないため、そのバージョンでは重要なオプションを明示的に渡し、実際の動作を確認してください。

## スクリプト {#scripts-section}

既存のスキーマには `scripts.env`、`scripts.globals`、`scripts.sandbox` が含まれていますが、スクリプトローダーはこれらの制御を実装していません。また、`profile.env` も `scripts.env` に渡されるだけであり、プロセスを設定する信頼できる方法ではありません。これらをセキュリティ境界として使用しないでください。

プロセス値はスクリプト内、またはタスク／ターゲットの `env` マッピングで明示的に設定してください。モジュールも明示的にインポートしてください。分離が必要な場合は、実際のコンテナなどの実行境界を使用し、その制限事項を検証してください。

## シークレット {#secrets-section}

```yaml
secrets:
  provider: env
```

実装されているプロバイダーは `local`、`env`、`git` です。環境プロバイダーはデフォルトで `SECRET_*` 変数を読み込みます。ローカルプロバイダーは暗号化されたシークレットを保存し、そのストレージは [secrets コマンド](../commands/built-in/secrets.md) で設定します。`vault`、`aws-secrets`、`1password`、`dotenv` などの宣言済みプロバイダー名には実装がなく、拒否されます。

プロバイダー設定は一般的な変数展開より前に選択されるため、プロバイダー設定内の `${...}` 式がすでに解決されているとは想定しないでください。API が要求する具体的な設定をプロバイダーに渡してください。

## サポートされていない拡張機能 {#extensions-section}

公開版の 0.12.0 では `extensions` 配列を受け入れていましたが、そこから何も読み込んでいませんでした。現在のソースではそのスキーマを削除し、初期化やコマンド置換より前にこのキーを拒否します。ネイティブコマンドは `.xec/commands/` に配置するか、スクリプトから通常のパッケージをインポートするか、タスクを直接宣言してください。拡張機能マニフェストや拡張機能インストールのライフサイクルは存在しません。

## 設定の優先順位 {#configuration-precedence}

| 優先度（低から高） | ソース |
| --- | --- |
| 1 | 組み込みのベースライン |
| 2 | グローバル設定 |
| 3 | プロジェクトファイルまたは明示的な `--config` ファイル |
| 4 | 追加の `XEC_CONFIG` ファイル |
| 5 | `XEC_*` パスベースの上書き |
| 6 | アクティブなプロファイル |

たとえば、`XEC_VARS_APP_NAME=web` は `vars.app.name` に文字列 `web` を書き込みます。すべてのアンダースコアがパス要素を区切るため、この仕組みではキー内のリテラルなアンダースコアを指定できません。タスクパラメーターは独立した呼び出しデータです。現在のソースでは、レビュー済みの設定ファイルではなく環境変数パス経由で供給された実行可能なタスク／プロファイル定義も拒否します。

## 検証 {#schema-validation}

```bash
pnpm exec xec config --output json validate
pnpm exec xec config doctor --dry-run
```

CLI は設定とネイティブコマンドのデフォルトスキーマをチェックします。リモートアクセス、スクリプトの正確性、デプロイの健全性を証明するものではありません。`doctor` は明示的な編集操作であるため、適用する前に提案された変更内容をレビューしてください。仮想の古い設定フォーマットからの自動マイグレーションは保証されていません。

## 関連項目 {#see-also}

- [設定の概要](./overview.md)
- [設定 CLI](../commands/built-in/config.md)
- [変数](./variables/overview.md)
- [タスク](./tasks/simple-tasks.md)
- [ターゲット](./targets/overview.md)
