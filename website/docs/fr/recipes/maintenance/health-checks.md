---
title: "Surveillance de l'état des services"
description: "Surveiller l'état et la disponibilité des services sur plusieurs environnements"
slug: "/fr/docs/recipes/maintenance/health-checks"
locale: "fr"
canonicalId: "recipes/maintenance/health-checks"
canonicalSha256: "65a70c786eca0905"
source_files:
  - packages/ops/src/health/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Surveillance de l'état des services {#service-health-monitoring}

## Problème {#problem}

La surveillance de l'état et de la disponibilité des services sur plusieurs environnements (local, conteneurs, Kubernetes, serveurs distants) nécessite différents outils et approches. Les équipes ont besoin de contrôles de santé cohérents, d'alertes automatisées et d'un suivi historique.

## Solution {#solution}

Xec offre une approche unifiée de la surveillance de l'état en exécutant des contrôles de santé sur tous les types de cibles à l'aide de la même API, permettant une surveillance cohérente quel que soit l'environnement de déploiement.

## Exemple rapide {#quick-example}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .http('http://127.0.0.1:3000/health', { timeout: 2000, status: 200 })
  .tcp('127.0.0.1', 5432, { timeout: 1000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
```

## Système complet de surveillance de l'état {#complete-health-monitoring-system}

### 1. Contrôles d'état multi-environnements {#1-multi-environment-health-checks}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const checker = HealthChecker.create()
  .http('https://staging.example.com/health', { timeout: 5000 })
  .custom('production-service', async () => {
    const result = await $.ssh({ host: 'prod.example.com', username: 'observer' })
      `curl --fail --silent http://localhost:3000/health`.timeout(5000).nothrow();
    return result.ok;
  });
const report = await checker.run();
for (const check of report.checks) console.log(check.name, check.healthy, check.error ?? check.message);
if (!report.healthy) throw new Error('One or more services failed their declared check');
```

### 2. Surveillance de l'état des conteneurs Docker {#2-docker-container-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const checker = HealthChecker.create().custom('app-container', async () => {
  const result = await $`docker inspect --format=${'{{.State.Health.Status}}'} app-container`.timeout(5000).nothrow();
  return result.ok && result.stdout.trim() === 'healthy';
});
const report = await checker.run();
console.log(report);
// Running without a declared healthcheck is not evidence of application health.
if (!report.healthy) process.exitCode = 1;
```

### 3. Surveillance de l'état des pods Kubernetes {#3-kubernetes-pod-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const report = await HealthChecker.create()
  .command('kubectl --context staging --namespace myapp wait --for=condition=Ready pod --all --timeout=10s', { timeout: 15_000 })
  .http('https://staging.example.com/health', { timeout: 3000 })
  .run();
console.log(report);
if (!report.healthy) process.exitCode = 1;
// Pod readiness and application health are separate observations.
```

### 4. Surveillance continue de l'état {#4-continuous-health-monitoring}

```typescript
import { HealthChecker } from '@xec-sh/ops';
import { getExecutionSignal } from '@xec-sh/core';
import { setTimeout as delay } from 'node:timers/promises';
const signal = getExecutionSignal();
const checker = HealthChecker.create().http('http://127.0.0.1:3000/health', { timeout: 2000 });
while (true) {
  signal?.throwIfAborted();
  const report = await checker.run({ signal });
  console.log(JSON.stringify(report));
  await delay(10_000, undefined, { signal });
}
// A supervisor owns this process; alert routing belongs to the monitoring system.
```

### 5. Fichier de configuration {#5-configuration-file}

Utilisez la configuration Xec ordinaire pour nommer les cibles ; le script typé `HealthChecker` définit les sondes réelles. Il n'existe pas de chargeur YAML de santé implicite distinct.

```yaml
version: '1.0'
targets:
  hosts:
    production:
      type: ssh
      host: prod.example.com
      user: observer
```

La sonde SSH personnalisée ci-dessus précise explicitement son hôte. Pour utiliser plutôt le nom configuré, résolvez-le via `ConfigurationManager` et `TargetResolver` comme indiqué dans le [guide de configuration](../../configuration/overview.md).

### 6. Configuration des tâches Xec {#6-xec-task-configuration}

```yaml
version: '1.0'
tasks:
  health:check:
    description: Run the bounded health-check script once
    command: xec run scripts/health-check.ts
  health:monitor:
    description: Run the continuous monitor in the foreground
    command: xec run scripts/continuous-monitor.ts
```

Enregistrez les exemples correspondants sous ces chemins. Un superviseur externe peut prendre en charge la tâche continue ; `daemon: true` n'est pas une option de tâche Xec.

## Bonnes pratiques {#best-practices}

### 1. Conception des contrôles d'état {#1-health-check-design}
- **Contrôles rapides** : gardez les contrôles d'état sous les 5 secondes
- **Contrôles de dépendances** : vérifiez les dépendances critiques (base de données, cache, etc.)
- **Dégradation gracieuse** : distinguez les défaillances critiques des défaillances non critiques
- **Réponses détaillées** : incluez la version, le temps de disponibilité et l'état des dépendances

### 2. Stratégie de surveillance {#2-monitoring-strategy}
- **Contrôles multi-niveaux** : santé de l'application, du système et de l'infrastructure
- **Intervalles adaptés** : équilibrez la fraîcheur des données et la charge
- **Suivi historique** : stockez les métriques pour l'analyse de tendances
- **Récupération automatisée** : mettez en œuvre l'auto-réparation lorsque c'est possible

### 3. Gestion des alertes {#3-alert-management}
- **Alertes intelligentes** : évitez la fatigue liée aux alertes grâce à des seuils appropriés
- **Chemins d'escalade** : définissez des procédures d'escalade claires
- **Intégration aux manuels opérationnels** : liez les alertes aux guides de remédiation
- **Corrélation** : regroupez les alertes liées pour identifier les causes racines

## Modèles courants {#common-patterns}

### Implémentation d'un point de terminaison de santé {#health-endpoint-implementation}
```typescript
// The application owns /health and its DB/cache checks. Xec consumes that contract.
import { HealthChecker } from '@xec-sh/ops';
await HealthChecker.create().http('http://127.0.0.1:3000/health', { status: 200, timeout: 2000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 500 });
```

### Intégration d'un répartiteur de charge {#load-balancer-integration}
```bash
# HAProxy health check
backend web_servers
    option httpchk GET /health
    http-check expect status 200
    server web1 10.0.1.10:3000 check
    server web2 10.0.1.11:3000 check
```

## Dépannage {#troubleshooting}

### Problèmes courants {#common-issues}

1. **Faux positifs** : le contrôle d'état réussit alors que le service est dégradé
   - Ajoutez des vérifications plus complètes
   - Vérifiez le fonctionnement réel, pas seulement l'existence du processus

2. **Services instables (flapping)** : services qui échouent et se rétablissent de manière répétée
   - Augmentez les intervalles de vérification
   - Ajoutez une hystérésis pour éviter des changements d'état rapides

3. **Défaillances en cascade** : une seule panne déclenche plusieurs alertes
   - Mettez en place une cartographie des dépendances
   - Utilisez des disjoncteurs (circuit breakers)

## Sujets associés {#related-topics}

- [Agrégation de journaux](./log-aggregation.md) - Journalisation centralisée
- [Sauvegarde et restauration](./backup-restore.md) - Protection des données
- [Renouvellement de certificats](./certificate-renewal.md) - Gestion SSL
- [Intégration GitHub Actions](../integration/github-actions.md) - Contrôles d'état en CI/CD
