---
title: "Pool di connessioni"
description: "Riutilizzo controllato delle connessioni SSH, lease concorrenti e ripristino"
slug: "/it/docs/core/execution-engine/features/connection-pooling"
locale: "it"
canonicalId: "core/execution-engine/features/connection-pooling"
canonicalSha256: "1aab4f03ead03eef"
---

# Pool di connessioni {#connection-pooling}

L'autenticazione SSH è costosa. Riutilizza una connessione autenticata per comandi
che condividono le stesse credenziali e policy di attendibilità, mantenendo separati
la cancellazione e il ciclo di vita di ciascuna operazione.

> I contratti di proprietà e attendibilità rigorosa descritti di seguito si riferiscono
> all'imminente implementazione 0.13. La versione pubblicata 0.12 non fornisce il
> pacchetto standalone `@xec-sh/ssh` né ricontrolla `known_hosts` prima di ogni prestito dal pool.

## Panoramica {#overview}

`@xec-sh/ssh` gestisce connessioni, ammissione limitata, lease e listener di tunnel.
L'adattatore SSH di Core utilizza questo pool per l'esecuzione di comandi e i trasferimenti di file.
Si occupa di quoting della shell, `sudo` e risultati di esecuzione; non mantiene un secondo pool.

Un pool appartiene a un singolo adattatore. Creare un altro contesto target sullo stesso motore
è economico e può riutilizzare quel pool. Motori diversi non condividono connessioni.

## Pool di connessioni SSH {#ssh-connection-pooling}

### Utilizzo di base {#basic-usage}

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

const remote = $.ssh({
  host: 'server.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
  hostKeyChecking: 'strict',
});

try {
  await remote`uptime`;
  await remote`df -h`;
} finally {
  await $.dispose();
}
```

Verifica prima l'attendibilità della chiave del server nel file `known_hosts` selezionato.
Un target deve dichiarare un metodo di autenticazione; la creazione di un contesto non esegue l'autenticazione.

### Configurazione del pool {#pool-configuration}

Configura la proprietà delle connessioni sull'adattatore, anziché su ciascun target:

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300_000,
        maxLifetime: 3_600_000,
        keepAlive: true,
        keepAliveInterval: 30_000,
        autoReconnect: true,
        maxReconnectAttempts: 3,
        reconnectDelay: 1_000,
      },
    },
  },
}));

try {
  // Use run.ssh(...) for this operation's remote work.
} finally {
  await run.dispose();
}
```

Questi sono i valori predefiniti. Le durate sono espresse in millisecondi. `maxConnections` deve essere un
intero positivo e include handshake in corso, connessioni attive e connessioni inattive.
Alla capacità massima il pool può ritirare una connessione inattiva; rifiuta l'ammissione
con `ENOBUFS` se rimangono solo connessioni attive. Non termina un comando attivo per fare spazio
né mantiene una coda di attesa illimitata per la capacità.

`idleTimeout: 0` disabilita la rimozione per inattività. `maxLifetime: 0` disabilita la rotazione per età.
La pulizia periodica viene eseguita ogni minuto e non rimuove mai un lease attivo. Una connessione scaduta
si chiude al rilascio del suo ultimo lease. `enabled: false` crea una connessione separata
per ogni operazione e la chiude al rilascio; i limiti di capacità si applicano comunque.

### Metriche del pool {#pool-metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('ssh') as SSHAdapter;
const metrics = adapter.getConnectionPoolMetrics();
console.log(metrics.activeConnections, metrics.idleConnections, metrics.reuseCount);
```

`activeConnections` conta le connessioni con uno o più lease, anziché il numero
di comandi. `totalConnections` conta le voci stabilite nel pool; gli handshake
in corso consumano capacità ma non sono ancora voci stabilite. Lo snapshot contiene inoltre
`connectionsCreated`, `connectionsDestroyed`, `connectionsFailed`,
`averageIdleTime`, `averageUseCount` e `lastCleanup`.

Esegui il dispose del motore proprietario per chiudere tutte le risorse. Un contesto target non dispone
di operazioni separate `disconnect`, `warmPool` o `drainPool`.

## Eventi del ciclo di vita della connessione {#connection-lifecycle-events}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:connect', ({ host, port }) => console.log('connected', host, port));
$.on('ssh:disconnect', ({ host, reason }) => console.log('disconnected', host, reason));
$.on('ssh:reconnect', ({ host, attempts }) => console.log('retrying handshake', host, attempts));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
$.on('ssh:pool-cleanup', ({ cleaned, remaining }) => console.log('cleanup', cleaned, remaining));
```

Un evento di riconnessione annuncia il successivo tentativo di handshake; non costituisce una ricevuta
di connessione riuscita. Mantieni gli observer privi di eccezioni. Il fallimento di un observer di ammissione
rilascia quell'ammissione e segnala `SSH_OBSERVER_ERROR`. I fallimenti di osservazione in background
vengono segnalati durante il dispose senza interrompere il lavoro attivo non correlato.

### Controlli di integrità {#health-checks}

