---
title: "Adapter Docker"
description: "Wykonywanie poleceń w kontenerach Docker"
slug: "/pl/docs/core/execution-engine/adapters/docker-adapter"
locale: "pl"
canonicalId: "core/execution-engine/adapters/docker-adapter"
canonicalSha256: "401e33558fd97003"
---

# Adapter Docker {#docker-adapter}

Adapter Docker umożliwia wykonywanie poleceń w kontenerach Docker z pełnym zarządzaniem cyklem życia oraz zaawansowanymi funkcjami.

## Przegląd {#overview}

Adapter Docker (`packages/core/src/adapters/docker/index.ts`) zapewnia wykonywanie poleceń w kontenerach wraz z:

- **Zarządzaniem cyklem życia kontenera** (tworzenie, uruchamianie, zatrzymywanie, usuwanie)
- **Integracją z Docker Compose** dla aplikacji wielokontenerowych
- **Zarządzaniem wolumenami i sieciami**
- **Pobieraniem logów**
- **Budowaniem obrazów i zarządzaniem nimi**
- **Kontrolami kondycji (health checks)**

## Podstawowe użycie {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Execute in an existing container — by name (shorthand) or options object
const container = $.docker('my-app');
// same as: $.docker({ container: 'my-app' })

const files = await container`ls -la /app`.text();
console.log(files);

// Execute in a new, one-off container from an image
const ephemeral = $.docker({
  image: 'node:18-alpine',
});

await ephemeral`npm --version`;
```

Zarówno `$.docker(container)`, jak i `$.docker(options)` zwracają zwykły `ExecutionEngine` skierowany na ten kontener, z tym samym API łańcuchowym co każdy inny cel. Jednorazowy kontener jest domyślnie usuwany po zakończeniu polecenia; `autoRemove: false` zachowuje jego zatrzymany stan do inspekcji. Obiekt opcji przyjmuje również nazwy, porty, wolumeny, sieci, etykiety i punkty wejścia (entrypoints). Dla długo działających usług i limitów zasobów użyj płynnego buildera opisanego poniżej.

## Konfiguracja kontenera {#container-configuration}

### Praca z istniejącymi kontenerami {#working-with-existing-containers}

```typescript
// Connect to a running container
const existing = $.docker('web-server');

// Execute commands
await existing`ps aux`;
for await (const line of existing`tail -f /var/log/nginx/access.log`) {
  console.log(line);
}

// With a specific user
const asRoot = $.docker({
  container: 'database',
  user: 'root'
});
```

### Uruchamianie w kontenerze, który już istnieje {#running-in-a-container-that-already-exists}

`$.docker({ container })` uruchamia `docker exec`, więc montowania, sieć i czas życia kontenera są takie, jakie już zostały ustawione. Podanie `volumes` w tym trybie jest odrzucane zamiast być ignorowane: montowania są ustalane podczas tworzenia kontenera, a ich ciche akceptowanie oznaczałoby, że polecenie działa na innym systemie plików niż ten, którego spodziewał się wywołujący. Podaj `image` (lub `runMode: 'run'`), aby utworzyć kontener z tymi montowaniami.

`Privileged` oraz `defaultEnv` silnika mają zastosowanie w obu trybach. Wcześniej trafiały do `exec`, ale nie do `run`, przez co ta sama konfiguracja celu oznaczała dwie różne rzeczy w zależności od trybu, którego nikt nie wybrał jawnie.

### Tworzenie nowych kontenerów {#creating-new-containers}

Prosta forma `$.docker({ image, ... })` uruchamia jedno podłączone polecenie. Przekazuje ona `image`, `container` (nazwę), `volumes`, `workdir`, `user`, `env`, `ports`, `network`, `platform`, `pull`, `labels`, `entrypoint` oraz `privileged`. Dla niezależnie zarządzanej usługi użyj płynnego buildera zwracanego przez `$.docker()` bez argumentów:

```typescript
// Create a named container from an image
const newContainer = $.docker()
  .ephemeral('ubuntu:22.04')
  .name('temp-ubuntu')
  .command(['sleep', '3600']);

await newContainer.start();

// With environment variables
const withEnv = $.docker()
  .ephemeral('postgres:15')
  .name('test-db')
  .env({
    POSTGRES_USER: 'admin',
    POSTGRES_PASSWORD: 'secret',
    POSTGRES_DB: 'testdb'
  });

