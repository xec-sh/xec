---
title: "Docker-Adapter"
description: "Befehlsausführung in Docker-Containern"
slug: "/de/docs/core/execution-engine/adapters/docker-adapter"
locale: "de"
canonicalId: "core/execution-engine/adapters/docker-adapter"
canonicalSha256: "401e33558fd97003"
---

# Docker-Adapter {#docker-adapter}

Der Docker-Adapter ermöglicht die Befehlsausführung innerhalb von Docker-Containern mit vollständiger Lifecycle-Verwaltung und erweiterten Funktionen.

## Überblick {#overview}

Der Docker-Adapter (`packages/core/src/adapters/docker/index.ts`) bietet Container-Befehlsausführung mit:

- **Container-Lifecycle-Verwaltung** (Erstellen, Starten, Stoppen, Entfernen)
- **Docker-Compose-Integration** für Multi-Container-Anwendungen
- **Volume- und Netzwerkverwaltung**
- **Log-Abruf**
- **Image-Erstellung und -Verwaltung**
- **Health Checks**

## Grundlegende Verwendung {#basic-usage}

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

`$.docker(container)`/`$.docker(options)` geben beide eine gewöhnliche `ExecutionEngine` zurück,
die auf diesen Container abzielt, mit derselben Chaining-API wie jedes andere Target. Ein
Einmal-Container wird nach Beendigung des Befehls standardmäßig entfernt;
`autoRemove: false` behält seinen gestoppten Zustand zur Inspektion bei. Das Optionsobjekt
akzeptiert außerdem Namen, Ports, Volumes, Netzwerke, Labels und Entrypoints.
Verwenden Sie den unten stehenden Fluent-Builder für langlebige Dienste und Ressourcenlimits.

## Container-Konfiguration {#container-configuration}

### Mit vorhandenen Containern arbeiten {#working-with-existing-containers}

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

### In einem bereits vorhandenen Container ausführen {#running-in-a-container-that-already-exists}

`$.docker({ container })` führt `docker exec` aus, sodass Mounts, Netzwerk und
Lebensdauer des Containers so bleiben, wie sie bereits sind. `volumes` wird dort
abgelehnt statt ignoriert: Mounts werden beim Erstellen eines Containers festgelegt,
und ein stillschweigendes Akzeptieren würde bedeuten, dass der Befehl gegen ein Dateisystem läuft,
von dem der Aufrufer glaubt, es befinde sich woanders. Geben Sie ein `image` (oder `runMode: 'run'`) an,
um einen Container mit diesen Mounts zu erstellen.

`Privileged` und `defaultEnv` der Engine gelten in beiden Modi. Früher erreichten sie
nur `exec` und nicht `run`, sodass dieselbe Target-Konfiguration zwei unterschiedliche
Dinge bedeutete – je nach einem Modus, den niemand explizit gewählt hatte.

### Neue Container erstellen {#creating-new-containers}

Die einfache Form `$.docker({ image, ... })` führt einen angehängten Befehl aus. Sie
leitet `image`, `container` (Name), `volumes`, `workdir`, `user`, `env`,
`ports`, `network`, `platform`, `pull`, `labels`, `entrypoint` und
`privileged` weiter. Für einen unabhängig verwalteten Dienst verwenden Sie den von
`$.docker()` ohne Argumente zurückgegebenen Fluent-Builder:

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

`.start()` führt `docker run -d` mit allem bisher Konfigurierten aus; anschließend kann derselbe
Builder Befehle mit `.exec()` im laufenden Container ausführen, ihn mit `.stop()` stoppen,
mit `.restart()` neu starten oder mit `.remove()` entfernen. Bis Sie eine dieser Methoden aufrufen,
wird nichts ausgeführt – die obigen Aufrufe bauen lediglich die Konfiguration auf.

## Abbruch und Eigentümerschaft {#cancellation-and-ownership}

Der folgende Eigentums- und Abgleichsvertrag ist in Xec 0.13.0 verfügbar. Vom älteren Paket 0.12.0 wird er nicht bereitgestellt.

