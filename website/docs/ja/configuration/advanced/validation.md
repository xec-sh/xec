---
title: "設定の検証"
description: "デプロイを実行せずに設定を確認し、結果を理解し、明示的な事前チェックを追加します。"
slug: "/ja/docs/configuration/advanced/validation"
locale: "ja"
canonicalId: "configuration/advanced/validation"
canonicalSha256: "2ffc2465c3fd1ac8"
---

# 設定の検証 {#configuration-validation}

操作を実行する前に設定を確認します。ドキュメントが読み込み可能か、その設定がサポートされているか、意図したターゲットがその操作を実行できるか、という 3 つの観点を切り分けてください。設定チェックが成功しても、実際に実行されたチェック項目が通ったことしか保証されず、デプロイの完了証跡にはなりません。

:::warning Xec 0.13.0 の制限事項
非厳格（non-strict）ローダーによって不正な形式の YAML ファイルがスキップされた後でも、CLI が有効なデフォルト設定を報告する場合があります。信頼できないファイルや新規編集したファイルに対するフェイルクローズ型の受け入れチェックとして、`xec config validate` 単独で使用しないでください。後述の明示的な厳格ライブラリチェックを使用すると、読み込みエラーを拒否できます。この制限は 0.13.0 に残っています。次のリリースでは、すべてのローダーモードで不正な形式または読み取り不可の設定ファイルを拒否し、明示的に選択されたファイルが存在しない場合も拒否するようになります。オプションの探索パスについては引き続き存在しなくても許容されます。そのリリースをインストールするまでは、下記の厳格チェックを使用してください。
:::

## チェックされる内容 {#validation-levels}

| レイヤー | チェック対象 | 保証されない内容 |
| --- | --- | --- |
| 読み込み（Loading） | YAML パース、ソース選択、プロファイル解決、および値の補間 | 非厳格な呼び出し元によって期待されるすべてのファイルが読み込まれたこと |
| 設定（Configuration） | バージョン構文、ターゲットフィールド、タスク定義、プロファイル継承、サポート対象シークレットプロバイダー、および CLI コマンドのデフォルト値 | リモート接続性やアプリケーションの準備完了状態 |
| 操作の事前チェック（Operation preflight） | タスクまたはアプリケーションによって明示的に実装されたチェック | 自動ロールバック、厳密な 1 回限りの実行（exactly-once）、またはターゲットを変更する権限 |

検証処理では設定の読み込みが行われる場合があります。記述された `${cmd:...}` は実行可能なコードであり、シークレットプロバイダーは外部の状態を読み取る可能性があります。これらの評価を拒否する必要があるライブラリチェックには、`evaluateCommands: false` を使用してください。拒否された場合、そのポリシーの下では値を確定できなかったことを意味します。

### スキーマ検証 {#1-schema-validation}
バリデータはサポートされている設定フィールドをチェックします。`vars` 配下の任意のあらゆる値に対する完全な JSON Schema チェックを約束するものではありません。

### セマンティック検証 {#2-semantic-validation}
タスクのパース、プロファイルの継承、およびコマンドデフォルトのスキーマはそれぞれ異なるチェックを行います。実行時の値が欠落している場合やターゲット解決の問題は、後の実行時に失敗することがあります。

### ランタイム検証 {#3-runtime-validation}
意図したターゲットに対して、時間・範囲を制限した明示的なプローブを実行してください。設定の検証自体はリモートへの準備完了テストを実行しません。

## 設定の形状 {#configuration-schema}

### 構造 {#schema-structure}
設定は `version` と、オプションの `vars`、`targets`、`tasks`、`profiles`、`scripts`、`commands`、`secrets` を持ちます。サポートされている各コントラクトについては[設定リファレンス](../config-file.md)を参照してください。

### 型 {#type-validation}
数値と真偽値は YAML 内で適切な型を保ってください。環境変数による上書き値は文字列になります。暗黙の型変換を前提とせず、アプリケーション固有の変換処理を検証してください。

## 設定を検査する {#validation-commands}

### 基本的な検証 {#basic-validation}

レビュー済みの設定を含むプロジェクトで次のコマンドを実行します:

```bash
pnpm exec xec config validate
pnpm exec xec config --output json validate
pnpm exec xec config --config .xec/config.yaml --profile staging validate
pnpm exec xec config tasks validate
```

