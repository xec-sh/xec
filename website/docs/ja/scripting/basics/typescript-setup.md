---
title: "TypeScript セットアップ"
description: "Xec スクリプトの TypeScript 設定、公開型、および検証"
slug: "/ja/docs/scripting/basics/typescript-setup"
locale: "ja"
canonicalId: "scripting/basics/typescript-setup"
canonicalSha256: "a52807b6e2a2a272"
---

# Xec スクリプトのための TypeScript 設定 {#typescript-configuration-for-xec-scripts}

Xec は TypeScript スクリプトを直接読み込みます。トランスパイルによってスクリプトは実行可能になり、`tsc --noEmit` は実行前に別途型を検証します。

## 設定不要の TypeScript {#zero-configuration-typescript}

```bash
xec run script.js
xec run script.ts
```

スクリプトローダーは `.ts`、`.mts`、および JavaScript 拡張子をサポートしています。スクリプトは JSX レンダリング環境ではありません。

## 組み込みの型定義 {#built-in-type-definitions}

インターフェースをローカルで再定義するのではなく、パッケージの公開型を使用してください。

```typescript
import { $, type ProcessPromise, type ExecutionResult } from '@xec-sh/core';

const pending: ProcessPromise = $`node --version`;
const result: ExecutionResult = await pending;
console.log(result.stdout);
```

## TypeScript プロジェクトの作成 {#creating-a-typescript-project}

### 基本的なセットアップ {#basic-setup}

スクリプトプロジェクトで直接インポートするパッケージを宣言してください。グローバルにインストールされた CLI の TypeScript 型宣言は、無関係なプロジェクトからは参照できません。

```bash
npm init -y
npm pkg set type=module
npm config set registry=https://registry.omnitron.dev/ --location=project
npm install --save-exact @xec-sh/core@0.13.10 @xec-sh/ops@0.13.10
npm install --save-exact --save-dev @xec-sh/cli@0.13.10 typescript @types/node
```

`tsconfig.json` で ESM 対応の解決方法を使用します。

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["scripts/**/*.ts", "xec-env.d.ts"],
  "exclude": ["node_modules", "dist"]
}
```

次のセクションにあるインポート記述を含む `xec-env.d.ts` を作成し、検証と実行を行います。

```bash
npx tsc --noEmit
npx xec run scripts/inspect.ts
```

## グローバルコンテキストの型定義 {#type-definitions-for-global-context}

```typescript
import '@xec-sh/cli/globals';
```

これにより、Xec のテストで実際の CLI と照合検証されているものと同じ型宣言が読み込まれます。

- `$`: ローカルで呼び出し可能な Core エンジン。
- `$target`: `xec run`、`xec on`、または `xec in` で選択されたエンジン。
- `$targetInfo`: Loader の `TargetInfo` メタデータ。`name` と `type` が必須です。
- `args` および `argv`: スクリプト引数と呼び出しコンテキスト。
- `use` および `x`: 動的モジュール読み込みヘルパー。
- `fs`、`path`、`glob`、`which`、`sleep`、`retry`、`within`、`parseArgs`、`log`、`prism`、`kit` を含む Ops ユーティリティ。
- `Xec` 型名前空間およびその公開 Core／設定型。

`__filename` と `__dirname` は実行時に注入され、Node の型によって宣言されています。`fetch` はランタイムによって提供されます。`$config`、`chalk`、`_`、`dayjs` は Xec のグローバル変数ではありません。アプリケーションの依存関係は明示的にインポートしてください。パッケージの型宣言とは別に、2 つ目の `declare global` リストを維持しないでください。

```typescript
import '@xec-sh/cli/globals';
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(target.type, target.name);
await $target`node --version`;
```

これらの型宣言は Xec によって実行されるスクリプトを記述したものです。型宣言ファイルをインポートしても、通常の `node` 実行時にグローバル変数が注入されるわけではありません。

## 高度な型パターン {#advanced-type-patterns}

### カスタムコマンドビルダー {#custom-command-builders}

別のコマンドビルダークラスを導入するのではなく、既存の設定済みエンジンを使用してください。各設定呼び出しは実行コンテキストを返します。

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

const build: CallableExecutionEngine = $.cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30_000);
await build`npm run build`;
```

### 結果の型ガード {#result-type-guards}

