---
title: "SSL 憑證管理"
description: "跨環境自動化 SSL 憑證續約與部署"
slug: "/zh-tw/docs/recipes/maintenance/certificate-renewal"
locale: "zh-tw"
canonicalId: "recipes/maintenance/certificate-renewal"
canonicalSha256: "5c52e81ed1131a02"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# SSL 憑證管理 {#ssl-certificate-management}

## 問題 {#problem}

跨多台伺服器與環境管理 SSL/TLS 憑證需要追蹤到期日、協調續約作業、部署更新後的憑證，並在不中斷服務的情況下重新載入服務。

## 解決方案 {#solution}

Xec 透過 Let's Encrypt 自動化管理整個憑證生命週期，以實現自動續約，並支援萬用字元憑證、多網域設定以及各種網頁伺服器。

## 快速範例 {#quick-example}

```typescript
// Certbot owns renewal and locking; the hook runs only after a successful renewal.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
```

## 完整憑證管理系統 {#complete-certificate-management-system}

### 1. 自動化 Let's Encrypt 設定 {#1-automated-lets-encrypt-setup}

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

### 2. 自動化續約工作流程 {#2-automated-renewal-workflow}

```typescript
// scripts/renew-certificates.ts — invoke from the host's existing scheduler.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
// A failure propagates to the scheduler. Do not catch it and report success.
// There is no second in-process cron daemon or competing renewal policy.
```

### 3. 多網域憑證管理 {#3-multi-domain-certificate-management}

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

### 4. 憑證監控儀表板 {#4-certificate-monitoring-dashboard}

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

### 5. 組態檔案 {#5-configuration-file}

Certbot 會在自身組態的目錄下擁有並管理憑證續約組態。請將驗證挑戰（challenge）憑證保留在提供者受保護的憑證檔案中，並使用已安裝的 Certbot 排程器。Xec 設定範例會讀取以下明確提供的非機密值：

```bash
export CERT_DOMAIN=example.com
export ACME_EMAIL=admin@example.com
export ACME_WEBROOT=/var/www/acme
xec run scripts/setup-certificate.ts
```

請在設定前先佈建 HTTP 驗證挑戰路由。萬用字元憑證需要另外組態 DNS 驗證挑戰外掛；僅修改 YAML 欄位並不會自動安裝或授權該外掛。

### 6. Xec 任務組態 {#6-xec-task-configuration}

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

## 最佳實務 {#best-practices}

### 1. 安全性 {#1-security}
- **私密金鑰保護**：將私密金鑰權限維持在 600
- **安全傳輸**：使用 SSH/SCP 進行憑證分發
- **DNS 驗證**：用於萬用字元憑證
- **HSTS 標頭**：啟用 HTTP Strict Transport Security

### 2. 自動化 {#2-automation}
- **定期檢查**：排程每日檢查憑證
- **提前續約**：在到期前 30 天進行續約
- **自動化部署**：跨伺服器同步憑證
- **服務重新載入**：續約後優雅地重新載入服務

### 3. 監控 {#3-monitoring}
- **到期追蹤**：監控距離到期的剩餘天數
- **多管道警示**：Email + Slack + PagerDuty
- **儀表板可視性**：集中式監控儀表板
- **稽核日誌**：追蹤所有憑證操作

## 常見模式 {#common-patterns}

### 續約前後勾點 {#prepost-renewal-hooks}
```bash
# Prefer a webroot/DNS challenge that does not stop the serving process.
# Run a reviewed deploy hook only after successful renewal.
certbot renew --deploy-hook "nginx -t && systemctl reload nginx"
```

### 負載平衡器憑證更新 {#load-balancer-certificate-updates}
```typescript
// The application's reviewed certificate deployment script owns atomic file
// replacement, permissions and recovery. Xec verifies before reload.
await $`npm run deploy:haproxy-certificates`;
await $`haproxy -c -f /etc/haproxy/haproxy.cfg`;
await $`systemctl reload haproxy`;
```

## 疑難排解 {#troubleshooting}

### 常見問題 {#common-issues}

1. **續約失敗**：檢查 80/443 連接埠的防火牆規則
2. **DNS 驗證錯誤**：驗證 DNS 傳播狀態
3. **權限被拒**：確保 certbot 以 root 身分執行
4. **速率限制**：Let's Encrypt 設有速率限制，測試時請使用 staging 環境

## 相關主題 {#related-topics}

- [健康檢查](./health-checks.md) - 監控 SSL 端點
- [備份與還原](./backup-restore.md) - 備份憑證
- [GitHub Actions](../integration/github-actions.md) - CI/CD 憑證部署
- [Docker 部署](../deployment/docker-deploy.md) - 容器化 SSL
