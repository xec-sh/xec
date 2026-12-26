---
title: "Integrationen"
description: "Integrationsleitfäden für CI/CD, Cloud-Anbieter und Drittanbieter-Tools"
slug: "/de/docs/integrations"
locale: "de"
canonicalId: "integrations/index"
canonicalSha256: "5cc807f5dfc4a5b2"
---

# Integrationen {#integrations}

## Überblick {#overview}

Beginnen Sie mit einer [Prüfaufgabe](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline), die auf einer Entwicklermaschine läuft. Der Anbieter stellt den Runner bereit, checkt die Revision aus und installiert die fixierten Abhängigkeiten. Führen Sie dort dieselbe Aufgabe aus, bevor Sie Umgebungen oder Zugangsdaten für die Auslieferung hinzufügen.

## CI/CD-Plattformen {#cicd-platforms}

### Verfügbare Integrationen {#available-integrations}
- [GitHub Actions](../recipes/integration/github-actions.md) – GitHub-Actions-Workflows mit Xec
- [GitLab CI](../recipes/integration/gitlab-ci.md) – GitLab-CI/CD-Pipelines
- [Jenkins](../recipes/integration/jenkins.md) – Integration in Jenkins-Pipelines
- [AWS-Integration](../recipes/integration/aws-integration.md) – Integration von AWS-Diensten

Allgemeine Hinweise zu CI/CD:
- [Leitfaden für CI/CD-Pipelines](../guides/automation/ci-cd-pipelines.md) – CI/CD-Pipelines mit Xec erstellen

## Container- & Orchestrierungsplattformen {#container--orchestration-platforms}

### Docker {#docker}
- [Docker-Ziele](../targets/docker/overview.md) – Einrichtung von Docker-Zielen
- [Docker Compose](../targets/docker/compose-integration.md) – Integration mit Docker Compose
- [Container-Lebenszyklus](../targets/docker/container-lifecycle.md) – Containerverwaltung
- [Docker-Netzwerke](../targets/docker/networking.md) – Netzwerkkonfiguration
- [Docker-Volumes](../targets/docker/volume-management.md) – Volume-Verwaltung

### Kubernetes {#kubernetes}
- [Kubernetes-Ziele](../targets/kubernetes/overview.md) – Konfiguration von K8s-Zielen
- [Ausführung in Pods](../targets/kubernetes/pod-execution.md) – Befehle in Pods ausführen
- [Portweiterleitung](../targets/kubernetes/port-forwarding.md) – Dienstweiterleitung
- [Log-Streaming](../targets/kubernetes/log-streaming.md) – Echtzeit-Logs
- [Multi-Container-Pods](../targets/kubernetes/multi-container.md) – Komplexe Pod-Setups

## Entwicklungs-Workflows {#development-workflows}

### Bereitstellungsrezepte {#deployment-recipes}
- [Node.js-Bereitstellung](../recipes/deployment/node-app-deploy.md) – Bereitstellung von Node.js-Anwendungen
- [Bereitstellung statischer Websites](../recipes/deployment/static-site-deploy.md) – Deployment statischer Websites
- [Docker-Bereitstellung](../recipes/deployment/docker-deploy.md) – Container-Deployment
- [Kubernetes-Bereitstellung](../recipes/deployment/k8s-deploy.md) – Automatisierung von K8s-Deployments

### Infrastrukturverwaltung {#infrastructure-management}
- [Serververwaltung](../guides/infrastructure/server-management.md) – Mehrere Server verwalten
- [Container-Orchestrierung](../guides/infrastructure/container-orchestration.md) – Docker-/K8s-Workflows

## Schnelle Integrationsbeispiele {#quick-integration-examples}

### GitHub Actions {#github-actions}

