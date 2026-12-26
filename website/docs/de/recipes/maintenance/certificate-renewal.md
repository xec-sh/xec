---
title: "SSL-Zertifikatsverwaltung"
description: "Erneuerung und Bereitstellung von SSL-Zertifikaten über Umgebungen hinweg automatisieren"
slug: "/de/docs/recipes/maintenance/certificate-renewal"
locale: "de"
canonicalId: "recipes/maintenance/certificate-renewal"
canonicalSha256: "5c52e81ed1131a02"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# SSL-Zertifikatsverwaltung {#ssl-certificate-management}

## Problem {#problem}

Die Verwaltung von SSL/TLS-Zertifikaten über mehrere Server und Umgebungen hinweg erfordert das Verfolgen von Ablaufdaten, die Koordination von Erneuerungen, das Ausrollen aktualisierter Zertifikate sowie das Neuladen von Diensten ohne Ausfallzeiten.

## Lösung {#solution}

Xec automatisiert den gesamten Zertifikatslebenszyklus mithilfe von Let's Encrypt für automatisierte Erneuerungen und unterstützt dabei Wildcard-Zertifikate, Multi-Domain-Setups und verschiedene Webserver.

## Kurzes Beispiel {#quick-example}

```typescript
// Certbot owns renewal and locking; the hook runs only after a successful renewal.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
```

## Vollständiges System zur Zertifikatsverwaltung {#complete-certificate-management-system}

### 1. Automatisiertes Let's-Encrypt-Setup {#1-automated-lets-encrypt-setup}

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

### 2. Automatisierter Erneuerungs-Workflow {#2-automated-renewal-workflow}

```typescript
// scripts/renew-certificates.ts — invoke from the host's existing scheduler.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
// A failure propagates to the scheduler. Do not catch it and report success.
// There is no second in-process cron daemon or competing renewal policy.
```

### 3. Multi-Domain-Zertifikatsverwaltung {#3-multi-domain-certificate-management}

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

### 4. Dashboard für Zertifikats-Monitoring {#4-certificate-monitoring-dashboard}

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

### 5. Konfigurationsdatei {#5-configuration-file}

Certbot verwaltet die Konfiguration der Zertifikatserneuerung in seinem konfigurierten Verzeichnis. Bewahren Sie Challenge-Zugangsdaten in der geschützten Zugangsdatendatei des Providers auf und nutzen Sie den installierten Certbot-Scheduler. Das Xec-Setup-Beispiel liest diese explizit bereitgestellten, nicht-geheimen Werte:

```bash
export CERT_DOMAIN=example.com
export ACME_EMAIL=admin@example.com
export ACME_WEBROOT=/var/www/acme
xec run scripts/setup-certificate.ts
```

Stellen Sie vor dem Setup die HTTP-Challenge-Route bereit. Ein Wildcard-Zertifikat erfordert ein separat konfiguriertes DNS-Challenge-Plugin; das Ändern eines YAML-Feldes installiert oder autorisiert es nicht.

### 6. Xec-Task-Konfiguration {#6-xec-task-configuration}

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

## Best Practices {#best-practices}

### 1. Sicherheit {#1-security}
- **Schutz privater Schlüssel**: Private Schlüssel mit den Berechtigungen 600 ablegen
- **Sichere Übertragung**: SSH/SCP für die Verteilung von Zertifikaten verwenden
- **DNS-Validierung**: Für Wildcard-Zertifikate einsetzen
- **HSTS-Header**: HTTP Strict Transport Security aktivieren

### 2. Automatisierung {#2-automation}
- **Regelmäßige Prüfungen**: Tägliche Zertifikatsprüfungen planen
- **Frühzeitige Erneuerung**: 30 Tage vor Ablauf erneuern
- **Automatisiertes Deployment**: Zertifikate über Server hinweg synchronisieren
- **Dienst-Reload**: Dienste nach der Erneuerung kontrolliert neu laden (Graceful Reload)

### 3. Monitoring {#3-monitoring}
- **Ablaufverfolgung**: Verbleibende Tage bis zum Ablauf überwachen
- **Multi-Channel-Alarme**: E-Mail + Slack + PagerDuty
- **Dashboard-Transparenz**: Zentrales Monitoring-Dashboard
- **Audit-Logging**: Alle Zertifikatsoperationen protokollieren

## Gängige Muster {#common-patterns}

### Pre-/Post-Renewal-Hooks {#prepost-renewal-hooks}
```bash
# Prefer a webroot/DNS challenge that does not stop the serving process.
# Run a reviewed deploy hook only after successful renewal.
certbot renew --deploy-hook "nginx -t && systemctl reload nginx"
```

### Zertifikatsaktualisierungen am Load Balancer {#load-balancer-certificate-updates}
```typescript
// The application's reviewed certificate deployment script owns atomic file
// replacement, permissions and recovery. Xec verifies before reload.
await $`npm run deploy:haproxy-certificates`;
await $`haproxy -c -f /etc/haproxy/haproxy.cfg`;
await $`systemctl reload haproxy`;
```

## Fehlerbehebung {#troubleshooting}

### Häufige Probleme {#common-issues}

1. **Fehler bei der Erneuerung**: Firewall-Regeln für Port 80/443 prüfen
2. **Fehler bei der DNS-Validierung**: DNS-Propagierung überprüfen
3. **Zugriff verweigert**: Sicherstellen, dass Certbot als Root ausgeführt wird
4. **Rate-Limits**: Let's Encrypt hat Rate-Limits; Staging für Tests verwenden

## Verwandte Themen {#related-topics}

- [Health-Checks](./health-checks.md) - SSL-Endpunkte überwachen
- [Backup & Wiederherstellung](./backup-restore.md) - Zertifikate sichern
- [GitHub Actions](../integration/github-actions.md) - Zertifikats-Deployment per CI/CD
- [Docker-Deployment](../deployment/docker-deploy.md) - Containerisiertes SSL
