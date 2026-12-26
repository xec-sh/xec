---
sidebar_position: 8
title: "Affidabilità e ownership SSH"
description: "Xec gestisce le policy di connessione, le operazioni limitate e la segnalazione non ambigua degli errori."
slug: "/it/docs/targets/ssh/reliability"
locale: "it"
canonicalId: "targets/ssh/reliability"
canonicalSha256: "bc489996c07a4235"
---

# Affidabilità e ownership SSH {#ssh-reliability-and-ownership}

Usa `@xec-sh/core` per le operazioni orientate ai target e `@xec-sh/ssh` quando un'applicazione necessita di canali interattivi o del client SFTP completo. Tipi pubblici, adattatori di autenticazione e cicli di vita delle operazioni appartengono a Xec. Le applicazioni importano il pacchetto SSH proprietario e i suoi contratti; il suo protocollo privato deriva da ssh2. Non sono necessari alcun eseguibile SSH di sistema né tipi di trasporto separati. Questa pagina descrive l'API pubblicata nella versione 0.13.0.

## Comandi ed esiti incerti {#commands-and-uncertain-outcomes}

Un comando riuscito richiede uno stato di uscita o un segnale e il completamento della consegna del canale. Un canale che si chiude senza nessuno dei due fallisce con `EXECUTION_OUTCOME_UNKNOWN`, `kind: 'outcome-unknown'` e `recoverable: false`. Lo stesso vale quando la connessione o la conferma viene persa dopo l'invio del comando. Né l'adattatore né `.retry()` ripetono tale operazione. Questo evita di eseguire due volte un deployment o una modifica al database semplicemente perché la risposta è andata persa.

L'instaurazione della connessione può riprovare prima dell'invio. Un rifiuto esplicito di apertura del canale può essere ritentato entro un budget limitato perché il comando non è stato avviato. Una volta che l'esecuzione potrebbe essere iniziata, il ripristino richiede di ispezionare i suoi effetti oppure di utilizzare un ID operazione a livello applicativo e una ricevuta durevole.

`SSHClient.exec` limita l'output trattenuto a 10 MiB per stream per impostazione predefinita. Configura `maxBuffer`, oppure usa `collectStdout: false` / `collectStderr: false` con consumatori in streaming. L'output UTF-8 viene decodificato dopo l'assemblaggio dei pacchetti; l'input `Buffer` mantiene i suoi byte. `AbortSignal` annulla sia il lavoro in coda sia quello in esecuzione. Non certifica che un processo remoto o i suoi discendenti siano terminati.