実際の結果オブジェクトにはすでにステータスが含まれています。`ok` が真になるには、正常終了と終了シグナルなしの双方が満たされる必要があります。

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function report(result: ExecutionResult): void {
  if (result.ok) console.log(result.stdout);
  else console.error(result.exitCode, result.signal, result.cause, result.stderr);
}
report(await $`npm test`.nothrow());
```

### 汎用コマンドラッパー {#generic-command-wrappers}

共有の retry ヘルパーはファクトリ関数を受け取り、推論された戻り値の型を保持します。既存の ProcessPromise に対して `await` を繰り返しても、コマンドが再実行されることはありません。

```typescript
import { $ } from '@xec-sh/core';
import { retry } from '@xec-sh/ops';

const result = await retry(
  () => $`curl --fail https://api.example.com/health`,
  { maxAttempts: 3, initialDelay: 1000 },
);
console.log(result.stdout);
```

繰り返し実行しても問題のない操作のみをリトライしてください。リモートでの変更処理の完了状態が不明な場合は、自動的な再実行ではなく、状態の確認と整合（reconciliation）が必要です。

## モジュールインポートと NPM パッケージ {#module-imports-and-npm-packages}

### 型付きの動的インポート {#dynamic-imports-with-types}

通常の動的インポートでは、パッケージからエクスポートされた型が保持されます。

```typescript
const { join } = await import('node:path');
const output = join(process.cwd(), 'dist');
console.log(output);
```

`use()` は実行時にローカルまたはリモートのモジュールを解決できますが、未宣言のリモートパッケージに対するコンパイル時の型宣言を自動生成することはできません。スクリプトに静的な型チェックが必要な場合はパッケージをインストールして固定（pin）し、リモート API を推測するだけのアンビエントインターフェースを独自に作成することは避けてください。

公開されている 0.13.0 のソースでは、存在しない bare import はローカルで失敗します。ローダーが内部パッケージ名を CDN に漏らしたり、同じ名前の公開パッケージをフェッチしたりすることはありません。リモート解決には明示的な URL、または `npm:` のようなリモートプレフィックスが必要です。これらのモジュールはアプリケーション側が選択するものであり、Xec 自身のランタイム依存関係ではありません。

### リモートモジュールの整合性 {#remote-module-integrity}

フェッチされたモジュールはプロセスの権限で実行されます。ローダーは実行前にリモートのバイト列を検証し、そのダイジェストをモジュールロックファイルに記録します。この整合性チェックは、モジュールの動作をサンドボックス化するものではありません。

| モード | 動作 |
| --- | --- |
| `lockfile` | 初回フェッチ時にダイジェストを記録し、以降のバイト列が一致することを要求する。 |
| `strict` | 事前に記録された URL／ダイジェストを要求する。 |
| `off` | ダイジェストチェックのみを無効化する。プロトコルおよびホストポリシーは引き続き適用される。信頼されたビルド入力やデプロイ入力には不適切。 |

```typescript
import { ModuleLoader } from '@xec-sh/loader';

