---
title: "Wdrażanie kontenerów Docker"
description: "Wdrażaj niezmienne obrazy kontenerów z jawną kontrolą gotowości i odzyskiwaniem"
slug: "/pl/docs/recipes/deployment/docker-deploy"
locale: "pl"
canonicalId: "recipes/deployment/docker-deploy"
canonicalSha256: "906d0396dcf29228"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Wdrażanie kontenerów Docker {#docker-container-deployment}

## Problem {#problem}

Wdrożyć konkretny obraz kontenera przy zachowaniu trwałych danych oraz sprawnego obrazu zapasowego do odzyskiwania.

## Rozwiązanie {#solution}

Niech Docker Compose odpowiada za deklarację usługi, a Xec za wykonywanie poleceń i akceptację wdrożenia. Użyj zapisanego skrótu (digest) obrazu, nazwanego projektu Compose oraz rzeczywistego testu kondycji (healthcheck) aplikacji. Sam fakt, że kontener działa, nie oznacza automatycznie, że jest zdrowy.

## Szybki przykład {#quick-example}

```typescript
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('APP_IMAGE must be a pinned image digest');
const docker = $.env({ APP_IMAGE: image });
await docker`docker compose --project-name myapp -f compose.production.yaml pull`;
await docker`docker compose --project-name myapp -f compose.production.yaml up -d --wait --wait-timeout 120`;
await docker`npm run verify:container-release -- ${image}`;
```

Projekt udostępnia skrypt `verify:container-release`, który weryfikuje tożsamość i zachowanie działającej aplikacji. [Opcja oczekiwania w Compose](https://docs.docker.com/reference/cli/docker/compose/up/) korzysta z zadeklarowanego kontraktu kondycji usługi.

## Kompletne przepisy wdrażania w Dockerze {#complete-docker-deployment-recipes}

### Konfiguracja {#configuration}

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

Dodaj zweryfikowane wolumeny, limity i sekrety aplikacji do deklaracji projektu. Nie umieszczaj haseł bazodanowych ani zmiennego tagu `latest` w przykładach wielokrotnego użytku.

### Wieloetapowe budowanie i wdrażanie w Dockerze {#multi-stage-docker-build-and-deploy}

Zbuduj obraz raz za pomocą wieloetapowego pliku Dockerfile aplikacji, a następnie opublikuj ten artefakt. Commit źródłowy służy jako tag ułatwiający odnalezienie; przed wdrożeniem rozwiąż i zapisz skrót (digest) z rejestru.

```typescript
const repository = process.env.IMAGE_REPOSITORY;
const commit = (await $`git rev-parse HEAD`.text()).trim();
if (!repository || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Repository and full commit are required');
const image = `${repository}:${commit}`;
await $`docker build --tag ${image} .`;
await $`docker push ${image}`;
console.log(`Published ${image}; resolve its registry digest for APP_IMAGE`);
```

Plik Dockerfile oraz plik blokady (lockfile) odpowiadają za instalację zależności i dane wejściowe budowania. Xec nie generuje drugiego procesu budowania aplikacji.

### Wdrożenie Blue-Green {#blue-green-deployment}

Wdrożenie Blue-Green wymaga dwóch niezależnych slotów usługi, zweryfikowanego przełączania ruchu oraz opróżniania połączeń (draining). Utrzymuj te definicje w orkiestratorze aplikacji. Poniższe hooki Deployera koordynują istniejący protokół slotów; sama nazwa strategii w Xec nie tworzy load balancera.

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

Wskazane skrypty pakietu muszą implementować trwałą tożsamość slotów, gotowość, trasowanie, opróżnianie i odzyskiwanie. Zachowaj poprzedni slot aż do pomyślnej akceptacji aplikacji.

### Zarządzanie rejestrem Docker {#docker-registry-management}

Uwierzytelniaj się za pomocą mechanizmu poświadczeń runnera CI, a następnie użyj przypiętego odwołania do repozytorium. Nie wypisuj haseł przez `echo` ani nie osadzaj ich w poleceniu powłoki. Wycofywanie starych obrazów to osobna polityka retencji; nie wykonuj `prune` na wszystkich obrazach hosta i nie usuwaj poprzedniego zaakceptowanego skrótu w ramach wdrożenia.

### Monitorowanie i logowanie kontenerów {#container-monitoring-and-logging}

```typescript
await $`docker compose --project-name myapp -f compose.production.yaml ps`;
await $`docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app`;
```

Użyj [przepisu na kontrolę kondycji](../maintenance/health-checks.md) dla jawnej gotowości oraz [przepisu na agregację logów](../maintenance/log-aggregation.md) dla przypisania źródła.

## Przykłady użycia {#usage-examples}

```bash
APP_IMAGE=registry.example.com/myapp@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef01234567 xec run scripts/deploy-container.ts
```

Zapisz szybki przykład pod tą ścieżką i zastąp przykładowy skrót zaakceptowanym skrótem z rejestru.

## Dobre praktyki {#best-practices}

Utrzymuj jawnie tożsamość obrazu, nazwę projektu Compose oraz własność wolumenów. Sprawdź zgodność schematu przed zastąpieniem aplikacji. Zachowaj poprzedni skrót. Polecenie `up` może zastąpić kontenery; nie jest z natury operacją bez przestoju.

## Rozwiązywanie problemów {#troubleshooting}

### Kontener nie chce wystartować {#container-wont-start}

```bash
docker compose --project-name myapp -f compose.production.yaml ps
docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app
```

Sprawdź dokładny skrót obrazu, polecenie, środowisko oraz zadeklarowany healthcheck przed zmianą polityki restartu.

### Wysokie zużycie pamięci {#high-memory-usage}

Sprawdź metryki docelowego kontenera i skonfigurowane limity. Nie zatrzymuj kontenerów innego projektu tylko po to, aby test przeszedł.

### Problemy sieciowe {#network-issues}

Sprawdź zadeklarowane sieci, publikowane porty pętli zwrotnej (loopback) oraz nasłuchujący proces docelowy. Połączenie sieciowe Dockera oraz odpowiedź zdrowotna HTTP potwierdzają różne warunki.

## Powiązane tematy {#related-topics}

- [Wdrażanie Node.js](node-app-deploy.md)
- [Wdrażanie Kubernetes](k8s-deploy.md)
- [Kopia zapasowa i przywracanie](../maintenance/backup-restore.md)