I keepalive di protocollo rilevano i trasporti interrotti. Prima di riutilizzare una connessione attiva,
il client verifica la chiave host salvata rispetto al file `known_hosts` corrente, al pin esplicito
o al verificatore. Una chiave revocata o rifiutata blocca l'ammissione senza riconnettersi
e ritira la connessione al termine dei lease esistenti. Il lavoro remoto attivo non viene
interrotto silenziosamente da una successiva modifica del file di attendibilità.

## Pool multi-host {#multi-host-pooling}

L'identità copre la configurazione effettiva della connessione: host, porta, account,
materiale di autenticazione, identità dell'agente, algoritmi e policy di verifica.
Le credenziali vengono sottoposte ad hashing nella chiave interna e non sono esposte nelle metriche.
Password diverse, byte di chiave diversi o policy di attendibilità diverse non possono condividere una connessione.
Un file di chiave privata viene letto con un limite di dimensione a ogni acquisizione; quegli stessi
byte vengono usati sia per l'identità sia per l'autenticazione, quindi la rotazione del file modifica
l'identità della connessione. I segnali di cancellazione appartengono a un'operazione, non all'identità.

La concorrenza verso uno stesso target condivide la connessione tramite lease indipendenti.
Target non correlati acquisiscono in modo indipendente fino alla capacità del pool.

## Ottimizzazione delle prestazioni {#performance-optimization}

### Pattern di riutilizzo delle connessioni {#connection-reuse-patterns}

Mantieni un motore attivo per una sequenza correlata di operazioni. Ricreare il motore
per ciascun comando annulla il risparmio sui costi di autenticazione. Al contrario, limita
il motore a un proprietario con una pulizia affidabile in `finally`; non lasciare socket globali
attivi al termine del lavoro di un job.

Dimensiona la capacità in base al numero di identità di connessione simultanee distinte,
non semplicemente al numero di comandi. Una connessione SSH può trasportare
più canali di comando. Continuano comunque ad applicarsi i limiti di canale del server SSH.

## Multiplexing delle connessioni {#connection-multiplexing}

I canali SSH eseguono il multiplexing di comandi e trasferimenti sulle connessioni nel pool. Questo
non utilizza i socket `ControlMaster` di OpenSSH. La vecchia configurazione `multiplexing` non aveva
alcuna implementazione a runtime; la versione 0.13 la rimuove e rifiuta i valori forniti. Configura
`connectionPool` per ottenere un effettivo riutilizzo delle connessioni.

## Gestione degli errori {#error-handling}

`autoReconnect` ritenta solo un handshake fallito con un errore autorevole
`ECONNRESET` o `EPIPE` prima che qualsiasi comando sia stato inviato. `maxReconnectAttempts`
è il numero di tentativi aggiuntivi; `3` consente al massimo quattro handshake. Interruzione,
rifiuto dell'autenticazione e rifiuto della chiave host non vengono mai ritentati.

Il pool non riesegue mai un comando già inviato. La perdita di una conferma di ricezione, la cancellazione
di un comando in esecuzione o il raggiungimento della scadenza possono lasciare sconosciuto l'esito remoto.
Core segnala `ExecutionOutcomeUnknownError`; `.nothrow()` non trasforma
tale incertezza in un risultato completato del comando. Riconcilia gli effetti remoti prima di
valutare un nuovo tentativo. Consulta [affidabilità SSH](/it/docs/targets/ssh/reliability).

## Best practice {#best-practices}

### Cosa fare ✅ {#dos-}

- Dichiara esplicitamente l'autenticazione e l'attendibilità verificata.
- Riutilizza un singolo motore proprietario per operazioni correlate e attendi il suo dispose.
- Dimensiona la capacità per le identità concorrenti distinte e i tunnel di lunga durata.
- Usa le metriche e i risultati effettivi per distinguere la pressione sulle risorse da un errore.

### Cosa evitare ❌ {#donts-}

- Non trattare un timeout o una risposta persa come prova del fallimento di una mutazione remota.
- Non disabilitare la verifica dell'host per rendere riutilizzabile una connessione nel pool.
- Non aumentare la capacità per mascherare lease persi o handle di tunnel non chiusi.
- Non terminare il processo prima che il motore proprietario completi la pulizia.

## Dettagli di implementazione {#implementation-details}

- `packages/ssh/src/connection-pool.ts`: ammissione, lease, ritiro e tunnel.
- `packages/ssh/src/connection-identity.ts`: identità effettiva di autenticazione/attendibilità.
- `packages/ssh/src/connection-pool-metrics.ts`: snapshot del pool.
- `packages/core/src/adapters/ssh/index.ts`: adattamento di comandi e risultati.

## Vedi anche {#see-also}

- [Adattatore SSH](/it/docs/core/execution-engine/adapters/ssh-adapter)
- [Riutilizzo delle connessioni](/it/docs/core/execution-engine/performance/connection-reuse)
- [Tunneling SSH](/it/docs/targets/ssh/tunneling)
- [Gestione degli errori](/it/docs/core/execution-engine/features/error-handling)
