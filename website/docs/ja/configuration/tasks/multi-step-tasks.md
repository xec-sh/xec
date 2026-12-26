---
title: "マルチステップタスク"
description: "予測可能な実行順序、制御された並列処理、明示的なクリーンアップ、および失敗結果を用いてタスクを構成します"
slug: "/ja/docs/configuration/tasks/multi-step-tasks"
locale: "ja"
canonicalId: "configuration/tasks/multi-step-tasks"
canonicalSha256: "deaf81ff55532efd"
---

# マルチステップタスク {#multi-step-tasks}

パイプラインは 1 つの操作に属する複数のコマンドを協調動作させます。失敗後にキュー内の作業を停止し、明示的なクリーンアップを実行することができます。ただし、永続的なトランザクション、自動的なサービスロールバック、または厳密な 1 回限りの配信（exactly-once delivery）を提供するものではありません。

以下で説明する修正された実行コントラクトは **Xec 0.13.0** で利用可能です。公開済みの 0.12.0 では一部の継承されたデフォルト値が失われ、フェイルファスト後に `alwaysRun` がスキップされる場合があります。[バージョンの境界](./overview.md#version-boundary) を参照してください。

## 基本的なマルチステップ構造 {#basic-multi-step-structure}

```yaml
version: "1.0"
tasks:
  check:
    description: Validate this package
    timeout: 2m
    steps:
      - name: Type-check
        command: pnpm typecheck
      - name: Test
        command: pnpm test
```

ステップはデフォルトで順次実行されます。次のコマンドは前のコマンドが完了した後にのみ開始されます。`timeout` はパイプライン全体ではなく、各コマンドに適用されます。

## ステップの種類 {#step-types}

各ステップでは `command`、`task`、または `script` のいずれか 1 つを厳密に選択します。

```yaml
version: "1.0"
tasks:
  types:
    command: pnpm typecheck
  check:
    steps:
      - name: Reuse the type check
        task: types
      - name: Test
        command: pnpm test
      - name: Write the report
        script: .xec/scripts/report.ts
        args: [--format, json]
```

レポートファイルはプロジェクトが所有するスクリプトです。ネストされたタスクはパラメータを継承し、不足している値に対して自身のデフォルト値を適用します。必須パラメータの欠落、循環参照、および 10 階層を超えるネストは明示的に失敗します。スクリプトの引数は Xec のスクリプトコンテキストを通じて渡される文字列です。ネストされたタスクが受け取るのは `args` ではなくパラメータです。

## 実行スコープ {#execution-scope}

親となるタスクのターゲット、環境変数、作業ディレクトリ、およびコマンドタイムアウトは、ステップおよびネストされたタスクに引き継がれます。`step.target` はそのステップに対して異なるターゲットを選択し、`step.env` はタスクの環境変数を上書きします。呼び出し元の環境変数が最も高い優先順位を持ちます。ステップは独自の `workdir` や `timeout` を定義しません。継承された呼び出し元オプションは、ネストされたタスクのデフォルト値よりも優先されます。個別のスコープが必要な場合は、別のトップレベルタスクまたは明示的な TypeScript 実行ハンドルを使用してください。

`step.targets` は上限付きのコマンドファンアウトをサポートします。これは単一ターゲット、スクリプト/ネストされたタスクのステップ、またはオブジェクト形式のリカバリハンドラと組み合わせることはできません。失敗したマシンによってリカバリ処理が異なる場合は、ターゲットごとに別々のタスクを組み合わせてください。

## 条件付き実行 {#conditional-execution}

```yaml
version: "1.0"
tasks:
  check:
    params:
      - name: tests
        type: boolean
        default: true
    steps:
      - command: pnpm typecheck
      - command: pnpm test
        when: '${params.tests} == true'
```

条件には真偽値、数値、または式文字列を指定できます。数値の 0 は false として扱われます。条件が false の場合はスキップされたステップとして記録されます。構文が不正な式や未解決の値は、成功したスキップではなくエラーとなります。条件は設定式の評価器（expression evaluator）を使用するため、任意の JavaScript やシェルコマンドは実行しません。

## 登録された出力 {#registered-output}

```yaml
version: "1.0"
tasks:
  revision:
    steps:
      - command: git rev-parse --short HEAD
        register: revision
      - command: printf 'Revision: %s\n' ${vars.revision}
```

`register` はトリミングされた stdout を後続の順次ステップ向けに `vars` へ保存します。これは JSON パーサーや永続的なアーティファクトではありません。空の出力も登録できます。失敗またはスキップされたステップは新しい値を提供しません。保存されたテキストは `${cmd:...}` を含んでいてもデータとして保持されます。並列ステップでは依存する出力を登録することはできません。

## 失敗とクリーンアップ {#failure-and-cleanup}

```yaml
version: "1.0"
tasks:
  check:
    failFast: true
    steps:
      - name: Run checks
        command: pnpm test
      - name: Summarize
        command: pnpm report
      - name: Release the test fixture
        command: pnpm fixture:release
        alwaysRun: true
```

プロジェクトは `report` と `fixture:release` を用意する必要があります。クリーンアップはこの操作が所有するリソースのみを対象とし、セットアップが完了しなかった場合でも安全に動作しなければなりません。

| 設定 | 効果 |
| --- | --- |
| `failFast: true`（デフォルト） | 未処理の失敗後、通常のステップの開始を停止します |
| `failFast: false` | 失敗を保持したまま通常のステップを継続します |
| `onFailure: continue` または `ignore` | パイプラインの継続と全体の成功判定のためにこの失敗ステップを明示的に許容します。結果上ではステップは失敗のままとなります |
| `onFailure: abort` | フェイルファストが無効でも、キューに入っている通常のステップを停止します |
| `onSuccess: abort` | このステップの成功後に通常の作業を終了します |
| `alwaysRun: true` | 通常の作業が停止した場合でもこのステップを実行します |

条件評価エラーはエラーハンドラによって正常な条件として許容することはできません。クリーンアップの失敗もパイプライン全体を失敗させます。結果はソースの順序通りに安定したインデックスとスキップ理由を保持して維持されるため、表示名が重複しても失敗の分類が変わることはありません。

## リトライとリカバリ {#retry-and-recovery}

オブジェクト形式の `onFailure` では、**単一ターゲット上の単一コマンド** に対して `retry` と `delay` を指定できます。リトライされるのは確認された非ゼロのコマンド終了のみです。タイムアウト、キャンセルされたトランスポート、または不明な結果は盲目的に再実行されません。失敗して完了したコマンドを再実行しても安全であることは、タスク作成者が保証する必要があります。

リトライを使い切った後、`onFailure.command` または `onFailure.task` によって明示的なリカバリアクションを実行できます。どちらか一方を選択してください。その結果は `recovery` として個別に記録されます。クリーンアップが成功しても、元の失敗したアクションが成功に変わるわけではありません。リカバリも失敗した場合は、両方のエラーが参照可能な状態で残ります。

デプロイメントの場合は、リトライを決定する前に実際の操作状態を確認してください。状態やロールバックのコントラクトが必要な場合は、[Pipeline API](../../ops/pipeline.md) またはシステム固有のデプロイメント所有者を使用してください。YAML によるスケジューリングだけではそのコントラクトは提供されません。

## 並列実行 {#parallel-execution}

```yaml
version: "1.0"
tasks:
  independent-checks:
    parallel: true
    maxConcurrent: 2
    steps:
      - name: Package A
        command: pnpm --filter package-a test
      - name: Package B
        command: pnpm --filter package-b test
```

これは独立した操作にのみ使用してください。デフォルトの並列数上限は 8 です。フェイルファストはキュー内のステップを停止しますが、すでに開始されたステップの完了は待機します。`alwaysRun` ステップは、開始済みのすべての通常作業が終了した後に順序付けられたクリーンアップフェーズを形成し、実行中のワーカーとクリーンアップが競合するのを防ぎます。

インプロセススクリプトは、ネストされたタスクを経由する場合も含め、並列パイプライン内では実行できません。それらのプロセス全体やグローバルへの影響は Promise では分離できないためです。分離されたプログラムプロセスにはコマンドステップを使用するか、TypeScript プログラムに明示的に同時実行を所有させてください。

## 関連項目 {#see-also}

- [タスクコントラクトとリリースの境界](./overview.md)
- [コマンドタスクとスクリプトタスク](./simple-tasks.md)
- [パラメータと設定](../variables/overview.md)
- [Pipeline API](../../ops/pipeline.md)
