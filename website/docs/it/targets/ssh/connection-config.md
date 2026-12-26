---
sidebar_position: 3
title: "Configurazione della connessione SSH"
description: "Pool di connessioni, timeout e configurazione SSH a livello di adapter"
slug: "/it/docs/targets/ssh/connection-config"
locale: "it"
canonicalId: "targets/ssh/connection-config"
canonicalSha256: "b7b5df76bd0e91da"
---

# Configurazione della connessione SSH {#ssh-connection-configuration}

## Panoramica {#overview}

Esistono due diversi livelli di configurazione. Le opzioni per singolo comando (`host`, `username`, `privateKey`, `hostKeyChecking`, ...) sono trattate in [Autenticazione](./authentication.md) e vanno su ogni chiamata `$.ssh({...})`. Questa pagina tratta l'altro livello: le impostazioni a livello di adapter — dimensionamento del pool di connessioni, concorrenza SFTP, valori predefiniti per `sudo` — che si applicano a ogni connessione SSH effettuata dal processo e si configurano una sola volta, non per singola chiamata.

## Pooling delle connessioni {#connection-pooling}

Il pooling è abilitato per impostazione predefinita. Le chiamate allo stesso host tramite lo stesso contesto `$.ssh(...)` riutilizzano un'unica connessione sottostante:

```typescript
const web = $.ssh('deploy@web-1');
await web`uptime`;   // opens a connection
await web`df -h`;    // reuses it
```

Le connessioni sono raggruppate nel pool per username, host, porta **e** un'impronta delle credenziali (chiave/passphrase/password, sottoposte ad hash — mai memorizzate o registrate in chiaro). Due chiamate con credenziali diverse per lo stesso `user@host` ottengono connessioni separate anziché condividerne silenziosamente una.

### Valori predefiniti del pool {#pool-defaults}

| Impostazione | Predefinito | Significato |
|---|---|---|
| `enabled` | `true` | Abilita/disabilita il pooling |
| `maxConnections` | `10` | Limite massimo per istanza di adapter |
| `idleTimeout` | `300000` (5 min) | Le connessioni inattive vengono chiuse trascorso questo tempo |
| `maxLifetime` | `3600000` (1 ora) | Le connessioni inattive diventano idonee al riciclo trascorso questo tempo; i lease attivi vengono mantenuti |
| `keepAlive` | `true` | Invia un keep-alive a intervalli regolari |
| `keepAliveInterval` | `30000` (30s) | Frequenza dell'invio |
| `autoReconnect` | `true` | Riconnette una connessione del pool trovata interrotta al checkout |
| `maxReconnectAttempts` | `3` | Tentativi prima di rinunciare e aprire una nuova connessione |
| `reconnectDelay` | `1000` | Ritardo base tra i tentativi di riconnessione (moltiplicato per il numero del tentativo) |

Il keep-alive utilizza richieste di trasporto SSH. Non esegue comandi shell sull'host remoto.

### Applicazione della configurazione a livello di adapter {#applying-adapter-wide-configuration}

Non esiste una configurazione del pool per singolo target in `.xec/config.yaml`: il target resolver della CLI (`apps/xec/src/utils/command-base.ts`) inoltra solo `host`, `username`, `port`, `privateKey`, `password`, `passphrase`, `hostKeyChecking`, `knownHostsPath` e `env` da un target configurato verso `$.ssh(...)`. Le impostazioni di pool, SFTP e `sudo` si configurano via codice, una volta sola, per l'intero processo:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 20,
        idleTimeout: 600_000,
      },
      sftp: { enabled: true, concurrency: 10 },
      hostKeyChecking: 'strict',
      sudo: { enabled: false, method: 'stdin' },
    },
  },
});
```

`configure()` sostituisce l'istanza `$` predefinita, quindi chiamala una sola volta all'avvio prima di qualsiasi uso di `$.ssh(...)`. Per più configurazioni indipendenti nello stesso processo, istanzia e registra direttamente gli adapter:

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const highTraffic = new SSHAdapter({
  connectionPool: { enabled: true, maxConnections: 50, idleTimeout: 600_000 },
});
$.registerAdapter('ssh', highTraffic);
```

### Comportamento del pool {#pool-behavior}