await withEnv.start();

// With port mapping (host:container)
const webApp = $.docker()
  .ephemeral('nginx:alpine')
  .name('web')
  .port(8080, 80)
  .port(8443, 443);

await webApp.start();
```

`.start()` uruchamia `docker run -d` ze wszystkimi skonfigurowanymi dotąd opcjami, a następnie na tym samym builderze można wywoływać `.exec()` dla poleceń w działającym kontenerze, `.stop()`, `.restart()` lub `.remove()`. Nic nie uruchamia się przed wywołaniem jednej z tych metod — powyższe wywołania jedynie budują konfigurację.

## Anulowanie i własność {#cancellation-and-ownership}

Poniższy kontrakt własności i uzgadniania (reconciliation) jest dostępny w Xec 0.13.0. Nie jest on zapewniany przez starszy pakiet 0.12.0.

Tryb `run` najpierw tworzy kontener, uzyskuje jego pełny niezmienny identyfikator (ID), a następnie uruchamia go z podłączonym stdout/stderr. Zwykły uchwyt procesu udostępnia tę tożsamość jako `handle.resource` (`type: 'docker-container'`, `id`). `handle.pid` nadal identyfikuje lokalne CLI Dockera, a nie proces kontenera.

Przekroczenie limitu czasu, `AbortSignal`, `handle.kill()` oraz zamknięcie (disposal) adaptera czekają na zakończenie zarówno lokalnego transportu, jak i posiadanego kontenera. Xec sprawdza stan w Dockerze, żąda ograniczonego czasowo zatrzymania wciąż działającego kontenera i potwierdza jego zakończenie przed powrotem. Zatrzymanie używa żądanego sygnału (domyślnie SIGTERM), z jedną sekundą przed eskalacją przez Dockera; SIGKILL nie ma okresu karencji. Czyszczenie współdzieli jeden budżet `managementTimeout` (domyślnie 60 sekund, używany również wtedy, gdy zwykłe terminy zarządzania są wyłączone). Nieudana obserwacja stanu, zatrzymanie lub usunięcie pozostaje błędem, również przy użyciu `nothrow`. Przekroczenie limitu czasu polecenia staje się kodem wyjścia 124 dopiero po tym potwierdzeniu.

`autoRemove: false` zachowuje zatrzymany kontener. Nieuruchomiony kontener jest usuwany, gdy przerwano fazę dopuszczenia (admission), dzięki czemu oczekujące uruchomienie nie może wymknąć się spod anulowania. Niepotwierdzone `create` nigdy nie autoryzuje uruchomienia; jego błąd informuje, czy posiadany nieuruchomiony zasób został uzgodniony i usunięty, czy też czyszczenie pozostaje niepotwierdzone. Nazwa zastąpiona współbieżnie przez inny proces nigdy nie jest celem czyszczenia.

Zarezerwowana etykieta `sh.xec.execution` otrzymuje unikalny UUID operacji przed wywołaniem `create` i nie może być dostarczona w opcjach użytkownika. Jeśli odpowiedź z `create` zostanie utracona, Xec uzgadnia tę etykietę w ramach limitu czasu zarządzania, weryfikuje pełne ID oraz etykietę i usuwa wyłącznie wciąż nieuruchomiony posiadany kontener. Puste obserwacje inwentarza nie dowodzą, że oczekujące żądanie nigdy nie dobiegnie końca. Niedostępny demon, niejednoznaczna tożsamość, nieoczekiwanie działający zasób lub wyczerpany limit czasu zwracają jawną niepewność wraz z etykietą potrzebną do późniejszej inspekcji; żaden sąsiedni zasób nie zostaje przejęty.

Tryb `exec` odnosi się do istniejącego kontenera, którego czasem życia Xec nie zarządza. Zatrzymanie lokalnego transportu **nie** dowodzi, że zdalne polecenie zostało zatrzymane, a Xec nigdy nie zatrzymuje całego kontenera z powodu anulowania operacji `exec`. W przypadku zadania wymagającego potwierdzonego anulowania użyj posiadanego kontenera w trybie `run` z niezbędnym dostępem do sieci lub wolumenów zamiast wrappera powłoki w długo działającej usłudze. SSH i Kubernetes zachowują własne kontrakty transportowe; nie przejmują gwarancji własności Dockera.

### Trwała własność {#durable-ownership}

Zapisz intencję operacji w trwałym dzienniku przed wykonaniem. Ustaw `operationId` na jej UUID oraz `retry: { maxRetries: 0 }`. `onResource(resource, signal)` jest oczekiwane przed `create` z tożsamością demona oraz ponownie przed `start` z pełnym ID kontenera. Zapisuj każdą wartość w tym samym dzienniku. Odrzucenie wywołania zwrotnego zapobiega kolejnemu efektowi; przekazany mu sygnał egzekwuje limit czasu polecenia.

`ExecutionResource` zawiera wyłącznie `type`, `operationId`, `daemonId` oraz opcjonalne `id`. Użyj `assertExecutionResource` do walidacji zapisanych wartości. `inspectExecution(resource)` działa w trybie tylko do odczytu. `terminateExecution(resource)` zatrzymuje i usuwa wyłącznie zweryfikowany posiadany zasób. Obie funkcje weryfikują natywne ID demona; zmieniony kontekst lub nieosiągalny demon nie mogą dowodzić nieobecności zasobu. Niepotwierdzone `create` bez pełnego ID pozostaje nieznane nawet wtedy, gdy inwentarz jest pusty.

`ExecutionOutcomeUnknownError` przenosi `code: 'EXECUTION_OUTCOME_UNKNOWN'`, `kind: 'outcome-unknown'` oraz typowane dowody dotyczące zasobu. Zachowaj barierę cyklu życia operacji do czasu uzgodnienia. Zwykły powrót w trybie `run` potwierdza czyszczenie; przy `autoRemove: true` zapisane pełne ID jest nieobecne bez konieczności wykonywania kolejnego żądania inspekcji.

Identyfikator operacji określa jedną próbę. Dopuszczenie (admission) i idempotentne powtarzanie (replay) należą do trwałego dziennika wywołującego, a nie do pamięci podręcznej w RAM. Automatyczne ponawianie przy jawnym identyfikatorze operacji jest odrzucane; kolejna próba wymaga nowego ID i potwierdzonego poprzedniego wyniku. `exec` wewnątrz istniejącego kontenera nie może zapewnić tego kontraktu własności.

W przypadku zadania z ograniczeniami zasobów użyj niezmiennego lokalnego ID obrazu, `pull: 'never'` oraz `resources: { cpus: 0.5, memoryBytes: 268435456, pidsLimit: 32 }`. Te ustawienia są egzekwowane przez zwykły adapter `run`, bez osobnego polecenia Dockera.

## Zarządzanie wolumenami {#volume-management}

### Montowanie wolumenów {#mounting-volumes}

```typescript
// Bind mount
const withBindMount = $.docker()
  .ephemeral('node:18')
  .volume('/local/path', '/container/path')
  .volume('/host/data', '/data', 'ro'); // read-only

