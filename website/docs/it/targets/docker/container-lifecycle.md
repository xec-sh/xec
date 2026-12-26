---
sidebar_position: 2
title: "Ciclo di vita dei container Docker"
description: "Gestione del ciclo di vita dei container Docker con Xec"
slug: "/it/docs/targets/docker/container-lifecycle"
locale: "it"
canonicalId: "targets/docker/container-lifecycle"
canonicalSha256: "7e49876a89e9b021"
---

# Ciclo di vita dei container Docker {#docker-container-lifecycle}

Due builder fluenti coprono il ciclo di vita dei container: `$.docker().container(name)` per un container che esiste già (o esisterà) e `$.docker().ephemeral(image)` per uno costruito ex novo da un'immagine. Entrambi provengono da `$.docker()` senza argomenti ed entrambi implementano la stessa interfaccia `start`/`stop`/`restart`/`remove`/`status`/`exec`/`info`/`isRunning`/`logs`/`waitForReady` — ma le opzioni che ciascuno rispetta effettivamente differiscono, come illustrato di seguito.

```typescript
import { $ } from '@xec-sh/core';

const app = $.docker().container('my-app');
await app.start();
await app.exec`npm run migrate`;
await app.stop();
```

## Container persistenti {#persistent-containers}

`.container(name)` si rivolge a un container tramite il suo nome. I setter che influenzano effettivamente le chiamate `exec`/`run` sono `.workdir()`, `.user()`, `.env()`/`.addEnv()` e `.lifecycle()`:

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

Anche `.labels()`, `.addLabel()`, `.command()` ed `.entrypoint()` sono presenti su questo builder (ereditati da una classe base condivisa con quello effimero), ma non hanno alcun effetto su un container persistente — nulla in `.exec()`/`.start()`/`.stop()` li legge. Contano solo per `.ephemeral()`.

## Container effimeri {#ephemeral-containers}

`.ephemeral(image)` costruisce un'invocazione `docker run`. Ogni setter seguente raggiunge il comando effettivo:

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

`.name()` determina il comportamento di `.exec()`. Se nominato **e** avviato, `.exec()`/`.run` esegue all'interno dello stesso container in esecuzione, esattamente come il builder persistente:

```typescript
const cache = $.docker().ephemeral('redis:alpine').name('cache').autoRemove();
await cache.start();
await cache.exec`redis-cli ping`;   // execs into the running `cache` container
await cache.exec`redis-cli ping`;   // same container again
await cache.stop();                 // also removes it (autoRemove)
```

Prima che `.start()` assegni un nome, il metodo `.exec()` di un builder senza nome esegue un nuovo `docker run --rm ... sh -c '<command>'` una tantum — un container diverso per ogni chiamata:

```typescript
const run = $.docker().ephemeral('node:22-alpine').volume('./app', '/app').workdir('/app');
await run.exec`npm test`;   // its own container, removed when it exits
await run.exec`npm test`;   // a *different* container, not the same one
```

Per comandi ripetuti, chiama `.start()` una volta. Un servizio senza nome riceve un nome generato disponibile tramite `.build().name`. L'esecuzione successiva e la pulizia si riferiscono a quel servizio. Chiamare `.start()` su un servizio esistente arrestato avvia la sua identità Docker registrata. Un builder con nome richiede che il proprio target esista prima che `.exec()` possa essere eseguito.

`status()` segnala lo stato Docker osservato. Il builder effimero deriva `running`, `healthy` e gli `endpoints` pubblicati dalla stessa ispezione, inclusi i controlli di integrità definiti nell'immagine e le porte allocate dinamicamente. Una callback opzionale `lifecycle({ healthCheck })` fornisce la readiness dell'applicazione. Letture dell'inventario fallite e risposte malformate generano un rigetto. L'assenza confermata produce `info() === null` e `isRunning() === false`.

## Esecuzione di comandi {#executing-commands}

Entrambi i builder espongono le stesse due convenzioni di chiamata:

```typescript
const app = $.docker().container('my-app');

// Tagged template — returns a ProcessPromise (streaming, .pipe(), .nothrow(), ...)
await app.exec`npm run build`;
await app.run`npm run build`;        // .run is an alias for .exec

// String or argv array — returns Promise<ExecutionResult> directly
const result = await app.exec('npm run build');
const result2 = await app.exec(['npm', 'run', 'build']);
```

## Attesa della disponibilità {#waiting-for-readiness}

`.waitForReady(timeout?)` ha un valore predefinito di 30000ms. Il builder effimero osserva lo stato di esecuzione e il controllo di integrità del container, inclusi i controlli ereditati dall'immagine. Una callback di ciclo di vita `healthCheck` fornita indica la readiness dell'applicazione. Un container senza controllo di integrità è pronto una volta avviato. Il builder persistente attende lo stato di esecuzione.

