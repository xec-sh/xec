---
sidebar_position: 2
title: "Cykl życia kontenera Docker"
description: "Zarządzanie cyklem życia kontenerów Docker za pomocą Xec"
slug: "/pl/docs/targets/docker/container-lifecycle"
locale: "pl"
canonicalId: "targets/docker/container-lifecycle"
canonicalSha256: "7e49876a89e9b021"
---

# Cykl życia kontenera Docker {#docker-container-lifecycle}

Dwa płynne buildery obejmują cykl życia kontenera: `$.docker().container(name)` dla kontenera, który już istnieje (lub będzie istniał), oraz `$.docker().ephemeral(image)` dla kontenera tworzonego na świeżo z obrazu. Oba pochodzą z `$.docker()` wywołanego bez argumentów i oba implementują ten sam interfejs `start`/`stop`/`restart`/`remove`/`status`/`exec`/`info`/`isRunning`/`logs`/`waitForReady` — jednak opcje, które każdy z nich rzeczywiście respektuje, różnią się i zostały opisane poniżej.

```typescript
import { $ } from '@xec-sh/core';

const app = $.docker().container('my-app');
await app.start();
await app.exec`npm run migrate`;
await app.stop();
```

## Kontenery trwałe {#persistent-containers}

`.container(name)` wskazuje kontener po nazwie. Metody ustawiające, które faktycznie wpływają na jego wywołania `exec`/`run`, to `.workdir()`, `.user()`, `.env()`/`.addEnv()` oraz `.lifecycle()`:

```typescript
const app = $.docker()
  .container('my-app')
  .workdir('/app')
  .user('node')
  .env({ NODE_ENV: 'production' })
  .lifecycle({
    beforeStart: () => console.log('starting...'),
    afterStart: () => console.log('started'),
    beforeStop: () => console.log('stopping...'),
  });

await app.start();          // docker start (no-ops if already running)
await app.exec`npm test`;   // workdir/user/env above are applied here
await app.restart();
await app.stop();
await app.remove();         // stops first unless already stopped
```

`.labels()`, `.addLabel()`, `.command()` oraz `.entrypoint()` są również obecne w tym builderze (odziedziczone z klasy bazowej współdzielonej z builderem efemerycznym), ale nie mają żadnego wpływu na kontener trwały — nic w `.exec()`/`.start()`/`.stop()` ich nie odczytuje. Mają znaczenie wyłącznie dla `.ephemeral()`.

## Kontenery efemeryczne {#ephemeral-containers}

`.ephemeral(image)` buduje wywołanie `docker run`. Każda poniższa metoda ustawiająca trafia do rzeczywistego polecenia:

```typescript
const worker = $.docker()
  .ephemeral('node:22-alpine')
  .name('build-worker')
  .env({ NODE_ENV: 'test' })
  .volume('./app', '/app')            // single bind mount, host, container, mode?
  .volumes(['npm-cache:/root/.npm'])  // more volumes, appended
  .ports(['3000:3000'])
  .network('app-network')
  .workdir('/app')
  .user('node')
  .memory('512m')
  .cpus('0.5')
  .restartPolicy('unless-stopped')
  .healthcheck(['CMD', 'curl', '-f', 'http://localhost:3000/health'], {
    interval: '30s', timeout: '5s', retries: 3,
  })
  .pull();                            // pull the image before running

await worker.start();
```

`.name()` ma znaczenie dla działania `.exec()`. Gdy kontener jest nazwany **oraz** uruchomiony, `.exec()`/`.run` wykonuje polecenia wewnątrz tego samego działającego kontenera, tak jak builder trwały:

```typescript
const cache = $.docker().ephemeral('redis:alpine').name('cache').autoRemove();
await cache.start();
await cache.exec`redis-cli ping`;   // execs into the running `cache` container
await cache.exec`redis-cli ping`;   // same container again
await cache.stop();                 // also removes it (autoRemove)
```

Zanim `.start()` nada nazwę, wywołanie `.exec()` na nienazwanym builderze uruchamia jednorazowy kontener `docker run --rm ... sh -c '<command>'` — nowy kontener dla każdego wywołania:

```typescript
const run = $.docker().ephemeral('node:22-alpine').volume('./app', '/app').workdir('/app');
await run.exec`npm test`;   // its own container, removed when it exits
await run.exec`npm test`;   // a *different* container, not the same one
```

Aby wykonywać powtarzane polecenia, wywołaj `.start()` raz. Nienazwana usługa otrzymuje wygenerowaną nazwę dostępną poprzez `.build().name`. Późniejsze wykonanie i sprzątanie odwołują się do tej usługi. Wywołanie `.start()` na istniejącej zatrzymanej usłudze uruchamia jej zapisaną tożsamość Docker. Nazwany builder wymaga, aby jego cel istniał przed uruchomieniem `.exec()`.