// Named volume
const withNamedVolume = $.docker()
  .ephemeral('mysql:8')
  .volumes([
    'mysql-data:/var/lib/mysql',
    'mysql-config:/etc/mysql/conf.d'
  ]);
```

### Operacje na wolumenach {#volume-operations}

```typescript
// Copy files to/from a container, via $.transfer's docker:// URLs
await $.transfer.copy('/local/config.json', 'docker://app:/app/config.json');
await $.transfer.copy('docker://app:/app/logs', '/local/backup/logs', { recursive: true });

// Create a named volume
await $.docker().volume('app-data').create();

// Check it exists / inspect it
const exists = await $.docker().volume('app-data').exists();
const info = await $.docker().volume('app-data').inspect();

// Remove a volume
await $.docker().volume('old-data').remove();
```

## Konfiguracja sieci {#network-configuration}

### Tryby sieciowe {#network-modes}

```typescript
// Host network
const hostNetwork = $.docker().ephemeral('nginx').network('host');

// Custom network
const customNetwork = $.docker().ephemeral('api').network('my-app-network');

// No network
const isolated = $.docker().ephemeral('tool').network('none');
```

### Zarządzanie sieciami {#network-management}

```typescript
// Create a network
await $.docker().network('app-network').create({
  driver: 'bridge',
  subnet: '172.20.0.0/16',
  gateway: '172.20.0.1'
});

// Connect a running container to it
await $.docker().network('app-network').connect('web', {
  alias: ['web-service']
});