Der Run-Modus erstellt zuerst den Container, erhält dessen vollständige unveränderliche ID und
startet ihn dann mit angehängtem stdout/stderr. Das reguläre Prozess-Handle stellt
diese Identität als `handle.resource` (`type: 'docker-container'`, `id`) bereit.
`handle.pid` identifiziert weiterhin die lokale Docker-CLI, nicht einen Containerprozess.

Timeout, `AbortSignal`, `handle.kill()` und die Adapter-Bereinigung (Disposal) warten sowohl auf
den lokalen Transport als auch auf die Beendigung des eigenen Containers. Xec prüft den Zustand von Docker,
fordert für einen noch laufenden Container einen begrenzten Stopp an und bestätigt
dessen Beendigung, bevor es zurückkehrt. Der Stopp verwendet das angeforderte Signal (standardmäßig SIGTERM),
mit einer Sekunde, bevor Docker eskaliert; SIGKILL kennt keine Kulanzzeit.
Die Bereinigung teilt sich ein gemeinsames `managementTimeout`-Budget (standardmäßig 60 Sekunden, das auch
dann gilt, wenn reguläre Management-Fristen deaktiviert sind). Eine fehlgeschlagene Zustandsbeobachtung,
ein fehlgeschlagener Stopp oder eine fehlgeschlagene Entfernung bleibt ein Fehler – auch mit `nothrow`.
Ein Befehls-Timeout führt erst nach dieser Bestätigung zu Exit-Code 124.

`autoRemove: false` behält einen gestoppten Container bei. Ein nicht gestarteter Container wird
entfernt, wenn die Zulassung unterbrochen wurde, sodass ein ausstehender Start einem Abbruch nicht
entkommen kann. Ein nicht bestätigtes `create` autorisiert niemals einen Start; dessen Fehler
meldet, ob die eigene, nicht gestartete Ressource abgeglichen und entfernt wurde
oder ob die Bereinigung unbestätigt bleibt. Ein nebenläufig ersetzter Name ist niemals ein Bereinigungsziel.

Das reservierte Label `sh.xec.execution` erhält vor dem Erstellen eine eindeutige Operations-UUID
und kann nicht über Benutzeroptionen angegeben werden. Geht die Antwort auf `create` verloren,
gleicht Xec dieses Label innerhalb der Management-Frist ab,
prüft die vollständige ID sowie das Label und entfernt nur einen noch nicht gestarteten eigenen
Container. Leere Bestandsbeobachtungen beweisen nicht, dass eine ausstehende Anfrage niemals
abgeschlossen werden kann. Ein nicht verfügbarer Daemon, eine mehrdeutige Identität, eine unerwartet
laufende Ressource oder eine abgelaufene Frist liefern eine explizite Unsicherheit mit dem für
eine spätere Prüfung erforderlichen Label; keine benachbarte Ressource wird übernommen.

Der Exec-Modus adressiert einen vorhandenen Container, dessen Lebensdauer Xec nicht besitzt.
Das Stoppen seines lokalen Transports beweist **nicht**, dass der entfernte Befehl
gestoppt wurde, und Xec stoppt für einen Exec-Abbruch niemals den gesamten Container.
Für einen Job, der einen bestätigten Abbruch erfordert, verwenden Sie einen eigenen Container im Run-Modus
mit dem erforderlichen Netzwerk- oder Volume-Zugriff statt eines Shell-Wrappers in einem
langlebigen Dienst. SSH und Kubernetes behalten ihre eigenen Transportverträge bei;
sie erwerben nicht die Eigentumsgarantie von Docker.

### Dauerhafte Eigentümerschaft {#durable-ownership}

Persistieren Sie die Operationsabsicht vor der Ausführung. Setzen Sie `operationId` auf ihre UUID und
`retry: { maxRetries: 0 }`. `onResource(resource, signal)` wird vor dem Erstellen
mit der Daemon-Identität abgewartet und erneut vor dem Start mit der vollständigen Container-ID. Persistieren Sie
jeden Wert im selben Journal. Eine Ablehnung (Rejection) des Callbacks verhindert den nächsten Effekt;
das übergebene Signal setzt die Befehlsfrist durch.

