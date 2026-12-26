---
title: "Adattatore Docker"
description: "Esecuzione di comandi nei container Docker"
slug: "/it/docs/core/execution-engine/adapters/docker-adapter"
locale: "it"
canonicalId: "core/execution-engine/adapters/docker-adapter"
canonicalSha256: "401e33558fd97003"
---

# Adattatore Docker {#docker-adapter}

L'adattatore Docker consente l'esecuzione di comandi all'interno dei container
Docker con gestione completa del ciclo di vita e funzionalità avanzate.

## Panoramica {#overview}

L'adattatore Docker (`packages/core/src/adapters/docker/index.ts`) offre
l'esecuzione di comandi nei container con:

- **Gestione del ciclo di vita dei container** (creazione, avvio, arresto, rimozione)
- **Integrazione con Docker Compose** per applicazioni multi-container
- **Gestione di volumi e reti**
- **Recupero dei log**
- **Build e gestione delle immagini**
- **Health check**

## Utilizzo di base {#basic-usage}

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

`$.docker(container)` e `$.docker(options)` restituiscono entrambi un normale
`ExecutionEngine` rivolto a quel container, con la stessa API a catena di
qualsiasi altro target. Per impostazione predefinita, un container usa e getta
viene rimosso dopo l'uscita del comando; `autoRemove: false` mantiene il suo
stato arrestato per consentire l'ispezione. L'oggetto delle opzioni accetta anche
nomi, porte, volumi, reti, etichette ed entrypoint. Usa il builder fluente
mostrato più avanti per servizi a lunga durata e limiti alle risorse.

## Configurazione del container {#container-configuration}

### Lavorare con container esistenti {#working-with-existing-containers}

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

### Eseguire in un container già esistente {#running-in-a-container-that-already-exists}

`$.docker({ container })` esegue `docker exec`, quindi i mount, la rete e il
ciclo di vita del container restano quelli già presenti. In questo caso `volumes`
viene rifiutato anziché ignorato: i mount vengono fissati quando il container
viene creato, e accettarli silenziosamente significherebbe eseguire il comando su
un filesystem che il chiamante credeva fosse altrove. Specifica un'opzione
`image` (o `runMode: 'run'`) per creare un container con quei mount.

`Privileged` e il `defaultEnv` del motore si applicano in entrambe le modalità.
In precedenza raggiungevano `exec` ma non `run`, facendo sì che una stessa
configurazione di target avesse due significati diversi in base a una modalità
che nessuno aveva scelto esplicitamente.

### Creare nuovi container {#creating-new-containers}

La forma semplice `$.docker({ image, ... })` esegue un comando collegato. Inoltra
`image`, `container` (nome), `volumes`, `workdir`, `user`, `env`, `ports`,
`network`, `platform`, `pull`, `labels`, `entrypoint` e `privileged`. Per un
servizio gestito in modo indipendente, usa il builder fluente restituito da
`$.docker()` senza argomenti:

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

`.start()` esegue `docker run -d` con tutto ciò che è stato configurato fino a
quel momento, poi lo stesso builder può chiamare `.exec()` per eseguire comandi
nel container in esecuzione, oppure `.stop()`, `.restart()` o `.remove()`. Nulla
viene eseguito finché non chiami uno di questi metodi: le chiamate precedenti si
limitano a comporre la configurazione.

## Cancellazione e proprietà {#cancellation-and-ownership}

Il seguente contratto di proprietà e riconciliazione è disponibile in Xec
0.13.0. Non è fornito dal precedente pacchetto 0.12.0.

La modalità run crea prima il container, ne ottiene l'ID completo immutabile e
poi lo avvia con stdout/stderr collegati. Il normale handle del processo espone
tale identità come `handle.resource` (`type: 'docker-container'`, `id`).
`handle.pid` continua a identificare la CLI Docker locale, non un processo del
container.

Timeout, `AbortSignal`, `handle.kill()` e la dismissione dell'adattatore
attendono il completamento sia del trasporto locale sia del container posseduto.
Xec controlla lo stato di Docker, richiede un arresto limitato nel tempo per un
container ancora in esecuzione e ne conferma l'uscita prima di restituire il
controllo. L'arresto usa il segnale richiesto (SIGTERM per impostazione
predefinita), con un secondo prima che Docker effettui l'escalation; SIGKILL non
prevede periodo di grazia. La pulizia condivide un unico budget
`managementTimeout` (60 secondi per impostazione predefinita, usato anche quando
le scadenze ordinarie di gestione sono disabilitate). Un fallimento nel
rilevamento dello stato, nell'arresto o nella rimozione resta un errore, anche
con `nothrow`. Un timeout del comando produce il codice di uscita 124 soltanto
dopo tale conferma.