Il metodo di livello inferiore `DockerAdapter.waitForHealthy(container, timeout?)` è più rigoroso — interroga direttamente `State.Health.Status` di `docker inspect` e si risolve solo su `"healthy"`. Se il container non ha un `HEALTHCHECK` (impostato sull'immagine o passato a `runContainer`), lo stato di integrità non viene mai segnalato e questa chiamata esaurisce semplicemente il timeout generando un'eccezione.

```typescript
const worker = $.docker().ephemeral('node:24-alpine').name('build-worker');
await worker.waitForReady(60000);

// Or, against the adapter directly, when you need the stricter check
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.waitForHealthy('my-app', 60000);
```

## L'adapter sottostante {#the-adapter-underneath}

Le chiamate `.exec()` con nome utilizzano `DockerAdapter`, raggiungibile direttamente tramite `$.getAdapter('docker')`. I comandi del ciclo di vita utilizzano il motore di esecuzione host configurato e lo stesso parser di identità dei container dell'adapter. È di livello inferiore — semplici nomi di container e oggetti di opzioni, senza concatenamento — ma offre un paio di funzionalità assenti nei builder: `getStats()` e creazione/avvio in due passaggi anziché il solo `run` combinato.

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

`getStats(container)` restituisce il JSON analizzato da `docker stats --no-stream --format json <container>` — la riga piatta per container della CLI (`CPUPerc`, `MemUsage`, `MemPerc`, `NetIO`, `BlockIO`, `PIDs`, oltre a `Container`/`ID`/`Name`), già formattata come stringhe leggibili. Non corrisponde alla struttura annidata `cpu_stats`/`memory_stats`/`precpu_stats` dell'API HTTP di Docker Engine — non occorre eseguire calcoli sui byte sul risultato, basta leggere i campi.

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
const stats = await docker.getStats('db');
console.log(stats.CPUPerc, stats.MemUsage);
```

## Creazione automatica e pulizia {#auto-creation-and-cleanup}

Configurato una sola volta tramite `configure({ adapters: { docker: { autoCreate: {...} } } })` (vedi [Configurazione dell'adapter](./overview.md#adapter-configuration)): il primo exec su un nome di container non ancora esistente ne crea e avvia uno in modo trasparente a partire da `autoCreate.image`, e `dispose()` rimuove ogni container creato in questo modo se `autoCreate.autoRemove` è impostato.

```typescript
// Dispose the adapter when its work is complete. Engine disposal also releases its adapters.
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.dispose();
```

## Gestione degli errori {#error-handling}

Un arresto o una rimozione rifiutati rigettano l'operazione e mantengono il relativo errore disponibile per il chiamante. `afterStop` viene eseguito solo dopo un arresto confermato o un'assenza confermata. La rimozione risolve l'ID immutabile del container prima della mutazione e ne verifica l'assenza in seguito. Una sostituzione con lo stesso nome viene segnalata esplicitamente.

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

In modalità exec senza `autoCreate`, un container assente rigetta l'operazione prima dell'esecuzione del comando. `.nothrow()` modifica solo la gestione di un comando completato con codice diverso da zero; non converte errori di risoluzione del target o di trasporto in un risultato sintetico.

## Rimozione confermata {#confirmed-removal}

`DockerAdapter.removeContainer(nameOrId, force)` risolve il riferimento rispetto a un inventario Docker riuscito, rimuove quell'ID immutabile e ne conferma l'assenza prima di risolversi. Un container già assente costituisce un successo idempotente. Un demone non disponibile o un errore di permessi non può essere interpretato come assenza. Se un container diverso sostituisce il nome originale durante la rimozione, l'operazione viene rigettata e lascia intatto il sostituto. I chiamanti devono aggiornare il proprio inventario prima di riprovare un'operazione in conflitto.

Su `main`, i controlli di identità leggono solo i nomi dei container e gli ID completi. Docker può risolvere il target mentre il livello scrivibile di un altro container è in fase di rimozione.

Per un arresto ordinato prima della rimozione, usa
`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds: 30 })`.
Entrambi i passaggi agiscono sullo stesso ID immutabile. Un arresto fallito impedisce la rimozione. Il timeout configurato per i comandi di gestione continua ad applicarsi; il periodo di grazia non consente un comando illimitato. L'impostazione predefinita rimane la rimozione diretta, con rimozione forzata solo quando il secondo argomento è `true`.

## Proprietà durevole durante la cancellazione {#durable-ownership-during-cancellation}

Per l'esecuzione Docker una tantum, fornisci un UUID di operazione stabile e rendi persistente ogni callback `onResource(resource, signal)` prima di restituire il controllo. Xec registra il demone Docker e l'identità dell'operazione prima della creazione, quindi l'ID immutabile del container prima dell'esecuzione. Il ripristino utilizza quella stessa identità tramite `inspectExecution` e `terminateExecution`; non ripete il comando originale.

**Modifica nei sorgenti non ancora rilasciata:** quando Docker crea un container ma la relativa risposta va persa, Xec attende anche la registrazione dell'ID recuperato prima di rimuovere il container non avviato. Le scritture di identità successive alla creazione utilizzano un segnale di ripristino delimitato separato, in modo che la cancellazione del comando non elimini le prove necessarie a verificare la pulizia. Rispetta il segnale della callback anziché sostituirlo con il segnale annullato del comando.

Se la scrittura dell'identità fallisce o supera la scadenza, l'esecuzione rimane un esito sconosciuto e il container non avviato viene conservato per la riconciliazione. Non viene né avviato né rimosso silenziosamente. Un inventario vuoto senza un ID registrato in precedenza non può comunque dimostrare che una richiesta di creazione in ritardo non verrà mai completata. Queste modifiche prevengono nuovi receipt con identità persa; non possono ricostruire prove mancanti da un receipt creato da una versione precedente.

## Argomenti correlati {#related-topics}

- [Panoramica Docker](./overview.md) - Fondamenti del target Docker
- [Integrazione Compose](./compose-integration.md) - Supporto a Docker Compose
- [Gestione dei volumi](./volume-management.md) - Gestione dei volumi
- [Rete](./networking.md) - Networking dei container
