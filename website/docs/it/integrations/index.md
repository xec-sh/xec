---
title: "Integrazioni"
description: "Guide di integrazione per CI/CD, provider cloud e strumenti di terze parti"
slug: "/it/docs/integrations"
locale: "it"
canonicalId: "integrations/index"
canonicalSha256: "5cc807f5dfc4a5b2"
---

# Integrazioni {#integrations}

## Panoramica {#overview}

Inizia con una [attività di verifica](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline)
che venga eseguita sulla macchina di uno sviluppatore. Il provider effettua il provisioning del runner, esegue il checkout della revisione e installa le dipendenze bloccate. Esegui la stessa attività lì prima di aggiungere ambienti o credenziali di distribuzione.

## Piattaforme CI/CD {#cicd-platforms}

### Integrazioni disponibili {#available-integrations}
- [GitHub Actions](../recipes/integration/github-actions.md) - Workflow GitHub Actions con Xec
- [GitLab CI](../recipes/integration/gitlab-ci.md) - Pipeline GitLab CI/CD
- [Jenkins](../recipes/integration/jenkins.md) - Integrazione con pipeline Jenkins
- [Integrazione AWS](../recipes/integration/aws-integration.md) - Integrazione con i servizi AWS

Per indicazioni generali su CI/CD:
- [Guida alle pipeline CI/CD](../guides/automation/ci-cd-pipelines.md) - Costruire pipeline CI/CD con Xec

## Piattaforme di container e orchestrazione {#container--orchestration-platforms}

### Docker {#docker}
- [Target Docker](../targets/docker/overview.md) - Configurazione dei target Docker
- [Docker Compose](../targets/docker/compose-integration.md) - Integrazione con Docker Compose
- [Ciclo di vita dei container](../targets/docker/container-lifecycle.md) - Gestione dei container
- [Rete Docker](../targets/docker/networking.md) - Configurazione di rete
- [Volumi Docker](../targets/docker/volume-management.md) - Gestione dei volumi

### Kubernetes {#kubernetes}
- [Target Kubernetes](../targets/kubernetes/overview.md) - Configurazione dei target K8s
- [Esecuzione nei pod](../targets/kubernetes/pod-execution.md) - Esecuzione all'interno dei pod
- [Port Forwarding](../targets/kubernetes/port-forwarding.md) - Inoltro dei servizi
- [Streaming dei log](../targets/kubernetes/log-streaming.md) - Log in tempo reale
- [Pod multi-container](../targets/kubernetes/multi-container.md) - Configurazioni di pod complessi

## Flussi di lavoro di sviluppo {#development-workflows}

### Ricette di distribuzione {#deployment-recipes}
- [Distribuzione Node.js](../recipes/deployment/node-app-deploy.md) - Distribuzione di applicazioni Node.js
- [Distribuzione di siti statici](../recipes/deployment/static-site-deploy.md) - Distribuzione di siti web statici
- [Distribuzione Docker](../recipes/deployment/docker-deploy.md) - Distribuzione di container
- [Distribuzione Kubernetes](../recipes/deployment/k8s-deploy.md) - Automazione della distribuzione su K8s

### Gestione dell'infrastruttura {#infrastructure-management}
- [Gestione dei server](../guides/infrastructure/server-management.md) - Gestione di più server
- [Orchestrazione dei container](../guides/infrastructure/container-orchestration.md) - Flussi di lavoro Docker/K8s

## Esempi rapidi di integrazione {#quick-integration-examples}

### GitHub Actions {#github-actions}

Usa il [workflow completo](../recipes/integration/github-actions.md#complete-cicd-workflow)
per configurare Node e il binario pnpm bloccato. Dopo l'installazione frozen, un singolo passaggio esegue i controlli.

```yaml
- run: pnpm exec xec run ci
```

### Integrazione Docker {#docker-integration}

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

### Integrazione AWS {#aws-integration}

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

### Distribuzione Kubernetes {#kubernetes-deployment}

```typescript
async function deployToK8s(context: string, namespace: string, deployment: string, image: string) {
  // Use the same explicit context and namespace for change and acceptance.
  const kubeArgs = ['--context', context, '--namespace', namespace];
  await $`kubectl ${kubeArgs} set image ${`deployment/${deployment}`} ${`app=${image}`}`;
  await $`kubectl ${kubeArgs} rollout status ${`deployment/${deployment}`} --timeout=10m`.timeout(610_000);
}
```

### Integrazione GitLab CI {#gitlab-ci-integration}

La [ricetta GitLab](../recipes/integration/gitlab-ci.md) utilizza npm. Esegui
`npm ci` seguito da `npx --no-install xec run ci` nel job di verifica.
Mantieni le credenziali dell'ambiente in un job protetto separato.

### Pipeline Jenkins {#jenkins-pipeline}

Entrambi gli [stili di pipeline Jenkins](../recipes/integration/jenkins.md) eseguono la stessa
attività dopo il checkout e l'installazione. Usa le label dell'agent per selezionare un runtime.
Acquisisci il codice di uscita dell'attività prima di elaborare i report.

## Pattern di integrazione {#integration-patterns}

### Gestori di webhook {#webhook-handlers}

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

### Integrazioni API {#api-integrations}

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

### Notifiche Slack {#slack-notifications}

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

### Automazione guidata dagli eventi {#event-driven-automation}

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

## Considerazioni sulla sicurezza {#security-considerations}

### Gestione dei segreti {#secret-management}

1. **Non fare mai il commit dei segreti** nel controllo di versione
2. **Usa variabili d'ambiente** o servizi di gestione dei segreti
3. **Ruota le credenziali** regolarmente
4. **Limita l'ambito dei segreti** alle autorizzazioni minime necessarie
5. **Verifica l'accesso ai segreti** tramite il logging

Per una gestione sicura delle credenziali, consulta:
- [Comando Secrets](../commands/built-in/secrets.md) - Gestire i segreti con Xec

### Sicurezza di rete {#network-security}

1. **Usa chiavi SSH** al posto delle password
2. **Implementa il whitelisting degli IP** ove possibile
3. **Usa VPN o bastion host** per l'accesso in produzione
4. **Abilita l'audit logging** per tutte le operazioni
5. **Usa TLS/SSL** per tutte le comunicazioni

## Ottimizzazione delle prestazioni {#performance-optimization}

### Connection Pooling {#connection-pooling}

```typescript
// Engines derived from $ share its adapter pool. The CLI disposes it at exit.
const server = $.ssh({ host: 'prod.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
```

Per saperne di più sul connection pooling:
- [Connection Pooling](../core/execution-engine/features/connection-pooling.md) - Gestione delle connessioni SSH

### Strategie di caching {#caching-strategies}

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

## Risoluzione dei problemi {#troubleshooting}

### Problemi comuni {#common-issues}

1. **Errori di autenticazione** - Verifica le credenziali e i permessi
2. **Timeout di rete** - Regola i valori di timeout e controlla la connettività
3. **Rate limiting** - Implementa logica di backoff e retry
4. **Modifiche alle API** - Mantieni aggiornati SDK e integrazioni
5. **Limiti di risorse** - Monitora e scala in modo appropriato

### Tecniche di debug {#debug-techniques}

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

## Documentazione correlata {#related-documentation}

- [Pipeline CI/CD](../guides/automation/ci-cd-pipelines.md) - Best practice CI/CD
- [Riferimento API](../api/index.md) - Documentazione dell'API core
- [Configurazione](../configuration/overview.md) - Guida alla configurazione
- [Ricette](../recipes/index.md) - Esempi di integrazione
- [Pattern](../patterns/index.md) - Pattern comuni e best practice
