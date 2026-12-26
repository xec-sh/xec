---
title: "Gestion des certificats SSL"
description: "Automatiser le renouvellement et le déploiement des certificats SSL entre environnements"
slug: "/fr/docs/recipes/maintenance/certificate-renewal"
locale: "fr"
canonicalId: "recipes/maintenance/certificate-renewal"
canonicalSha256: "5c52e81ed1131a02"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Gestion des certificats SSL {#ssl-certificate-management}

## Problème {#problem}

La gestion des certificats SSL/TLS sur plusieurs serveurs et environnements
implique de suivre les dates d'expiration, coordonner les renouvellements,
déployer les certificats mis à jour et recharger les services sans interruption
de service.

## Solution {#solution}

Xec automatise l'ensemble du cycle de vie des certificats avec Let's Encrypt pour
les renouvellements automatisés, avec prise en charge des certificats wildcard,
des configurations multi-domaines et de divers serveurs web.

## Exemple rapide {#quick-example}

```typescript
// Certbot owns renewal and locking; the hook runs only after a successful renewal.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
```

## Système complet de gestion des certificats {#complete-certificate-management-system}

### 1. Configuration automatisée de Let's Encrypt {#1-automated-lets-encrypt-setup}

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

### 2. Workflow de renouvellement automatisé {#2-automated-renewal-workflow}

```typescript
// scripts/renew-certificates.ts — invoke from the host's existing scheduler.
await $`certbot renew --quiet --deploy-hook ${'nginx -t && systemctl reload nginx'}`.timeout(600_000);
// A failure propagates to the scheduler. Do not catch it and report success.
// There is no second in-process cron daemon or competing renewal policy.
```

### 3. Gestion des certificats multi-domaines {#3-multi-domain-certificate-management}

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

### 4. Tableau de bord de surveillance des certificats {#4-certificate-monitoring-dashboard}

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

### 5. Fichier de configuration {#5-configuration-file}

Certbot gère la configuration de renouvellement des certificats dans son
répertoire configuré. Conservez les identifiants de validation dans le fichier
d'identifiants protégé du fournisseur et utilisez le planificateur Certbot
installé. L'exemple de configuration Xec lit ces valeurs non secrètes fournies
explicitement :

```bash
export CERT_DOMAIN=example.com
export ACME_EMAIL=admin@example.com
export ACME_WEBROOT=/var/www/acme
xec run scripts/setup-certificate.ts
```

Provisionnez la route de défi HTTP avant la configuration. Un certificat
wildcard requiert un plugin de défi DNS configuré séparément ; modifier un champ
YAML ne l'installe ni ne l'autorise.

### 6. Configuration des tâches Xec {#6-xec-task-configuration}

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

## Bonnes pratiques {#best-practices}

### 1. Sécurité {#1-security}
- **Protection des clés privées** : conservez les clés privées avec les permissions `600`
- **Transfert sécurisé** : utilisez SSH/SCP pour la distribution des certificats
- **Validation DNS** : utilisez-la pour les certificats wildcard
- **En-têtes HSTS** : activez HTTP Strict Transport Security

### 2. Automatisation {#2-automation}
- **Vérifications régulières** : planifiez des contrôles quotidiens des certificats
- **Renouvellement anticipé** : renouvelez 30 jours avant l'expiration
- **Déploiement automatisé** : synchronisez les certificats sur l'ensemble des serveurs
- **Rechargement des services** : rechargez les services en douceur après le renouvellement

### 3. Surveillance {#3-monitoring}
- **Suivi d'expiration** : surveillez le nombre de jours avant expiration
- **Alertes multicanaux** : e-mail + Slack + PagerDuty
- **Visibilité centralisée** : tableau de bord central de surveillance
- **Journalisation d'audit** : tracez toutes les opérations sur les certificats

## Modèles courants {#common-patterns}

### Hooks pré- et post-renouvellement {#prepost-renewal-hooks}
```bash
# Prefer a webroot/DNS challenge that does not stop the serving process.
# Run a reviewed deploy hook only after successful renewal.
certbot renew --deploy-hook "nginx -t && systemctl reload nginx"
```

### Mise à jour des certificats sur répartiteur de charge {#load-balancer-certificate-updates}
```typescript
// The application's reviewed certificate deployment script owns atomic file
// replacement, permissions and recovery. Xec verifies before reload.
await $`npm run deploy:haproxy-certificates`;
await $`haproxy -c -f /etc/haproxy/haproxy.cfg`;
await $`systemctl reload haproxy`;
```

## Dépannage {#troubleshooting}

### Problèmes courants {#common-issues}

1. **Échecs de renouvellement** : vérifiez les règles de pare-feu pour les ports 80/443
2. **Erreurs de validation DNS** : vérifiez la propagation DNS
3. **Permission refusée** : assurez-vous que `certbot` s'exécute en tant que `root`
4. **Limites de débit** : Let's Encrypt applique des limites de débit ; utilisez l'environnement de staging pour les tests

## Sujets associés {#related-topics}

- [Vérifications de santé](./health-checks.md) - Surveiller les points de terminaison SSL
- [Sauvegarde et restauration](./backup-restore.md) - Sauvegarder les certificats
- [GitHub Actions](../integration/github-actions.md) - Déploiement de certificats en CI/CD
- [Déploiement Docker](../deployment/docker-deploy.md) - SSL en conteneur