`status()` raportuje zaobserwowany stan Dockera. Builder efemeryczny wyznacza `running`, `healthy` oraz opublikowane `endpoints` z tej samej inspekcji, uwzględniając kontrole kondycji zdefiniowane w obrazie oraz dynamicznie przydzielone porty. Opcjonalne wywołanie zwrotne `lifecycle({ healthCheck })` dostarcza informację o gotowości aplikacji. Nieudane odczyty inwentarza i zniekształcone odpowiedzi odrzucają obietnicę. Potwierdzony brak daje `info() === null` oraz `isRunning() === false`.

## Wykonywanie poleceń {#executing-commands}

Oba buildery udostępniają te same dwie konwencje wywołania:

```typescript
const app = $.docker().container('my-app');

// Tagged template — returns a ProcessPromise (streaming, .pipe(), .nothrow(), ...)
await app.exec`npm run build`;
await app.run`npm run build`;        // .run is an alias for .exec

// String or argv array — returns Promise<ExecutionResult> directly
const result = await app.exec('npm run build');
const result2 = await app.exec(['npm', 'run', 'build']);
```

## Oczekiwanie na gotowość {#waiting-for-readiness}

`.waitForReady(timeout?)` ma domyślny limit czasu 30000ms. Builder efemeryczny obserwuje stan uruchomienia oraz kontrolę kondycji kontenera, w tym kontrole odziedziczone z jego obrazu. Dostarczone wywołanie zwrotne cyklu życia `healthCheck` zapewnia gotowość aplikacji. Kontener bez kontroli kondycji jest gotowy natychmiast po uruchomieniu. Builder trwały oczekuje na stan uruchomienia.

Niższego poziomu metoda `DockerAdapter.waitForHealthy(container, timeout?)` jest bardziej restrykcyjna — odpytuje bezpośrednio pole `State.Health.Status` z `docker inspect` i kończy się powodzeniem wyłącznie przy wartości `"healthy"`. Jeśli kontener nie ma zdefiniowanego `HEALTHCHECK` (ustawionego na obrazie lub przekazanego do `runContainer`), status kondycji nigdy nie jest raportowany, a wywołanie po prostu odlicza czas do końca i rzuca wyjątek.

```typescript
const worker = $.docker().ephemeral('node:24-alpine').name('build-worker');
await worker.waitForReady(60000);

// Or, against the adapter directly, when you need the stricter check
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.waitForHealthy('my-app', 60000);
```

## Adapter pod spodem {#the-adapter-underneath}

Nazwane wywołania `.exec()` używają `DockerAdapter`, dostępnego bezpośrednio przez `$.getAdapter('docker')`. Polecenia cyklu życia korzystają ze skonfigurowanego silnika wykonywania hosta oraz tego samego parsera tożsamości kontenerów co adapter. Jest to interfejs niższego poziomu — zwykłe nazwy kontenerów i obiekty opcji, bez łańcuchowania — ale ma kilka możliwości, których buildery nie mają: `getStats()` oraz dwuetapowe tworzenie/uruchamianie zamiast wyłącznie połączonego `run`.

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createContainer({ name: 'db', image: 'postgres:16-alpine' });
await docker.startContainer('db');
// or in one call:
await docker.runContainer({ name: 'db', image: 'postgres:16-alpine', ports: ['5432:5432'] });

const names = await docker.listContainers(true);      // string[], true = include stopped
const info = await docker.inspectContainer('db');     // raw `docker inspect` JSON
await docker.stopContainer('db');
await docker.removeContainer('db', true);              // true = force
```

`getStats(container)` zwraca sparsowany JSON z `docker stats --no-stream --format json <container>` — płaski wiersz CLI dla pojedynczego kontenera (`CPUPerc`, `MemUsage`, `MemPerc`, `NetIO`, `BlockIO`, `PIDs`, plus `Container`/`ID`/`Name`), już sformatowany jako czytelne dla człowieka ciągi znaków. Nie jest to zagnieżdżony kształt `cpu_stats`/`memory_stats`/`precpu_stats` z HTTP API silnika Docker — na wyniku nie trzeba wykonywać obliczeń na bajtach, wystarczy odczytać pola.

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
const stats = await docker.getStats('db');
console.log(stats.CPUPerc, stats.MemUsage);
```

## Automatyczne tworzenie i sprzątanie {#auto-creation-and-cleanup}

