---
title: "Integracje"
description: "Przewodniki integracji z CI/CD, dostawcami chmurowymi i narzędziami firm trzecich"
slug: "/pl/docs/integrations"
locale: "pl"
canonicalId: "integrations/index"
canonicalSha256: "5cc807f5dfc4a5b2"
---

# Integracje {#integrations}

## Przegląd {#overview}

Zacznij od jednego [zadania weryfikacyjnego](../guides/automation/ci-cd-pipelines.md#simple-build-pipeline),
które działa na maszynie deweloperskiej. Dostawca udostępnia runnera, pobiera
rewizję i instaluje zablokowane zależności. Uruchom w nim to samo zadanie,
zanim dodasz środowiska lub poświadczenia wdrożeniowe.

## Platformy CI/CD {#cicd-platforms}

### Dostępne integracje {#available-integrations}
- [GitHub Actions](../recipes/integration/github-actions.md) - przepływy pracy GitHub Actions z Xec
- [GitLab CI](../recipes/integration/gitlab-ci.md) - potoki GitLab CI/CD
- [Jenkins](../recipes/integration/jenkins.md) - integracja z potokami Jenkins
- [Integracja z AWS](../recipes/integration/aws-integration.md) - integracja z usługami AWS

Ogólne wskazówki dotyczące CI/CD:
- [Przewodnik po potokach CI/CD](../guides/automation/ci-cd-pipelines.md) - budowanie potoków CI/CD za pomocą Xec

## Platformy kontenerowe i orkiestracji {#container--orchestration-platforms}

### Docker {#docker}
- [Cele Docker](../targets/docker/overview.md) - konfiguracja celów Docker
- [Docker Compose](../targets/docker/compose-integration.md) - integracja z Docker Compose
- [Cykl życia kontenera](../targets/docker/container-lifecycle.md) - zarządzanie kontenerami
- [Sieci w Dockerze](../targets/docker/networking.md) - konfiguracja sieci
- [Wolumeny w Dockerze](../targets/docker/volume-management.md) - zarządzanie wolumenami

### Kubernetes {#kubernetes}
- [Cele Kubernetes](../targets/kubernetes/overview.md) - konfiguracja celów K8s
- [Wykonywanie w podach](../targets/kubernetes/pod-execution.md) - wykonywanie poleceń w podach
- [Przekierowywanie portów](../targets/kubernetes/port-forwarding.md) - przekierowywanie usług
- [Strumieniowanie logów](../targets/kubernetes/log-streaming.md) - logi w czasie rzeczywistym
- [Pody wielokontenerowe](../targets/kubernetes/multi-container.md) - złożone konfiguracje podów

## Przepływy pracy deweloperskiej {#development-workflows}

### Przepisy wdrożeniowe {#deployment-recipes}
- [Wdrażanie aplikacji Node.js](../recipes/deployment/node-app-deploy.md) - wdrażanie aplikacji Node.js
- [Wdrażanie stron statycznych](../recipes/deployment/static-site-deploy.md) - wdrażanie statycznych stron internetowych
- [Wdrażanie z Dockerem](../recipes/deployment/docker-deploy.md) - wdrażanie kontenerów
- [Wdrażanie na Kubernetes](../recipes/deployment/k8s-deploy.md) - automatyzacja wdrożeń K8s

### Zarządzanie infrastrukturą {#infrastructure-management}
- [Zarządzanie serwerami](../guides/infrastructure/server-management.md) - zarządzanie wieloma serwerami
- [Orkiestracja kontenerów](../guides/infrastructure/container-orchestration.md) - przepływy pracy Docker/K8s

## Szybkie przykłady integracji {#quick-integration-examples}

### GitHub Actions {#github-actions}

Użyj [kompletnego przepływu pracy](../recipes/integration/github-actions.md#complete-cicd-workflow),
aby skonfigurować Node oraz przypiętą wersję binarną pnpm. Po instalacji z zablokowanego pliku lockfile jeden
krok uruchamia kontrole.

```yaml
- run: pnpm exec xec run ci
```

### Integracja z Dockerem {#docker-integration}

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

### Integracja z AWS {#aws-integration}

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

### Wdrożenie na Kubernetes {#kubernetes-deployment}

```typescript
async function deployToK8s(context: string, namespace: string, deployment: string, image: string) {
  // Use the same explicit context and namespace for change and acceptance.
  const kubeArgs = ['--context', context, '--namespace', namespace];
  await $`kubectl ${kubeArgs} set image ${`deployment/${deployment}`} ${`app=${image}`}`;
  await $`kubectl ${kubeArgs} rollout status ${`deployment/${deployment}`} --timeout=10m`.timeout(610_000);
}
```

### Integracja z GitLab CI {#gitlab-ci-integration}

[Przepis dla GitLab](../recipes/integration/gitlab-ci.md) wykorzystuje npm. Uruchom
`npm ci`, a następnie `npx --no-install xec run ci` w zadaniu weryfikacyjnym.
Poświadczenia środowiskowe przechowuj w osobnym chronionym zadaniu.

### Potok Jenkins {#jenkins-pipeline}

Oba [style potoków Jenkins](../recipes/integration/jenkins.md) uruchamiają to samo
zadanie po pobraniu kodu i instalacji zależności. Użyj etykiet agentów do wyboru środowiska uruchomieniowego.
Przechwyć kod wyjścia zadania przed przetworzeniem raportów.

## Wzorce integracji {#integration-patterns}

### Obsługa webhooków {#webhook-handlers}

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

### Integracje z API {#api-integrations}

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

### Powiadomienia Slack {#slack-notifications}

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

### Automatyzacja sterowana zdarzeniami {#event-driven-automation}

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

## Kwestie bezpieczeństwa {#security-considerations}

### Zarządzanie sekretami {#secret-management}

1. **Nigdy nie zatwierdzaj sekretów** do systemu kontroli wersji
2. **Używaj zmiennych środowiskowych** lub usług do zarządzania sekretami
3. **Regularnie rotuj poświadczenia**
4. **Ograniczaj zakres sekretów** do minimalnych wymaganych uprawnień
5. **Audytuj dostęp do sekretów** za pomocą logowania

Aby bezpiecznie obsługiwać poświadczenia, zobacz:
- [Polecenie Secrets](../commands/built-in/secrets.md) - zarządzanie sekretami w Xec

### Bezpieczeństwo sieci {#network-security}

1. **Używaj kluczy SSH** zamiast haseł
2. **Stosuj białe listy adresów IP** tam, gdzie to możliwe
3. **Używaj sieci VPN lub hostów bastionowych** do dostępu produkcyjnego
4. **Włącz logowanie audytowe** dla wszystkich operacji
5. **Używaj TLS/SSL** dla całej komunikacji

## Optymalizacja wydajności {#performance-optimization}

### Pula połączeń {#connection-pooling}

```typescript
// Engines derived from $ share its adapter pool. The CLI disposes it at exit.
const server = $.ssh({ host: 'prod.example.com', username: 'deploy' });
await server`node --version`;
await server`df -h`;
```

Więcej informacji o puli połączeń:
- [Pula połączeń](../core/execution-engine/features/connection-pooling.md) - zarządzanie połączeniami SSH

### Strategie buforowania {#caching-strategies}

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

## Rozwiązywanie problemów {#troubleshooting}

### Typowe problemy {#common-issues}

1. **Błędy uwierzytelniania** - Sprawdź poświadczenia i uprawnienia
2. **Przekroczenia limitu czasu sieci** - Dostosuj wartości limitu czasu i sprawdź łączność
3. **Ograniczanie przepustowości (rate limiting)** - Zaimplementuj mechanizm wycofywania (backoff) i ponownych prób
4. **Zmiany w API** - Utrzymuj zestawy SDK i integracje w aktualnej wersji
5. **Limity zasobów** - Monitoruj i odpowiednio skaluj

### Techniki debugowania {#debug-techniques}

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

## Powiązana dokumentacja {#related-documentation}

- [Potoki CI/CD](../guides/automation/ci-cd-pipelines.md) - dobre praktyki CI/CD
- [Dokumentacja API](../api/index.md) - dokumentacja głównego API
- [Konfiguracja](../configuration/overview.md) - przewodnik po konfiguracji
- [Przepisy](../recipes/index.md) - przykłady integracji
- [Wzorce](../patterns/index.md) - typowe wzorce i dobre praktyki