`autoRemove: false` mantiene un container arrestato. Un container non avviato
viene rimosso quando l'ammissione è stata interrotta, in modo che un avvio in
sospeso non possa sfuggire alla cancellazione. Una `create` priva di conferma non
autorizza mai un avvio; il suo errore indica se la risorsa non avviata posseduta
è stata riconciliata e rimossa, oppure se la pulizia resta non confermata. Un
nome sostituito in modo concorrente non diventa mai un bersaglio della pulizia.

L'etichetta riservata `sh.xec.execution` riceve un UUID univoco dell'operazione
prima della creazione e non può essere fornita tramite opzioni utente. Se la
risposta di `create` va persa, Xec riconcilia quell'etichetta entro la scadenza
di gestione, verifica l'ID completo e l'etichetta e rimuove soltanto un
container posseduto ancora non avviato. Osservazioni di inventario vuote non
dimostrano che una richiesta in sospeso non possa mai completarsi. Un demone non
disponibile, un'identità ambigua, una risorsa in esecuzione inattesa o una
scadenza esaurita restituiscono un'incertezza esplicita insieme all'etichetta
necessaria per l'ispezione successiva; nessuna risorsa vicina viene adottata.

La modalità exec si rivolge a un container esistente la cui durata non è
posseduta da Xec. Arrestare il trasporto locale **non** dimostra che il comando
remoto si sia fermato, e Xec non arresta mai l'intero container per la
cancellazione di un `exec`. Per un job che richiede una cancellazione confermata,
usa un container posseduto in modalità run con l'accesso necessario a rete o
volumi invece di un wrapper shell in un servizio a lunga durata. SSH e
Kubernetes mantengono i propri contratti di trasporto; non acquisiscono la
garanzia di proprietà di Docker.

### Proprietà durevole {#durable-ownership}

Rendi persistente l'intento dell'operazione prima dell'esecuzione. Imposta
`operationId` al suo UUID e `retry: { maxRetries: 0 }`.
`onResource(resource, signal)` viene atteso prima di `create` con l'identità del
demone e di nuovo prima di `start` con l'ID completo del container. Salva ogni
valore nello stesso journal. Il rifiuto della callback impedisce l'effetto
successivo; il signal fornito applica la scadenza del comando.

`ExecutionResource` contiene soltanto `type`, `operationId`, `daemonId` e
l'opzionale `id`. Usa `assertExecutionResource` per validare i valori salvati.
`inspectExecution(resource)` è di sola lettura. `terminateExecution(resource)`
arresta e rimuove soltanto la risorsa posseduta verificata. Entrambi verificano
l'ID nativo del demone; un contesto cambiato o un demone irraggiungibile non
possono dimostrare l'assenza. Una `create` non confermata e priva di ID completo
rimane sconosciuta anche quando l'inventario è vuoto.

`ExecutionOutcomeUnknownError` trasporta `code: 'EXECUTION_OUTCOME_UNKNOWN'`,
`kind: 'outcome-unknown'` ed evidenze tipizzate della risorsa. Mantieni il
recinto di ciclo di vita dell'operazione fino alla riconciliazione. Un normale
ritorno in modalità run conferma la pulizia; con `autoRemove: true` l'ID completo
registrato risulta assente, senza un'ulteriore richiesta di ispezione.

Un ID operazione identifica un singolo tentativo. L'ammissione e la riesecuzione
idempotente appartengono al journal durevole del chiamante, non a una cache in
memoria. I retry automatici con un ID operazione esplicito vengono rifiutati; un
nuovo tentativo richiede un nuovo ID e un esito precedente confermato. L'exec
all'interno di un container esistente non può fornire questo contratto di
proprietà.

Per un job vincolato, usa un ID immagine locale immutabile, `pull: 'never'` e
`resources: { cpus: 0.5, memoryBytes: 268435456, pidsLimit: 32 }`. Queste
impostazioni vengono applicate dal normale adattatore run, senza un comando
Docker separato.

## Gestione dei volumi {#volume-management}

### Montaggio dei volumi {#mounting-volumes}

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

### Operazioni sui volumi {#volume-operations}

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

## Configurazione di rete {#network-configuration}

### Modalità di rete {#network-modes}

```typescript
// Host network
const hostNetwork = $.docker().ephemeral('nginx').network('host');

// Custom network
const customNetwork = $.docker().ephemeral('api').network('my-app-network');

// No network
const isolated = $.docker().ephemeral('tool').network('none');
```

### Gestione delle reti {#network-management}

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

## Integrazione con Docker Compose {#docker-compose-integration}

### Lavorare con progetti Compose {#working-with-compose-projects}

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

### Operazioni Compose {#compose-operations}

```typescript
const compose = $.docker().compose('docker-compose.yml');

// Restart a service
await compose.restart('web');

// List running services
const running = await compose.ps();

// Build one or more services
await compose.build('web');
```

