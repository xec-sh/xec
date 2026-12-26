---
title: "アーキテクチャ"
description: "Xec の技術アーキテクチャと設計"
slug: "/ja/docs/introduction/architecture"
locale: "ja"
canonicalId: "introduction/architecture"
canonicalSha256: "e4c6bee7c15e42bc"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/adapters/base-adapter.ts
  - apps/xec/src/main.ts
---

# アーキテクチャ {#architecture}

## システム概要 {#system-overview}

Xec には同じ実行モデルに対する 3 つのエントリーポイントがあります。直接的な操作のための CLI、プログラムによる制御のための TypeScript スクリプトおよびライブラリ呼び出し、そして再現可能なワークフローのためのプロジェクトタスクです。Core がコマンド実行を担い、Ops が操作の合成を担います。CLI は個別の実行エンジンを作ることなく、パース、設定、および対話機能を追加します。

このページではリポジトリのアーキテクチャについて説明します。インストールされたバージョンは公開された API のみを公開しており、ドキュメントが変更されたからといって未リリースのソース変更が利用できるわけではありません。エントリーポイントの選択とその境界については、[Xec を使うべき場面](./when-to-use.md)で説明しています。

## モノレポ構造 {#monorepo-structure}

公開された Xec コマンドがリポジトリのワークフローを管理し、Turborepo がワークスペースのビルドグラフとキャッシュを管理します:

:::filetree{title="xec/"}
- `apps/`
  - `xec/` — CLI アプリケーション（`@xec-sh/cli`）— シンラッパー
- `packages/`
  - `core/` — シェル実行エンジン（`@xec-sh/core`）
  - `ssh/` — SSH プロトコル、トラスト、および接続の所有権（`@xec-sh/ssh`）
  - `ops/` — DevOps 操作ライブラリ（`@xec-sh/ops`）
  - `kit/` — TUI/CLI コンポーネント（`@xec-sh/kit`）
  - `loader/` — スクリプト読み込みとモジュール（`@xec-sh/loader`）
  - `testing/` — 共有テストユーティリティ（`@xec-sh/testing`）
- `.xec/`
  - `commands/` — ネイティブのプロジェクトコマンドとその引数スキーマ
  - `lib/` — 共有リポジトリコマンドの実装
  - `config.yaml` — プロジェクトワークフロー
- `website/` — Lumen + Prism ドキュメントサイト
- `turbo.json` — ワークスペースのタスクグラフとキャッシュ
:::
### パッケージ依存関係 {#package-dependencies}

矢印は各パッケージから実行時にインポートするパッケージへ向かいます。`@xec-sh/testing` は他の Xec パッケージに依存せず、必要なランナーピアを通じて Vitest スイートから利用されるため、ここには示されていません。

```mermaid
flowchart TD
    CLI["@xec-sh/cli"] --> OPS["@xec-sh/ops"]
    CLI --> CORE["@xec-sh/core"]
    CLI --> KIT["@xec-sh/kit"]
    CLI --> LOADER["@xec-sh/loader"]
    CORE --> SSH["@xec-sh/ssh"]
    OPS --> CORE
    OPS --> KIT
    OPS --> LOADER
    LOADER --> KIT
```

## コアコンポーネント {#core-components}

### 1. 実行エンジン {#1-execution-engine}

実行エンジン（`packages/core/src/core/execution-engine.ts`）は、次の役割を担う中核コンポーネントです:

- コマンドテンプレートのパース
- 適切なアダプターの選択
- 実行ライフサイクルの管理
- ストリーミングとバッファリングの制御
- エラーハンドリングの提供

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  const result = await engine.execute({ command: 'printf ready' });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

### 2. アダプターシステム {#2-adapter-system}

アダプター（`packages/core/src/adapters/`）は環境固有の実装を提供します:

#### ベースアダプターインターフェース {#base-adapter-interface}

```typescript
import type { LocalAdapter } from '@xec-sh/core';

// Inspect the real adapter contract rather than copying a second interface.
type ExecuteCommand = Parameters<LocalAdapter['execute']>[0];
type ExecuteResult = Awaited<ReturnType<LocalAdapter['execute']>>;
```

