---
title: "Canali e file"
description: "Usare PTY tipizzati, stream SFTP e forwarding con proprietà esplicita e pulizia delimitata."
slug: "/it/docs/ssh/channels-and-files"
locale: "it"
canonicalId: "ssh/channels-and-files"
canonicalSha256: "df41c98cd07f508a"
---

# Canali e file {#channels-and-files}

Comandi, terminali interattivi, trasferimenti di file e forwarding condividono un'unica implementazione della connessione SSH. Mantieni la durata della risorsa all'interno della callback che la possiede oppure rilascia esplicitamente l'handle restituito.

## Canali interattivi {#interactive-channels}

`withShell` possiede un PTY per l'intera durata della callback. Attendi la chiusura del canale remoto prima di restituire il controllo. Il timeout della richiesta delimita l'apertura; l'applicazione delimita separatamente il proprio utilizzo del canale restituito:

```typescript
import { once } from 'node:events';
import { SSHClient } from '@xec-sh/ssh';

async function terminalProbe(ssh: SSHClient): Promise<void> {
  const signal = AbortSignal.timeout(10_000);
  await ssh.withShell(async channel => {
    channel.setWindow(40, 120, 0, 0);
    const closed = once(channel, 'close', { signal });
    channel.end('exit\n');
    await closed;
  }, { term: 'xterm-256color' }, { timeoutMs: 5_000, signal });
}
```

Usa `requestShell` quando un altro proprietario necessita del canale oltre l'ambito di una callback.
Il canale è uno stream duplex tipizzato con operazioni di stdout, stderr, ridimensionamento e segnali.
L'invio di un segnale richiede un'azione remota; non ne dimostra la consegna né la terminazione.
Registra i listener di errore e di terminazione prima di scrivere. Un segnale sulla richiesta interrompe
l'apertura; dopo la consegna dell'handle, il proprietario del canale deve gestirne il ciclo di vita successivo.
Nell'esempio, lo stesso segnale delimita l'attesa della chiusura e `withShell` distrugge
il canale quando la callback si conclude.

Per un esempio completo di connessione e chiave fissata per un'applicazione da terminale, vedi
[SSH interattivo](../targets/ssh/interactive-shell.md).

## Stream SFTP {#sftp-streams}

Usa la composizione degli stream Node in modo che errori di lettura, errori di scrittura e backpressure raggiungano
lo stesso proprietario:

```typescript
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { SSHClient } from '@xec-sh/ssh';

async function download(ssh: SSHClient, destination: string): Promise<void> {
  await ssh.withSFTP(async sftp => {
    await pipeline(
      sftp.createReadStream('/srv/export/data.csv'),
      createWriteStream(destination, { flags: 'wx', mode: 0o600 }),
    );
  }, {
    signal: AbortSignal.timeout(60_000),
    operationTimeoutMs: 15_000,
    maxPendingRequests: 32,
  });
}
```

La scadenza delimita il tempo totale; il limite di inattività SFTP delimita le richieste bloccate.
La normale backpressure a valle non conta come stallo di rete.
Uno scaricamento interrotto può lasciare un file locale parziale. Per la pubblicazione, scrivi
un file temporaneo di proprietà dell'applicazione, verificalo e poi esegui
l'operazione di commit prevista dall'applicazione.

`requestSFTP` espone l'interfaccia tipizzata basata su callback/stream quando la proprietà tramite callback
risulta scomoda. Il chiamante deve terminare o distruggere quel sottosistema. La chiusura della sessione
conclude le operazioni in sospeso; le callback tardive non possono ripristinare la proprietà.

Per i file piccoli, `sftp.readFile(path, options, callback)` raccoglie fino a 64 MiB
per impostazione predefinita. La sua opzione `maxBytes` accetta interi da 0 a 1 GiB e viene verificata
prima di aprire il file; il superamento del limite fa fallire la lettura e chiude l'handle
posseduto. Il limite si applica ai byte ricevuti, non alla dimensione dichiarata dal server.
Usa gli stream per i file più grandi. Il numero di worker di trasferimento e le dimensioni dei chunk sono limitati;
un'operazione fallita su un handle non viene ritentata silenziosamente sul percorso.

