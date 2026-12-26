---
title: "検証済みパッケージリリース"
description: "リリースポリシーを一度宣言し、封印済みアーカイブの準備、レジストリバイトの確認、同一 Git タグからの GitHub リリース調整を行う"
slug: "/ja/docs/ops/release"
locale: "ja"
canonicalId: "ops/release"
canonicalSha256: "4a767c56b197e928"
---

# 検証済みパッケージリリース {#verified-package-releases}

ワークスペースには 1 つのリリースコマンドがあります。その入力は、意図されたバージョン、クリーンなコミット、およびポリシーです。完了したリリースには、公開されたパッケージ一覧と同一タグに対する公開 GitHub リリースという、独立してチェックされる 2 つの成果物が存在します。タグをプッシュしただけでは、そのどちらも証明されません。

新しいプロジェクトの場合は、まず[ワークスペースコマンドを登録](#use-the-library-in-another-workspace)してください。プロジェクトのロックファイルと同じリポジトリルートから実行します。

## Xec のリリース {#release-xec}

ワークスペースルートから、固定された公開済みドライバーを使用してください。CLI は `.xec/commands/release.ts` を検出します。パッケージグラフは pnpm に、ビルドはプロジェクト既存のタスクに任せてください。Git、npm、pnpm、tar、および認証済みの GitHub CLI が利用可能である必要があります。Xec 自体は Bun および Zig 0.15.2 でもビルドされます。

### Omnitron レジストリへの公開 {#private-registry}

プロジェクトはレシピ内で公開先を設定します。Omnitron アダプターは、パブリックな読み取りと承認された書き込み用のローカルパブリッシャーを使用します。このレジストリは、3 つのプロジェクトスコープすべての読み取りをトークンなしで受け付けます。利用者向けの手順は[インストール手順](../introduction/installation.md#project-installation)を参照してください。

安定したマネージドリリースでは、公開ステップで `--managed-registry` を渡してください。ローカルコントローラーは承認されたアップロードに対してのみ短命の認証情報を提供します。パブリッシャーは CI、リポジトリ、およびパッケージビルドの外部に保ってください。

### GitHub およびレジストリリリースの完了 {#full-release}

未使用のバージョンを選択し、インベントリとプランを確認してください。以下のコマンドはプロジェクトが Omnitron レジストリを使用していることを前提としています。`VERSION` は先頭の `v` を除いた正確なバージョンに置き換えてください。

```sh
pnpm exec xec release --list-packages
pnpm exec xec release VERSION --prepare --dry-run
pnpm exec xec release VERSION --prepare --yes
pnpm exec xec release VERSION --push --dry-run
pnpm exec xec release VERSION --push --yes
```

準備（preparation）処理では、バージョンおよび変更履歴の更新をコミットします。install スクリプトを無効化した状態でフローズンスナップショットをインストールし、選択されたビルドを実行し、タグ付け前にアーカイブを検証します。pnpm ストアにすべての依存関係が揃っている場合は、準備時に `--offline` を渡してください。プッシュ前に、生成されたコミットとダイジェストを確認してください。プッシュはブランチと正確なタグをアトミックに送信します。そのコミットに対する設定済みのプッシュワークフローが成功するまで待機してください。

```sh
pnpm exec xec release VERSION --ship --managed-registry --dry-run
pnpm exec xec release VERSION --ship --managed-registry --yes
```

ドライラン（dry run）はローカルの証跡を報告するものであり、リモートの権限、CI ステータス、またはレジストリの状態を予測することはできません。シッピング（shipping）処理ではこれらを個別にチェックし、不足しているパッケージをアップロードし、アーカイブを検証し、GitHub 上のリリースを調整します。最終レシートには、両方のソース、バージョン、コミット、パッケージ数、および URL が記録されます。

Xec では、最新の安定版 GitHub Release によって別の Pages デプロイもリクエストされます。`main` 上の **Deploy Website** 実行にある **verify** ジョブを確認し、サイトが公開されていることを確認してください。再試行やドキュメント更新の場合は、[ウェブサイトデプロイガイド](https://github.com/xec-sh/xec/blob/main/website/README.md#deploy)に従ってください。

## 変更履歴とリリースノート {#changelog-and-release-notes}

該当する各 `CHANGELOG.md` の最初の `## Unreleased` 見出しの下に変更点をコミットしてください。バージョンが変更されると、準備処理がそれらのエントリを日付付きセクションに移動します。バージョンコミット内でその結果を確認してください。

GitHub のリリースノートは、Git 履歴とパッケージインベントリから生成されます。ベースラインを指定しない場合は、コミット済み履歴全体が対象になります。リリースの差分のみを対象にする場合は、シップまたはリカバリー時に前回の公開済みリリースの完全なコミット ID を `--notes-from` に渡してください。再試行時も同じベースラインを維持してください。既存の GitHub リリースと本文が異なると、操作は停止します。

## 公開済みドライバーとプロデューサーの再利用 {#published-driver}

ドライバーは、ビルド対象のパッケージとは独立してバージョンを固定してください。検証が完了するまで、`.release-artifacts/VERSION/COMMIT` とそのジャーナルを保持してください。リカバリーでは元のアーカイブが使用されます。複数回の受け入れ試行にわたって高コストなプロデューサーの再利用が必要なプロジェクトでは、低レベル `prepareReleaseArtifacts` のオプション `retainProducer` を使用できます。これには、すべての外部入力のダイジェストと、ソースのみのスナップショット内で実行される独立した受け入れ関数が必要です。

## 障害とリカバリー {#failure-and-recovery}

| 証跡 | 対応 |
| --- | --- |
| 封印（sealing）前に準備処理が失敗した | 原因を修正し、バージョンコミットを確認して準備処理を繰り返す。 |
| プッシュした候補が必須 CI に失敗した | 原因を修正する。変更されたソースには新しいバージョンを使用し、古いタグは不変のまま保つ。 |
| アップロードまたは GitHub からの応答が失われた | 同一のシッピングコマンドを繰り返すか、`--ship` の代わりに `--resume` を使用する。レジストリフラグとノート範囲はそのまま維持する。 |
| すべてのレジストリパッケージはすでに存在するが、GitHub リリースが欠落している | 元の封印済みバッチに対して `--github-only --yes` を使用する。GitHub へ書き込む前に、すべてのレジストリアーカイブが検証される必要がある。 |

`--github-only` は、すべてのアップロードがすでに成功している場合にのみ使用してください。この操作は、GitHub の状態を調整する前に正確なタグとすべてのレジストリバイトを検証します。プッシュワークフローのチェックはスキップされ、レジストリパブリッシャーは要求されません。Omnitron レジストリの場合でも `--managed-registry` は省略してください。

過去のリリースをリカバリーする場合は、元のリリース証跡を含むクリーンなタグ付きチェックアウトを `--workspace` に指定して、インストール済みのドライバーを実行してください。

```sh
pnpm exec xec release VERSION --github-only --workspace ../original --dry-run
pnpm exec xec release VERSION --github-only --workspace ../original --yes
```

確定前にプレビューが成功した場合でも、封印済みアーカイブ、正確なリモートタグ、およびレジストリからの読み戻し検証が必要です。

### アップロードがレジストリ反映待ちのままの場合 {#an-upload-is-still-awaiting-the-registry}

ジャーナルを保持してください。レジストリの整合性情報およびダウンロードしたバイト列を、封印済みアーカイブと比較します。ネットワークタイムアウトが発生すると結果は不明のままになるため、別の書き込みを試みる前に状態を照合してください。既存のバージョンを異なるバイト列で置き換えてはなりません。

タイムアウト後も送信済みパッケージがまだ見つからない場合、`--resume` は `Upload outcome unknown` で停止することがあります。レジストリがアーカイブを公開するまで待機してから、同じコマンドを再試行してください。パッケージが存在しないという事実だけでは、再度のアップロードは許可されません。一致する認可拒否（`E401`、`ENEEDAUTH`、`E403`、または `EOTP`）が発生した場合にのみ、新しい試行が許可されます。ジャーナルに矛盾する結果が含まれている場合は、調査のためにジャーナルと元のアーカイブを保持してください。再試行を強制するためにエントリを削除してはなりません。

### GitHub が SSH 鍵を拒否した場合の再開 {#resume-when-github-rejects-the-ssh-key}

`git ls-remote --tags origin` と `gh auth status` を個別に確認してください。Git トランスポートと GitHub API アクセスは独立しています。承認されたアイデンティティを復元し、元の入力を指定して中断されたステージを繰り返してください。

## 別のワークスペースでライブラリを使用する {#use-the-library-in-another-workspace}

pnpm ワークスペースから `@example/catalog` を npm に公開するケースを考えます。ルートがワークスペース管理のみを行う場合は、ルートを `private` に設定してください。各パブリックパッケージにはバージョンと `build` スクリプトを持たせます。生成された証跡が Git に含まれないよう、`.gitignore` に `node_modules/`、`.release-artifacts/`、`.xec/cache/`、および `.xec/.tmp/` を追加してください。再試行に備えて、受け入れ済みアーカイブとジャーナルは保持しておきます。

[パッケージの読み取りを設定](../introduction/installation.md#project-installation)し、ワークスペースルートでドライバーのバージョンを固定します。

```sh
pnpm add --workspace-root --save-dev --save-exact @xec-sh/cli@0.13.10
```

以下の内容を `.xec/commands/release.ts` として保存してください。スコープ、必須パッケージ、および GitHub リポジトリをまとめて置き換えます。リリースブランチへのプッシュ時に実行されるワークフローを選択してください。タグやプルリクエストのみをトリガーとするワークフローでは、このチェックを満たせません。

```ts
import { fileURLToPath } from 'node:url';
import { workspaceRelease } from '@xec-sh/cli/release';

export const command = workspaceRelease({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  scope: '@example',
  requiredPackages: ['@example/catalog'],
  repository: 'example/sample',
  requiredCI: { workflow: 'ci.yml', branch: 'main' },
});
```

デフォルトのビルドはパブリックワークスペースを依存関係順にビルドします。そのビルドを置き換える場合にのみ `build` を指定してください。封印前に実際のパック済みファイルを確認するには、`verifyArtifact` として[型付きアーカイブ検証関数](../scripting/basics/typescript-setup.md#complete-typescript-example)を使用してください。

pnpm がミラーから依存関係をインストールしている場合でも、公開先のデフォルトは npm です。承認済みの Omnitron スコープを使用する場合は、`registry` に `https://registry.omnitron.dev/` を設定し、[マネージドリリースの手順](#full-release)に従ってください。マネージド公開には安定バージョンが必要であり、CI の外で実行します。

## Xec を通じてレシピを実行する {#run-the-recipe-through-xec}

コマンド、マニフェスト、ロックファイル、および無視ルールをコミットします。クリーンなチェックアウトから以下のローカルチェックを実行してください。`1.2.0` は提案するバージョンに置き換えてください。

```sh
pnpm exec xec release --help
pnpm exec xec release --list-packages
pnpm exec xec release 1.2.0 --prepare --dry-run
```

インベントリ、リポジトリ、レジストリ、およびワークフローを確認します。一覧にはすべてのパブリックワークスペースが表示され、プランではスコープと必須パッケージもチェックされます。各ステップを個別に確認してください。この例の npm 公開先に対しては、設定済みの npm パブリッシャーと認証済みの GitHub CLI を用意した上で以下のコマンドを実行します。

```sh
pnpm exec xec release 1.2.0 --prepare --yes
pnpm exec xec release 1.2.0 --push --yes
# Wait for ci.yml to succeed on main at the exact pushed commit.
pnpm exec xec release 1.2.0 --ship --yes
```

## パブリック API の選択 {#public-release-api}

| 用途 | パブリック API |
| --- | --- |
| ネイティブのヘルプおよびオプション付きで完全な pnpm ワークフローを登録する | `@xec-sh/cli/release` の `workspaceRelease` |
| ローカルの Git およびパッケージ証跡をプログラムから検査する | `@xec-sh/ops/release` の `planRelease(root, version)`。結果内の `blockers` を確認してください。 |
| プロジェクト固有のアーカイブを検証して受け入れる | `@xec-sh/ops/release` の `PrepareReleaseOptions['verifyArtifact']` |
| 既存のプロデューサーを独自のリリースロック下で統合する | `@xec-sh/ops/release` の `shipRelease` |

最後のケースでは、受け入れ済みインベントリ、正確なコミット、リポジトリ、リリースノート、および CI ポリシーを指定します。呼び出し元の `publish` コールバックが未アップロード分の調整を行います。別途指定する `verifyRegistry` コールバックはバッチ全体をチェックし、不一致があれば例外をスローする必要があります。GitHub リリースの作成は、その検証が成功した後にのみ実行されます。

### アーカイブの検査またはバッチの受け入れ {#accept-a-batch}

これらの API は Xec 0.13.10 で利用可能です。使用する前に、固定されたドライバーと Ops ライブラリをまとめてアップグレードしてください。

単一のパッケージを対象とするチェックには `verifyArtifact` を使用してください。引数の `manifest` と `files` は、パックされたエントリーポイントを検証したのと同じ検証パスから渡されます。たとえば、`files.has('binding.gyp')` を使えば別の tar プロセスを起動することなく暗黙的なネイティブインストール入力を検出できます。パスはパッケージルートからの相対パスであり、ディレクトリは除外されます。独立した利用者は `inspectPackedPackage(root, file, pkg, run)` を呼び出して同じペアを取得できます。以前に封印されたファイルを読み取る場合は、`verifyReleaseArtifact(artifact)` で期待される SHA-512 を確認してください。

1 つのビルドから生成された複数のパッケージを必要とする結合チェックには、`verifyArtifacts({ workspace, artifacts, run, signal })` を使用してください。これはすべての個別検証が成功した後に 1 回だけ実行されます。不変リストからパッケージ名でアーカイブを選択し、`run` を通じてコンシューマーを実行して、失敗時には例外をスローします。Xec は保持前にインベントリとすべてのアーカイブの整合性を再チェックします。チェックがキャンセルまたは失敗すると封印は行われません。`retainProducer` を使用する場合は、代わりにその `verify` コールバック内に受け入れ処理を配置してください。このコールバックは新しいソーススナップショットを受け取るため、どちらのワークスペース検証関数とも組み合わせることはできません。

### ローカルの進捗および CI 証跡の確認 {#release-evidence}

`publicationProgress(prepared, registry)` は 1 つの公開先に対するローカルジャーナルを読み取ります。`total`、`confirmed`、`unattempted` の件数、`waiting` および `uncertain` のパッケージ名リスト、ならびに各 `rejected` エントリのパッケージ名と拒否コードを返します。アップロードやレジストリへの通信は一切行いません。レジストリからの独立した読み戻し検証には `verifyPublishedRelease` を使用してください。

ワークフローがスキップされたジョブを含んだまま成功し得る場合は、`requiredCI.jobs` に正確なジョブ表示名を指定してください。Xec は最新のプッシュに対してジョブ名ごとに 1 つの成功結果を確認し、公開前に実行（run）および試行（attempt）が変更されていないことを検証します。個別に選択されたワークフロー試行に対しては、ソースを検証した後に `verifyReleaseJobs(root, { repository, id, attempt, jobs }, run)` を呼び出してください。重複一致、不完全なジョブリスト、および 100 件を超えるジョブを含むワークフローではチェックが停止します。

## 関連項目 {#see-also}

- [Ops モジュール](./index.md)
- [初めての自動化](../guides/automation/first-automation.md)