`--config` はファイルを選択し、`--profile` は環境を選択します。`tasks validate` はタスク定義をチェックしますが、タスクを実行はしません。`config validate` には `--runtime`、`--strict`、`--targets`、`--errors-only`、`--report` オプションはありません。インストールされているコマンドスキーマを確認するには、`xec config --help` およびサブコマンドのヘルプを使用してください。

### 詳細な検証 {#detailed-validation}
JSON 結果ではエラーと警告が分離されます。人間が読むための出力と同じ検証パスを通るため、制限事項も同じです。

解決された値は個別に検査してください:

```bash
pnpm exec xec config list --path targets
pnpm exec xec config get vars.region
pnpm exec xec config --profile staging view
pnpm exec xec inspect tasks check --explain
```

解決された設定には機密値が含まれる場合があります。共有の CI ログに設定全体を収集するのは避け、診断に必要なフィールドのみを選択してください。

### 選択的な検証 {#selective-validation}
`config tasks validate` はタスク定義をチェックします。別のセクションを確認するには、`config list --path` で選択し、所有するアプリケーションの型付きチェックを追加してください。汎用的な `--targets` や `--variables` の検証スイッチはありません。

## 読み込み失敗を明示的に拒否する {#custom-validation}

### 検証スクリプト {#validation-scripts}

`@xec-sh/ops` をピン留めされたプロジェクト依存関係としてインストールします。これを `.xec/check-config.ts` として保存し、`pnpm exec xec run .xec/check-config.ts` を実行します:

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
  configFilePath: '.xec/config.yaml',
  strict: true,
  evaluateCommands: false,
});

await manager.load();
const diagnostics = await manager.validate();
if (diagnostics.length > 0) {
  throw new Error(diagnostics.map(item => `${item.path}: ${item.message}`).join('\n'));
}
console.log('Configuration loaded and validated');
```

選択されたファイルが存在しない場合や不正な形式の場合は拒否されます。厳格な読み込み（strict loading）では、エラーだけでなく検証の警告も拒否します。この Ops チェックは CLI による組み込みコマンドオプションの検証を置き換えるものではないため、設定で `commands` を宣言している場合は両方を使用してください。検証にシークレットプロバイダーや実行可能プロバイダーが必要な場合は、空の値を代入するのではなく、許可するスコープを明示的に決定してください。

### 実行前検証 {#pre-execution-validation}

YAML スクリプトタスクはそのファイルを参照します。インライン JavaScript を直接記述するものではありません:

```yaml
version: "1.0"
tasks:
  check-config:
    script: .xec/check-config.ts
  check:
    steps:
      - task: check-config
      - command: pnpm typecheck