const options: ConstructorParameters<typeof ModuleLoader>[0] = {
  cacheDir: '.xec/module-cache',
  integrity: {
    mode: 'strict',
    allowedHosts: ['esm.sh'],
    lockfilePath: './module-lock.json',
  },
};
const loader = new ModuleLoader(options);
```

`module-lock.json` とその兄弟ディレクトリである `module-lock.json.pins/` の両方を、レビュー済みのリリース入力と一緒に管理してください。公開されている 0.13.0 では、この JSON ファイルは v2 ストア記述子であり、ディレクトリ内の各ファイルは 1 つの正規 URL を（先頭の BOM を含む）正確な UTF-8 バイト列に固定します。複数の書き込みプロセスが同時に異なる pin を追加することはできますが、既存のダイジェストを置き換えることはできません。URL の同一性にはクエリ文字列も含まれます。保存される診断用 URL からは認証情報とクエリ値が除外されます。

不一致が発生した場合は、信頼入力を変更する前に意図したアップストリームのソースを確認してください。エラーを消すためだけに pin を削除すると、次回使用時に新しいコードを受け入れてしまいます。古い変換済みソースロックおよび変更可能な v2 スナップショットは変更されずに拒否されます。明示的にイミュータブルストアを作成する前に、そのソースをレビューしてください。

HTTP 取得では、リトライ・リダイレクト・レスポンスボディ全体を通じて単一のデッドラインが適用されます。すべてのホップがホストポリシーを満たす必要があり、カスタムヘッダーは元のオリジンにのみ送信され、共有レスポンスキャッシュをバイパスします。各ソースは Content-Length がないレスポンスを含め 8 MiB に制限されています。ネイティブグラフの準備処理のデフォルト上限は、30 秒、128 URL、合計ソースサイズ 32 MiB、同時フェッチ数 4 です。異なる上限を設定するには、ローダーの `graph` オプションを設定してください。

### ネイティブモジュールグラフ {#native-module-graphs}

公開されている 0.13.0 のローダーは、エントリを評価する前にすべてのリテラルなリモート依存関係を準備します。ネイティブ ESM は循環参照、ライブバインディング、デフォルトエクスポート、および top-level await を保持します。不正な依存関係は、モジュールの副作用が発生する前に失敗します。プレーンな JavaScript はバンドルや書き換えが行われず、TypeScript/JSX には共有トランスフォーマーが使用されます。

リモートグラフには HTTP(S) ESM 依存関係または明示的な `node:` 組み込みモジュールが必要です。Bare パッケージ、CommonJS、import attributes、およびアセットは拒否されます。プロバイダープレフィックスは URL を選択するだけであり、任意のパッケージを対応する ESM へ変換するものではありません。レビュー済みの ESM エンドポイントを使用してください。JSR パッケージのメタデータ／export-map 解決は実装されていません。

評価せずにリモートターゲットを検証するには、`ModuleLoader.prepare(specifier, { signal })` を使用します。計算された動的インポートの場合は、エクスポートされた関数を呼び出す前に、考えられるターゲットを事前に準備してください。未準備のターゲットはネットワークリクエストを行わずに `MODULE_NOT_PREPARED` で失敗します。ランタイムエラーのラッピングにより、カスタムコードなしでメッセージのみが保持される場合があります。

`ModuleGraph` はローカルコマンドグラフも所有します。これにはネイティブの同期的な `module.registerHooks`（その機能を備えた Node 22.15 以降）が必要です。ネイティブテストは Node 22/24 および Deno 2.9.8 をカバーしています。Node 20 および Bun はフェッチ前にグラフ作成を拒否します。既存のスクリプト API は宣言されたランタイムサポートを維持します。

エクスポートされたコールバックが完了するまでローダーまたはグラフを保持し、その後 `dispose()` を呼び出してください。破棄処理はアクティブな準備／評価がある場合は拒否します。AbortSignal は準備処理をキャンセルしてリクエストをドレインしますが、すでに実行中の JavaScript や top-level await を中断することはできません。実行自体に厳密なデッドラインが必要な場合は、プロセス分離を使用してください。

1 つの所有者に対する繰り返しのインポートは、同じ名前空間と副作用を共有します。`clearCache()` は pin、呼び出し元ファイル、およびライブモジュール ID を保持したまま HTTP レスポンスをクリアしますが、アクティブなモジュール操作がある場合は拒否します。`cache: false` はレスポンスの保持を無効化しますが、そのネイティブの同一性は保持します。破棄してもランタイムの ESM レジストリからアンロードされるわけではないため、無制限にリロードする必要がある場合は新しいプロセスを使用してください。

別個の `ModuleExecutor` はデフォルトで ESM を使用し、CommonJS/UMD を使用するには明示的な選択が必要です。実行エラーが別のフォーマットでリトライされることはありません。インライン評価では、インポートがプロジェクト相対の意味を保持できるよう、書き込み可能な作業ディレクトリが必要です。

### NPM パッケージの型 {#npm-package-types}

プラットフォームの `fetch` を使用し、外部データは実行時に検証してください。型アサーションだけでは JSON は検証されません。

```typescript
interface ApiResponse { id: number; name: string }

function isApiResponse(value: unknown): value is ApiResponse {
  if (typeof value !== 'object' || value === null) return false;
  return 'id' in value && typeof value.id === 'number'
    && 'name' in value && typeof value.name === 'string';
}

async function fetchData(): Promise<ApiResponse> {
  const response = await fetch('https://api.example.com/data');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const value: unknown = await response.json();
  if (!isApiResponse(value)) throw new Error('Invalid API response');
  return value;
}
```

## 設定の型 {#configuration-types}

### 型付き設定アクセス {#typed-configuration-access}

公開設定 API を明示的に読み込み、実際の設定型を使用してください。

```typescript
import { config, type Configuration } from '@xec-sh/ops';

await config.load();
const targets = config.get<Configuration['targets']>('targets');
const production = targets?.hosts?.production;
if (production) console.log(production.host);
```

名前付きターゲットは `hosts`、`containers`、および `pods` の下にグループ化されています。フラットなマップではなく、`$targetInfo.config` には選択されたターゲットの設定のみが含まれます。

## 型を使ったエラーハンドリング {#error-handling-with-types}

### カスタムエラー型 {#custom-error-types}

アプリケーションのコンテキストを追加する際も、元の原因（cause）を保持してください。

```typescript
import { $, CommandError } from '@xec-sh/core';

