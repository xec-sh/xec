---
title: "SSL 証明書管理"
description: "複数環境にわたる SSL 証明書の更新とデプロイを自動化する"
slug: "/ja/docs/recipes/maintenance/certificate-renewal"
locale: "ja"
canonicalId: "recipes/maintenance/certificate-renewal"
canonicalSha256: "5c52e81ed1131a02"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# SSL 証明書管理 {#ssl-certificate-management}

## 課題 {#problem}

複数のサーバーや環境にまたがる SSL/TLS 証明書の管理では、有効期限の追跡、更新の調整、更新後の証明書のデプロイ、およびダウンタイムなしでのサービスのリロードを行う必要があります。

## 解決策 {#solution}

Xec は Let's Encrypt を用いた自動更新により証明書ライフサイクル全体を自動化し、ワイルドカード証明書、マルチドメイン構成、およびさまざまな Web サーバーをサポートします。

## クイック例 {#quick-example}

```typescript
// Certbot owns renewal and locking; the hook runs only after a successful renewal.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
```

## 完全な証明書管理システム {#complete-certificate-management-system}

### 1. Let's Encrypt の自動セットアップ {#1-automated-lets-encrypt-setup}

```typescript
const domain = process.env.CERT_DOMAIN;
const email = process.env.ACME_EMAIL;
const webroot = process.env.ACME_WEBROOT;
if (!domain || !/^[a-zA-Z0-9.-]+$/.test(domain) || !email || !webroot) {
  throw new Error('CERT_DOMAIN, ACME_EMAIL and ACME_WEBROOT are required');
}
// Provision the HTTP challenge route and review the ACME terms before running.
// Xec does not rewrite nginx configuration or accept credentials implicitly.
await $`certbot certonly --webroot --webroot-path ${webroot} --domain ${domain} --email ${email} --agree-tos --non-interactive`.timeout(600_000);
await $`nginx -t`;
await $`systemctl reload nginx`;
```

### 2. 自動更新ワークフロー {#2-automated-renewal-workflow}

```typescript
// scripts/renew-certificates.ts — invoke from the host's existing scheduler.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
// A failure propagates to the scheduler. Do not catch it and report success.
// There is no second in-process cron daemon or competing renewal policy.
```

### 3. マルチドメイン証明書管理 {#3-multi-domain-certificate-management}

```typescript
import { X509Certificate } from 'node:crypto';
import { readFile } from 'node:fs/promises';
const domains = ['example.com', 'api.example.com'];
const now = Date.now();
for (const domain of domains) {
  const cert = new X509Certificate(await readFile(`/etc/letsencrypt/live/${domain}/fullchain.pem`));
  const expires = Date.parse(cert.validTo);
  if (!Number.isFinite(expires)) throw new Error(`Invalid expiry for ${domain}`);
  console.log({ domain, expires: cert.validTo, daysRemaining: Math.floor((expires - now) / 86_400_000) });
  if (expires - now < 30 * 86_400_000) process.exitCode = 1;
}
```

### 4. 証明書監視ダッシュボード {#4-certificate-monitoring-dashboard}

```typescript
// Produce a bounded observation for an existing dashboard/monitoring collector.
// Hosting a web UI and controlling access belong to that application.
import { X509Certificate } from 'node:crypto';
import { readFile } from 'node:fs/promises';
const certificate = new X509Certificate(await readFile('/etc/letsencrypt/live/example.com/fullchain.pem'));
const report = { domain: 'example.com', validTo: certificate.validTo, observedAt: new Date().toISOString() };
console.log(JSON.stringify(report));
if (Date.parse(certificate.validTo) <= Date.now()) process.exitCode = 1;
```

### 5. 設定ファイル {#5-configuration-file}

Certbot は、設定されたディレクトリ配下で証明書の更新設定を所有します。チャレンジ認証情報はプロバイダーの保護された認証情報ファイルに保管し、インストールされた Certbot スケジューラーを使用してください。Xec のセットアップ例では、明示的に指定された以下の非機密値を読み取ります。

```bash
export CERT_DOMAIN=example.com
export ACME_EMAIL=admin@example.com
export ACME_WEBROOT=/var/www/acme
xec run scripts/setup-certificate.ts
```

セットアップ前に HTTP チャレンジルートをプロビジョニングしてください。ワイルドカード証明書には個別に設定された DNS チャレンジプラグインが必要であり、YAML フィールドを変更してもプラグインがインストールまたは認可されるわけではありません。

### 6. Xec タスク設定 {#6-xec-task-configuration}

```yaml
version: '1.0'
tasks:
  ssl:renew:
    description: Renew certificates through Certbot's existing policy
    command: xec run scripts/renew-certificates.ts
  ssl:check:
    description: Emit certificate expiry observations
    command: xec run scripts/check-certificates.ts
```

## ベストプラクティス {#best-practices}

### 1. セキュリティ {#1-security}
- **秘密鍵の保護**: 秘密鍵のパーミッションを 600 に維持する
- **安全な転送**: 証明書の配布には SSH/SCP を使用する
- **DNS 検証**: ワイルドカード証明書に使用する
- **HSTS ヘッダー**: HTTP Strict Transport Security を有効化する

### 2. 自動化 {#2-automation}
- **定期チェック**: 毎日の証明書チェックをスケジュールする
- **早期更新**: 有効期限の 30 日前に更新する
- **自動デプロイ**: サーバー間で証明書を同期する
- **サービスリロード**: 更新後にサービスをグレースフルにリロードする

### 3. 監視 {#3-monitoring}
- **有効期限の追跡**: 有効期限までの残日数を監視する
- **マルチチャネルアラート**: Email + Slack + PagerDuty
- **ダッシュボードの可視化**: 中央監視ダッシュボードを用意する
- **監査ロギング**: すべての証明書操作を記録する

## 一般的なパターン {#common-patterns}

### 更新前後のフック {#prepost-renewal-hooks}
```bash
# Prefer a webroot/DNS challenge that does not stop the serving process.
# Run a reviewed deploy hook only after successful renewal.
certbot renew --deploy-hook "nginx -t && systemctl reload nginx"
```

### ロードバランサーの証明書更新 {#load-balancer-certificate-updates}
```typescript
// The application's reviewed certificate deployment script owns atomic file
// replacement, permissions and recovery. Xec verifies before reload.
await $`npm run deploy:haproxy-certificates`;
await $`haproxy -c -f /etc/haproxy/haproxy.cfg`;
await $`systemctl reload haproxy`;
```

## トラブルシューティング {#troubleshooting}

### よくある問題 {#common-issues}

1. **更新の失敗**: ポート 80/443 のファイアウォールルールを確認する
2. **DNS 検証エラー**: DNS の伝播を確認する
3. **権限拒否**: certbot が root として実行されていることを確認する
4. **レート制限**: Let's Encrypt にはレート制限があるため、テストにはステージング環境を使用する

## 関連トピック {#related-topics}

- [ヘルスチェック](./health-checks.md) - SSL エンドポイントの監視
- [バックアップとリストア](./backup-restore.md) - 証明書のバックアップ
- [GitHub Actions](../integration/github-actions.md) - CI/CD による証明書デプロイ
- [Docker デプロイ](../deployment/docker-deploy.md) - コンテナ化された SSL