```

### アプリケーションルール {#validation-rules}

事前チェックには明示的な最初のステップを使用してください。タスクの `hooks`、`dependsOn`、`schedule`、および任意の `validation` ルールは実装されていません。依存関係グラフには [Pipeline API](../../ops/pipeline.md) を使用し、アプリケーション固有のルールにはタスクから呼び出される型付き関数を作成してください。

## 拒否された設定を診断する {#common-validation-errors}

| 診断内容 | 確認事項 |
| --- | --- |
| YAML 読み込み失敗 | 構文、および `--config` または `configFilePath` で選択された正確なファイル |
| バージョンの欠落または無効 | `"1.0"` のような設定の `version`（これは Xec パッケージのバージョンとは別です） |
| 無効な SSH ポート | 1 から 65535 までの数値 |
| コンテナまたは Pod 参照の欠落 | `container`/`image` または `pod`/`selector` ターゲットフィールド |
| 無効なタスク | `command`、`script`、`steps` のうちのちょうど 1 つと、サポートされているタスクフィールド |
| プロファイル継承エラー | 指定されたベースプロファイルが存在し、継承が非循環であること |
| 未サポートのシークレットプロバイダー | 実装されているプロバイダー: `local`、`env`、または `git` |
| 無効なコマンドデフォルト値 | そのコマンドの実際の CLI スキーマにおけるオプション名と型 |

### 必須フィールドの欠落 {#missing-required-fields}
有効な設定を検証し、意図したソースが読み込まれたことを確認してください。デフォルト値によって値が補われることがあるため、値が存在するからといってファイルがそれを宣言していたとは限りません。

### 無効な参照 {#invalid-references}
意図した設定に対してターゲットまたはネストされたタスクの識別子を確認してください。形状が有効であるだけでは、リモートリソースが存在する証明にはなりません。

### 循環依存 {#circular-dependencies}
プロファイル継承やネストされたタスク呼び出しの循環を取り除いてください。依存関係 DAG には、未サポートのタスクステップ `dependsOn` フィールドではなく Pipeline API を使用してください。

### 型の不一致 {#type-mismatches}
宣言されたタスクパラメーター型を使用し、外部入力は明示的に変換してください。`"8080"` のような文字列が自動的にアプリケーションレベルのポート値になるわけではありません。

変数はデータであり、スキーマ宣言ではありません。`vars.port` を定義しても、最小値・最大値・ビジネスルールが設定されるわけではありません。該当箇所ではタスクパラメーター型を宣言し、ドメイン制約はコード内で検証してください。未定義の値に対しては、運用上有効な意味を持つ場合に限り、意図的なデフォルト値を使用してください。

## 変数 {#variable-validation}

### 未定義の変数 {#undefined-variables}
必須の値は明示的に指定してください。デフォルト値は有効な選択肢を表すものであるべきで、欠落した認証情報やターゲット、リリース ID を隠すために使うべきではありません。

### 解決 {#variable-resolution}
選択した値を確認するには `config get vars.NAME` を使用します。タスクパラメーターは呼び出しコンテキストで解決されるため、定義を検査するだけでは実行時の入力は提供されません。

### 循環参照 {#circular-references}
記述された変数参照が循環しないようにしてください。バリデータの直接的な自己参照チェックは、あらゆる補間グラフが解決可能であることを証明するものではありません。

## ターゲット {#target-validation}

### 接続性 {#connectivity-testing}
読み取り専用のプローブとタイムアウト期限を明示的に選択してください。プローブが成功しても、その時点で観測された機能とターゲットのみが証明されます。

### SSH {#ssh-target-validation}
スキーマはホストとポートをチェックします。認証、ホスト鍵の信頼、およびコマンド権限は YAML の検証ではなく SSH 操作によって確立されます。

### Docker {#docker-target-validation}
コンテナまたはイメージ、および適切な型のボリューム／ポートリストを宣言してください。Docker アダプターがインベントリ、デーモンエラー、および準備完了状態を所有します。検証処理はイメージのプルを行いません。

### Kubernetes {#kubernetes-target-validation}
Pod またはセレクターと、意図した namespace／コンテキストを宣言してください。Kubernetes 操作がクラスターアクセス、リソース選択、および権限を確立します。

## タスク {#task-validation}

### 実行形式 {#task-structure}
各タスクは、コマンド、スクリプトパス、またはステップのリストのいずれか 1 つの形式を選択します。未サポートの実行可能フィールドは機能として扱われず拒否されます。

### ステップの依存関係 {#step-dependencies}
順序付きステップまたはタスクの制限付き並列モードを使用してください。YAML のステップには `dependsOn` DAG コントラクトはありません。独立した Pipeline API にはそれが備わっています。

### パラメーター {#parameter-validation}
`required`、`type`、および列挙値 `values` や数値 `min`/`max` などの該当する制約を宣言してください。フィールドをまたぐビジネスルールは、それを所有する関数内でチェックしてください。

## プロファイル {#profile-validation}

### 継承 {#inheritance-chain}
ベースプロファイルを定義済みとし、`extends` チェーンを非循環に保ってください。個別のプロファイルファイルを含め、実際にオペレーターが選択するプロファイルを検証してください。

### マージ {#profile-merging}
選択された実効ビューを検査するには `config --profile staging view` を使用します。このローダーでは、プロファイルがプロジェクトおよび環境由来の設定を上書きします。[ソースの優先順位](../../ops/config.md#config-sources-priority-order)を参照してください。

## 意図した環境をチェックする {#environment-validation}

### 環境チェック {#environment-checks}

設定の検証は、SSH サーバーへの接続、Docker イメージのプル、Kubernetes へのクエリ、アプリケーションのヘルスチェックを行いません。操作を実行するのと同じ明示的なターゲットを使用して、読み取り専用のチェックを追加してください。たとえば、SSH ホスト鍵を確認・記録した後で次のようにします:

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
  const result = await server`node --version`.timeout('10s');
  console.log(result.stdout.trim());
} finally {
  await dispose();
}
```

このスタンドアロンスクリプトは `finally` でデフォルトのエンジンを解放します。共有アプリケーションでは、そのエンジンの所有者が破棄を制御します。操作に必要な機能のみをプローブしてください。サーバーに到達できることは、ディスク容量の空き、十分な権限、またはサービスの健全性を意味しません。これらは所有するアプリケーション API を通じて確認してください。プローブが失敗した場合、ローカル実行にフォールバックしてはなりません。

