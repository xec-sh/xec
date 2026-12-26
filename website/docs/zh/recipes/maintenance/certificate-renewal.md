---
title: "SSL 证书管理"
description: "跨环境自动化 SSL 证书续期与部署"
slug: "/zh/docs/recipes/maintenance/certificate-renewal"
locale: "zh"
canonicalId: "recipes/maintenance/certificate-renewal"
canonicalSha256: "5c52e81ed1131a02"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# SSL 证书管理 {#ssl-certificate-management}

## 问题 {#problem}

在多台服务器和多个环境中管理 SSL/TLS 证书需要跟踪过期日期、协调续期、部署更新后的证书，并在不中断服务的前提下重新加载服务。

## 解决方案 {#solution}

Xec 使用 Let's Encrypt 自动完成证书全生命周期的续期流程，同时支持通配符证书、多域名配置以及各类 Web 服务器。

## 快速示例 {#quick-example}

```typescript
// Certbot owns renewal and locking; the hook runs only after a successful renewal.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
```

## 完整证书管理系统 {#complete-certificate-management-system}

### 1. 自动化 Let's Encrypt 设置 {#1-automated-lets-encrypt-setup}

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

### 2. 自动化续期工作流 {#2-automated-renewal-workflow}

```typescript
// scripts/renew-certificates.ts — invoke from the host's existing scheduler.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
// A failure propagates to the scheduler. Do not catch it and report success.
// There is no second in-process cron daemon or competing renewal policy.
```

### 3. 多域名证书管理 {#3-multi-domain-certificate-management}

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

### 4. 证书监控仪表板 {#4-certificate-monitoring-dashboard}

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

### 5. 配置文件 {#5-configuration-file}

Certbot 在其配置的目录下自行管理证书续期配置。请将验证凭据存放在服务商受保护的凭据文件中，并使用已安装的 Certbot 调度器。Xec 设置示例仅读取以下显式提供的非敏感配置值：

```bash
export CERT_DOMAIN=example.com
export ACME_EMAIL=admin@example.com
export ACME_WEBROOT=/var/www/acme
xec run scripts/setup-certificate.ts
```

请在初始化之前配置好 HTTP 验证路由。通配符证书需要单独配置 DNS 验证插件；仅修改 YAML 字段并不会安装或授权该插件。

### 6. Xec 任务配置 {#6-xec-task-configuration}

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

## 最佳实践 {#best-practices}

### 1. 安全性 {#1-security}
- **私钥保护**：将私钥权限保持为 600
- **安全传输**：使用 SSH/SCP 分发证书
- **DNS 验证**：为通配符证书使用 DNS 验证
- **HSTS 响应头**：启用 HTTP 严格传输安全（HSTS）

### 2. 自动化 {#2-automation}
- **定期检查**：每天定时检查证书状态
- **提前续期**：在到期前 30 天进行续期
- **自动部署**：将证书自动同步到各个服务器
- **服务重载**：续期后优雅地重新加载服务

### 3. 监控 {#3-monitoring}
- **过期时间追踪**：监控距离过期的剩余天数
- **多渠道告警**：Email + Slack + PagerDuty
- **仪表板可视化**：集中式监控仪表板
- **审计日志**：记录所有证书操作

## 常见模式 {#common-patterns}

### 续期前后钩子 {#prepost-renewal-hooks}
```bash
# Prefer a webroot/DNS challenge that does not stop the serving process.
# Run a reviewed deploy hook only after successful renewal.
certbot renew --deploy-hook "nginx -t && systemctl reload nginx"
```

### 负载均衡器证书更新 {#load-balancer-certificate-updates}
```typescript
// The application's reviewed certificate deployment script owns atomic file
// replacement, permissions and recovery. Xec verifies before reload.
await $`npm run deploy:haproxy-certificates`;
await $`haproxy -c -f /etc/haproxy/haproxy.cfg`;
await $`systemctl reload haproxy`;
```

## 故障排除 {#troubleshooting}

### 常见问题 {#common-issues}

1. **续期失败**：检查 80/443 端口的防火墙规则
2. **DNS 验证错误**：验证 DNS 解析传播状态
3. **权限被拒绝**：确保 certbot 以 root 权限运行
4. **速率限制**：Let's Encrypt 存在速率限制，测试时请使用 staging 环境

## 相关主题 {#related-topics}

- [健康检查](./health-checks.md) - 监控 SSL 端点
- [备份与恢复](./backup-restore.md) - 备份证书
- [GitHub Actions](../integration/github-actions.md) - CI/CD 证书部署
- [Docker 部署](../deployment/docker-deploy.md) - 容器化 SSL