// Disconnect
await $.docker().network('app-network').disconnect('web');
```

## Integracja z Docker Compose {#docker-compose-integration}

### Praca z projektami Compose {#working-with-compose-projects}

```typescript
// $.docker() with no arguments returns the fluent API; .compose(file?) from there
const compose = $.docker().compose('docker-compose.yml').withProject('myapp');

// Start services
await compose.up(/* detached */ true, /* build */ true);

// Execute a command in a service
await compose.exec('web', 'npm run migrate');

// View logs
const webLogs = await compose.logs('web', /* follow */ false, /* tail */ 100);

// Stop services
await compose.down(/* removeVolumes */ true);
```

### Operacje Compose {#compose-operations}

```typescript
const compose = $.docker().compose('docker-compose.yml');

// Restart a service
await compose.restart('web');

// List running services
const running = await compose.ps();

// Build one or more services
await compose.build('web');
```

W płynnym API Compose nie ma obecnie metod podrzędnych `.scale(...)` ani `.service(name)` — skaluj usługi, przekazując `--scale` w surowym poleceniu, jeśli tego potrzebujesz (`` $.docker().run`compose -f docker-compose.yml up -d --scale worker=3` ``), a do pojedynczej usługi odwołuj się tak samo jak do każdego innego kontenera, za pomocą `$.docker('<compose-project>_web_1')` lub `$.docker().container(name)`, gdy znasz już nazwę nadaną przez Compose.

## Cykl życia kontenera {#container-lifecycle}

### Zarządzanie cyklem życia {#lifecycle-management}

```typescript
const container = $.docker().ephemeral('app:latest').name('my-app');

// Start container
await container.start();

// Check status
const status = await container.status();
console.log(status.running, status.healthy);

// Restart
await container.restart();

// Remove
await container.remove();
```

Na płynnym builderze nie ma metod `.pause()` ani `.unpause()` — wstrzymaj kontener zwykłym poleceniem, jeśli tego potrzebujesz: `` $.docker().run`pause my-app` ``.

### Łagodne zamykanie {#graceful-shutdown}

`DockerAdapter.stopContainer(nameOrId, timeoutSeconds)` oraz `DockerContainer.stop(timeoutSeconds)` przyjmują opcjonalny całkowity okres karencji od 0 do 600 sekund. Zero prosi Dockera o natychmiastowe zatrzymanie. Pominięcie argumentu zachowuje skonfigurowaną wartość domyślną Dockera. Adapter dodaje jawny okres karencji do swojego `managementTimeout` (w milisekundach, domyślnie 60 000), dzięki czemu jego własny termin żądania nie przerywa żądanego czasu zamykania. Wywołujący RPC musi zapewnić wystarczająco dużo czasu na oba interwały oraz narzut transportowy. Jawnie skonfigurowane `managementTimeout: 0` utrzymuje termin żądania wyłączony; nie wyłącza ono własnego okresu karencji Dockera.

`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds })` używa tego samego kontraktu zatrzymania przed usunięciem zaobserwowanej niezmiennej tożsamości kontenera. Błąd transportu pozostaje niepotwierdzonym wynikiem: sprawdź stan przed ponowieniem próby. Zatrzymanie jest natywną operacją cyklu życia; nie zmienia ono pożądanego stanu zewnętrznego kontrolera. Kontroler taki jak Omnitron może ponownie uruchomić kontener, dopóki jego stos pozostaje zadeklarowany jako działający.

### Kontrole kondycji {#health-checks}

```typescript
const healthy = $.docker()
  .ephemeral('app')
  .name('app')
  .healthcheck(['CMD', 'curl', '-f', 'http://localhost/health'], {
    interval: '30s',
    timeout: '3s',
    retries: 3,
    startPeriod: '40s'
  });

await healthy.start();

// Wait for the container to be running and, since a healthcheck is
// configured, for it to report healthy
await healthy.waitForReady(60000);

// Check status directly
const status = await healthy.status();
if (!status.healthy) {
  console.error('Container unhealthy');
}
```

## Zarządzanie obrazami {#image-management}

### Budowanie obrazów {#building-images}

```typescript
// Build from a Dockerfile
await $.docker()
  .build('./app', 'myapp:latest')
  .dockerfile('Dockerfile')
  .buildArg('NODE_VERSION', '18')
  .buildArg('ENV', 'production')
  .execute();