## Trasferimenti di praticità {#convenience-transfers}

```typescript
import { SSHClient } from '@xec-sh/ssh';

async function transferAssets(ssh: SSHClient): Promise<void> {
  await ssh.putFile('./dist/app.js', '/srv/assets/app.js');
  await ssh.getFile('./downloaded.log', '/srv/log/app.log');
  await ssh.putFiles([
    { local: './dist/index.html', remote: '/srv/assets/index.html' },
    { local: './dist/app.css', remote: '/srv/assets/app.css' },
  ], { concurrency: 2 });
}
```

Sia `putFile` sia `getFile` accettano **per primo il percorso locale**. Per controllare la
scadenza di un singolo trasferimento o i limiti di ammissione SFTP, chiamali all'interno di
`withSFTP` e passa quel sottosistema come terzo argomento. Il quarto argomento
contiene le opzioni di trasferimento, non le opzioni del ciclo di vita del sottosistema. I trasferimenti non
offrono transazioni di distribuzione, verifica dei contenuti o rollback. Una conferma di scrittura
riuscita non è una garanzia di durabilità per il filesystem remoto.
Usa l'estensione fsync di SFTP supportata quando il server e l'applicazione la richiedono
e ispezionane il risultato effettivo.

I metodi di trasferimento delle directory preservano le directory vuote, non attraversano collegamenti simbolici
o file speciali e rifiutano nomi di voci remote non sicuri prima di unire i percorsi.
L'attraversamento ha per impostazione predefinita una profondità massima di 64 e 10.000 voci, contando anche le voci
filtrate; configura questi limiti tramite le opzioni della directory. Gli scaricamenti preparano ogni
file privatamente prima della sostituzione, rifiutano destinazioni che siano collegamenti simbolici esistenti e
verificano le identità osservate delle directory. La destinazione deve essere di proprietà esclusiva
del chiamante durante l'operazione. Le API portabili del filesystem non rendono questa operazione
sicura contro sostituzioni arbitrarie e concorrenti di directory antenate da parte di un altro scrittore locale;
l'intera directory non costituisce una transazione atomica.
`mkdir` utilizza SFTP; non costruisce un comando shell come ripiego.

## Forwarding {#forwarding}

| API | Proprietà |
| --- | --- |
| `forwardOut` | Un canale TCP in uscita, di proprietà del chiamante |
| `forwardOutStreamLocal` | Un canale Unix-socket in uscita |
| `forwardIn` / `forwardInStreamLocal` | Un listener remoto confermato con `dispose()` e `closed` |
| `SSHConnectionPool.tunnel` | Un listener locale e il relativo lease di connessione |
| `SSHConnectionPool.reverseTunnel` | Una connessione dedicata e la proprietà del listener remoto |

Entrambi i metodi StreamLocal richiedono un peer compatibile con OpenSSH. Con il controllo
predefinito del vendor, il peer deve annunciare OpenSSH 5 o successivo. Il peer deve inoltre
supportare il forwarding di socket Unix e consentirlo nella configurazione del proprio server.

Preferisci l'[API di tunnelling di Core legata al target](../targets/ssh/tunneling.md) per
l'automazione dei comandi. I metodi di forwarding diretto di un pool richiedono una
configurazione di connessione esplicita.

Le richieste di listener remoti non hanno un ID richiesta applicativo nella coda FIFO delle risposte SSH.
Perdere una conferma di allocazione invalida quella connessione e
segnala un esito sconosciuto; non deve emettere silenziosamente una seconda allocazione.
La chiusura di un listener remoto attende la conferma di unbind. Un unbind rifiutato o scaduto
mantiene la proprietà per la riconciliazione o per un nuovo tentativo deliberato.

## Vedi anche {#see-also}

- [Connessioni e guasti](./connections.md)
- [Fiducia e crittografia](./security.md)
- [Operazioni sui file in Core](../core/execution-engine/features/file-operations.md)
