---
sidebar_position: 2
title: "Docker-Container-Lebenszyklus"
description: "Den Lebenszyklus von Docker-Containern mit Xec verwalten"
slug: "/de/docs/targets/docker/container-lifecycle"
locale: "de"
canonicalId: "targets/docker/container-lifecycle"
canonicalSha256: "7e49876a89e9b021"
---

# Docker-Container-Lebenszyklus {#docker-container-lifecycle}

Zwei Fluent-Builder decken den Container-Lebenszyklus ab: `$.docker().container(name)` für einen bereits existierenden (oder künftigen) Container und `$.docker().ephemeral(image)` für einen Container, der frisch aus einem Image erstellt wird. Beide stammen von `$.docker()` ohne Argumente, und beide implementieren dieselbe Oberfläche aus `start`/`stop`/`restart`/`remove`/`status`/`exec`/`info`/`isRunning`/`logs`/`waitForReady` — welche Optionen jeweils tatsächlich berücksichtigt werden, unterscheidet sich jedoch und wird im Folgenden erläutert.

```typescript
import { $ } from '@xec-sh/core';

const app = $.docker().container('my-app');
await app.start();
await app.exec`npm run migrate`;
await app.stop();
```

## Persistente Container {#persistent-containers}

`.container(name)` adressiert einen Container anhand seines Namens. Die Setter, die tatsächlich Auswirkungen auf seine `exec`/`run`-Aufrufe haben, sind `.workdir()`, `.user()`, `.env()`/`.addEnv()` und `.lifecycle()`:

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

`.labels()`, `.addLabel()`, `.command()` und `.entrypoint()` sind ebenfalls auf diesem Builder vorhanden (geerbt von einer gemeinsamen Basisklasse mit dem ephemeren Builder), haben bei einem persistenten Container jedoch keine Wirkung — nichts in `.exec()`/`.start()`/`.stop()` liest sie aus. Sie sind nur für `.ephemeral()` relevant.

## Ephemere Container {#ephemeral-containers}

`.ephemeral(image)` erstellt einen `docker run`-Aufruf. Jeder der folgenden Setter gelangt in den tatsächlichen Befehl:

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

`.name()` bestimmt, wie sich `.exec()` verhält. Ist der Container benannt **und** gestartet, führt `.exec()`/`.run` einen Exec-Befehl in genau diesem laufenden Container aus, genauso wie beim persistenten Builder:

```typescript
const cache = $.docker().ephemeral('redis:alpine').name('cache').autoRemove();
await cache.start();
await cache.exec`redis-cli ping`;   // execs into the running `cache` container
await cache.exec`redis-cli ping`;   // same container again
await cache.stop();                 // also removes it (autoRemove)
```

Bevor `.start()` einen Namen zuweist, führt das `.exec()` eines unbenannten Builders ein einmaliges frisches `docker run --rm ... sh -c '<command>'` aus — also pro Aufruf einen neuen Container:

```typescript
const run = $.docker().ephemeral('node:22-alpine').volume('./app', '/app').workdir('/app');
await run.exec`npm test`;   // its own container, removed when it exits
await run.exec`npm test`;   // a *different* container, not the same one
```

Rufen Sie für wiederholte Befehle einmalig `.start()` auf. Ein unbenannter Dienst erhält einen generierten Namen, der über `.build().name` verfügbar ist. Spätere Ausführungen und Bereinigungen adressieren diesen Dienst. Der Aufruf von `.start()` auf einem bestehenden gestoppten Dienst startet dessen erfasste Docker-Identität. Ein benannter Builder setzt voraus, dass sein Ziel existiert, bevor `.exec()` ausgeführt werden kann.

`status()` meldet den beobachteten Docker-Zustand. Der ephemere Builder leitet `running`, `healthy` und veröffentlichte `endpoints` aus derselben Inspektion ab, einschließlich im Image definierter Health-Checks und dynamisch zugewiesener Ports. Ein optionaler `lifecycle({ healthCheck })`-Callback liefert die Anwendungsbereitschaft. Fehlgeschlagene Inventarabfragen und fehlerhaft formatierte Antworten werden zurückgewiesen. Bestätigte Abwesenheit führt zu `info() === null` und `isRunning() === false`.

