---
title: "SSL Sertifika Yönetimi"
description: "Ortamlar arasında SSL sertifikası yenileme ve dağıtımını otomatikleştirin"
slug: "/tr/docs/recipes/maintenance/certificate-renewal"
locale: "tr"
canonicalId: "recipes/maintenance/certificate-renewal"
canonicalSha256: "5c52e81ed1131a02"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# SSL Sertifika Yönetimi {#ssl-certificate-management}

## Problem {#problem}

Birden fazla sunucu ve ortam arasında SSL/TLS sertifikalarını yönetmek; geçerlilik bitiş tarihlerini izlemeyi, yenilemeleri koordine etmeyi, güncellenen sertifikaları dağıtmayı ve hizmetleri kesinti olmadan yeniden yüklemeyi gerektirir.

## Çözüm {#solution}

Xec; joker karakter (wildcard) sertifikaları, çoklu alan adı kurulumları ve çeşitli web sunucuları desteğiyle otomatik yenilemeler için Let's Encrypt kullanarak tüm sertifika yaşam döngüsünü otomatikleştirir.

## Hızlı Örnek {#quick-example}

```typescript
// Certbot owns renewal and locking; the hook runs only after a successful renewal.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
```

## Eksiksiz Sertifika Yönetim Sistemi {#complete-certificate-management-system}

### 1. Otomatik Let's Encrypt Kurulumu {#1-automated-lets-encrypt-setup}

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

### 2. Otomatik Yenileme İş Akışı {#2-automated-renewal-workflow}

```typescript
// scripts/renew-certificates.ts — invoke from the host's existing scheduler.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
// A failure propagates to the scheduler. Do not catch it and report success.
// There is no second in-process cron daemon or competing renewal policy.
```

### 3. Çoklu Alan Adı Sertifika Yönetimi {#3-multi-domain-certificate-management}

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

### 4. Sertifika İzleme Panosu {#4-certificate-monitoring-dashboard}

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

### 5. Yapılandırma Dosyası {#5-configuration-file}

Certbot, yapılandırılmış dizini altındaki sertifika yenileme yapılandırmasına sahiptir. Doğrulama (challenge) kimlik bilgilerini sağlayıcının korumalı kimlik bilgisi dosyasında tutun ve kurulu Certbot zamanlayıcısını kullanın. Xec kurulum örneği, açıkça sağlanan ve gizli olmayan şu değerleri okur:

```bash
export CERT_DOMAIN=example.com
export ACME_EMAIL=admin@example.com
export ACME_WEBROOT=/var/www/acme
xec run scripts/setup-certificate.ts
```

Kurulumdan önce HTTP doğrulama rotasını hazırlayın. Joker karakter sertifikası, ayrı olarak yapılandırılmış bir DNS doğrulama eklentisi gerektirir; bir YAML alanını değiştirmek bu eklentiyi kurmaz veya yetkilendirmez.

### 6. Xec Görev Yapılandırması {#6-xec-task-configuration}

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

## En İyi Uygulamalar {#best-practices}

### 1. Güvenlik {#1-security}
- **Özel anahtar koruması**: Özel anahtarları 600 izinleriyle koruyun
- **Güvenli aktarım**: Sertifika dağıtımı için SSH/SCP kullanın
- **DNS doğrulaması**: Joker karakter sertifikaları için kullanın
- **HSTS üstbilgileri**: HTTP Strict Transport Security'yi etkinleştirin

### 2. Otomasyon {#2-automation}
- **Düzenli kontroller**: Günlük sertifika kontrolleri planlayın
- **Erken yenileme**: Bitiş tarihinden 30 gün önce yenileyin
- **Otomatik dağıtım**: Sertifikaları sunucular arasında eşitleyin
- **Hizmet yeniden yükleme**: Yenileme sonrasında hizmetleri zarif bir şekilde yeniden yükleyin

### 3. İzleme {#3-monitoring}
- **Bitiş takibi**: Bitiş tarihine kalan gün sayısını izleyin
- **Çok kanallı uyarılar**: E-posta + Slack + PagerDuty
- **Pano görünürlüğü**: Merkezi izleme panosu
- **Denetim günlüklemesi**: Tüm sertifika işlemlerini takip edin

## Yaygın Kalıplar {#common-patterns}

### Yenileme Öncesi/Sonrası Kancalar {#prepost-renewal-hooks}
```bash
# Prefer a webroot/DNS challenge that does not stop the serving process.
# Run a reviewed deploy hook only after successful renewal.
certbot renew --deploy-hook "nginx -t && systemctl reload nginx"
```

### Yük Dengeleyici Sertifika Güncellemeleri {#load-balancer-certificate-updates}
```typescript
// The application's reviewed certificate deployment script owns atomic file
// replacement, permissions and recovery. Xec verifies before reload.
await $`npm run deploy:haproxy-certificates`;
await $`haproxy -c -f /etc/haproxy/haproxy.cfg`;
await $`systemctl reload haproxy`;
```

## Sorun Giderme {#troubleshooting}

### Yaygın Sorunlar {#common-issues}

1. **Yenileme hataları**: 80/443 numaralı portlar için güvenlik duvarı kurallarını kontrol edin
2. **DNS doğrulama hataları**: DNS yayılımını doğrulayın
3. **İzin reddedildi**: Certbot'un root olarak çalıştığından emin olun
4. **Hız sınırları**: Let's Encrypt hız sınırlarına sahiptir; test için staging ortamını kullanın

## İlgili Konular {#related-topics}

- [Sağlık Kontrolleri](./health-checks.md) - SSL uç noktalarını izleyin
- [Yedekleme ve Geri Yükleme](./backup-restore.md) - Sertifikaları yedekleyin
- [GitHub Actions](../integration/github-actions.md) - CI/CD sertifika dağıtımı
- [Docker Dağıtımı](../deployment/docker-deploy.md) - Konteynerleştirilmiş SSL
