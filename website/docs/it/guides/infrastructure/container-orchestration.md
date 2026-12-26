---
sidebar_position: 2
title: "Orchestrazione di container"
description: "Gestire servizi Docker e workload Kubernetes tramite Xec"
slug: "/it/docs/guides/infrastructure/container-orchestration"
locale: "it"
canonicalId: "guides/infrastructure/container-orchestration"
canonicalSha256: "8d6935488d524f93"
---

# Orchestrazione di container {#container-orchestration}

## Problema {#problem}

Un deployment basato su container combina selezione degli artefatti, ciclo di vita del
servizio e disponibilità dell'applicazione. Xec fornisce API condivise per comandi e
servizi Docker in modo che gli script possano mantenere esplicite tali operazioni e
verificarne i risultati.

## Prerequisiti {#prerequisites}

- CLI di Xec e i suoi pacchetti pubblici
- Un demone Docker in esecuzione per gli esempi Docker
- kubectl e un kubeconfig autorizzato per gli esempi Kubernetes
- Immagini applicative, manifest e controlli di integrità corrispondenti agli esempi

## Soluzione {#solution}

### Passaggio 1: Gestione dei container Docker {#step-1-docker-container-management}

Dichiara il candidato con l'API fluent pubblica. Assegnagli un nome distinto e un
controllo di integrità applicativo prima di avviarlo. Questo esempio presuppone che
l'immagine serva HTTP sulla porta 3000 e includa Node.js con supporto `fetch`.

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

Mantieni il servizio attivo finché il candidato non supera il controllo di disponibilità
e il cambio di traffico dichiarato non ha successo. Usa `$.docker().container(name)` per
ispezionare o controllare un servizio esistente tramite la stessa interfaccia del ciclo
di vita.

### Passaggio 2: Flussi di lavoro con Docker Compose {#step-2-docker-compose-workflows}

Un file Compose possiede le proprie dipendenze di servizio, i volumi e i controlli di
integrità. Seleziona un nome di progetto coerente tra build, avvio, esecuzione dei
comandi e log.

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

Il comando di disponibilità testa il servizio stesso. Un nome che compare in `compose
ps` non dimostra né la disponibilità né la versione dell'applicazione distribuita. Per un
deployment blue-green, assegna a ciascun lato il proprio progetto Compose, verifica il
candidato e indirizza il traffico tramite il router configurato dell'applicazione.

### Passaggio 3: Deployment su Kubernetes {#step-3-kubernetes-deployments}

Esegui le operazioni sul cluster tramite l'engine di comandi condiviso con contesto e
namespace espliciti. `$.k8s()` fornisce esecuzione nei pod, trasferimento file, log e
port forwarding.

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

I probe di readiness e liveness appartengono al manifest versionato. Un rollout deve
inoltre superare i controlli di accettazione dell'applicazione prima del ritiro della
versione precedente.

### Passaggio 4: Orchestrazione ibrida {#step-4-hybrid-orchestration}

Un probe condiviso può operare su target Docker locali e Kubernetes. Mantieni l'identità
del target nel risultato in modo che l'operatore possa individuare un workload in
errore.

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

Usa i task Xec per il grafo di build circostante e gli hook di deployment per
l'attivazione e il rollback specifici dell'applicazione.
[Task](../../configuration/tasks/overview.md),
[Operazioni di deployment](../../ops/deploy.md)

### Passaggio 5: Gestione dei registry di container {#step-5-container-registry-management}

Usa una credenziale di registry con ambito limitato tramite standard input. Verifica
l'immagine prima della pubblicazione e conservane il digest nel record di rilascio.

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

Configura la conservazione nel registry rispetto ai riferimenti attivi e di rollback. Il
ritiro delle immagini è un'operazione separata rispetto alla pubblicazione di una nuova
immagine.

## Buone pratiche {#best-practices}

- Fissa le versioni delle immagini e registra i digest del registry.
- Dichiara limiti di risorse e controlli di disponibilità insieme a ogni workload.
- Associa le porte di test locali al loopback quando l'accesso esterno non è necessario.
- Mantieni espliciti il contesto e il namespace Kubernetes.
- Preserva il rilascio precedente fino al completamento dell'accettazione.
- Ispeziona i fallimenti dei comandi e i risultati parziali prima di ritentare le mutazioni.

## Errori comuni {#common-pitfalls}

Uno stato `unhealthy` contiene il testo `healthy`. Confronta esattamente i valori
strutturati di salute oppure usa `status()` e `waitForReady()` del servizio fluent.
Mantieni separata la disponibilità dell'applicazione dall'esistenza del processo.

## Risoluzione dei problemi {#troubleshooting}

### Problema: Il container non si avvia {#issue-container-fails-to-start}

```typescript
import { $ } from '@xec-sh/core';

const container = $.docker().container('myapp-candidate');
console.log(await container.logs({ tail: 50 }));
console.log(await container.status());
```

### Problema: Pod bloccato in Pending {#issue-pod-stuck-in-pending}

```bash
kubectl --context staging -n myapp describe pod myapp-0
kubectl --context staging -n myapp get events --sort-by=.lastTimestamp
kubectl --context staging -n myapp get pvc
```

### Problema: Errori di pull dell'immagine {#issue-image-pull-errors}

```typescript
import { $ } from '@xec-sh/core';

const image = 'registry.example.com/myapp:1.2.3';
await $.docker().pull(image);
await $`kubectl --context staging -n myapp describe pod myapp-0`;
```

Ispeziona gli eventi del pod e il riferimento configurato al secret per il pull
dell'immagine. Tieni i contenuti delle credenziali fuori dall'output diagnostico.

### Problema: Errore nella service discovery {#issue-service-discovery-failing}

```bash
kubectl --context staging -n myapp get services
kubectl --context staging -n myapp get endpointslices
kubectl --context staging -n myapp get networkpolicies
```

## Guide correlate {#related-guides}

- [Gestione dei server](./server-management.md)
- [Lavorare tra più ambienti](./multi-environment.md)
- [Gestione degli errori](../advanced/error-handling.md)