## Befehle ausführen {#executing-commands}

Beide Builder stellen dieselben zwei Aufrufkonventionen bereit:

```typescript
const app = $.docker().container('my-app');

// Tagged template — returns a ProcessPromise (streaming, .pipe(), .nothrow(), ...)
await app.exec`npm run build`;
await app.run`npm run build`;        // .run is an alias for .exec

// String or argv array — returns Promise<ExecutionResult> directly
const result = await app.exec('npm run build');
const result2 = await app.exec(['npm', 'run', 'build']);
```

## Auf Betriebsbereitschaft warten {#waiting-for-readiness}

`.waitForReady(timeout?)` verwendet standardmäßig 30000ms. Der ephemere Builder beobachtet den Running-Zustand und den Health-Check des Containers, einschließlich vom Image geerbter Prüfungen. Ein übergebener `healthCheck`-Callback im Lifecycle liefert die Anwendungsbereitschaft. Ein Container ohne Health-Check ist bereit, sobald er läuft. Der persistente Builder wartet auf den Running-Zustand.

Das darunterliegende `DockerAdapter.waitForHealthy(container, timeout?)` ist strenger — es fragt direkt `State.Health.Status` von `docker inspect` ab und löst nur bei `"healthy"` auf. Besitzt der Container keinen `HEALTHCHECK` (weder im Image gesetzt noch an `runContainer` übergeben), wird niemals ein Gesundheitsstatus gemeldet und dieser Aufruf lässt die Zeit ablaufen und wirft einen Fehler.

```typescript
const worker = $.docker().ephemeral('node:24-alpine').name('build-worker');
await worker.waitForReady(60000);

// Or, against the adapter directly, when you need the stricter check
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.waitForHealthy('my-app', 60000);
```

## Der Adapter darunter {#the-adapter-underneath}

Benannte `.exec()`-Aufrufe verwenden `DockerAdapter`, der direkt über `$.getAdapter('docker')` erreichbar ist. Lifecycle-Befehle nutzen die konfigurierte Host-Execution-Engine und denselben Parser für Container-Identitäten wie der Adapter. Er arbeitet auf einer niedrigeren Abstraktionsebene — schlichte Containernamen und Optionsobjekte ohne Verkettung — bietet aber einige Funktionen, die die Builder nicht haben: `getStats()` sowie eine zweistufige Erstellung und Ausführung (`create`/`start`) statt nur des kombinierten `run`.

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