Al momento non esistono sub-target `.scale(...)` o `.service(name)` sull'API
fluente di Compose: se necessario, scala passando `--scale` tramite un comando
grezzo (`` $.docker().run`compose -f docker-compose.yml up -d --scale worker=3` ``)
e raggiungi un singolo servizio nello stesso modo in cui raggiungeresti qualsiasi
container, con `$.docker('<compose-project>_web_1')` o
`$.docker().container(name)` una volta noto il nome assegnato da Compose al
container.

## Ciclo di vita del container {#container-lifecycle}

### Gestione del ciclo di vita {#lifecycle-management}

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

Non sono presenti `.pause()` / `.unpause()` sul builder fluente: metti in pausa
un container con un comando diretto se ne hai bisogno:
`` $.docker().run`pause my-app` ``.

### Arresto controllato {#graceful-shutdown}

`DockerAdapter.stopContainer(nameOrId, timeoutSeconds)` e
`DockerContainer.stop(timeoutSeconds)` accettano un intervallo di grazia intero
opzionale da 0 a 600 secondi. Zero chiede a Docker di arrestare immediatamente.
Omettendolo si mantiene il valore predefinito configurato di Docker. L'adattatore
aggiunge un intervallo di grazia esplicito al proprio `managementTimeout`
(millisecondi, predefinito 60.000), in modo che la propria scadenza di richiesta
non interrompa l'intervallo di arresto richiesto. Un chiamante RPC deve concedere
tempo sufficiente per entrambi gli intervalli e per il sovraccarico del
trasporto. Un `managementTimeout: 0` configurato esplicitamente mantiene
disabilitata la scadenza della richiesta; non disabilita l'intervallo di grazia
di Docker.

`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds })` usa
lo stesso contratto di arresto prima di rimuovere l'identità immutabile
osservata del container. Un fallimento del trasporto rimane un esito non
confermato: ispeziona lo stato prima di ritentare. L'arresto è un'operazione
nativa del ciclo di vita; non modifica lo stato desiderato di un controller
esterno. Un controller come Omnitron può avviare di nuovo il container finché il
suo stack rimane dichiarato in esecuzione.

### Health check {#health-checks}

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

## Gestione delle immagini {#image-management}

### Build delle immagini {#building-images}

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

`.execute()` avvia la build e si risolve nel tag compilato. Non esiste una
callback di avanzamento per singolo layer: `.progress()` seleziona soltanto quale
stile di output di Docker (`auto`, `plain`, `tty`) viene stampato durante la
build.

### Operazioni sulle immagini {#image-operations}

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

## Logging {#logging}

```typescript
const container = $.docker().ephemeral('app').name('app');
await container.start();

// One-shot log retrieval
const logs = await container.logs({ tail: 50, timestamps: true });
console.log(logs);
```

`.logs({ follow: true })` sul builder fluente attende comunque l'intera
invocazione di `docker logs -f`, che non termina mai da sola: non è adatto per
seguire i log in tempo reale. Per ricevere i log in streaming man mano che
arrivano, esegui direttamente il comando e lascia che sia lo streaming di Xec a
gestirlo:

```typescript
const container_name = 'app';
for await (const line of $`docker logs -f ${container_name}`) {
  console.log('LOG:', line);
}
```

Per le statistiche non esiste un'API dedicata: esegui `docker stats` allo stesso
modo:

```typescript
const container_name = 'app';
const stats = await $`docker stats --no-stream --format '{{json .}}' ${container_name}`.json();
console.log(stats);
```

## Opzioni avanzate dei container {#advanced-container-options}

Il builder effimero copre gran parte di ciò che espone `docker run`: limiti alle
risorse, policy di riavvio e alcuni flag rilevanti per la sicurezza.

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

Interroga i container per etichetta con un comando diretto; non c'è un builder
di filtri lato Xec:
`` $.docker().run`ps --filter label=com.example.app=web` ``.

## Gestione degli errori {#error-handling}

I fallimenti Docker lanciano `DockerError` (con `container`, `operation` e
`originalError`) oppure, per un semplice comando indirizzato a `container`,
`CommandError`: entrambi estendono `ExecutionError` e espongono un campo `kind`
su cui diramare invece di fare il parsing del messaggio:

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

## Dettagli implementativi {#implementation-details}

L'adattatore Docker è implementato attraverso:
- `packages/core/src/adapters/docker/index.ts` — implementazione principale dell'adattatore, oltre agli helper di basso livello per compose e build
- `packages/core/src/adapters/docker/docker-fluent-api/` — l'API fluente mostrata in questa pagina (`ephemeral()`, `container()`, `build()`, `compose()`, `network()`, `volume()`, `swarm()`)
- `packages/core/src/adapters/docker/docker-api.ts` — `DockerContainer`, un wrapper del ciclo di vita di livello più basso usato internamente

## Vedi anche {#see-also}

- [Adattatore SSH](/it/docs/core/execution-engine/adapters/ssh-adapter)
- [Adattatore Kubernetes](/it/docs/core/execution-engine/adapters/k8s-adapter)
- [Streaming](/it/docs/core/execution-engine/features/streaming)