Konfigurowane jednorazowo poprzez `configure({ adapters: { docker: { autoCreate: {...} } } })` (zobacz [Konfiguracja adaptera](./overview.md#adapter-configuration)): pierwsze `exec` wobec nazwy kontenera, która jeszcze nie istnieje, w sposób przejrzysty tworzy i uruchamia go z `autoCreate.image`, a `dispose()` usuwa każdy kontener utworzony w ten sposób, jeśli ustawiono `autoCreate.autoRemove`.

```typescript
// Dispose the adapter when its work is complete. Engine disposal also releases its adapters.
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.dispose();
```

## Obsługa błędów {#error-handling}

Odrzucone zatrzymanie lub usunięcie odrzuca obietnicę i zachowuje swój błąd dostępny dla wywołującego. `afterStop` uruchamia się wyłącznie po potwierdzonym zatrzymaniu lub potwierdzonym braku kontenera. Usunięcie rozwiązuje niezmienny identyfikator kontenera przed mutacją i weryfikuje brak po operacji. Zastąpienie kontenera innym o tej samej nazwie jest raportowane jawnie.

```typescript
import { DockerError } from '@xec-sh/core';

try {
  await $.docker('missing-container')`echo hi`;
} catch (error) {
  if (error instanceof DockerError) {
    console.error(error.container, error.operation, error.message);
  }
}
```

W trybie `exec` bez `autoCreate` nieobecny kontener odrzuca operację przed wykonaniem
polecenia. `.nothrow()` zmienia jedynie obsługę zakończonego polecenia o niezerowym kodzie wyjścia;
nie przekształca błędów rozwiązywania celu ani transportu w syntetyczny wynik.

## Potwierdzone usuwanie {#confirmed-removal}

`DockerAdapter.removeContainer(nameOrId, force)` rozwiązuje odwołanie względem
pomyślnego odczytu inwentarza Docker, usuwa ten niezmienny identyfikator i potwierdza brak przed
rozwiązaniem obietnicy. Już nieobecny kontener jest sukcesem idempotentnym. Niedostępny
demon lub błąd uprawnień nie może zostać zinterpretowany jako brak kontenera. Jeśli inny
kontener zastąpi oryginalną nazwę podczas usuwania, operacja odrzuca obietnicę i
pozostawia zastępczy kontener nietknięty. Wywołujący powinni odświeżyć swój inwentarz przed
ponowieniem kolidującej operacji.

Na gałęzi `main` kontrole tożsamości odczytują wyłącznie nazwy kontenerów i pełne identyfikatory. Docker może
rozwiązać cel w trakcie usuwania warstwy zapisywalnej innego kontenera.

Aby uzyskać uporządkowane zamknięcie przed usunięciem, użyj
`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds: 30 })`.
Oba kroki celują w ten sam niezmienny identyfikator. Nieudane zatrzymanie zapobiega usunięciu. Nadal
obowiązuje skonfigurowany limit czasu poleceń zarządzających; okres karencji nie
zezwala na nieograniczone polecenie. Wartością domyślną pozostaje bezpośrednie usunięcie, a wymuszone
usunięcie następuje tylko wtedy, gdy drugim argumentem jest `true`.

## Trwała własność podczas anulowania {#durable-ownership-during-cancellation}

Dla jednorazowego wykonania w Dockerze przekaż stabilny identyfikator UUID operacji i utrwal każde
wywołanie zwrotne `onResource(resource, signal)` przed powrotem. Xec rejestruje demona Dockera
oraz tożsamość operacji przed utworzeniem, a następnie niezmienny identyfikator kontenera
przed wykonaniem. Odzyskiwanie używa tej samej tożsamości poprzez `inspectExecution`
oraz `terminateExecution`; nie powtarza oryginalnego polecenia.

**Niewydana zmiana w kodzie źródłowym:** gdy Docker tworzy kontener, ale odpowiedź zostaje
utracona, Xec oczekuje również na rejestrację odzyskanego identyfikatora przed usunięciem
nieuruchomionego kontenera. Zapisy tożsamości po utworzeniu korzystają z osobnego, ograniczonego
sygnału odzyskiwania, dzięki czemu anulowanie polecenia nie wymazuje dowodów
potrzebnych do weryfikacji sprzątania. Respektuj sygnał wywołania zwrotnego zamiast podstawiać
przerwany sygnał polecenia.

Jeśli zapis tożsamości nie powiedzie się lub przekroczy swój termin, wykonanie pozostaje w stanie
nieznanego wyniku, a nieuruchomiony kontener jest zachowywany do uzgodnienia (reconciliation).
Nie jest ani uruchamiany, ani po cichu usuwany. Pusty inwentarz bez
wcześniej zapisanego identyfikatora nadal nie może udowodnić, że opóźnione żądanie utworzenia
nigdy się nie zakończy. Zmiany te zapobiegają powstawaniu nowych potwierdzeń z utraconą tożsamością; nie mogą
odtworzyć dowodów brakujących w potwierdzeniu utworzonym przez starsze wydanie.

## Powiązane tematy {#related-topics}

- [Przegląd Dockera](./overview.md) - podstawy celu Docker
- [Integracja z Compose](./compose-integration.md) - wsparcie dla Docker Compose
- [Zarządzanie wolumenami](./volume-management.md) - zarządzanie wolumenami
- [Sieci](./networking.md) - sieci kontenerowe