Verwenden Sie den [vollständigen Workflow](../recipes/integration/github-actions.md#complete-cicd-workflow), um Node und das fixierte pnpm-Binary einzurichten. Nach der Installation mit fixiertem Lockfile führt ein einziger Schritt die Prüfungen aus.

```yaml
- run: pnpm exec xec run ci
```

### Docker-Integration {#docker-integration}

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

### AWS-Integration {#aws-integration}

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

### Kubernetes-Bereitstellung {#kubernetes-deployment}

```typescript
async function deployToK8s(context: string, namespace: string, deployment: string, image: string) {
  // Use the same explicit context and namespace for change and acceptance.
  const kubeArgs = ['--context', context, '--namespace', namespace];
  await $`kubectl ${kubeArgs} set image ${`deployment/${deployment}`} ${`app=${image}`}`;
  await $`kubectl ${kubeArgs} rollout status ${`deployment/${deployment}`} --timeout=10m`.timeout(610_000);
}
```

### GitLab-CI-Integration {#gitlab-ci-integration}

Das [GitLab-Rezept](../recipes/integration/gitlab-ci.md) verwendet npm. Führen Sie im Prüf-Job `npm ci` gefolgt von `npx --no-install xec run ci` aus. Bewahren Sie Zugangsdaten für Umgebungen in einem separaten geschützten Job auf.

### Jenkins-Pipeline {#jenkins-pipeline}

Beide [Jenkins-Pipeline-Stile](../recipes/integration/jenkins.md) führen nach dem Checkout und der Installation dieselbe Aufgabe aus. Verwenden Sie Agent-Labels, um eine Laufzeitumgebung auszuwählen. Erfassen Sie den Exit-Status der Aufgabe, bevor Sie Berichte verarbeiten.

## Integrationsmuster {#integration-patterns}

### Webhook-Handler {#webhook-handlers}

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

### API-Integrationen {#api-integrations}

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

### Slack-Benachrichtigungen {#slack-notifications}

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

### Ereignisgesteuerte Automatisierung {#event-driven-automation}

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

## Sicherheitsaspekte {#security-considerations}

### Verwaltung von Secrets {#secret-management}

1. **Committen Sie niemals Secrets** in die Versionskontrolle
2. **Verwenden Sie Umgebungsvariablen** oder Dienste zur Secret-Verwaltung
3. **Rotieren Sie Zugangsdaten** regelmäßig
4. **Beschränken Sie den Geltungsbereich von Secrets** auf die minimal erforderlichen Berechtigungen
5. **Überwachen Sie Zugriffe auf Secrets** durch Protokollierung

Für den sicheren Umgang mit Zugangsdaten siehe:
- [Secrets-Befehl](../commands/built-in/secrets.md) – Secrets mit Xec verwalten

### Netzwerksicherheit {#network-security}

1. **Verwenden Sie SSH-Schlüssel** statt Passwörtern
2. **Setzen Sie IP-Whitelisting ein**, wo immer möglich
3. **Nutzen Sie VPN oder Bastion-Hosts** für den Produktionszugriff
4. **Aktivieren Sie Audit-Logging** für alle Operationen
5. **Verwenden Sie TLS/SSL** für jede Kommunikation

## Leistungsoptimierung {#performance-optimization}

### Connection Pooling {#connection-pooling}

```typescript
// Engines derived from $ share its adapter pool. The CLI disposes it at exit.
const server = $.ssh({ host: 'prod.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
```

Weitere Informationen zum Connection Pooling:
- [Connection Pooling](../core/execution-engine/features/connection-pooling.md) – Verwaltung von SSH-Verbindungen

### Caching-Strategien {#caching-strategies}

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

## Fehlerbehebung {#troubleshooting}

### Häufige Probleme {#common-issues}

1. **Authentifizierungsfehler** – Prüfen Sie Zugangsdaten und Berechtigungen
2. **Netzwerk-Timeouts** – Passen Sie Timeout-Werte an und prüfen Sie die Konnektivität
3. **Rate-Limiting** – Implementieren Sie Backoff- und Wiederholungslogik
4. **API-Änderungen** – Halten Sie SDKs und Integrationen aktuell
5. **Ressourcenlimits** – Überwachen und skalieren Sie bedarfsgerecht

### Debugging-Techniken {#debug-techniques}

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

## Weiterführende Dokumentation {#related-documentation}

- [CI/CD-Pipelines](../guides/automation/ci-cd-pipelines.md) – Bewährte Verfahren für CI/CD
- [API-Referenz](../api/index.md) – Dokumentation der Core-API
- [Konfiguration](../configuration/overview.md) – Konfigurationsleitfaden
- [Rezepte](../recipes/index.md) – Integrationsbeispiele
- [Muster](../patterns/index.md) – Gängige Muster und bewährte Verfahren