#### アダプター実装 {#adapter-implementations}

- **LocalAdapter**: ネイティブプロセスでの実行
- **SSHAdapter**: SSH 経由でのリモート実行
- **DockerAdapter**: Docker API 経由でのコンテナ実行
- **KubernetesAdapter**: `kubectl` 経由での Pod 実行

### 3. コマンドビルダー {#3-command-builder}

エンジンはタグ付きテンプレートをパースし、補間された値をエスケープして、選択されたアダプターに `Command` を渡します。文字列としてのシェル構文は明示的なまま保たれ、値がシェルプログラムになることはありません:

```typescript
import { $ } from '@xec-sh/core';

const filename = 'report with spaces.txt';
await $`printf '%s\n' ${filename}`;
```

### 4. 接続管理 {#4-connection-management}

#### 接続プール {#connection-pool}

```typescript
import { $ } from '@xec-sh/core';

const target = $.ssh('deploy@server.example.com');
try {
  await target`uptime`;
  await target`df -h`;
} finally {
  await $.dispose();
}
```

#### SSH 接続プール {#ssh-connection-pool}

公開された 0.13.0 アーキテクチャでは、`@xec-sh/ssh` がこのプールを所有しています。Core はコマンドポリシーと結果のマッピングを担い、第 2 の接続レジストリは持ちません。[接続と障害](../ssh/connections.md)を参照してください。

- 永続的な SSH 接続を維持
- プールサイズとアイドルタイムアウトを設定可能
- 切断された接続は破棄され、不確実なリモート結果が暗黙的にリプレイされることはありません
- 接続のヘルスチェック

### 5. CLI レイヤー {#5-cli-layer}

CLI（`apps/xec/src/`）は次の機能を提供します:

- コマンドのパースとルーティング
- 設定の読み込み
- スクリプトの実行
- タスク管理
- 対話機能

```bash
xec run scripts/inspect.ts
xec on deploy@server.example.com 'uptime'
xec in app 'node --version'
```

## データフロー {#data-flow}

### コマンド実行フロー {#command-execution-flow}

コマンドは CLI からエンジンを経由して選択されたアダプターへと渡され、結果は同じ経路を逆向きに返されます:

```mermaid
sequenceDiagram
    participant User
    participant CLI
    participant Engine
    participant Adapter
    participant Target
    
    User->>CLI: xec command
    CLI->>Engine: execute(command)
    Engine->>Adapter: select & prepare
    Adapter->>Target: execute
    Target-->>Adapter: output/result
    Adapter-->>Engine: process result
    Engine-->>CLI: return result
    CLI-->>User: display output
```

### 設定の読み込み {#configuration-loading}

実行開始前に、設定は次の 3 つのソースからマージされます:

```mermaid
flowchart LR
    A["CLI args"] --> D["Config resolver"]
    B["Config file"] --> D
    C["Env vars"] --> D
    D --> E["Merged config"]
    E --> F["Execution context"]
```

## テンプレートリテラル処理 {#template-literal-processing}

### パースフェーズ {#parse-phase}

```typescript
import { $ } from '@xec-sh/core';

const value = 'one argument; not another command';
await $`printf '%s\n' ${value}`;
```

### コンパイルフェーズ {#compilation-phase}

```typescript
import { ExecutionEngine, type Command } from '@xec-sh/core';

const command: Command = {
  command: process.execPath,
  args: ['-e', 'console.log("ready")'],
  shell: false,
};
const engine = new ExecutionEngine();
try { console.log((await engine.execute(command)).stdout); }
finally { await engine.dispose(); }
```

## エラーアーキテクチャ {#error-architecture}

### エラー階層 {#error-hierarchy}

