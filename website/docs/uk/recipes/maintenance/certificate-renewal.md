---
title: "Керування SSL-сертифікатами"
description: "Автоматизація оновлення та розгортання SSL-сертифікатів у різних середовищах"
slug: "/uk/docs/recipes/maintenance/certificate-renewal"
locale: "uk"
canonicalId: "recipes/maintenance/certificate-renewal"
canonicalSha256: "5c52e81ed1131a02"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Керування SSL-сертифікатами {#ssl-certificate-management}

## Проблема {#problem}

Керування SSL/TLS-сертифікатами на багатьох серверах і в різних середовищах вимагає відстеження дат закінчення строку дії, координації оновлень, розгортання оновлених сертифікатів і перезавантаження сервісів без простою.

## Рішення {#solution}

Xec автоматизує весь життєвий цикл сертифікатів із використанням Let's Encrypt для автоматичного оновлення, підтримуючи wildcard-сертифікати, багатодоменні конфігурації та різні вебсервери.

## Швидкий приклад {#quick-example}

```typescript
// Certbot owns renewal and locking; the hook runs only after a successful renewal.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
```

## Повна система керування сертифікатами {#complete-certificate-management-system}

### 1. Автоматизоване налаштування Let's Encrypt {#1-automated-lets-encrypt-setup}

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

### 2. Автоматизований робочий процес оновлення {#2-automated-renewal-workflow}

```typescript
// scripts/renew-certificates.ts — invoke from the host's existing scheduler.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
// A failure propagates to the scheduler. Do not catch it and report success.
// There is no second in-process cron daemon or competing renewal policy.
```

### 3. Керування багатодоменними сертифікатами {#3-multi-domain-certificate-management}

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

### 4. Панель моніторингу сертифікатів {#4-certificate-monitoring-dashboard}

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

### 5. Файл конфігурації {#5-configuration-file}

Certbot керує конфігурацією оновлення сертифікатів у своєму налаштованому каталозі. Зберігайте облікові дані для перевірки володіння доменом у захищеному файлі облікових даних провайдера та використовуйте встановлений планувальник Certbot. Приклад налаштування Xec зчитує ці явно передані несекретні значення:

```bash
export CERT_DOMAIN=example.com
export ACME_EMAIL=admin@example.com
export ACME_WEBROOT=/var/www/acme
xec run scripts/setup-certificate.ts
```

Підготуйте маршрут HTTP-перевірки до початку налаштування. Wildcard-сертифікат потребує окремо налаштованого плагіна DNS-перевірки; зміна поля YAML не встановлює й не авторизує його.

### 6. Конфігурація завдань Xec {#6-xec-task-configuration}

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

## Найкращі практики {#best-practices}

### 1. Безпека {#1-security}
- **Захист приватних ключів**: тримайте приватні ключі з правами доступу 600
- **Безпечна передача**: використовуйте SSH/SCP для розповсюдження сертифікатів
- **DNS-валідація**: використовуйте її для wildcard-сертифікатів
- **Заголовки HSTS**: увімкніть HTTP Strict Transport Security

### 2. Автоматизація {#2-automation}
- **Регулярні перевірки**: плануйте щоденну перевірку сертифікатів
- **Раннє оновлення**: оновлюйте за 30 днів до закінчення строку дії
- **Автоматизоване розгортання**: синхронізуйте сертифікати між серверами
- **Перезавантаження сервісів**: м'яко перезавантажуйте сервіси після оновлення

### 3. Моніторинг {#3-monitoring}
- **Відстеження строку дії**: контролюйте кількість днів до закінчення строку дії
- **Багатоканальні сповіщення**: електронна пошта + Slack + PagerDuty
- **Видимість на панелі**: центральна панель моніторингу
- **Журнал аудиту**: фіксуйте всі операції із сертифікатами

## Поширені патерни {#common-patterns}

### Хуки до й після оновлення {#prepost-renewal-hooks}
```bash
# Prefer a webroot/DNS challenge that does not stop the serving process.
# Run a reviewed deploy hook only after successful renewal.
certbot renew --deploy-hook "nginx -t && systemctl reload nginx"
```

### Оновлення сертифікатів на балансувальнику навантаження {#load-balancer-certificate-updates}
```typescript
// The application's reviewed certificate deployment script owns atomic file
// replacement, permissions and recovery. Xec verifies before reload.
await $`npm run deploy:haproxy-certificates`;
await $`haproxy -c -f /etc/haproxy/haproxy.cfg`;
await $`systemctl reload haproxy`;
```

## Усунення несправностей {#troubleshooting}

### Поширені проблеми {#common-issues}

1. **Збої оновлення**: перевірте правила брандмауера для портів 80/443
2. **Помилки DNS-валідації**: переконайтеся в розповсюдженні DNS-записів
3. **Відмова в доступі**: переконайтеся, що certbot запускається з правами root
4. **Обмеження частоти запитів**: Let's Encrypt має ліміти запитів; для тестування використовуйте staging-середовище

## Пов'язані теми {#related-topics}

- [Перевірки працездатності](./health-checks.md) - Моніторинг кінцевих точок SSL
- [Резервне копіювання та відновлення](./backup-restore.md) - Резервне копіювання сертифікатів
- [GitHub Actions](../integration/github-actions.md) - Розгортання сертифікатів у CI/CD
- [Розгортання в Docker](../deployment/docker-deploy.md) - SSL у контейнерах
