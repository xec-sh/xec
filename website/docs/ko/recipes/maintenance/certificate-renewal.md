---
title: "SSL 인증서 관리"
description: "여러 환경에서 SSL 인증서 갱신 및 배포 자동화하기"
slug: "/ko/docs/recipes/maintenance/certificate-renewal"
locale: "ko"
canonicalId: "recipes/maintenance/certificate-renewal"
canonicalSha256: "5c52e81ed1131a02"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# SSL 인증서 관리 {#ssl-certificate-management}

## 문제 {#problem}

여러 서버와 환경에 걸쳐 SSL/TLS 인증서를 관리하려면 만료일을 추적하고, 갱신을
조율하며, 업데이트된 인증서를 배포하고, 중단 없이 서비스를 다시 로드해야 합니다.

## 해결 방법 {#solution}

Xec는 와일드카드 인증서, 다중 도메인 구성 및 다양한 웹 서버를 지원하면서 Let's Encrypt를
통한 자동 갱신으로 전체 인증서 수명 주기를 자동화합니다.

## 빠른 예제 {#quick-example}

```typescript
// Certbot owns renewal and locking; the hook runs only after a successful renewal.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
```

## 전체 인증서 관리 시스템 {#complete-certificate-management-system}

### 1. 자동화된 Let's Encrypt 설정 {#1-automated-lets-encrypt-setup}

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

### 2. 자동화된 갱신 워크플로 {#2-automated-renewal-workflow}

```typescript
// scripts/renew-certificates.ts — invoke from the host's existing scheduler.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
// A failure propagates to the scheduler. Do not catch it and report success.
// There is no second in-process cron daemon or competing renewal policy.
```

### 3. 다중 도메인 인증서 관리 {#3-multi-domain-certificate-management}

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

### 4. 인증서 모니터링 대시보드 {#4-certificate-monitoring-dashboard}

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

### 5. 설정 파일 {#5-configuration-file}

Certbot은 설정된 디렉터리 아래의 인증서 갱신 설정을 소유합니다. 챌린지 자격 증명은
제공자의 보호된 자격 증명 파일에 보관하고 설치된 Certbot 스케줄러를 사용하세요. Xec
설정 예제는 명시적으로 전달된 비기밀(non-secret) 값을 읽습니다:

```bash
export CERT_DOMAIN=example.com
export ACME_EMAIL=admin@example.com
export ACME_WEBROOT=/var/www/acme
xec run scripts/setup-certificate.ts
```

설정 전에 HTTP 챌린지 경로를 먼저 프로비저닝하세요. 와일드카드 인증서에는 별도로
설정된 DNS 챌린지 플러그인이 필요하며, YAML 필드를 변경하는 것만으로는 해당 플러그인이
설치되거나 인가되지 않습니다.

### 6. Xec 태스크 설정 {#6-xec-task-configuration}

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

## 모범 사례 {#best-practices}

### 1. 보안 {#1-security}
- **개인 키 보호**: 개인 키에 600 권한을 유지하세요
- **안전한 전송**: 인증서 배포에는 SSH/SCP를 사용하세요
- **DNS 검증**: 와일드카드 인증서에 사용하세요
- **HSTS 헤더**: HTTP Strict Transport Security를 활성화하세요

### 2. 자동화 {#2-automation}
- **정기 점검**: 매일 인증서 점검을 예약하세요
- **조기 갱신**: 만료 30일 전에 갱신하세요
- **자동 배포**: 서버 전반에 인증서를 동기화하세요
- **서비스 재로드**: 갱신 후 서비스를 우아하게(gracefully) 재로드하세요

### 3. 모니터링 {#3-monitoring}
- **만료일 추적**: 만료까지 남은 일수를 모니터링하세요
- **다중 채널 알림**: 이메일 + Slack + PagerDuty
- **대시보드 가시성**: 중앙 모니터링 대시보드
- **감사 로깅**: 모든 인증서 작업을 추적하세요

## 일반적인 패턴 {#common-patterns}

### 갱신 전/후 훅 {#prepost-renewal-hooks}
```bash
# Prefer a webroot/DNS challenge that does not stop the serving process.
# Run a reviewed deploy hook only after successful renewal.
certbot renew --deploy-hook "nginx -t && systemctl reload nginx"
```

### 로드 밸런서 인증서 업데이트 {#load-balancer-certificate-updates}
```typescript
// The application's reviewed certificate deployment script owns atomic file
// replacement, permissions and recovery. Xec verifies before reload.
await $`npm run deploy:haproxy-certificates`;
await $`haproxy -c -f /etc/haproxy/haproxy.cfg`;
await $`systemctl reload haproxy`;
```

## 문제 해결 {#troubleshooting}

### 일반적인 문제 {#common-issues}

1. **갱신 실패**: 80/443 포트에 대한 방화벽 규칙을 확인하세요
2. **DNS 검증 오류**: DNS 전파 상태를 확인하세요
3. **권한 거부**: certbot이 root 권한으로 실행되는지 확인하세요
4. **속도 제한(Rate limits)**: Let's Encrypt에는 속도 제한이 있으므로 테스트에는 staging 환경을 사용하세요

## 관련 주제 {#related-topics}

- [상태 점검](./health-checks.md) - SSL 엔드포인트 모니터링
- [백업 및 복구](./backup-restore.md) - 인증서 백업
- [GitHub Actions](../integration/github-actions.md) - CI/CD 인증서 배포
- [Docker 배포](../deployment/docker-deploy.md) - 컨테이너화된 SSL
