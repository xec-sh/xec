---
title: "Xec の拡張"
description: "プラグインシステムを使わずにエンジンを構成・拡張する方法"
slug: "/ja/docs/core/execution-engine/api/extensions"
locale: "ja"
canonicalId: "core/execution-engine/api/extensions"
canonicalSha256: "c6816b4bd65e1f94"
---

# Xec の拡張 {#extending-xec}

Xec にはプラグインシステムがありませんが、これは意図的な設計です。`$` は関数であり、`$.with()` は別の `$` を返すため、TypeScript で関数やオブジェクトを組み合わせる既存の方法が、そのまま Xec を拡張する方法になります。何も登録する必要がなく、プラグイン契約の変更によって作成した拡張が壊れることもありません。

このページでは、利用可能な 4 つの拡張ポイント（設定済みエンジン、ラッパー、イベント、プロセス全体の設定）について説明します。

## 設定済みエンジン {#configured-engines}

`$.with(config)` は設定を保持した新しいエンジンを返します。元のエンジンは変更されないため、プリセットはそのままエクスポートして共有できる値となります。

```typescript
import { $ } from '@xec-sh/core';

export const production = $.with({
  cwd: '/srv/app',
  env: { NODE_ENV: 'production' },
  timeout: 60_000,
});

await production`pnpm build`;
```

`.with()` の戻り値も `.with()` を持っているため、プリセットは合成可能です。

```typescript
import { $ } from '@xec-sh/core';

const production = $.cd('/srv/app').env({ NODE_ENV: 'production' });
const patient = production.with({ timeout: 300_000 });
await patient`pnpm build`;
```

同じ呼び出しでターゲットを選択することもでき、これによりプリセットを環境固有のものにできます。

```typescript
export const web1 = $.ssh('deploy@web-1').with({ defaultCwd: '/srv/app' });
```

## ラッパー {#wrappers}

設定ではなく振る舞いを追加するには、`$` をラップします。`$` は通常の関数であるため、ラッパーも通常の関数になります。

```typescript
import { $ } from '@xec-sh/core';

/** Run a command, and log how long it took. */
export async function timed(strings: TemplateStringsArray, ...values: unknown[]) {
  const started = performance.now();
  const result = await $(strings, ...values);
  console.log(`${result.command} took ${Math.round(performance.now() - started)}ms`);
  return result;
}

await timed`npm run build`;
```

デプロイステップ、ヘルスチェック、リリースなど、コマンド単位ではない処理については、エンジンを引数に取る通常の非同期関数を記述してください。そうすることで、どの環境を受け取ったかを意識することなく、あらゆる環境に対して動作します。

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

export async function restart(target: CommandTarget, service: string) {
  await target`systemctl restart ${service}`;
  return target`systemctl is-active ${service}`.text();
}

await restart($.ssh({ host: 'web-1', username: 'deploy' }), 'api');
```

「エンジンを受け取り、結果を返す」というそのシグネチャが、拡張モデルのすべてです。これが、ある環境向けに書かれたステップを別の環境でも変更なしで実行できる理由です。

## イベント {#events}

エンジンはコマンド、接続、転送、キャッシュに関するイベントを発行します。ロギング、メトリクス、監査証跡に活用してください。

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(`→ ${event.command}`);
});

$.on('command:complete', event => {
  console.log(`✓ ${event.command} (${event.duration}ms)`);
});

$.on('command:error', event => {
  console.error(`✗ ${event.command}: ${event.error}`);
});
```

機密値はイベントが発行される前にマスクされるため、ログに書き込むリスナーがコマンド内に含まれるパスワードを漏洩することはありません。

### イベント名 {#event-names}

| グループ | イベント |
|---|---|
| コマンド | `command:start`、`command:complete`、`command:error`、`command:retry` |
| SSH | `ssh:connect`、`ssh:disconnect`、`ssh:execute`、`ssh:reconnect`、`ssh:key-validated`、`ssh:pool-metrics`、`ssh:pool-cleanup`、`ssh:tunnel-created`、`ssh:tunnel-closed` |
| Docker | `docker:run`、`docker:exec` |
| ファイル | `file:read`、`file:write`、`file:delete`、`transfer:start`、`transfer:complete`、`transfer:error` |
| 接続 | `connection:open`、`connection:close` |
| キャッシュ | `cache:hit`、`cache:miss`、`cache:set`、`cache:evict` |
| リトライ | `retry:attempt`、`retry:success`、`retry:failed` |
| 一時ファイル | `temp:create`、`temp:cleanup` |

### パターンとフィルター {#patterns-and-filters}

`onFiltered` は `*` ワイルドカードと、リスナーを実行するかどうかを決定する省略可能な述語（predicate）を受け取ります。

```typescript
import { $ } from '@xec-sh/core';

$.onFiltered('ssh:*', event => console.log(event.adapter, event.timestamp));
$.onFiltered('command:complete', event => console.log(event.command, event.duration), event => event.duration > 1000);
```

リスナーはイベントごとに強く型付けされているため、`command:complete` の `event.duration` や `ssh:connect` の `event.host` はいずれもコンパイル時にチェックされます。

## プロセス全体の設定 {#process-wide-configuration}

`configure()` はデフォルトの `$` に対するデフォルト値を設定します。起動時に一度だけ呼び出してください。

```typescript
import { configure } from '@xec-sh/core';

configure({
  defaultTimeout: 30_000,
  throwOnNonZeroExit: true,
});
```

可能な限り `$.with()` の使用を優先してください。`configure()` はグローバル状態を変更するため、プログラム自身のエントリーポイントには適していますが、ライブラリには適していません。

プログラム全体ではなく一部に対して設定を変更するには、`within()` を使用します。`within()` は、並行タスク間であってもそのスコープ内にのみ変更を限定します。

```typescript
import { within, $ } from '@xec-sh/core';

await within(async () => {
  $.defaults({ env: { DEBUG: '1' } });
  await $`npm test`;      // sees DEBUG
});

await $`npm test`;        // does not
```

## カスタムアダプター {#custom-adapters}

`$.registerAdapter(name, adapter)` は存在しますが、`BaseAdapter` はパブリック API の一部ではないため、現時点ではこのパッケージの外部でアダプターを作成することはできません。Xec がまだサポートしていない環境への対応が必要な場合は、独自に回避策を作るのではなく Issue を作成してください。新しい環境への対応はコア契約の変更にあたるため、それにふさわしいレビューを行う必要があります。

現在 Xec にアダプターが存在しないツールを実行するには、[ラッパー](#wrappers)で示したように、そのツールの CLI をエンジンを受け取る関数でラップしてください。これにより、その環境がネイティブであるかのように装うことなく、呼び出し側の記述を統一できます。