`getStats(container)` gibt das geparste JSON von `docker stats --no-stream --format json <container>` zurück — die flache Einzelzeile der CLI pro Container (`CPUPerc`, `MemUsage`, `MemPerc`, `NetIO`, `BlockIO`, `PIDs` sowie `Container`/`ID`/`Name`), bereits als menschenlesbare Strings formatiert. Es handelt sich nicht um die verschachtelte `cpu_stats`/`memory_stats`/`precpu_stats`-Struktur der Docker-Engine-HTTP-API — auf dem Ergebnis sind keine Berechnungen auf Byte-Ebene nötig, lesen Sie einfach die Felder aus.

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
const stats = await docker.getStats('db');
console.log(stats.CPUPerc, stats.MemUsage);
```

## Automatische Erstellung und Bereinigung {#auto-creation-and-cleanup}

Einmalig konfiguriert über `configure({ adapters: { docker: { autoCreate: {...} } } })` (siehe [Adapter-Konfiguration](./overview.md#adapter-configuration)): Das erste `exec` gegen einen noch nicht existierenden Containernamen erstellt und startet transparent einen Container aus `autoCreate.image`, und `dispose()` entfernt jeden auf diese Weise erstellten Container, wenn `autoCreate.autoRemove` gesetzt ist.

```typescript
// Dispose the adapter when its work is complete. Engine disposal also releases its adapters.
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.dispose();
```

## Fehlerbehandlung {#error-handling}

Ein verweigerter Stopp oder eine verweigerte Entfernung wird zurückgewiesen und hält seinen Fehler für den Aufrufer verfügbar. `afterStop` läuft erst nach einem bestätigten Stopp oder einer bestätigten Abwesenheit. Die Entfernung löst vor der Änderung die unveränderliche Container-ID auf und bestätigt anschließend die Abwesenheit. Ein Ersatz mit demselben Namen wird explizit gemeldet.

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

Im `exec`-Modus ohne `autoCreate` schlägt ein fehlender Container bereits vor der Befehlsausführung fehl. `.nothrow()` ändert nur die Behandlung eines abgeschlossenen Befehls mit Exit-Code ungleich null; es wandelt Fehler bei der Zielauflösung oder beim Transport nicht in ein synthetisches Ergebnis um.

## Bestätigte Entfernung {#confirmed-removal}

`DockerAdapter.removeContainer(nameOrId, force)` löst die Referenz gegen eine erfolgreiche Docker-Inventarliste auf, entfernt diese unveränderliche ID und bestätigt vor dem Auflösen die Abwesenheit. Ein bereits abwesender Container ist ein idempotenter Erfolg. Ein nicht erreichbarer Daemon oder ein Berechtigungsfehler kann nicht als Abwesenheit interpretiert werden. Ersetzt während der Entfernung ein anderer Container den ursprünglichen Namen, schlägt die Operation fehl und lässt den Ersatz unangetastet. Aufrufer sollten ihr Inventar aktualisieren, bevor sie eine in Konflikt stehende Operation erneut versuchen.

Auf `main` lesen Identitätsprüfungen ausschließlich Containernamen und vollständige IDs. Docker kann das Ziel auflösen, während die beschreibbare Schicht eines anderen Containers entfernt wird.

Verwenden Sie für ein geordnetes Herunterfahren vor dem Entfernen `removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds: 30 })`. Beide Schritte zielen auf dieselbe unveränderliche ID. Ein fehlgeschlagener Stopp verhindert die Entfernung. Das konfigurierte Timeout für Verwaltungsbefehle gilt weiterhin; die Schonfrist erlaubt keinen unbegrenzten Befehl. Standard bleibt die direkte Entfernung, mit erzwungener Entfernung nur dann, wenn das zweite Argument `true` ist.

## Dauerhafte Eigentümerschaft während des Abbruchs {#durable-ownership-during-cancellation}

Geben Sie für einmalige Docker-Ausführungen eine stabile Operations-UUID an und persistieren Sie jeden `onResource(resource, signal)`-Callback vor der Rückgabe. Xec registriert den Docker-Daemon und die Operationsidentität vor der Erstellung und danach die unveränderliche Container-ID vor der Ausführung. Die Wiederherstellung nutzt dieselbe Identität über `inspectExecution` und `terminateExecution`; sie wiederholt nicht den ursprünglichen Befehl.

**Unveröffentlichte Quellcode-Änderung:** Wenn Docker einen Container erstellt, dessen Antwort aber verloren geht, wartet Xec ebenfalls auf die Registrierung der wiederhergestellten ID, bevor der ungestartete Container entfernt wird. Identitätsschreibvorgänge nach der Erstellung verwenden ein separates begrenztes Wiederherstellungssignal, sodass ein Abbruch des Befehls nicht die Nachweise löscht, die zur Verifizierung der Bereinigung nötig sind. Beachten Sie das Signal des Callbacks, statt das abgebrochene Signal des Befehls einzusetzen.

Schlägt der Identitätsschreibvorgang fehl oder überschreitet seine Frist, bleibt die Ausführung ein unbekanntes Ergebnis und der ungestartete Container wird für die Abstimmung beibehalten. Er wird weder gestartet noch stillschweigend entfernt. Ein leeres Inventar ohne zuvor aufgezeichnete ID kann weiterhin nicht beweisen, dass eine verzögerte Erstellungsanfrage niemals abgeschlossen wird. Diese Änderungen verhindern neue Belege mit verlorener Identität; sie können keine Nachweise rekonstruieren, die in einem Beleg einer älteren Version fehlen.

## Verwandte Themen {#related-topics}

- [Docker-Überblick](./overview.md) – Grundlagen zu Docker-Zielen
- [Compose-Integration](./compose-integration.md) – Unterstützung für Docker Compose
- [Volume-Verwaltung](./volume-management.md) – Volumes verwalten
- [Netzwerke](./networking.md) – Container-Netzwerke