実行時の失敗では、`packages/core/src/core/error.ts` でエクスポートされているエラークラスを使用します。入力エラーやアプリケーションエラーは通常の JavaScript エラーになることもあります。実際のクラスと安定した `code` / `kind` フィールドを使用してください:

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try { await $`exit 7`; }
catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode);
  else if (error instanceof ExecutionError) console.error(error.code, error.kind);
  else throw error;
}
```

### エラーフロー {#error-flow}

失敗した実行は、発生した問題に対応するサブクラスとして表面化します:

```mermaid
flowchart TD
    A["Command execution"] --> B{"Succeeded?"}
    B -->|"exit code 0"| C["ExecutionResult"]
    B -->|"non-zero exit"| D["CommandError"]
    B -->|"timeout"| E["TimeoutError"]
    B -->|"connection failure"| F["ConnectionError"]
```

## パフォーマンスの最適化 {#performance-optimizations}

### 1. 接続プーリング {#1-connection-pooling}

- **SSH**: コマンド間で SSH 接続を再利用
- **Docker**: Docker クライアント接続を維持
- **Kubernetes**: すべての操作に対して明示的に選択されたコンテキストと kubeconfig を保持

### 2. 遅延読み込み {#2-lazy-loading}

```typescript
// A project can load a library only when the operation needs it.
const { Pipeline } = await import('@xec-sh/ops/pipeline');
const plan = Pipeline.create('inspect').step('version', { run: 'node --version' });
const result = await plan.run();
if (!result.success) throw new Error('Inspection failed');
```

### 3. ストリーム処理 {#3-stream-processing}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`printf 'one\ntwo\n'`) {
  console.log(line);
}
```

### 4. 並列実行 {#4-parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.exitCode));
```

## セキュリティアーキテクチャ {#security-architecture}

### 1. 入力のサニタイズ {#1-input-sanitization}

```typescript
import { $ } from '@xec-sh/core';

const untrustedFilename = 'file; echo not-a-command';
await $`printf '%s\n' ${untrustedFilename}`;
// $.raw deliberately disables interpolation escaping. Use it only with trusted shell text.
```

### 2. シークレット管理 {#2-secret-management}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const apiToken = await secrets.get('API_TOKEN');
if (!apiToken) throw new Error('API_TOKEN is not configured');
// Pass it to the intended authenticated operation; do not print it.
```

### 3. 権限モデル {#3-permission-model}

Xec はローカルプロセスの権限および設定されたリモート ID の権限で実行されます。OS レベルのサンドボックスではありません。制限されたサービス ID とターゲット認証情報を使用し、アプリケーションに必要なアダプターと操作のみを有効化してください。コマンドのエスケープや診断情報のマスキングは認可の代わりにはなりません。

## 拡張ポイント {#extension-points}

### 1. カスタムアダプター {#1-custom-adapters}

アダプター実装は内部の `BaseAdapter` コントラクトとエンジンレジストリに従います。これは Core へのコントリビューションであり、独立したパブリックなプラグイン API ではありません。[アダプター開発ガイド](../core/execution-engine/adapters/concept.md)では、バリデーション、ストリーミング、エラー、および破棄処理について説明しています。ドキュメントから抜粋した省略インターフェースを別の実行メカニズムにコピーしないでください。

### 2. コマンドフック {#2-command-hooks}

監視にはエンジンで宣言されたフックとイベント型を使用してください。テレメトリは実行可能な入力から分離し、エラー伝播とキャンセル処理を保持してください。パブリックなインターフェースについては[実行エンジンリファレンス](../api/execution-engine.md)に記述されています。

### 3. プラグインシステム {#3-plugin-system}

CLI は `.xec/commands` からプロジェクトコマンドを検出し、ライブラリは通常のインポートと関数を通じて合成されます。独立したパブリックな `Plugin.install(xec)` コントラクトはありません。[コマンドの作成](../commands/custom/creating-commands.md)を参照してください。

## テストアーキテクチャ {#testing-architecture}

