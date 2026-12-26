---
title: "Riutilizzo delle connessioni"
description: "Evitare handshake SSH ripetuti senza condividere i cicli di vita delle operazioni"
slug: "/it/docs/core/execution-engine/performance/connection-reuse"
locale: "it"
canonicalId: "core/execution-engine/performance/connection-reuse"
canonicalSha256: "8c7a48b1eb5a822a"
---

# Riutilizzo delle connessioni {#connection-reuse}

Riutilizza le connessioni SSH autenticate per operazioni correlate. Mantieni separati
annullamento, output ed evidenze di completamento per ogni comando.

## Panoramica {#overview}

Il riutilizzo delle connessioni è specifico di ciascun adattatore:

- **SSH** mantiene in pool le connessioni attive in base alla loro identità completa di autenticazione e trust.
- **Docker** e **Kubernetes** invocano la rispettiva CLI nativa per ogni comando. Qualsiasi riutilizzo
  della connessione verso il daemon appartiene a tali strumenti, non a un pool di Xec.
- L'esecuzione **locale** avvia un processo e non ha alcuna connessione di trasporto da riutilizzare.

La prossima implementazione 0.13 sposta il pooling SSH in `@xec-sh/ssh`. Core usa
quell'unico responsabile invece di mantenere un proprio pool duplicato. Consulta
[Connection Pooling](/it/docs/core/execution-engine/features/connection-pooling) per
confini di versione, valori predefiniti e comportamento in caso di errore.

## Pooling delle connessioni SSH {#ssh-connection-pooling}

### Riutilizzo automatico {#automatic-reuse}

```typescript
import { $ } from '@xec-sh/core';

const target = {
  host: 'server.example.com', username: 'deploy',
  agent: process.env.SSH_AUTH_SOCK,
  hostKeyChecking: 'strict' as const,
};
if (!target.agent) throw new Error('Start an SSH agent and load the deployment key');

try {
  await $.ssh(target)`uptime`;
  await $.ssh(target)`df -h`;
} finally {
  await $.dispose();
}
```

Entrambi i contesti condividono lo stesso engine e la stessa identità di connessione effettiva. La creazione di un
contesto non apre la connessione; il primo comando apre e autentica un trasporto.
Una password, chiave, agent o policy di trust differente ottiene una connessione diversa.

### Configurazione del pool {#pool-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        maxConnections: 10,
        idleTimeout: 60_000,
        maxLifetime: 3_600_000,
        keepAliveInterval: 30_000,
      },
    },
  },
}));

try {
  // A bounded operation owns run and any target contexts derived from it.
} finally {
  await run.dispose();
}
```

La capacità include le autenticazioni in sospeso e i lease dei tunnel a lunga durata. Un pool
saturo rifiuta una nuova identità anziché rimuovere un'operazione attiva. Max-age e
pulizia per inattività si applicano quando una connessione non è più in uso. Le vecchie impostazioni `multiplexing`
non implementavano socket di controllo OpenSSH e vengono rifiutate nella versione 0.13.

### Osservare il pool {#observing-the-pool}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:pool-metrics', ({ metrics }) => {
  console.log({ active: metrics.activeConnections, idle: metrics.idleConnections,
    reused: metrics.reuseCount });
});
$.on('ssh:reconnect', ({ host, attempts }) => {
  console.log('retrying handshake', host, attempts);
});
```

`activeConnections` conta le connessioni, non i comandi. Un evento di riconnessione annuncia
un tentativo, non il suo successo. Nessuno dei due eventi costituisce prova che una mutazione remota
sia stata completata; usa il risultato del comando e riconcilia gli esiti incerti.

## Docker e Kubernetes {#docker-and-kubernetes}

Ogni comando è un'invocazione separata di `docker exec`/`docker run` o `kubectl exec`.
Mantieni i contesti dei target per leggibilità e configurazione comune; non aspettarti un
trasporto persistente in stile SSH né configurare un pool inesistente per questi adattatori.

## Best practice {#best-practices}

Riutilizza un engine tra operazioni correlate, rilascialo al termine di tali operazioni e limita
la concorrenza alla capacità effettiva del server. Osserva i fallimenti di handshake separatamente
dalla latenza dei comandi. Non effettuare benchmark di una connessione già riscaldata come se fosse un login a freddo, e
non aggirare la verifica dell'host per ridurre la latenza. Nella 0.13 ogni prestito dal pool
ricontrolla la chiave host salvata rispetto alla policy di trust corrente.

## Implementazione {#implementation}

- `packages/ssh/src/connection-pool.ts`: proprietà di connessioni e listener.
- `packages/core/src/adapters/ssh/index.ts`: adattamento di comandi/stream/risultati in Core.

## Vedi anche {#see-also}

- [Connection Pooling](/it/docs/core/execution-engine/features/connection-pooling)
- [Ottimizzazione delle prestazioni](/it/docs/core/execution-engine/performance/optimization)
- [Adattatore SSH](/it/docs/core/execution-engine/adapters/ssh-adapter)
- [Esecuzione parallela](/it/docs/core/execution-engine/performance/parallel-execution)
