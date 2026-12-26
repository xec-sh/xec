---
title: "Intégrations"
description: "Guides d'intégration pour les plateformes CI/CD, les fournisseurs cloud et les outils tiers"
slug: "/fr/docs/integrations"
locale: "fr"
canonicalId: "integrations/index"
canonicalSha256: "5cc807f5dfc4a5b2"
---

# Intégrations {#integrations}

## Vue d'ensemble {#overview}

Commencez par une seule [tâche de vérification](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
qui s'exécute sur une machine de développement. Le fournisseur provisionne l'agent d'exécution (runner), récupère la révision et installe les dépendances verrouillées. Exécutez-y cette même tâche avant d'ajouter des environnements ou des identifiants de livraison.

## Plateformes CI/CD {#cicd-platforms}

### Intégrations disponibles {#available-integrations}
- [GitHub Actions](../recipes/integration/github-actions.md) - Workflows GitHub Actions avec Xec
- [GitLab CI](../recipes/integration/gitlab-ci.md) - Pipelines GitLab CI/CD
- [Jenkins](../recipes/integration/jenkins.md) - Intégration avec les pipelines Jenkins
- [Intégration AWS](../recipes/integration/aws-integration.md) - Intégration avec les services AWS

Pour des recommandations générales sur le CI/CD :
- [Guide des pipelines CI/CD](../guides/automation/ci-cd-pipelines.md) - Construire des pipelines CI/CD avec Xec

## Plateformes de conteneurs et d'orchestration {#container--orchestration-platforms}

### Docker {#docker}
- [Cibles Docker](../targets/docker/overview.md) - Configuration des cibles Docker
- [Docker Compose](../targets/docker/compose-integration.md) - Intégration Docker Compose
- [Cycle de vie des conteneurs](../targets/docker/container-lifecycle.md) - Gestion des conteneurs
- [Réseau Docker](../targets/docker/networking.md) - Configuration réseau
- [Volumes Docker](../targets/docker/volume-management.md) - Gestion des volumes

### Kubernetes {#kubernetes}
- [Cibles Kubernetes](../targets/kubernetes/overview.md) - Configuration des cibles K8s
- [Exécution dans les pods](../targets/kubernetes/pod-execution.md) - Exécuter des commandes dans des pods
- [Redirection de ports](../targets/kubernetes/port-forwarding.md) - Redirection vers les services
- [Streaming des journaux](../targets/kubernetes/log-streaming.md) - Journaux en temps réel
- [Pods multi-conteneurs](../targets/kubernetes/multi-container.md) - Configurations de pods complexes

## Workflows de développement {#development-workflows}

### Recettes de déploiement {#deployment-recipes}
- [Déploiement Node.js](../recipes/deployment/node-app-deploy.md) - Déploiement d'applications Node.js
- [Déploiement de sites statiques](../recipes/deployment/static-site-deploy.md) - Déploiement de sites web statiques
- [Déploiement Docker](../recipes/deployment/docker-deploy.md) - Déploiement de conteneurs
- [Déploiement Kubernetes](../recipes/deployment/k8s-deploy.md) - Automatisation des déploiements K8s

### Gestion d'infrastructure {#infrastructure-management}
- [Gestion de serveurs](../guides/infrastructure/server-management.md) - Gérer plusieurs serveurs
- [Orchestration de conteneurs](../guides/infrastructure/container-orchestration.md) - Workflows Docker/K8s

## Exemples rapides d'intégration {#quick-integration-examples}

### GitHub Actions {#github-actions}

Utilisez le [workflow complet](../recipes/integration/github-actions.md#complete-cicd-workflow)
pour configurer Node et le binaire pnpm épinglé. Après l'installation verrouillée (`--frozen-lockfile`), une seule étape exécute les vérifications.

```yaml
- run: pnpm exec xec run ci
```

### Intégration Docker {#docker-integration}

```typescript
import { $ } from '@xec-sh/core';

// The remote compose.yaml owns ports, volumes and service configuration.
async function deployDocker(tag: string) {
  if (!/^[a-zA-Z0-9_.-]+$/.test(tag)) throw new Error('Invalid image tag');
  const image = `registry.example.com/myapp:${tag}`;
  await $`docker build -t ${image} .`;
  await $`docker push ${image}`;
  const remote = $.ssh({ host: 'prod.example.com', username: 'deploy' })
    .cd('/srv/myapp').env({ APP_IMAGE: image });
  // compose.yaml reads APP_IMAGE. up replaces the container; restart would not.
  await remote`docker compose pull`;
  await remote`docker compose up -d --wait`;
}
```

### Intégration AWS {#aws-integration}

```typescript
async function deployToECS(cluster: string, service: string) {
  const registry = process.env.ECR_REGISTRY;
  if (!registry) throw new Error('ECR_REGISTRY is required');
  await $`aws ecr get-login-password --region us-east-1`
    .pipe($`docker login --username AWS --password-stdin ${registry}`);
  const image = `${registry}/${service}:latest`;
  await $`docker build -t ${image} .`;
  await $`docker push ${image}`;
  // The service task definition must reference this image tag.
  await $`aws ecs update-service --cluster ${cluster} --service ${service} --force-new-deployment`;
  await $`aws ecs wait services-stable --cluster ${cluster} --services ${service}`.timeout(600_000);
}
```

### Déploiement Kubernetes {#kubernetes-deployment}

```typescript
async function deployToK8s(context: string, namespace: string, deployment: string, image: string) {
  // Use the same explicit context and namespace for change and acceptance.
  const kubeArgs = ['--context', context, '--namespace', namespace];
  await $`kubectl ${kubeArgs} set image ${`deployment/${deployment}`} ${`app=${image}`}`;
  await $`kubectl ${kubeArgs} rollout status ${`deployment/${deployment}`} --timeout=10m`.timeout(610_000);
}
```

### Intégration GitLab CI {#gitlab-ci-integration}

La [recette GitLab](../recipes/integration/gitlab-ci.md) utilise npm. Exécutez
`npm ci` suivi de `npx --no-install xec run ci` dans le job de vérification.
Conservez les identifiants d'environnement dans un job protégé distinct.

### Pipeline Jenkins {#jenkins-pipeline}

Les deux [styles de pipeline Jenkins](../recipes/integration/jenkins.md) exécutent la même
tâche après le checkout et l'installation. Utilisez des étiquettes d'agent pour sélectionner un environnement d'exécution.
Capturez le code de sortie de la tâche avant de traiter les rapports.

## Modèles d'intégration {#integration-patterns}

### Gestionnaires de webhooks {#webhook-handlers}

```typescript
// Invoke only after the HTTP boundary authenticates the sender, verifies the
// signature on raw bytes and authorizes this repository. Do not expose this as
// an unauthenticated endpoint. The checkout is an isolated, unprivileged CI workspace.
async function validateVerifiedCommit(commit: string) {
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)) throw new Error('Expected a full Git object ID');
  const checkedOut = await $`git rev-parse HEAD`.text();
  if (checkedOut.trim() !== commit) throw new Error('Checkout does not match the verified event');
  await $`npm ci`;
  await $`npx --no-install xec run ci`;
}
```

### Intégrations d'API {#api-integrations}

```typescript
async function createJiraIssue(title: string, description: string) {
  const { JIRA_URL, JIRA_USER, JIRA_TOKEN } = process.env;
  if (!JIRA_URL || !JIRA_USER || !JIRA_TOKEN) throw new Error('Jira credentials and URL are required');
  const response = await fetch(new URL('/rest/api/2/issue', JIRA_URL), {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: {
      Authorization: `Basic ${Buffer.from(`${JIRA_USER}:${JIRA_TOKEN}`).toString('base64')}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ fields: {
      project: { key: 'PROJ' }, summary: title, description, issuetype: { name: 'Task' }
    } })
  });
  if (!response.ok) throw new Error(`Jira returned HTTP ${response.status}`);
  return response.json();
}
```

### Notifications Slack {#slack-notifications}

```typescript
async function notifySlack(webhook: string, message: string) {
  const response = await fetch(webhook, {
    method: 'POST',
    signal: AbortSignal.timeout(10_000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: message })
  });
  if (!response.ok) throw new Error(`Notification failed with HTTP ${response.status}`);
}
```

### Automatisation événementielle {#event-driven-automation}

```typescript
import { Pipeline } from '@xec-sh/ops';