### リソースチェック {#resource-validation}
必要なディスク、メモリ、またはサービス容量は、ターゲットの通常の API を通じて測定してください。ローカルマシンの容量をリモートターゲットの根拠として使用しないでください。

## 自動化とレポート {#continuous-validation}

### プレコミットフィードバック {#pre-commit-hooks}
プレコミットチェックは編集後のフィードバックを短縮できます。スコープは変更された入力に限定してください。プレコミットチェックの成功は、その後のデプロイを認可するものではありません。

### CI 統合 {#cicd-integration}

変更を加える前に、明示的な厳格チェックと影響を受けるプロジェクトのチェックを実行してください。ロックファイルで CLI とライブラリをピン留めし、固定された依存関係（frozen dependencies）をインストールして、チェックした正確な入力に対してのみ成功結果を再利用してください。プレコミットチェックは有用なフィードバックですが、受け入れ判定の責任は引き続きデプロイパスが持ちます。

### 操作の受け入れテスト {#automated-testing}
成功パスだけでなく、存在しないファイル、不正な形式の YAML、未サポートのタスクフィールド、拒否された信頼関係、利用できないターゲットなどの失敗パスも確認してください。使い捨てのフィクスチャを使用し、設定テストの副作用として本番環境へデプロイされないようにしてください。

### 構造化された CLI 結果 {#validation-reports}

#### レポートを保存する {#generate-reports}

```bash
pnpm exec xec config --output json validate > validation.json
```

#### 結果フィールド {#report-format}

結果の形状は次のようになります:

```json
{
  "valid": true,
  "errors": [],
  "warnings": []
}
```

CLI は報告されたエラーに対してゼロ以外の終了コードを設定します。警告はエラーとは別に扱われます。終了ステータスと診断情報を保持してください。出力ファイルが存在することをもって成功と推測してはなりません。上記の 0.13.0 ローダー制限は、この JSON 結果にも適用されます。組み込みの HTML レポートや暗黙的な接続テストはありません。

## 検証ポリシー {#best-practices}

### 入力境界で検証する {#1-validate-early-and-often}
効果（副作用）を開始する前に無効な入力を拒否し、後で別のデータを再パースする代わりに検証済みの値を操作へ引き渡してください。

### 明示的な厳格ローダーを使用する {#2-use-strict-mode}
0.13.0 では、スキップされたファイルをハードエラーにする必要がある場合に上記のライブラリチェックを使用してください。CLI には `config validate --strict` に相当する機能はありません。

### チェックの再現性を保つ {#3-automate-validation}
ツールチェーンと依存関係をピン留めしてください。再利用可能な受け入れ結果は、単なるタイムスタンプではなく、実際の設定およびアーティファクトの識別子に結び付けてください。

### 各ルールを説明する {#4-document-validation-rules}
失敗内容と是正措置を、所有するタスクまたは API のすぐ隣に記述してください。任意の `vars.validation` データを実行可能なポリシーとして宣言しないでください。

### 静的チェックとライブチェックを分離する {#5-progressive-validation}
準備段階で静的チェックを実行します。変化するターゲットの状態は、それに依存する操作の直前にチェックし、変更されていないビルドやテストを繰り返さないようにしてください。

## トラブルシューティング {#troubleshooting}

### 失敗箇所を特定する {#validation-failures}

まず、インストールされているバージョン、選択されたファイル、およびアクティブなプロファイルを確認します。失敗を、YAML 読み込み、設定検証、ターゲット解決、操作実行という所有レイヤーごとに切り分けてください。プレビューは操作を実行しないため、実行時の結果を証明することはできません。診断用添付ファイルにはシークレットを含めないでください。

### 所有元の入力を修正する {#common-solutions}
選択されたドキュメント、ターゲット、またはパラメーターを修正してください。設定エラーが解消されたか試すために変更操作を再試行したり、読み込み警告を握りつぶしたりしないでください。

## 結果を適用する {#next-steps}
必要な入力とターゲットの観測結果が確立された場合にのみ処理を続行してください。不明な操作結果に対する明示的なリカバリ判断を保持してください。検証が成功したからといって、未確認のデプロイを既知の失敗に変えることはできません。

## 関連項目 {#see-also}

- [設定ソースとフィールド](../config-file.md)
- [CLI 設定コマンド](../../commands/built-in/config.md)
- [タスクとその実行制限](../tasks/overview.md)
- [環境変数](../variables/environment.md)
- [設定のトラブルシューティング](./troubleshooting.md)
