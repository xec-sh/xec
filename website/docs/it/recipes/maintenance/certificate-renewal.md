---
title: "Gestione dei certificati SSL"
description: "Automatizzare il rinnovo e il deployment dei certificati SSL tra più ambienti"
slug: "/it/docs/recipes/maintenance/certificate-renewal"
locale: "it"
canonicalId: "recipes/maintenance/certificate-renewal"
canonicalSha256: "5c52e81ed1131a02"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Gestione dei certificati SSL {#ssl-certificate-management}

## Problema {#problem}

Gestire i certificati SSL/TLS su più server e ambienti richiede il monitoraggio delle date di scadenza, il coordinamento dei rinnovi, il deployment dei certificati aggiornati e il ricaricamento dei servizi senza interruzioni.

## Soluzione {#solution}

Xec automatizza l'intero ciclo di vita dei certificati utilizzando Let's Encrypt per i rinnovi automatici, con supporto per certificati wildcard, configurazioni multi-dominio e diversi web server.

## Esempio rapido {#quick-example}

```typescript
// Certbot owns renewal and locking; the hook runs only after a successful renewal.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
```

## Sistema completo di gestione dei certificati {#complete-certificate-management-system}

### 1. Configurazione automatizzata di Let's Encrypt {#1-automated-lets-encrypt-setup}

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

### 2. Workflow di rinnovo automatizzato {#2-automated-renewal-workflow}

```typescript
// scripts/renew-certificates.ts — invoke from the host's existing scheduler.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
// A failure propagates to the scheduler. Do not catch it and report success.
// There is no second in-process cron daemon or competing renewal policy.
```

### 3. Gestione dei certificati multi-dominio {#3-multi-domain-certificate-management}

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

### 4. Dashboard di monitoraggio dei certificati {#4-certificate-monitoring-dashboard}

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

### 5. File di configurazione {#5-configuration-file}

Certbot gestisce la configurazione del rinnovo dei certificati nella propria directory configurata. Conserva le credenziali della challenge nel file delle credenziali protetto del provider e utilizza lo scheduler Certbot installato. L'esempio di configurazione di Xec legge questi valori non segreti forniti esplicitamente:

```bash
export CERT_DOMAIN=example.com
export ACME_EMAIL=admin@example.com
export ACME_WEBROOT=/var/www/acme
xec run scripts/setup-certificate.ts
```

Predisponi la route della challenge HTTP prima della configurazione. Un certificato wildcard richiede un plugin per la challenge DNS configurato separatamente; modificare un campo YAML non lo installa né lo autorizza.

### 6. Configurazione dei task Xec {#6-xec-task-configuration}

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

## Best practice {#best-practices}

### 1. Sicurezza {#1-security}
- **Protezione delle chiavi private**: Mantieni le chiavi private con permessi 600
- **Trasferimento sicuro**: Usa SSH/SCP per la distribuzione dei certificati
- **Validazione DNS**: Usala per i certificati wildcard
- **Intestazioni HSTS**: Abilita HTTP Strict Transport Security

### 2. Automazione {#2-automation}
- **Controlli regolari**: Pianifica controlli giornalieri dei certificati
- **Rinnovo anticipato**: Rinnova 30 giorni prima della scadenza
- **Deployment automatizzato**: Sincronizza i certificati tra i server
- **Ricaricamento dei servizi**: Ricarica i servizi in modo graduale dopo il rinnovo

### 3. Monitoraggio {#3-monitoring}
- **Tracciamento della scadenza**: Monitora i giorni rimanenti alla scadenza
- **Avvisi multi-canale**: Email + Slack + PagerDuty
- **Visibilità su dashboard**: Dashboard di monitoraggio centralizzata
- **Log di audit**: Traccia tutte le operazioni sui certificati

## Pattern comuni {#common-patterns}

### Hook pre e post rinnovo {#prepost-renewal-hooks}
```bash
# Prefer a webroot/DNS challenge that does not stop the serving process.
# Run a reviewed deploy hook only after successful renewal.
certbot renew --deploy-hook "nginx -t && systemctl reload nginx"
```

### Aggiornamento dei certificati sui load balancer {#load-balancer-certificate-updates}
```typescript
// The application's reviewed certificate deployment script owns atomic file
// replacement, permissions and recovery. Xec verifies before reload.
await $`npm run deploy:haproxy-certificates`;
await $`haproxy -c -f /etc/haproxy/haproxy.cfg`;
await $`systemctl reload haproxy`;
```

## Risoluzione dei problemi {#troubleshooting}

### Problemi comuni {#common-issues}

1. **Errori di rinnovo**: Verifica le regole del firewall per le porte 80/443
2. **Errori di validazione DNS**: Verifica la propagazione DNS
3. **Permesso negato**: Assicurati che certbot venga eseguito come root
4. **Limiti di frequenza**: Let's Encrypt applica rate limit; usa lo staging per i test

## Argomenti correlati {#related-topics}

- [Controlli di integrità](./health-checks.md) - Monitorare gli endpoint SSL
- [Backup e ripristino](./backup-restore.md) - Eseguire il backup dei certificati
- [GitHub Actions](../integration/github-actions.md) - Deployment dei certificati in CI/CD
- [Deployment Docker](../deployment/docker-deploy.md) - SSL in ambienti containerizzati