### ユニットテスト {#unit-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains the command exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
});
```

### 統合テスト {#integration-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH output', () => {
  it('preserves output from the fixture', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    expect(await target`printf ready`.text()).toBe('ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### テストユーティリティ {#test-utilities}

`@xec-sh/testing` は名前付きの SSH/Docker フィクスチャ、Kind クラスタマネージャ、バイナリ検出、およびシェル名バリデーションを提供します。宣言された Vitest ランナーが必要であり、フィクスチャのスキップはテスト結果上で可視のまま維持される必要があります。

## ビルドシステム {#build-system}

### Turborepo パイプライン {#turborepo-pipeline}

リポジトリでは、ピン留めされた公開版の Xec CLI を使用して `.xec/config.yaml` からプロジェクトタスクを実行します。Xec がワークフローとリリースポリシーを所有し、Turbo がワークスペースの依存関係グラフ、ビルド順序、およびタスクキャッシュを所有します。`pnpm build` は `xec run build` を呼び出し、`turbo run build --filter=@xec-sh/cli` を実行します。これにより CLI とその前提となるビルドが選択されます。`pnpm build:full` はすべてのワークスペースをビルドします。

ビルドはワークスペース依存関係のビルドに依存します。型チェックはそれらのビルドされた公開型宣言を待ち、その後 Turbo のタスクキャッシュを再利用します。共有の TypeScript 設定とコンパイラランチャーは明示的なグローバルキャッシュ入力です。パッケージのコンパイル方法を変更すると、影響を受けるキャッシュ済み結果が無効化されます。リポジトリコマンドの型チェックは `.xec/tsconfig.json` で別途行われ、パッケージソースと一緒にリントされます。

各パッケージのスクリプトは、たとえば `pnpm --dir ../.. run package:build packages/core` のようにリポジトリルートから公開ドライバを呼び出します。ルートスクリプトは Node を使用してピン留めされた Xec CLI を直接実行します（新規に依存関係をインストールした隔離リリーススナップショット内でも同様です）。共通の Ops パイプラインはコンパイラ設定を検証し、`dist` のプライベートな兄弟ディレクトリに出力し、オプションで Bun を使って Kit をバンドルし、`dist` を置き換える前に出力を検証します。その際、ソースマップパスを保持し、成果物からコンパイラキャッシュファイルを除外します。`xec package clean` はそのパッケージの生成された `dist` のみを削除します。どちらの操作も、リリース準備と同じパッケージ単位のロックを取得します。

コンパイルに失敗した場合、以前の成果物はそのまま残されます。インストールの失敗時は、ファイルシステムがその復旧を確認できた場合に元の状態を復元します。復元に失敗した場合は、調査のために新旧のディレクトリと所有権ロックを保持します。この 2 回のリネームによる公開はクラッシュアトミックなファイルシステムトランザクションではないため、リネーム間にプロセスが強制終了した場合はそれらの正確なパスを照合して整合性を取る必要があります。クリーンアップエラーは元の失敗を隠蔽せず、保持されます。

Turbo キャッシュのヒットは再利用可能なタスク結果であり、リリース受入ではありません。リリース API は公開前にソースの同一性、アーカイブバイト列、およびコンシューマコントラクトを別途検査します。ネイティブ統合チェックには依然として実際のランタイムと外部フィクスチャが必要であり、過去にキャッシュされたユニットテスト結果で代用することはできません。

### TypeScript 設定 {#typescript-configuration}

ビルドと型チェックは、宣言された `@typescript/native` エイリアスを通じて **TypeScript 7** を使用します。その `tsc` 実行可能ファイルはパッケージスクリプトおよび共有コンパイラランチャーによって選択されます。`typescript` インポートは、ソース AST を検査するツール向けに TypeScript 6 JavaScript Compiler API へ個別にバインドされており、ビルドコンパイラを選択するものではありません。

ルートの `tsconfig.json` は厳格なチェックと NodeNext モジュールセマンティクスを提供します。パッケージ設定は独自のソース/出力境界を宣言します。JavaScript の出力と型宣言の生成はパッケージビルドの一部であり、`typecheck` は `--noEmit` を使用します。実際にインストールされる正確なバージョンは凍結されたロックファイル（frozen lockfile）に従います。

オーケストレーターを変更してもコンパイラ自体は速くなりません。同一のソース、コンパイラ、マシン、およびキャッシュ状態（未変更ビルドと単一パッケージ変更のケースを含む）を用いてエンドツーエンドのビルド速度を評価してください。プロジェクトコマンド内に第 2 のビルドスケジューラを追加するのではなく、グラフとキャッシュの所有者を明確に保ってください。

## デプロイアーキテクチャ {#deployment-architecture}

### パッケージの公開 {#package-publishing}

リポジトリは `@xec-sh/cli/release` から `workspaceRelease` を登録します。そのポリシーでは、パッケージスコープ、GitHub リポジトリ、レジストリ、必須 CI、および Core、SSH、Linux ヘルパーに対するアーカイブチェックが指定されています。

```mermaid
flowchart LR
    A["--prepare"] --> B["Checked archives, SHA-512 inventory and local tag"]
    B --> C["--push"]
    C --> D["main and tag on origin"]
    D --> E["Required push CI passes on that commit"]
    E --> F["--ship --managed-registry"]
    F --> G["Registry archives verified"]
    G --> H["GitHub release verified"]
