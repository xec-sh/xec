---
title: "Quản lý chứng chỉ SSL"
description: "Tự động gia hạn và triển khai chứng chỉ SSL trên nhiều môi trường"
slug: "/vi/docs/recipes/maintenance/certificate-renewal"
locale: "vi"
canonicalId: "recipes/maintenance/certificate-renewal"
canonicalSha256: "5c52e81ed1131a02"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Quản lý chứng chỉ SSL {#ssl-certificate-management}

## Vấn đề {#problem}

Việc quản lý chứng chỉ SSL/TLS trên nhiều máy chủ và môi trường đòi hỏi theo dõi ngày hết hạn, điều phối gia hạn, triển khai chứng chỉ mới và tải lại dịch vụ mà không gây gián đoạn.

## Giải pháp {#solution}

Xec tự động hóa toàn bộ vòng đời chứng chỉ bằng Let's Encrypt để gia hạn tự động, hỗ trợ chứng chỉ wildcard, thiết lập đa tên miền và nhiều loại máy chủ web khác nhau.

## Ví dụ nhanh {#quick-example}

```typescript
// Certbot owns renewal and locking; the hook runs only after a successful renewal.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
```

## Hệ thống quản lý chứng chỉ hoàn chỉnh {#complete-certificate-management-system}

### 1. Thiết lập Let's Encrypt tự động {#1-automated-lets-encrypt-setup}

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

### 2. Luồng công việc gia hạn tự động {#2-automated-renewal-workflow}

```typescript
// scripts/renew-certificates.ts — invoke from the host's existing scheduler.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
// A failure propagates to the scheduler. Do not catch it and report success.
// There is no second in-process cron daemon or competing renewal policy.
```

### 3. Quản lý chứng chỉ đa tên miền {#3-multi-domain-certificate-management}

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

### 4. Bảng điều khiển giám sát chứng chỉ {#4-certificate-monitoring-dashboard}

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

### 5. Tệp cấu hình {#5-configuration-file}

Certbot quản lý cấu hình gia hạn chứng chỉ trong thư mục đã cấu hình của nó. Hãy lưu thông tin xác thực thử thách (challenge credentials) trong tệp thông tin xác thực được bảo vệ của nhà cung cấp và dùng bộ lập lịch Certbot đã cài đặt. Ví dụ thiết lập bằng Xec đọc các giá trị không bí mật được cung cấp tường minh sau:

```bash
export CERT_DOMAIN=example.com
export ACME_EMAIL=admin@example.com
export ACME_WEBROOT=/var/www/acme
xec run scripts/setup-certificate.ts
```

Hãy cấp phát định tuyến thử thách HTTP trước khi thiết lập. Chứng chỉ wildcard yêu cầu một plugin thử thách DNS được cấu hình riêng; việc thay đổi một trường YAML không tự động cài đặt hoặc cấp quyền cho plugin đó.

### 6. Cấu hình tác vụ Xec {#6-xec-task-configuration}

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

## Thực hành tốt nhất {#best-practices}

### 1. Bảo mật {#1-security}
- **Bảo vệ khóa riêng tư**: Giữ quyền `600` cho các tệp khóa riêng tư
- **Truyền tải an toàn**: Dùng SSH/SCP để phân phối chứng chỉ
- **Xác thực DNS**: Dùng cho chứng chỉ wildcard
- **Header HSTS**: Bật HTTP Strict Transport Security

### 2. Tự động hóa {#2-automation}
- **Kiểm tra định kỳ**: Lập lịch kiểm tra chứng chỉ hằng ngày
- **Gia hạn sớm**: Gia hạn trước khi hết hạn 30 ngày
- **Triển khai tự động**: Đồng bộ chứng chỉ trên toàn bộ máy chủ
- **Tải lại dịch vụ**: Tải lại dịch vụ một cách êm dịu (gracefully) sau khi gia hạn

### 3. Giám sát {#3-monitoring}
- **Theo dõi ngày hết hạn**: Giám sát số ngày còn lại trước khi hết hạn
- **Cảnh báo đa kênh**: Email + Slack + PagerDuty
- **Khả năng quan sát qua dashboard**: Bảng điều khiển giám sát tập trung
- **Nhật ký kiểm toán**: Theo dõi mọi thao tác liên quan đến chứng chỉ

## Các mẫu phổ biến {#common-patterns}

### Hook trước/sau gia hạn {#prepost-renewal-hooks}
```bash
# Prefer a webroot/DNS challenge that does not stop the serving process.
# Run a reviewed deploy hook only after successful renewal.
certbot renew --deploy-hook "nginx -t && systemctl reload nginx"
```

### Cập nhật chứng chỉ trên bộ cân bằng tải {#load-balancer-certificate-updates}
```typescript
// The application's reviewed certificate deployment script owns atomic file
// replacement, permissions and recovery. Xec verifies before reload.
await $`npm run deploy:haproxy-certificates`;
await $`haproxy -c -f /etc/haproxy/haproxy.cfg`;
await $`systemctl reload haproxy`;
```

## Xử lý sự cố {#troubleshooting}

### Các lỗi thường gặp {#common-issues}

1. **Gia hạn thất bại**: Kiểm tra quy tắc tường lửa cho cổng 80/443
2. **Lỗi xác thực DNS**: Xác minh quá trình lan truyền DNS
3. **Từ chối quyền truy cập**: Đảm bảo certbot chạy với quyền root
4. **Giới hạn tần suất**: Let's Encrypt có giới hạn tần suất (rate limit), hãy dùng môi trường staging để thử nghiệm

## Chủ đề liên quan {#related-topics}

- [Kiểm tra sức khỏe](./health-checks.md) - Giám sát các điểm cuối SSL
- [Sao lưu & Khôi phục](./backup-restore.md) - Sao lưu chứng chỉ
- [GitHub Actions](../integration/github-actions.md) - Triển khai chứng chỉ qua CI/CD
- [Triển khai Docker](../deployment/docker-deploy.md) - SSL trong môi trường container