class DeploymentError extends Error {
  constructor(readonly stage: string, cause: unknown) {
    super(`Deployment failed during ${stage}`, { cause });
    this.name = 'DeploymentError';
  }
}

async function build(): Promise<void> {
  try { await $`npm run build`; }
  catch (error) { throw new DeploymentError('build', error); }
}

try { await build(); }
catch (error) {
  if (error instanceof DeploymentError && error.cause instanceof CommandError) {
    console.error(error.stage, error.cause.exitCode);
  }
  throw error;
}
```

## IDE 統合 {#ide-integration}

### VS Code の設定 {#vs-code-setup}

プロジェクトにインストールされている TypeScript と、CI と同じ `tsconfig.json` を使用してください。標準の TypeScript パッケージの場合、ワークスペース SDK は `node_modules/typescript/lib` です。コンパイラのエイリアスやネイティブコンパイラを使用している場合は、そのパスが存在すると決めつけず、お使いのエディタがサポートする SDK を設定してください。

ローカルにインストールされた CLI は、シェルのラッパーを介さずに直接デバッグできます。

```json
{
  "version": "0.2.0",
  "configurations": [{
    "type": "node",
    "request": "launch",
    "name": "Debug Xec Script",
    "program": "${workspaceFolder}/node_modules/@xec-sh/cli/bin/xec",
    "args": ["run", "${file}"],
    "skipFiles": ["<node_internals>/**"],
    "console": "integratedTerminal"
  }]
}
```

## TypeScript スクリプトのテスト {#testing-typescript-scripts}

### ユニットテスト {#unit-testing-with-jest}

同じアプリケーション関数を任意のテストランナーでテストできます。Xec の公開フィクスチャヘルパーは **Vitest** を必要とするため、ここの例ではそのランナーを使用しています。

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it('rejects unsafe fixture names', () => {
  expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
});
```

### 統合テスト {#integration-testing}

ProcessPromise を捏造することなく、実際の実行 API をテストしてください。

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('reports a real child exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

CLI 境界のテストおよび分離された SSH テストについては、[コマンドのテスト](../../commands/custom/command-testing.md) を参照してください。統合テストをスキップする理由は明確に確認できる状態を維持してください。

## ベストプラクティス {#best-practices}

1. 副作用を伴うスクリプトを実行する前に型を検証する。
2. 独自のコピーや広範な `any` 宣言を維持するのではなく、公開型をインポートする。
3. 型を絞り込む前に、ユーザー入力や外部 JSON を検証する。
4. 操作の完了とリソースのクリーンアップを待機し、キャンセル状態とエラー原因を保持する。
5. デプロイ、リリース、リトライのロジックは既存の共有 API 内に保つ。

## 完全な TypeScript の例 {#complete-typescript-example}

リリースを検査するには、`pnpm exec xec release VERSION --prepare --dry-run` と [ワークスペースリリースコマンド](../../ops/release.md#use-the-library-in-another-workspace) を併用してください。実用的な TypeScript 拡張として、実際のアーカイブに対するプロジェクト固有のチェックが挙げられます。たとえば、カタログパッケージでは `exports` に含まれていなくてもスキーマを出荷しなければならないとします。

これを `.xec/lib/verify-catalog.ts` として保存します。この例では、Xec 0.13.10 で利用可能な検証済みパッケージ相対ファイルリストを使用しています。`@xec-sh/ops` は CLI とともに正確なバージョンのワークスペース開発依存関係として固定してください。

```typescript
import type { PrepareReleaseOptions } from '@xec-sh/ops/release';

export const verifyCatalog: NonNullable<PrepareReleaseOptions['verifyArtifact']> =
  async ({ artifact, files }) => {
    if (artifact.name === '@example/catalog' && !files.has('schema.json')) {
      throw new Error('Missing schema.json in ' + artifact.name);
    }
  };
```

コマンド内で `../lib/verify-catalog.ts` から `verifyCatalog` をインポートし、`workspaceRelease` で `verifyArtifact: verifyCatalog` を設定します。Xec はすでにマニフェストを検証し、アーカイブの内容を一覧化しています。パスからは `package/` プレフィックスが省略されています。

使い捨てのワークスペースでパッケージの `files` リストから `schema.json` を除外してテストしてください。ソースファイルが存在していても、準備フェーズでアーカイブが拒否されるはずです。