## Trasferimenti di file gestiti {#managed-file-transfers}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'storage.example.com', username: 'deploy', hostKeyChecking: 'strict' });
const controller = new AbortController();
await remote.downloadDirectory('/srv/assets', './assets', {
  signal: controller.signal,
  timeoutMs: 15_000,
  operationTimeoutMs: 30_000,
  maxPendingRequests: 64,
  concurrency: 4,
  validate: path => !path.endsWith('.tmp'),
});
```

Le stesse opzioni di richiesta si applicano a `uploadFile`, `downloadFile` e `uploadDirectory`. `timeoutMs` limita l'apertura del sottosistema; `operationTimeoutMs` misura l'inattività delle richieste. L'avanzamento del trasferimento rinnova la scadenza di inattività. L'annullamento o una richiesta bloccata chiude quel sottosistema SFTP e risolve o rigetta tutte le sue operazioni in sospeso, senza chiudere canali SSH non correlati. Gli stream rispettano la backpressure del consumatore; un writer aperto e inattivo non va in timeout semplicemente perché il chiamante non ha fornito altri dati.

I valori predefiniti sono 15 secondi per aprire un sottosistema, 30 secondi senza avanzamento delle richieste e 256 richieste/stream attivi per sottosistema. Un'operazione sui file trattiene la connessione dal pool fino alla pulizia; l'evizione per inattività dal pool non può interromperla. Un batch fallito interrompe l'invio di nuovo lavoro e attende il completamento del lavoro già inviato prima di rilasciare il sottosistema. I trasferimenti di directory ad alto livello rigettano in caso di trasferimenti incompleti invece di trattare silenziosamente una copia parziale come un successo.

Le scritture interrotte segnalano un esito incerto: alcuni byte potrebbero già esistere a destinazione. I trasferimenti non sono sostituzioni atomiche, snapshot, transazioni ripristinabili né repliche automatiche tra server. Verifica o rimuovi le destinazioni parziali secondo la policy dell'applicazione prima di riprovare. File nascosti e directory vuote sono inclusi; link simbolici e file speciali non vengono copiati. I nomi di directory scaricate contenenti separatori di percorso vengono rifiutati. Il chiamante deve comunque scegliere una destinazione locale affidabile: questi helper non sono una sandbox del filesystem e non proteggono una directory locale modificata concorrentemente dalla sostituzione tramite symlink.

## Connessioni e listener inversi {#connections-and-reverse-listeners}

`connectionPool.maxConnections` limita le connessioni pronte **e gli handshake in corso** (predefinito 10). Comandi, trasferimenti e tunnel locali acquisiscono un lease prima che la connessione possa essere rimossa. A capacità raggiunta, Xec può sostituire una connessione inattiva; se tutti gli slot sono occupati, la nuova operazione fallisce con `ENOBUFS`. Annulla o termina il lavoro in corso, oppure aumenta esplicitamente il budget. Disabilitare il riutilizzo continua comunque a tracciare le connessioni, applica il budget e le chiude dopo la loro ultima operazione. `dispose()` è terminale e annulla gli handshake in sospeso; crea un nuovo adattatore per un nuovo ciclo di vita.

La diagnostica del pool conta come attive le connessioni con lease attivi e come inattive le connessioni senza lease. I keepalive del protocollo SSH verificano la vitalità senza eseguire comandi sul target. Le connessioni inattive scadute e il relativo stato di lock per target vengono recuperati; la pulizia non può scollegare una coda di lock attiva.

Un tunnel inverso possiede una **connessione dedicata**, utilizzando lo stesso target, credenziali, verifica dell'host e budget di connessione delle altre operazioni. Ciò isola le richieste globali SSH incerte da comandi e trasferimenti. `reverseTunnel({ remotePort: 0, localPort: 3000, timeoutMs: 15_000, signal })` attende una porta confermata dal server. `timeoutMs` limita la conferma di allocazione dopo l'autenticazione; `readyTimeout` della connessione limita l'autenticazione. L'annullamento si applica alla creazione della connessione e all'allocazione, non a un tunnel già restituito; chiudi esplicitamente tale tunnel.

`SSHClient.forwardIn(address, port, onConnection, request)` e `forwardInStreamLocal(path, onConnection, request)` utilizzano la stessa scadenza predefinita di 15 secondi per la conferma. Un rifiuto esplicito del server lascia riutilizzabile la connessione a basso livello. Un timeout, una disconnessione o un annullamento dopo l'invio segnala `SSH_OUTCOME_UNKNOWN` (mappato a `EXECUTION_OUTCOME_UNKNOWN` da Core) e invalida quella connessione, perché il listener potrebbe già esistere in remoto e le risposte globali SSH non hanno ID di richiesta. Una risposta tardiva non può riattivare il listener. I chiamanti a basso livello che condividono un client devono tenere conto di questo fallimento a livello di connessione; usa un client dedicato per i listener inversi.

Una chiamata `close()` riuscita attende la conferma di unbind. Se l'unbind viene rifiutato o va in timeout, l'handle rimane di proprietà e la chiusura può essere ritentata. `closed` si risolve anche quando il trasporto scompare; ciò rilascia l'**ownership locale**, non la prova di una pulizia remota immediata durante una partizione di rete. Non ripetere ciecamente un'allocazione con esito incerto.

## Client interattivi e avanzati {#interactive-and-advanced-clients}

```typescript
import { SSHClient, type SFTPClient, type SSHChannel } from '@xec-sh/ssh';

