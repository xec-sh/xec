---
title: "Distribuzione di container Docker"
description: "Distribuire immagini container immutabili con verifica esplicita di disponibilità e ripristino"
slug: "/it/docs/recipes/deployment/docker-deploy"
locale: "it"
canonicalId: "recipes/deployment/docker-deploy"
canonicalSha256: "906d0396dcf29228"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Distribuzione di container Docker {#docker-container-deployment}

## Problema {#problem}

Distribuire un'immagine container esatta preservando i dati persistenti e mantenendo un'immagine di ripristino utilizzabile.

## Soluzione {#solution}

Lascia che sia Docker Compose a gestire la dichiarazione del servizio e Xec a gestire l'esecuzione dei comandi e l'accettazione. Usa un digest registrato dell'immagine, un progetto Compose con nome esplicito e un vero healthcheck applicativo. Un container in esecuzione non è automaticamente sano.

## Esempio rapido {#quick-example}

```typescript
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('APP_IMAGE must be a pinned image digest');
const docker = $.env({ APP_IMAGE: image });
await docker`docker compose --project-name myapp -f compose.production.yaml pull`;
await docker`docker compose --project-name myapp -f compose.production.yaml up -d --wait --wait-timeout 120`;
await docker`npm run verify:container-release -- ${image}`;
```

Il progetto fornisce `verify:container-release`, che verifica l'identità e il comportamento dell'applicazione servita. L'[opzione wait di Compose](https://docs.docker.com/reference/cli/docker/compose/up/) utilizza il contratto di integrità dichiarato dal servizio.

## Ricette complete di distribuzione Docker {#complete-docker-deployment-recipes}

### Configurazione {#configuration}

```yaml
# compose.production.yaml — the Node application exposes /health.
services:
  app:
    image: ${APP_IMAGE:?Set the accepted image digest}
    ports:
      - 127.0.0.1:3000:3000
    restart: unless-stopped
    healthcheck:
      test:
        - CMD
        - node
        - --input-type=module
        - -e
        - "const r = await fetch('http://127.0.0.1:3000/health', {signal: AbortSignal.timeout(2000)}); if (!r.ok) process.exitCode = 1"
      interval: 5s
      timeout: 3s
      retries: 12
```

Aggiungi i volumi verificati, i limiti e i segreti applicativi alla dichiarazione del progetto. Non inserire una password del database o un'immagine `latest` mutabile in un esempio riutilizzabile.

### Build Docker multi-stage e distribuzione {#multi-stage-docker-build-and-deploy}

Compila una sola volta con il Dockerfile multi-stage dell'applicazione, poi pubblica quell'artefatto. Il commit sorgente viene usato come tag per l'individuazione; risolvi e registra il digest del registro prima della distribuzione.

```typescript
const repository = process.env.IMAGE_REPOSITORY;
const commit = (await $`git rev-parse HEAD`.text()).trim();
if (!repository || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Repository and full commit are required');
const image = `${repository}:${commit}`;
await $`docker build --tag ${image} .`;
await $`docker push ${image}`;
console.log(`Published ${image}; resolve its registry digest for APP_IMAGE`);
```

Il Dockerfile e il lockfile governano l'installazione delle dipendenze e gli input di build. Xec non genera un secondo processo di build dell'applicazione.

### Distribuzione blue-green {#blue-green-deployment}

Il blue-green richiede due slot di servizio indipendenti, un cambio di traffico verificato e il draining. Mantieni tali definizioni nell'orchestratore dell'applicazione. I seguenti hook di Deployer coordinano un protocollo di slot esistente; il solo nome della strategia in Xec non crea un load balancer.

```typescript
import { Deployer } from '@xec-sh/ops';
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('Pin APP_IMAGE');
const result = await Deployer.create({
  name: 'container-slots', targets: ['myapp'], strategy: 'blue-green', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run slot:prepare -- ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run slot:activate -- ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run slot:verify -- ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run slot:restore-reviewed`; }
  }
}).deploy(image);
if (!result.success) throw new Error(JSON.stringify(result));
```

Gli script di pacchetto indicati devono implementare in modo durevole l'identità dello slot, la disponibilità, il routing, il draining e il ripristino. Mantieni lo slot precedente fino al buon esito dell'accettazione dell'applicazione.

### Gestione del registro Docker {#docker-registry-management}

Autenticati usando il meccanismo di credenziali del runner CI, poi usa il riferimento fissato del repository. Non stampare password né incorporarle in un comando shell. Il ritiro delle immagini è una politica di conservazione separata; non eliminare tutte le immagini dell'host né cancellare il precedente digest accettato come parte della distribuzione.

### Monitoraggio e logging dei container {#container-monitoring-and-logging}

```typescript
await $`docker compose --project-name myapp -f compose.production.yaml ps`;
await $`docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app`;
```

Usa la [ricetta per gli health check](../maintenance/health-checks.md) per una verifica esplicita della disponibilità e la [ricetta per il logging](../maintenance/log-aggregation.md) per l'attribuzione della sorgente.

## Esempi d'uso {#usage-examples}

```bash
APP_IMAGE=registry.example.com/myapp@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef01234567 xec run scripts/deploy-container.ts
```

Salva l'esempio rapido in quel percorso e sostituisci il digest illustrativo con il digest accettato dal registro.

## Best practice {#best-practices}

Mantieni espliciti l'identità dell'immagine, il nome del progetto Compose e la proprietà dei volumi. Verifica la compatibilità dello schema prima di sostituire l'applicazione. Conserva il digest precedente. `up` può sostituire i container; non è intrinsecamente un'operazione priva di pause.

## Risoluzione dei problemi {#troubleshooting}

### Il container non si avvia {#container-wont-start}

```bash
docker compose --project-name myapp -f compose.production.yaml ps
docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app
```

Controlla il digest esatto dell'immagine, il comando, l'ambiente e l'healthcheck dichiarato prima di modificare la politica di riavvio.

### Utilizzo elevato della memoria {#high-memory-usage}

Ispeziona le metriche del container target e i limiti configurati. Non terminare i container di un altro progetto per far passare un test.

### Problemi di rete {#network-issues}

Controlla le reti dichiarate, le pubblicazioni su loopback e il listener target. Una connessione di rete Docker e una risposta HTTP di integrità verificano condizioni diverse.

## Argomenti correlati {#related-topics}

- [Distribuzione Node.js](node-app-deploy.md)
- [Distribuzione Kubernetes](k8s-deploy.md)
- [Backup e ripristino](../maintenance/backup-restore.md)
