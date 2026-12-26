---
sidebar_position: 2
title: "Orkiestracja kontenerów"
description: "Zarządzaj usługami Docker i obciążeniami Kubernetes poprzez Xec"
slug: "/pl/docs/guides/infrastructure/container-orchestration"
locale: "pl"
canonicalId: "guides/infrastructure/container-orchestration"
canonicalSha256: "8d6935488d524f93"
---

# Orkiestracja kontenerów {#container-orchestration}

## Problem {#problem}

Wdrożenie kontenerowe łączy wybór artefaktu, cykl życia usługi oraz gotowość
aplikacji. Xec udostępnia współdzielone interfejsy API poleceń i usług Docker,
dzięki czemu skrypty mogą utrzymywać te operacje w sposób jawny i weryfikować
ich wyniki.

## Wymagania wstępne {#prerequisites}

- CLI Xec oraz jego publiczne pakiety
- Działający demon Docker dla przykładów z Dockerem
- `kubectl` oraz autoryzowany `kubeconfig` dla przykładów z Kubernetesem
- Obrazy aplikacji, manifesty i kontrole kondycji pasujące do przykładów

## Rozwiązanie {#solution}

### Krok 1: Zarządzanie kontenerami Docker {#step-1-docker-container-management}

Zadeklaruj kandydata za pomocą publicznego płynnego (fluent) API. Nadaj mu
unikalną nazwę i kontrolę kondycji aplikacji przed jego uruchomieniem. Ten
przykład zakłada, że obraz obsługuje HTTP na porcie 3000 i zawiera Node.js z
obsługą `fetch`.

```typescript
import { $ } from '@xec-sh/core';

const candidate = $.docker().ephemeral('registry.example.com/myapp:1.2.3')
  .name('myapp-candidate')
  .autoRemove(false)
  .ports(['127.0.0.1:8081:3000'])
  .env({ NODE_ENV: 'production' })
  .command(['node', 'dist/index.js'])
  .healthcheck(
    'node -e "fetch(\'http://127.0.0.1:3000/health\').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"',
    { interval: '5s', timeout: '3s', retries: 3 }
  );

await candidate.start();
await candidate.waitForReady(60_000);
const status = await candidate.status();
if (!status.running || status.healthy !== true) throw new Error('Candidate is not ready');
console.log(status.containers);
```

Utrzymuj aktywną usługę, dopóki kandydat nie przejdzie testu gotowości i nie
powiedzie się zadeklarowane przełączenie ruchu. Użyj `$.docker().container(name)`,
aby inspekcjonować lub kontrolować istniejącą usługę przez ten sam interfejs
cyklu życia.

### Krok 2: Przepływy pracy z Docker Compose {#step-2-docker-compose-workflows}

Plik Compose jest właścicielem zależności swoich usług, wolumenów i kontroli
kondycji. Wybieraj jedną nazwę projektu spójnie na etapach budowania,
uruchamiania, wykonywania poleceń i pobierania logów.

```typescript
import { $, retry } from '@xec-sh/core';

const compose = $.docker().compose('compose.yaml').withProject('myproject');
await compose.build();
await compose.up();
await retry(() => compose.exec('database', 'pg_isready -U postgres'), {
  maxRetries: 15,
  initialDelay: 1000,
  maxDelay: 1000,
  isRetryable: result => result.exitCode === 1 || result.exitCode === 2,
});
await compose.exec('app', 'npm run migrate');
await compose.exec('app', 'curl --fail --silent --show-error --max-time 5 http://localhost:3000/health');
console.log(await compose.ps());
```

Polecenie sprawdzające gotowość testuje samą usługę. Obecność nazwy na liście
`compose ps` nie dowodzi ani gotowości, ani wdrożonej wersji aplikacji. W
przypadku wdrożenia blue-green nadaj każdej stronie własny projekt Compose,
zweryfikuj kandydata i przełącz ruch przez skonfigurowany router aplikacji.

### Krok 3: Wdrożenia Kubernetes {#step-3-kubernetes-deployments}

Uruchamiaj operacje na klastrze poprzez współdzielony silnik poleceń z jawnym
kontekstem i przestrzenią nazw (namespace). `$.k8s()` zapewnia wykonywanie
poleceń w podach, przesyłanie plików, logi oraz przekierowanie portów.

```typescript
import { $ } from '@xec-sh/core';

const cluster = ['--context', 'staging', '--namespace', 'myapp'];
await $.exec('kubectl', {
  args: [...cluster, 'apply', '-f', 'k8s/staging/'],
  shell: false,
  timeout: '2m',
});
await $.exec('kubectl', {
  args: [...cluster, 'rollout', 'status', 'deployment/myapp', '--timeout=120s'],
  shell: false,
  timeout: '130s',
});
const pods = await $.exec('kubectl', {
  args: [...cluster, 'get', 'pods', '-l', 'app=myapp', '-o', 'json'],
  shell: false,
}).json<{ items: { metadata: { name: string } }[] }>();
if (pods.items.length === 0) throw new Error('Deployment has no matching pods');
for (const pod of pods.items) {
  const target = $.k8s({ pod: pod.metadata.name, namespace: 'myapp', context: 'staging' });
  await target`node --version`;
}
```

