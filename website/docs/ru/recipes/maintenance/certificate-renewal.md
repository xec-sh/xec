---
title: "Управление SSL-сертификатами"
description: "Автоматизация продления и развёртывания SSL-сертификатов в разных окружениях"
slug: "/ru/docs/recipes/maintenance/certificate-renewal"
locale: "ru"
canonicalId: "recipes/maintenance/certificate-renewal"
canonicalSha256: "5c52e81ed1131a02"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Управление SSL-сертификатами {#ssl-certificate-management}

## Проблема {#problem}

Управление SSL/TLS-сертификатами на множестве серверов и окружений требует отслеживания сроков действия, координации продления, развёртывания обновлённых сертификатов и перезагрузки сервисов без простоев.

## Решение {#solution}

Xec автоматизирует весь жизненный цикл сертификатов с использованием Let's Encrypt для автоматического продления, поддерживая wildcard-сертификаты, мультидоменные конфигурации и различные веб-серверы.

## Краткий пример {#quick-example}

```typescript
// Certbot owns renewal and locking; the hook runs only after a successful renewal.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
```

## Полная система управления сертификатами {#complete-certificate-management-system}

### 1. Автоматическая настройка Let's Encrypt {#1-automated-lets-encrypt-setup}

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

### 2. Рабочий процесс автоматического продления {#2-automated-renewal-workflow}

```typescript
// scripts/renew-certificates.ts — invoke from the host's existing scheduler.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
// A failure propagates to the scheduler. Do not catch it and report success.
// There is no second in-process cron daemon or competing renewal policy.
```

### 3. Управление мультидоменными сертификатами {#3-multi-domain-certificate-management}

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

### 4. Панель мониторинга сертификатов {#4-certificate-monitoring-dashboard}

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

### 5. Файл конфигурации {#5-configuration-file}

Certbot владеет конфигурацией продления сертификатов в настроенном каталоге. Храните учётные данные для проверки (challenge) в защищённом файле учётных данных провайдера и используйте установленный планировщик Certbot. Пример настройки Xec считывает следующие явно заданные несекретные значения:

```bash
export CERT_DOMAIN=example.com
export ACME_EMAIL=admin@example.com
export ACME_WEBROOT=/var/www/acme
xec run scripts/setup-certificate.ts
```

Подготовьте маршрут HTTP-проверки до начала настройки. Для wildcard-сертификата требуется отдельно настроенный плагин DNS-проверки; изменение поля в YAML не устанавливает и не авторизует его.

### 6. Конфигурация задач Xec {#6-xec-task-configuration}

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

## Лучшие практики {#best-practices}

### 1. Безопасность {#1-security}
- **Защита закрытого ключа**: храните закрытые ключи с правами 600
- **Безопасная передача**: используйте SSH/SCP для распространения сертификатов
- **DNS-валидация**: применяйте её для wildcard-сертификатов
- **Заголовки HSTS**: включите HTTP Strict Transport Security

### 2. Автоматизация {#2-automation}
- **Регулярные проверки**: настройте ежедневную проверку сертификатов
- **Раннее продление**: продлевайте сертификаты за 30 дней до истечения срока
- **Автоматическое развёртывание**: синхронизируйте сертификаты между серверами
- **Перезагрузка сервисов**: выполняйте плавную (graceful) перезагрузку сервисов после продления

### 3. Мониторинг {#3-monitoring}
- **Отслеживание сроков действия**: контролируйте количество дней до истечения срока
- **Многоканальные оповещения**: Email + Slack + PagerDuty
- **Наглядная панель мониторинга**: централизованная панель контроля
- **Журнал аудита**: отслеживайте все операции с сертификатами

## Типовые паттерны {#common-patterns}

### Хуки до и после продления {#prepost-renewal-hooks}
```bash
# Prefer a webroot/DNS challenge that does not stop the serving process.
# Run a reviewed deploy hook only after successful renewal.
certbot renew --deploy-hook "nginx -t && systemctl reload nginx"
```

### Обновление сертификатов на балансировщике нагрузки {#load-balancer-certificate-updates}
```typescript
// The application's reviewed certificate deployment script owns atomic file
// replacement, permissions and recovery. Xec verifies before reload.
await $`npm run deploy:haproxy-certificates`;
await $`haproxy -c -f /etc/haproxy/haproxy.cfg`;
await $`systemctl reload haproxy`;
```

## Устранение неполадок {#troubleshooting}

### Частые проблемы {#common-issues}

1. **Сбои продления**: проверьте правила межсетевого экрана для портов 80/443
2. **Ошибки DNS-валидации**: проверьте распространение DNS-записей
3. **Отказано в доступе**: убедитесь, что certbot запускается от имени root
4. **Ограничения частоты запросов**: у Let's Encrypt есть лимиты, используйте staging-среду для тестирования

## Связанные темы {#related-topics}

- [Проверки работоспособности](./health-checks.md) — мониторинг SSL-конечных точек
- [Резервное копирование и восстановление](./backup-restore.md) — резервное копирование сертификатов
- [GitHub Actions](../integration/github-actions.md) — развёртывание сертификатов через CI/CD
- [Развёртывание в Docker](../deployment/docker-deploy.md) — SSL в контейнерах