// Multi-stage build, targeting a specific stage
await $.docker()
  .build('.', 'app:prod')
  .dockerfile('Dockerfile.multi')
  .target('production')
  .execute();

// Control Docker's own build-progress output format
await $.docker()
  .build('.', 'app:dev')
  .progress('plain')
  .execute();
```

`.execute()` uruchamia budowanie i zwraca zbudowany tag. Nie ma wywołania zwrotnego dla postępu poszczególnych warstw — `.progress()` jedynie wybiera jeden z własnych stylów wyjścia Dockera (`auto`, `plain`, `tty`) wypisywanych podczas budowania.

### Operacje na obrazach {#image-operations}

```typescript
// Pull an image
await $.docker().pull('node:18-alpine');

// Tag and push, as plain docker commands — there's no dedicated wrapper
await $.docker().run`tag app:latest app:v1.0.0`;
await $.docker().run`push myregistry.com/app:latest`;

// Remove an image
await $.docker().rmi('old-app:v0.9.0');

// List images
const images = await $.docker().images();
```

## Logowanie {#logging}

```typescript
const container = $.docker().ephemeral('app').name('app');
await container.start();

// One-shot log retrieval
const logs = await container.logs({ tail: 50, timestamps: true });
console.log(logs);
```

`.logs({ follow: true })` na płynnym builderze nadal oczekuje na całe wywołanie `docker logs -f`, które nigdy nie kończy się samoistnie — nie nadaje się więc dobrze do śledzenia logów na żywo. Aby strumieniować logi w miarę ich pojawiania się, uruchom polecenie bezpośrednio i pozwól, aby obsłużyło je własne strumieniowanie Xec:

```typescript
const container_name = 'app';
for await (const line of $`docker logs -f ${container_name}`) {
  console.log('LOG:', line);
}
```

Dla statystyk również nie ma dedykowanego API — uruchom `docker stats` w ten sam sposób:

```typescript
const container_name = 'app';
const stats = await $`docker stats --no-stream --format '{{json .}}' ${container_name}`.json();
console.log(stats);
```

## Zaawansowane opcje kontenerów {#advanced-container-options}

Builder efemeryczny obejmuje większość tego, co udostępnia `docker run`: limity zasobów, politykę restartów oraz garść flag istotnych dla bezpieczeństwa.

```typescript
const configured = $.docker()
  .ephemeral('app')
  .memory('512m')
  .cpus('0.5')
  .restartPolicy('unless-stopped')
  .privileged(false)
  .capAdd(['NET_ADMIN'])
  .capDrop(['ALL'])
  .labels({
    'com.example.app': 'web',
    'com.example.version': '1.0.0'
  });
```

Odpytuj kontenery po etykietach zwykłym poleceniem — po stronie Xec nie ma buildera filtrów: `` $.docker().run`ps --filter label=com.example.app=web` ``.

## Obsługa błędów {#error-handling}

Błędy Dockera rzucają `DockerError` (z polami `container`, `operation` i `originalError`) lub, w przypadku zwykłego polecenia skierowanego na `container`, `CommandError` — oba rozszerzają `ExecutionError` i niosą pole `kind`, po którym można rozgałęziać obsługę zamiast parsować komunikat:

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const container = $.docker('app');

try {
  await container`command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    if (error.kind === 'not-found') {
      console.error('Container does not exist');
    } else if (error.kind === 'connection-refused') {
      console.error('Docker daemon not accessible');
    }
  }
}
```

## Szczegóły implementacji {#implementation-details}

Adapter Docker jest zaimplementowany w następujących plikach:
- `packages/core/src/adapters/docker/index.ts` — główna implementacja adaptera oraz niskopoziomowe pomocniki compose i build
- `packages/core/src/adapters/docker/docker-fluent-api/` — płynne API prezentowane na tej stronie (`ephemeral()`, `container()`, `build()`, `compose()`, `network()`, `volume()`, `swarm()`)
- `packages/core/src/adapters/docker/docker-api.ts` — `DockerContainer`, używany wewnętrznie niskopoziomowy wrapper cyklu życia

## Zobacz też {#see-also}

- [Adapter SSH](/pl/docs/core/execution-engine/adapters/ssh-adapter)
- [Adapter Kubernetes](/pl/docs/core/execution-engine/adapters/k8s-adapter)
- [Strumieniowanie](/pl/docs/core/execution-engine/features/streaming)