Sondy gotowości (readiness) i żywotności (liveness) powinny znajdować się w
wersjonowanym manifeście. Wdrożenie (rollout) musi także przejść testy
akceptacyjne aplikacji przed wycofaniem poprzedniej wersji.

### Krok 4: Orkiestracja hybrydowa {#step-4-hybrid-orchestration}

Wspólna sonda może działać zarówno na lokalnych celach Docker, jak i na celach
Kubernetes. Zachowaj identyfikator celu w wyniku, aby operator mógł szybko
zlokalizować wadliwe obciążenie.

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = [
  { name: 'local/myapp', exec: $.docker('myapp') },
  { name: 'staging/myapp-0', exec: $.k8s({ pod: 'myapp-0', namespace: 'myapp', context: 'staging' }) },
];
const result = await parallel(
  targets.map(target => target.exec`curl --fail --silent --show-error --max-time 5 http://localhost:3000/health`.nothrow()),
  { maxConcurrent: 2 }
);
for (const [index, observation] of result.results.entries()) {
  console.log(targets[index]?.name, observation instanceof Error ? observation.message : observation.exitCode);
}
if (result.failed.length) throw new AggregateError(result.failed, 'Workload checks failed');
```

Użyj zadań Xec dla otaczającego grafu budowania oraz hooków wdrożeniowych dla
specyficznej dla aplikacji aktywacji i wycofania (rollback):
[Zadania](../../configuration/tasks/overview.md),
[Operacje wdrożeniowe](../../ops/deploy.md).

### Krok 5: Zarządzanie rejestrem kontenerów {#step-5-container-registry-management}

Przekazuj poświadczenia rejestru o ograniczonym zakresie przez standardowe
wejście. Zweryfikuj obraz przed publikacją i zachowaj jego skrót (digest) w
rekordzie wydania.

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const registry = 'registry.example.com';
const image = `${registry}/myapp:1.2.3`;
const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');
await $.exec('docker', {
  args: ['login', registry, '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
});
await $.docker().build('.', image).execute();
await $`trivy image --exit-code 1 --severity CRITICAL ${image}`;
await $.docker().run`push ${image}`;
console.log(await $.docker().run`image inspect ${image} --format '{{json .RepoDigests}}'`.text());
```

Skonfiguruj retencję w rejestrze względem aktywnych referencji oraz referencji
do wycofania. Wycofywanie starych obrazów jest odrębną operacją od publikacji
nowego obrazu.

## Dobre praktyki {#best-practices}

- Przypinaj wersje obrazów i zapisuj skróty (digest) z rejestru.
- Deklaruj limity zasobów i kontrole gotowości dla każdego obciążenia.
- Przypisuj lokalne porty testowe do interfejsu loopback, gdy dostęp z zewnątrz
  nie jest potrzebny.
- Określaj jawnie kontekst oraz przestrzeń nazw Kubernetes.
- Zachowuj poprzednie wydanie do momentu zakończenia testów akceptacyjnych.
- Sprawdzaj błędy poleceń i częściowe wyniki przed ponowieniem mutacji.

## Częste pułapki {#common-pitfalls}

Stan `unhealthy` zawiera w sobie tekst `healthy`. Porównuj ustrukturyzowane
wartości stanu w sposób dokładny lub użyj metod `status()` oraz `waitForReady()`
płynnego API usługi. Oddzielaj gotowość aplikacji od samego istnienia procesu.

## Rozwiązywanie problemów {#troubleshooting}

### Problem: Kontener nie uruchamia się {#issue-container-fails-to-start}

```typescript
import { $ } from '@xec-sh/core';

const container = $.docker().container('myapp-candidate');
console.log(await container.logs({ tail: 50 }));
console.log(await container.status());
```

### Problem: Pod utknął w stanie Pending {#issue-pod-stuck-in-pending}

```bash
kubectl --context staging -n myapp describe pod myapp-0
kubectl --context staging -n myapp get events --sort-by=.lastTimestamp
kubectl --context staging -n myapp get pvc
```

### Problem: Błędy pobierania obrazu {#issue-image-pull-errors}

```typescript
import { $ } from '@xec-sh/core';

const image = 'registry.example.com/myapp:1.2.3';
await $.docker().pull(image);
await $`kubectl --context staging -n myapp describe pod myapp-0`;
```

Sprawdź zdarzenia poda oraz skonfigurowaną referencję do sekretu `image-pull`.
Nie umieszczaj zawartości poświadczeń w wyjściu diagnostycznym.

### Problem: Błąd wykrywania usług {#issue-service-discovery-failing}

```bash
kubectl --context staging -n myapp get services
kubectl --context staging -n myapp get endpointslices
kubectl --context staging -n myapp get networkpolicies
```

## Powiązane przewodniki {#related-guides}

- [Zarządzanie serwerami](./server-management.md)
- [Praca w wielu środowiskach](./multi-environment.md)
- [Obsługa błędów](../advanced/error-handling.md)