```

リトライでは封印されたバイト列と元のノート範囲を使用します。GitHub の復旧のみが残っている場合、`--github-only` はリリースを書き込む前にレジストリの全インベントリを検証します。前提条件、認証、および復旧については[検証済みパッケージリリース](../ops/release.md)を参照してください。

### 配布チャネル {#distribution-channels}

Omnitron レジストリが SSH クライアントを含むパブリック npm パッケージを提供します。GitHub Releases には検証済みのタグ、リリースノート、およびパッケージインベントリが記録されます。このワークスペースレシピでは、スタンドアロンバイナリ、Docker イメージ、または Homebrew フォーミュラは公開されません。

## ドキュメントアーキテクチャ {#future-architecture}

### Lumen と Prism {#planned-enhancements}

Web サイトは `website/package.json` でピン留めされた公開版の Lumen および Prism パッケージを使用してビルドされています。Lumen が Markdown のコンパイル、コードハイライト、コーパスリンクチェック、検索インデックス作成、および選択的 React ハイドレーションを担います。Prism が共有テーマ、コントロール、およびアクセシブルなインタラクションプリミティブを提供します。

Xec はサイトビルドを実行し、パブリックなルート/アンカーコントラクトを検証します。ホームページのサンプルは単一のソースインベントリから生成され、サーバーレンダリング、インタラクティブタブ、コピーアクション、およびドキュメントコンパイラチェックで共有されます。ネイティブの `xec docs check` コマンドは、ビルドされたワークスペースのパブリックエクスポートに対してサンプルをコンパイルします。サンプルを実行したり API スタブで代用したりはしません。ブラウザテストが生成されたページを検証します。スコープ指定されたチェックと、公開ドライバおよび候補ワークスペース宣言の違いについては、[Contributing](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md) で説明しています。

タスク依存関係、パイプライン、およびワークフローオーケストレーションは既存の [Ops](../ops/index.md) の機能であり、Web サイトが独自のタスクエンジンを実装することはありません。

## アーキテクチャ上の責務 {#summary}

各保証はその所有者に委ねてください。Core は実行 ID、結果、ストリーム、およびライフサイクルのセマンティクスを保持します。Ops はそれらの機能を明示的な失敗・復旧ポリシーを持つ操作へと合成します。CLI はそれらの操作をネイティブな引数バリデーション付きで人間とエージェントに公開します。ドキュメントとテストは同じパブリックパスを通る必要があり、報告される成功はスキップまたは未実装の操作ではなく、実際に観測された結果を表していなければなりません。

## 関連項目 {#related-documentation}

- [コアコンセプト](./core-concepts.md)
- [実行エンジン](../core/execution-engine/overview.md)
- [アダプター開発](../core/execution-engine/adapters/concept.md)
- [パフォーマンスと最適化](../core/execution-engine/performance/optimization.md)
