---
title: "SSH アダプター"
description: "Xec SSH API、その所有権ルール、および詳細な使用ガイドへのリンク"
slug: "/ja/docs/core/execution-engine/adapters/ssh-adapter"
locale: "ja"
canonicalId: "core/execution-engine/adapters/ssh-adapter"
canonicalSha256: "ca5af09f43ea8d07"
---

# SSH アダプター {#ssh-adapter}

コマンド実行、ファイル転送、およびトンネルには SSH ターゲットを使用します。コマンド構成、出力配信、および実行結果はアダプターが所有し、ホストの信頼性検証、プールされた接続、およびチャネルのライフタイムは @xec-sh/ssh が所有します。公開された 0.13.0 の境界では、重複していた低レベル機構が Core から削除されています。

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'app.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote.cd('/srv/app').timeout('30s')`./check-health`;
await remote.uploadDirectory('./dist', '/srv/app/candidate', { concurrency: 4 });
await remote.downloadDirectory('/srv/app/reports', './reports', { operationTimeoutMs: 30_000 });
```

| API | 所有権と結果 |
| --- | --- |
| `$.ssh(target)` | 呼び出し可能なターゲットコンテキスト。設定メソッドはターゲットおよび SSH ヘルパーを保持します。 |
| `uploadFile`、`downloadFile` | キャンセル処理、非アクティブ制限、および保持されたプールリースを伴う SFTP 転送。 |
| `uploadDirectory`、`downloadDirectory` | 隠しファイルや空ディレクトリを含む、同時実行数制限付きのコピー。不完全な転送は拒否（reject）されます。 |
| `tunnel`、`reverseTunnel` | 明示的なターゲット、クローズ確認応答、`closed` Promise、および保持された接続リース。 |
| `@xec-sh/ssh` の `SSHClient` | チャネル、SFTP、カスタム認証、サブシステム、およびフォワーディング向けの高度なクライアント。 |
| `SSHAgent`、`SSHChannel`、`SFTPClient` | パブリックな Xec 契約。追加のトランスポート型への依存はありません。 |

中断されたコマンドは結果が不明（unknown outcome）になる場合があります。Xec はその状態を報告し、自動的に再実行することはありません。また、転送処理は送信先に不完全なファイルを残す可能性があります。リカバリーを設計する前に、[信頼性と所有権](../../../targets/ssh/reliability.md)を参照してください。

- [ターゲット概要](../../../targets/ssh/overview.md): コマンド、ファイル操作、およびイベント。
- [接続設定](../../../targets/ssh/connection-config.md): プールのライフタイムとタイムアウト。
- [認証](../../../targets/ssh/authentication.md): 鍵、エージェント、およびホスト検証。
- [インタラクティブシェル](../../../targets/ssh/interactive-shell.md): PTY、リサイズ、およびキャンセル処理。
- [トンネリング](../../../targets/ssh/tunneling.md): ローカルおよびリバースフォワーディング。
- [バッチ操作](../../../targets/ssh/batch-operations.md): 複数ターゲットと同時実行制御。
- [Sudo セキュリティ](../../../targets/ssh/sudo-security.md): 特権昇格と認証情報の受け渡し。