`ExecutionResource` enthält nur `type`, `operationId`, `daemonId` und optional
`id`. Verwenden Sie `assertExecutionResource`, um persistierte Werte zu validieren.
`inspectExecution(resource)` ist schreibgeschützt. `terminateExecution(resource)` stoppt
und entfernt nur die verifizierte eigene Ressource. Beide prüfen die native Daemon-ID;
ein geänderter Kontext oder nicht erreichbarer Daemon kann die Abwesenheit nicht beweisen. Ein nicht bestätigtes
`create` ohne vollständige ID bleibt selbst bei leerem Bestand unbekannt.

`ExecutionOutcomeUnknownError` trägt `code: 'EXECUTION_OUTCOME_UNKNOWN'`,
`kind: 'outcome-unknown'` und typisierte Ressourcennachweise. Behalten Sie die
Lifecycle-Sperre der Operation bis zum Abgleich bei. Eine reguläre Rückkehr im Run-Modus bestätigt
die Bereinigung; bei `autoRemove: true` ist die aufgezeichnete vollständige ID abwesend, ohne dass eine weitere
Inspektionsanfrage nötig ist.

Eine Operations-ID identifiziert genau einen Versuch. Zulassung und idempotente Wiederholung gehören
in das dauerhafte Journal des Aufrufers, nicht in einen In-Memory-Cache. Automatische Wiederholungen mit
einer expliziten Operations-ID werden abgelehnt; ein weiterer Versuch erfordert eine neue ID und ein
bestätigtes vorheriges Ergebnis. Exec innerhalb eines vorhandenen Containers kann diesen
Eigentumsvertrag nicht bieten.

Für einen eingeschränkten Job verwenden Sie eine unveränderliche lokale Image-ID, `pull: 'never'` und
`resources: { cpus: 0.5, memoryBytes: 268435456, pidsLimit: 32 }`. Diese Einstellungen
werden vom regulären Run-Adapter ohne separaten Docker-Befehl durchgesetzt.

## Volume-Verwaltung {#volume-management}

### Volumes einhängen {#mounting-volumes}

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

### Volume-Operationen {#volume-operations}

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

## Netzwerkkonfiguration {#network-configuration}

### Netzwerkmodi {#network-modes}

```typescript
// Host network
const hostNetwork = $.docker().ephemeral('nginx').network('host');

// Custom network
const customNetwork = $.docker().ephemeral('api').network('my-app-network');

// No network
const isolated = $.docker().ephemeral('tool').network('none');
```

### Netzwerkverwaltung {#network-management}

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

## Docker-Compose-Integration {#docker-compose-integration}

### Mit Compose-Projekten arbeiten {#working-with-compose-projects}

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

### Compose-Operationen {#compose-operations}

```typescript
const compose = $.docker().compose('docker-compose.yml');

// Restart a service
await compose.restart('web');

// List running services
const running = await compose.ps();

// Build one or more services
await compose.build('web');
```

In der Fluent-API von Compose gibt es derzeit kein `.scale(...)` oder `.service(name)`-Sub-Target –
skalieren Sie bei Bedarf über einen Rohbefehl mit `--scale` (`` $.docker().run`compose -f docker-compose.yml up -d --scale worker=3` ``),
und sprechen Sie einen einzelnen Dienst genauso an wie jeden anderen Container, mit
`$.docker('<compose-project>_web_1')` oder `$.docker().container(name)`, sobald
Sie den von Compose vergebenen Containernamen kennen.

## Container-Lifecycle {#container-lifecycle}

### Lifecycle-Verwaltung {#lifecycle-management}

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

Es gibt kein `.pause()`/`.unpause()` auf dem Fluent-Builder – pausieren Sie einen Container
bei Bedarf mit einem einfachen Befehl: `` $.docker().run`pause my-app` ``.

### Ordnungsgemäßes Herunterfahren {#graceful-shutdown}

`DockerAdapter.stopContainer(nameOrId, timeoutSeconds)` und
`DockerContainer.stop(timeoutSeconds)` akzeptieren eine optionale ganzzahlige Kulanzzeit
von 0 bis 600 Sekunden. Null weist Docker an, sofort zu stoppen. Wird sie weggelassen, bleibt
der konfigurierte Standardwert von Docker erhalten. Der Adapter addiert eine explizite Kulanzzeit zu seinem
`managementTimeout` (Millisekunden, Standard 60.000), sodass seine eigene Anfragefrist
das angeforderte Shutdown-Intervall nicht unterbricht. Ein RPC-Aufrufer muss genügend
Zeit für beide Intervalle und den Transport-Overhead einplanen.
Ein explizit konfiguriertes `managementTimeout: 0` hält die Anfragefrist
deaktiviert; die eigene Kulanzzeit von Docker wird dadurch nicht deaktiviert.