// The trusted event handler selects this versioned pipeline.
const result = await Pipeline.create('delivery')
  .step('tests', { run: 'npm test' })
  .step('build', { run: 'npm run build', dependsOn: ['tests'] })
  .step('deploy', { run: 'npm run deploy', dependsOn: ['build'] })
  .run({}, { onEvent: event => { console.log(event.type); } });
if (!result.success) throw new Error('Delivery failed');
```

## Considérations de sécurité {#security-considerations}

### Gestion des secrets {#secret-management}

1. **Ne validez jamais de secrets** dans le contrôle de version
2. **Utilisez des variables d'environnement** ou des services de gestion de secrets
3. **Renouvelez les identifiants** régulièrement
4. **Limitez la portée des secrets** aux permissions minimales requises
5. **Auditez l'accès aux secrets** via la journalisation

Pour une gestion sécurisée des identifiants, consultez :
- [Commande Secrets](../commands/built-in/secrets.md) - Gérer les secrets avec Xec

### Sécurité réseau {#network-security}

1. **Utilisez des clés SSH** plutôt que des mots de passe
2. **Mettez en place des listes blanches d'IP** lorsque c'est possible
3. **Utilisez un VPN ou des hôtes bastions** pour l'accès en production
4. **Activez la journalisation d'audit** pour toutes les opérations
5. **Utilisez TLS/SSL** pour toutes les communications

## Optimisation des performances {#performance-optimization}

### Pool de connexions {#connection-pooling}

```typescript
// Engines derived from $ share its adapter pool. The CLI disposes it at exit.
const server = $.ssh({ host: 'prod.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
```

Pour en savoir plus sur le pool de connexions :
- [Pool de connexions](../core/execution-engine/features/connection-pooling.md) - Gestion des connexions SSH

### Stratégies de mise en cache {#caching-strategies}

```typescript
// Cache only observations whose staleness is acceptable; refresh before mutation.
const cache = new Map<string, { checkedAt: number; healthy: boolean }>();
async function getHealth(url: string) {
  const cached = cache.get(url);
  if (cached && Date.now() - cached.checkedAt < 5_000) return cached.healthy;
  const response = await fetch(url, { signal: AbortSignal.timeout(2_000) });
  const healthy = response.ok;
  cache.set(url, { checkedAt: Date.now(), healthy });
  return healthy;
}
```

## Dépannage {#troubleshooting}

### Problèmes courants {#common-issues}

1. **Échecs d'authentification** - Vérifiez les identifiants et les permissions
2. **Délais d'attente réseau (timeouts)** - Ajustez les valeurs de timeout et vérifiez la connectivité
3. **Limitation de débit (rate limiting)** - Implémentez une logique d'attente exponentielle (backoff) et de nouvelle tentative
4. **Évolutions d'API** - Maintenez les SDK et les intégrations à jour
5. **Limites de ressources** - Surveillez et dimensionnez en conséquence

### Techniques de débogage {#debug-techniques}

```bash
# Enable debug output
xec --verbose run scripts/deploy.ts

# Test connectivity
xec on hosts.production echo test

# Verify credentials
xec inspect --validate

# Check API access
curl -H "Authorization: Bearer $TOKEN" https://api.example.com/status
```

## Documentation connexe {#related-documentation}

- [Pipelines CI/CD](../guides/automation/ci-cd-pipelines.md) - Bonnes pratiques CI/CD
- [Référence de l'API](../api/index.md) - Documentation de l'API Core
- [Configuration](../configuration/overview.md) - Guide de configuration
- [Recettes](../recipes/index.md) - Exemples d'intégration
- [Modèles](../patterns/index.md) - Modèles courants et bonnes pratiques