1. Una connessione prelevata dal pool viene verificata con `.isConnected()`; se è interrotta e `autoReconnect` è attivo, l'adapter ritenta la connessione (fino a `maxReconnectAttempts`, con ritardo crescente a ogni tentativo) prima di ripiegare sull'apertura di una nuova connessione.
2. Un errore di connessione prima dell'invio del comando può essere ritentato. Una volta che un comando potrebbe aver raggiunto il server, una risposta interrotta viene segnalata al chiamante in modo che possa riconciliare gli effetti prima di ritentare.
3. Una scansione in background viene eseguita ogni 60 secondi, chiudendo le connessioni inattive oltre `idleTimeout`, più vecchie di `maxLifetime` o rilevate come interrotte — le connessioni con un comando in corso non vengono mai rimosse durante l'uso.
4. Se il pool ha raggiunto `maxConnections` quando serve una nuova connessione, la connessione inattiva usata meno di recente viene rimossa per fare spazio.

### Metriche {#metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ connectionPool: { enabled: true } });
$.registerAdapter('ssh', adapter);

await $.ssh('deploy@web-1')`uptime`;

const metrics = adapter.getConnectionPoolMetrics();
// { activeConnections, idleConnections, totalConnections, connectionsCreated,
//   connectionsDestroyed, connectionsFailed, reuseCount, averageIdleTime,
//   averageUseCount, lastCleanup }
```

## Timeout {#timeouts}

Esistono due timeout indipendenti:

- **Timeout di esecuzione del comando** — per quanto tempo un singolo comando può restare in esecuzione prima di essere terminato. Impostalo per singola chiamata con `.timeout(ms)` sul contesto SSH, oppure globalmente tramite `configure({ defaultTimeout: 30_000 })` (30s è il valore predefinito integrato, condiviso da tutti gli adapter e non specifico di SSH).

  ```typescript
  await $.ssh('deploy@web-1').timeout(300_000)`long-running-backup.sh`;
  ```

- **Timeout di connessione/handshake** — quanto tempo può richiedere l'instaurazione dell'handshake TCP+SSH. Imposta `readyTimeout` sul target SSH oppure usa `defaultConnectOptions` sull'adapter per un valore predefinito condiviso.

  ```typescript
  import { SSHAdapter } from '@xec-sh/core';

  const adapter = new SSHAdapter({ defaultConnectOptions: { readyTimeout: 30_000 } });
  $.registerAdapter('ssh', adapter);
  ```

Un comando che scade per timeout rimuove la propria connessione dal pool (potrebbe trovarsi a metà di una scrittura su un canale di cui il chiamante non è più proprietario) anziché restituirla per il riutilizzo.

## Concorrenza SFTP {#sftp-concurrency}

Il trasferimento file (`uploadFile`, `downloadFile`, `uploadDirectory`) utilizza SFTP, che può essere disabilitato o regolato:

```typescript
import { SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ sftp: { enabled: true, concurrency: 5 } }); // 5 is the default
$.registerAdapter('ssh', adapter);
```

Con `sftp.enabled: false`, `uploadFile`/`downloadFile`/`uploadDirectory` sollevano un `AdapterError` invece di connettersi.

## Risoluzione dei problemi {#troubleshooting}

| Sintomo | Causa probabile | Cosa modificare |
|---|---|---|
| La connessione resta in sospeso, poi scade per timeout | Firewall o porta errata | `defaultConnectOptions.readyTimeout`, verifica la porta |
| `HOST KEY VERIFICATION FAILED` | L'host è stato ricostruito, oppure qualcosa sta intercettando la connessione | Verifica la nuova impronta tramite un canale fidato, poi sostituisci la chiave fissata |
| Pool esaurito / i comandi si accodano | `maxConnections` troppo basso per il fan-out | Aumenta `connectionPool.maxConnections` |
| Ogni comando apre una nuova connessione | Pooling disabilitato, impostazioni di connessione diverse o connessione non sana | Ispeziona le impostazioni del pool e mantieni stabili le opzioni di autenticazione ed endpoint |

## Documentazione correlata {#related-documentation}

- [Panoramica SSH](./overview.md) - concetti fondamentali ed esecuzione dei comandi
- [Autenticazione](./authentication.md) - opzioni di connessione e autenticazione per singolo comando
- [Tunneling](./tunneling.md) - port forwarding su una connessione in pool
- [Operazioni batch](./batch-operations.md) - esecuzione su molti host contemporaneamente