`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds })` verwendet denselben
Stopp-Vertrag, bevor die beobachtete unveränderliche Container-Identität entfernt wird.
Ein Transportfehler bleibt ein unbestätigtes Ergebnis: Prüfen Sie den Zustand, bevor Sie es erneut versuchen.
Das Stoppen ist eine native Lifecycle-Operation; es ändert nicht den gewünschten Zustand eines externen
Controllers. Ein Controller wie Omnitron kann den Container wieder starten,
solange sein Stack als laufend deklariert bleibt.

### Health Checks {#health-checks}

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

## Image-Verwaltung {#image-management}

### Images bauen {#building-images}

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

`.execute()` führt den Build aus und löst zum gebauten Tag auf. Es gibt
keinen Fortschritts-Callback pro Layer – `.progress()` wählt lediglich aus, welchen von
Dockers eigenen Ausgabestilen (`auto`, `plain`, `tty`) während des Builds ausgegeben wird.

### Image-Operationen {#image-operations}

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

## Protokollierung {#logging}

```typescript
const container = $.docker().ephemeral('app').name('app');
await container.start();

// One-shot log retrieval
const logs = await container.logs({ tail: 50, timestamps: true });
console.log(logs);
```

`.logs({ follow: true })` auf dem Fluent-Builder wartet dennoch auf den gesamten
`docker logs -f`-Aufruf, der von allein nie endet – er eignet sich nicht gut zum
Verfolgen von Logs. Um Logs direkt beim Eintreffen zu streamen, führen Sie den Befehl
direkt aus und überlassen das Streaming Xec selbst:

```typescript
const container_name = 'app';
for await (const line of $`docker logs -f ${container_name}`) {
  console.log('LOG:', line);
}
```

Auch für Statistiken gibt es keine eigene Stats-API – führen Sie `docker stats`
auf dieselbe Weise aus:

```typescript
const container_name = 'app';
const stats = await $`docker stats --no-stream --format '{{json .}}' ${container_name}`.json();
console.log(stats);
```

## Erweiterte Container-Optionen {#advanced-container-options}

Der ephemere Builder deckt das meiste ab, was `docker run` bereitstellt: Ressourcenlimits,
Neustartrichtlinien und eine Handvoll sicherheitsrelevanter Flags.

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

Fragen Sie Container nach Labels mit einem einfachen Befehl ab – es gibt keinen Xec-seitigen
Filter-Builder: `` $.docker().run`ps --filter label=com.example.app=web` ``.

## Fehlerbehandlung {#error-handling}

Docker-Fehler werfen `DockerError` (mit `container`, `operation` und
`originalError`) oder bei einem einfachen `container`-gezielten Befehl `CommandError`
– beide erweitern `ExecutionError` und tragen ein `kind`, auf das Sie verzweigen können, statt
die Meldung zu parsen:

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

## Implementierungsdetails {#implementation-details}

Der Docker-Adapter ist über folgende Dateien implementiert:
- `packages/core/src/adapters/docker/index.ts` — Hauptimplementierung des Adapters sowie Low-Level-Compose-/Build-Helfer
- `packages/core/src/adapters/docker/docker-fluent-api/` — die auf dieser Seite gezeigte Fluent-API (`ephemeral()`, `container()`, `build()`, `compose()`, `network()`, `volume()`, `swarm()`)
- `packages/core/src/adapters/docker/docker-api.ts` — `DockerContainer`, ein intern verwendeter Low-Level-Lifecycle-Wrapper

## Siehe auch {#see-also}

- [SSH-Adapter](/de/docs/core/execution-engine/adapters/ssh-adapter)
- [Kubernetes-Adapter](/de/docs/core/execution-engine/adapters/k8s-adapter)
- [Streaming](/de/docs/core/execution-engine/features/streaming)