const ssh = await new SSHClient().connect({
  host: 'storage.example.com', username: 'deploy',
  agent: process.env['SSH_AUTH_SOCK'], hostKeyChecking: 'strict',
});
try {
  ssh.connection?.once('close', () => console.error('SSH connection closed'));
  await ssh.withSFTP(async (sftp: SFTPClient) => {
    await new Promise<void>((resolve, reject) => sftp.stat('/srv/assets', error => error ? reject(error) : resolve()));
  }, { operationTimeoutMs: 10_000 });
  await ssh.withShell(async (channel: SSHChannel) => {
    channel.setWindow(40, 120, 0, 0);
    await new Promise<void>((resolve, reject) => {
      channel.once('close', () => resolve()); channel.once('error', reject);
      channel.end('exit\n');
    });
  }, { term: 'xterm-256color' });
} finally { ssh.dispose(); }
```

Il client fornisce shell, exec, sottosistemi, forwarding TCP e su socket Unix, reverse forwarding, stream/handle/metadati/estensioni SFTP, autenticazione keyboard-interactive, pin della chiave host e agent personalizzati. Importa `SSHAgent` per implementare un firmatario basato su hardware o controllato dall'applicazione; Xec lo adatta al proprio trasporto. `connection` espone solo eventi del ciclo di vita. Sostituisci le chiamate dirette al trasporto con `requestSubsystem`, `setNoDelay`, `denyNewSessions`, `requestSFTP`, metodi di forwarding o di comando. Rilascia (dispose) un client esistente prima di connetterlo a un altro host. Le chiamate dirette `SSHAdapter.tunnel` e `reverseTunnel` richiedono un argomento target esplicito; usa `$.ssh(target).tunnel(...)` per il binding automatico del target. L'esecuzione preventiva di un comando non seleziona più la destinazione del forwarding.

Usa `stat` per distinguere un file mancante da un errore di connessione. La callback di compatibilità `exists` fornisce anche un errore opzionale come secondo argomento. Un booleano negativo da solo non può stabilire che un file sia assente.

## Un unico contratto di connessione {#one-connection-contract}

`$.ssh(...)`, i target `SSHAdapter` e `SSHClient.connect(...)` condividono `SSHConnectionConfig` di Xec. Socket dell'agent e oggetti semplici `SSHAgent`, gestori keyboard-interactive, impronte esplicite dell'host, algoritmi e annullamento dell'handshake non richiedono importazioni dalla libreria di trasporto. I valori predefiniti dell'adattatore forniscono una policy comune; le opzioni definite sul target prevalgono su di essa.

```typescript
import { $ } from '@xec-sh/core';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const host = $.ssh({
  host: 'build.example.net',
  username: 'builder',
  agent,
  expectedHostFingerprint: 'SHA256:replace-with-an-independently-verified-pin',
  readyTimeout: 10_000,
});
await host`uname -s`;
```

Le identità del pool coprono la policy di connessione effettiva, inclusa l'identità di agent/callback e i vincoli sugli algoritmi. I file delle chiavi vengono letti prima dell'acquisizione, quindi i byte di una chiave ruotata non possono riutilizzare la connessione precedente. I socket forniti restano esclusivi. Un prestito annullato non può acquisire un socket già autenticato. I timeout dei comandi annullano il relativo canale; fallimenti ripetuti ritirano una connessione al termine degli altri utenti attivi. Il trust corrente dell'host viene rivalidato prima di ogni riutilizzo; revocare un agent o un'autorità non arresta retroattivamente le operazioni attive. Esegui il dispose di tali sessioni secondo la policy dell'applicazione.

## Trasporto proprietario e artefatti di rilascio {#transport-patches-and-release-artifacts}

Il protocollo e il ciclo di vita a basso livello appartengono a @xec-sh/ssh. Core delega a
tale pacchetto; le patch delle dipendenze solo a livello root, il bundling del trasporto e le copie speciali
prepack sono stati rimossi. Consulta [il confronto](../../ssh/comparison.md) per
la provenienza del codice sorgente, le correzioni specifiche e le modifiche intenzionali di compatibilità.

Il gate di rilascio SSH installa gli esatti archivi Core e SSH accettati per
la pubblicazione e ne verifica l'API pubblica, le dichiarazioni strict e il comportamento
con peer ostili. In un checkout di sviluppo, lo stesso comando può impacchettare una volta le
build esistenti. La preparazione del rilascio fornisce i propri file già impacchettati; l'accettazione
non li ricompila né li reimpacchetta. I controlli di rete sintetici usano loopback e
scadenze esterne, senza Docker né credenziali applicative funzionanti.

## Verifica e limiti {#verification-and-limits}

I test nativi del protocollo verificano crittografia, chiavi, framing dell'agent, rekeying,
crediti di canale e conferme SFTP. I test del ciclo di vita coprono callback
mancanti, annullamento, risposte perse, code limitate e percorsi del filesystem.
Le fixture di interoperabilità OpenSSH sono una suite separata; una fixture richiesta non
disponibile è un fallimento di configurazione, non un test superato.

Si tratta di verifiche specifiche per scenario, non della garanzia che ogni possibile difetto del protocollo
sia eliminato. La pubblicazione e l'attivazione nella flotta hanno confini separati di
evidenza e autorizzazione.

## Vedi anche {#see-also}

- [Libreria SSH](../../ssh/overview.md)
- [Trust e crittografia](../../ssh/security.md)
- [Confronto con ssh2](../../ssh/comparison.md)
