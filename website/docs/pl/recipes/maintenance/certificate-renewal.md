---
title: "Zarządzanie certyfikatami SSL"
description: "Zautomatyzuj odnawianie i wdrażanie certyfikatów SSL w różnych środowiskach"
slug: "/pl/docs/recipes/maintenance/certificate-renewal"
locale: "pl"
canonicalId: "recipes/maintenance/certificate-renewal"
canonicalSha256: "5c52e81ed1131a02"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Zarządzanie certyfikatami SSL {#ssl-certificate-management}

## Problem {#problem}

Zarządzanie certyfikatami SSL/TLS na wielu serwerach i w różnych środowiskach wymaga śledzenia dat wygaśnięcia, koordynowania odnowień, wdrażania zaktualizowanych certyfikatów oraz przeładowywania usług bez przestojów.

## Rozwiązanie {#solution}

Xec automatyzuje cały cykl życia certyfikatów z wykorzystaniem Let's Encrypt do automatycznego odnawiania, obsługując certyfikaty typu wildcard, konfiguracje wielodomenowe oraz różne serwery WWW.

## Szybki przykład {#quick-example}

```typescript
// Certbot owns renewal and locking; the hook runs only after a successful renewal.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
```

## Kompletny system zarządzania certyfikatami {#complete-certificate-management-system}

### 1. Zautomatyzowana konfiguracja Let's Encrypt {#1-automated-lets-encrypt-setup}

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

### 2. Zautomatyzowany przepływ odnawiania {#2-automated-renewal-workflow}

```typescript
// scripts/renew-certificates.ts — invoke from the host's existing scheduler.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
// A failure propagates to the scheduler. Do not catch it and report success.
// There is no second in-process cron daemon or competing renewal policy.
```

### 3. Zarządzanie certyfikatami wielodomenowymi {#3-multi-domain-certificate-management}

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

### 4. Panel monitorowania certyfikatów {#4-certificate-monitoring-dashboard}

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

### 5. Plik konfiguracyjny {#5-configuration-file}

Certbot zarządza konfiguracją odnawiania certyfikatów w swoim skonfigurowanym katalogu. Przechowuj poświadczenia weryfikacji w chronionym pliku poświadczeń dostawcy i korzystaj z zainstalowanego harmonogramu Certbot. Przykładowa konfiguracja Xec odczytuje te jawnie podane, niepoufne wartości:

```bash
export CERT_DOMAIN=example.com
export ACME_EMAIL=admin@example.com
export ACME_WEBROOT=/var/www/acme
xec run scripts/setup-certificate.ts
```

Udostępnij trasę weryfikacji HTTP przed konfiguracją. Certyfikat typu wildcard wymaga osobno skonfigurowanej wtyczki weryfikacji DNS; sama zmiana pola YAML jej nie zainstaluje ani nie autoryzuje.

### 6. Konfiguracja zadań Xec {#6-xec-task-configuration}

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

## Najlepsze praktyki {#best-practices}

### 1. Bezpieczeństwo {#1-security}
- **Ochrona klucza prywatnego**: Utrzymuj klucze prywatne z uprawnieniami 600
- **Bezpieczny transfer**: Używaj SSH/SCP do dystrybucji certyfikatów
- **Walidacja DNS**: Stosuj ją dla certyfikatów typu wildcard
- **Nagłówki HSTS**: Włącz HTTP Strict Transport Security

### 2. Automatyzacja {#2-automation}
- **Regularne sprawdzanie**: Zaplanuj codzienne kontrole certyfikatów
- **Wczesne odnawianie**: Odnawiaj na 30 dni przed wygaśnięciem
- **Zautomatyzowane wdrażanie**: Synchronizuj certyfikaty między serwerami
- **Przeładowanie usług**: Płynnie przeładowuj usługi po odnowieniu

### 3. Monitorowanie {#3-monitoring}
- **Śledzenie wygaśnięcia**: Monitoruj liczbę dni do wygaśnięcia
- **Wielokanałowe alerty**: E-mail + Slack + PagerDuty
- **Widoczność w panelu**: Centralny panel monitorowania
- **Logowanie audytowe**: Rejestruj wszystkie operacje na certyfikatach

## Typowe wzorce {#common-patterns}

### Haki przed i po odnowieniu {#prepost-renewal-hooks}
```bash
# Prefer a webroot/DNS challenge that does not stop the serving process.
# Run a reviewed deploy hook only after successful renewal.
certbot renew --deploy-hook "nginx -t && systemctl reload nginx"
```

### Aktualizacje certyfikatów na module równoważenia obciążenia {#load-balancer-certificate-updates}
```typescript
// The application's reviewed certificate deployment script owns atomic file
// replacement, permissions and recovery. Xec verifies before reload.
await $`npm run deploy:haproxy-certificates`;
await $`haproxy -c -f /etc/haproxy/haproxy.cfg`;
await $`systemctl reload haproxy`;
```

## Rozwiązywanie problemów {#troubleshooting}

### Typowe problemy {#common-issues}

1. **Błędy odnawiania**: Sprawdź reguły zapory sieciowej dla portów 80/443
2. **Błędy walidacji DNS**: Zweryfikuj propagację DNS
3. **Odmowa dostępu**: Upewnij się, że certbot działa jako root
4. **Limity zapytań (Rate limits)**: Let's Encrypt nakłada limity zapytań; do testów używaj środowiska staging

## Powiązane tematy {#related-topics}

- [Kontrole kondycji](./health-checks.md) - Monitorowanie punktów końcowych SSL
- [Kopia zapasowa i przywracanie](./backup-restore.md) - Tworzenie kopii zapasowych certyfikatów
- [GitHub Actions](../integration/github-actions.md) - Wdrażanie certyfikatów w CI/CD
- [Wdrażanie z Dockerem](../deployment/docker-deploy.md) - Konteneryzowany SSL
