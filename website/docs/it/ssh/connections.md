---
title: "Connessioni ed errori"
description: "Gestisci i lease delle connessioni SSH, l'annullamento e gli esiti remoti senza rieseguire operazioni incerte."
slug: "/it/docs/ssh/connections"
locale: "it"
canonicalId: "ssh/connections"
canonicalSha256: "95d4e8940bfb879f"
---

# Connessioni ed errori {#connections-and-failures}

Una connessione riuscita stabilisce un trasporto autenticato. Non rende transazionali i comandi successivi. Distingui il fallimento della connessione, il fallimento remoto esplicito e una risposta che non è mai stata ricevuta.

## Titolarità della connessione {#connection-ownership}

Ogni `SSHClient` possiede un trasporto. Le chiamate concorrenti a `connect` e la sostituzione di una connessione attiva vengono rifiutate. Chiama `dispose()` al termine; avvia una chiusura locale controllata con pulizia forzata limitata nel tempo. L'eliminazione (`dispose`) non è prova che un processo remoto sia terminato.

Usa un pool quando operazioni indipendenti devono riutilizzare connessioni autenticate:

```typescript
import { SSHConnectionPool } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const pool = new SSHConnectionPool({ maxConnections: 4 });
try {
  const lease = await pool.acquire({
    host: 'build.example.net',
    username: 'builder',
    agent,
    hostKeyChecking: 'strict',
  }, { signal: AbortSignal.timeout(10_000) });
  try {
    const result = await lease.client.exec('uname -s');
    if (result.code !== 0) throw new Error('Remote inspection failed');
    process.stdout.write(result.stdout);
  } catch (error) {
    lease.markFailed();
    throw error;
  } finally {
    lease.release();
  }
} finally {
  await pool.dispose();
}
```

Un lease ha un metodo `release()` idempotente: chiamarlo due volte non può rilasciare la titolarità di un altro chiamante. La capacità include le connessioni in fase di stabilimento. Il ritiro attende i chiamanti attivi; la pulizia per inattività non interrompe il loro lavoro. Quando tutta la capacità è attiva o riservata e nessuna connessione corrispondente può essere riutilizzata, `acquire` rifiuta con `ENOBUFS`; non rimuove i lease attivi né attende in una coda globale illimitata. `pool.dispose()` esplicito termina le connessioni e i tunnel rimanenti del pool, quindi attendi il completamento delle operazioni attive prima di eliminarlo.

L'identità del pool copre l'autenticazione e la policy di trust, inclusa l'identità dei callback, gli algoritmi e i byte della chiave privata. La rotazione di un file chiave quindi non può prendere in prestito una connessione autenticata con il suo vecchio contenuto. I socket forniti sono esclusivi. Prima che una connessione in cache venga prestata nuovamente, il pool ricontrolla la policy di trust dell'host corrente. Le operazioni attive esistenti non vengono revocate retroattivamente.

## Scadenze e annullamento {#deadlines-and-cancellation}

| Confine | Controllo | Significato |
| --- | --- | --- |
| Connessione e verifica dell'host | `readyTimeout`, `signal` della connessione | Limita lo stabilimento e l'attesa di un verificatore |
| Comando in coda o in esecuzione | `exec(..., { signal })` | Annulla l'ammissione o il canale di proprietà |
| Conferma della richiesta di comando | `channelOpenTimeoutMs` | Limita l'accettazione della richiesta da parte del server |
| Richiesta di shell, sottosistema o forwarding | `timeoutMs`, `signal` | Limita l'apertura e gestisce in sicurezza le risposte tardive |
| Attività SFTP | `operationTimeoutMs` | Limita l'inattività; i progressi rinnovano la scadenza |
| Ammissione SFTP | `maxPendingRequests` | Limita le richieste e gli stream in sospeso |

Una scadenza di conferma non è un timeout della durata del comando. Usa un `AbortSignal` con la scadenza desiderata per il comando. L'annullamento prima dell'invio del comando segnala `ABORT_ERR`. Dopo l'invio, la perdita della prova di completamento segnala `SSHOutcomeUnknownError`. La chiusura del canale locale non può dimostrare che una scrittura o un processo remoto sia stato annullato.

## Gestire gli esiti in modo esplicito {#handle-outcomes-explicitly}

```typescript
import { SSHClient, SSHOutcomeUnknownError, SSHOutputLimitError } from '@xec-sh/ssh';

async function inspectHost(ssh: SSHClient): Promise<string> {
  try {
    const result = await ssh.exec('uname -s', {
      signal: AbortSignal.timeout(10_000),
      maxBuffer: 64 * 1024,
    });
    if (result.code !== 0) throw new Error('Remote inspection failed');
    return result.stdout;
  } catch (error) {
    if (error instanceof SSHOutcomeUnknownError || error instanceof SSHOutputLimitError) {
      // Reconcile the operation with its application before deciding to retry.
      console.error('Remote completion is unconfirmed', { code: error.code });
    }
    throw error;
  }
}
```

`SSHError.code` è leggibile dalla macchina. `SSHOutcomeUnknownError` trasporta `outcome: 'unknown'` e ne preserva la causa. Anche `SSHOutputLimitError` trasporta un esito sconosciuto, lo stream e il limite di byte, oltre a stdout/stderr parziali limitati. Tratta l'output parziale come dato applicativo: può contenere segreti e non appartiene alla diagnostica senza restrizioni.

Il pool può ritentare gli errori `ECONNRESET` ed `EPIPE` in fase di stabilimento della connessione. Il valore predefinito è di tre tentativi aggiuntivi con un ritardo di un secondo; usa `autoReconnect`, `maxReconnectAttempts` e `reconnectDelay` per configurarli. Non riesegue mai un comando già inviato. Il rifiuto dell'autenticazione, il rifiuto della chiave host e l'annullamento non sono errori di autorità transitori da ritentare automaticamente.

## Limiti delle risorse {#resource-limits}

Per impostazione predefinita un client ammette otto canali di comando simultanei e al massimo 256 richieste in attesa. Questi limiti di ammissione dei comandi sono fissi in questa versione; anche altri tipi di canali consumano la capacità di sessione del server. La conservazione dell'output dei comandi è predefinita a 10 MiB per stream. La scadenza di apertura della richiesta è predefinita a 15 secondi; l'inattività SFTP è predefinita a 30 secondi, con al massimo 256 richieste e stream in sospeso per sottosistema. Usa lo streaming con conservazione disabilitata per output voluminosi e mantieni intatta la contropressione a valle.

I valori predefiniti del pool sono dieci connessioni, cinque minuti di durata inattiva e un'ora di durata massima. Queste sono policy di ammissione e riutilizzo, non scadenze dei processi remoti. Una durata pari a zero disabilita quella specifica scadenza; non disabilita i limiti di capacità.

## Vedi anche {#see-also}

- [Trust e crittografia](./security.md)
- [Canali e file](./channels-and-files.md)
- [Gestione degli errori Core](../core/execution-engine/features/error-handling.md)
- [Affidabilità del target SSH](../targets/ssh/reliability.md)
