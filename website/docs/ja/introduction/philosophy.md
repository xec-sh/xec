---
sidebar_position: 3
sidebar_label: "設計思想"
title: "設計思想と原則"
description: "テスト、タスク、コマンドのそれぞれに何を配置すべきか、また実行失敗をどのように扱うかを決定します。"
slug: "/ja/docs/introduction/philosophy"
locale: "ja"
canonicalId: "introduction/philosophy"
canonicalSha256: "37defeb11d789f73"
---

# 設計思想と原則 {#philosophy--design-principles}

あるストアでは無料サンプルを受け付ける一方で、1 セント未満の端数金額を拒否するとします。このルールはどこに置くべきでしょうか？カタログのテストに記述してください。そのテストに Xec タスクで安定した名前を付けます。これにより、開発者も CI もルールを再実装することなく `xec run check` を実行できるようになります。

## コアとなる設計思想 {#core-philosophy}

### 一度書けば、どこでも実行できる {#write-once-execute-anywhere}

Xec はローカル、SSH、Docker、Kubernetes のコマンドに対して共通の実行 API を提供します。それでも、どのプログラム、ファイル、権限が利用可能かはターゲットによって決まります。結果を再現するには、各実行先に同じ入力とツールを用意してください。

## 設計原則 {#design-principles}

### 1. 小さく始める {#1-simplicity-without-sacrifice}

テストを実行するには、`command` を 1 つ持つ名前付きタスクだけで十分です。次のアクションが結果に依存するようになった段階で TypeScript を導入してください。

### 2. データとコマンドを分離する {#2-safety-by-default}

ファイル名などの値には引数配列を使用してください。プログラムに渡す前に、呼び出し元がどのファイルを選択できるかを確認してください。

### 3. 既存ツールを組み合わせる {#3-composability}

アサーションの報告はテストランナーに任せ、パッケージの順序付けはビルドツールに任せてください。Xec はそれらの境界をまたぐ操作を調整します。

### 4. 実行を再現可能にする {#4-predictable-behavior}

タスク、テスト、ロックファイルを一緒にコミットしてください。作業ディレクトリと必要なランタイムをドキュメント化してください。

### 5. 次のステップを明確にする {#5-developer-ergonomics}

失敗したルールと影響を受ける項目を明示してください。「Invalid price for mug（マグカップの価格が無効です）」と表示されれば、カタログの編集者はどこを見ればよいかが分かります。

### 6. 必要に応じて機能を追加する {#6-progressive-enhancement}

ストアに 2 つ目のカタログが増えたらタスクパラメータを追加してください。呼び出し元が独自のフラグやヘルプを必要とするようになったら、[カスタムコマンド](../commands/custom/creating-commands.md) を追加してください。

### 7. 必須の失敗で停止する {#7-fail-fast-fail-clearly}

カタログチェックが失敗した場合は公開を阻止しなければなりません。任意のレポートには別のポリシーを設定できます。その選択を呼び出し箇所で明確にしてください。

### 8. 所有するリソースをクリーンアップする {#8-resource-management}

リソースを取得したらクリーンアップを登録してください。自分が所有するエンジンはコマンド完了後に閉じてください。共有エンジンは所有者に任せてください。

### 9. 公開インターフェースを再利用する {#9-extensibility}

ターミナルの選択 UI には [Kit](../kit/index.md) を、依存ステップには [Ops](../ops/pipeline.md) を使用してください。プロジェクト固有の選択はプロジェクト内に保ってください。

### 10. 並列化する前に計測する {#10-performance-consciousness}

個々のチェックの実行時間を計測してください。十分なメモリがあり、出力パスが分離されている場合にのみ、独立したチェックを同時に実行してください。

## Xec のアプローチ {#the-xec-way}

### 実行可能ファイルを選択する {#think-in-commands-not-apis}

[最初の自動化](../guides/automation/first-automation.md) ではタスクを使用しています。既存の Node アプリケーションから同じテストを実行する必要がある場合は、Core を直接呼び出すことができます。このスタンドアロン例は、`@xec-sh/core` がインストールされたプロジェクトルートから実行されます。

```typescript
import { $ } from '@xec-sh/core';

try {
  const result = await $.execute({
    command: process.execPath,
    args: ['--test', 'test/catalog.test.mjs'],
    shell: false,
  });
  process.stdout.write(result.stdout);
} finally {
  await $.dispose();
}
```

### 一度に 1 つの操作を合成する {#compose-dont-complicate}

この例では現在の Node 実行可能ファイルと同じテストファイルを使用しています。ビジネスルールの実装は 1 つだけです。

### デフォルトの挙動を知る {#trust-the-defaults}

ゼロ以外の終了コードはデフォルトでコマンドを拒否します。呼び出し元が成功を必要とする場合は、その拒否をそのまま伝播させてください。

### 想定される終了を処理する {#handle-errors-explicitly}

ツールがゼロ以外のステータスを想定内の回答として定義している場合は、`.nothrow()` を使用して結果を検査してください。その他の失敗は個別に処理してください。[エラーハンドリング](../core/execution-engine/features/error-handling.md) を参照してください。

### 型と動作を確認する {#leverage-type-safety}

TypeScript は Core に渡すオプションをチェックできます。既知の失敗に対してコマンドを実行し、その周囲に構築したポリシーをテストしてください。

## よくある間違い {#anti-patterns-to-avoid}

### 2 つのツールに同じ仕事をさせる {#dont-fight-the-abstraction}

CI がタスク内のコマンドを繰り返していると、ローカルの修正が CI に反映されないことがあります。CI からはタスクを直接呼び出すようにしてください。

### 失敗を握りつぶす {#dont-ignore-errors}

ログを記録してそのまま戻る catch ブロックがあると、チェックが失敗した後もリリースが進行してしまうことがあります。コンテキストを追加する際も失敗を保持してください。

### クリーンアップを早すぎる段階で開始する {#dont-assume-synchronous-behavior}

拒否された Promise の裏で他の処理が実行中のまま残ることがあります。ワークスペースを削除する前に、すべての書き込み処理が完了するのを待ってください。

### 任意の入力を信頼する {#dont-bypass-security-features}

シェルを実行しない場合でも、プログラムは `-` で始まるファイル名をオプションとして扱うことがあります。入力を検証し、実行可能ファイルがサポートしている場合はオプション終了マーカーを使用してください。

## まとめ {#conclusion}

まずは [動作するチェック](../guides/automation/first-automation.md) から始めましょう。ターゲット、ビルドグラフ、またはデプロイステップを追加するタイミングを判断するには、[ワークフロー設計ガイド](../guides/automation/workflow-design.md) を参照してください。
