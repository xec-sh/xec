---
title: "Confronto con ssh2"
description: "Un confronto basato su evidenze tra @xec-sh/ssh e ssh2 1.17.0, inclusi fix di sicurezza, modifiche alle API e limiti intenzionali."
slug: "/it/docs/ssh/comparison"
locale: "it"
canonicalId: "ssh/comparison"
canonicalSha256: "9d5d07f6483f149a"
---

# Confronto con ssh2 {#compared-with-ssh2}

`@xec-sh/ssh` deriva la propria implementazione privata di rete da
[ssh2 1.17.0](https://github.com/mscdex/ssh2/tree/v1.17.0).
Combina tale derivazione di protocollo con i meccanismi di connessione, trust, streaming e
ownership precedentemente mantenuti all'interno di Xec Core. Il client ad alto livello conserva inoltre
l'attribuzione MIT per la sua [derivazione da node-ssh](https://github.com/steelbrain/node-ssh).

Il confronto seguente riguarda quella release upstream fissata e il sorgente in sviluppo
0.13.0 di Xec. Non afferma che l'upstream sia abbandonato, che ogni commit
upstream successivo presenti gli stessi difetti o che Xec sia un sostituto drop-in.
[PROVENANCE.json](https://github.com/xec-sh/xec/blob/main/packages/ssh/PROVENANCE.json)
registra il sorgente e la genealogia delle patch revisionate; gli avvisi upstream rimangono nel pacchetto.

## Differenze architetturali {#architectural-differences}

| Aspetto | ssh2 1.17.0 | @xec-sh/ssh |
| --- | --- | --- |
| Ambito | Client, server e agent helper | Connessioni client, canali, SFTP, pooling e forwarding |
| API pubblica | API di trasporto basata su eventi/callback; dichiarazioni TypeScript esterne | ESM, contratti TypeScript proprietari, operazioni a Promise e stream tipizzati |
| Trust dell'host | Il chiamante fornisce la policy di verifica | `known_hosts` rigoroso per impostazione predefinita; pin esplicito o verificatore personalizzato |
| Connessioni | Il chiamante gestisce riutilizzo e dismissione | Lease, prenotazioni di capacità, trust corrente e identità della chiave |
| Effetti remoti | L'applicazione interpreta gli eventi di trasporto | Esiti incerti espliciti; nessuna ripetizione automatica dei comandi |
| Distribuzione crittografica | Binding nativi opzionali e percorsi JavaScript | Crittografia del runtime; derivazione chiavi OpenSSH proprietaria; nessun addon o build di installazione |
| Algoritmi | Include algoritmi di compatibilità e compressione | Policy ristretta verificata per capacità; vedi [negoziazione](./security.md#negotiation) |
| Integrazione | I consumer costruiscono il proprio livello di ownership | Core delega la meccanica SSH allo stesso pacchetto standalone |

Upstream fornisce già multiplexing SSH reale, PTY, SFTP, forwarding e
backpressure. Tali capacità sono ereditate e adattate, non invenzioni di
questo fork. Il cambiamento riguarda la loro ownership, la policy supportata, il contratto pubblico e
la qualificazione. Vedi l'[API](https://github.com/mscdex/ssh2/tree/v1.17.0#api) upstream
e l'[implementazione crittografica](https://github.com/mscdex/ssh2/blob/v1.17.0/lib/protocol/crypto.js).

## Fix concreti e verifiche {#concrete-fixes-and-checks}

I casi seguenti dispongono di oracoli di regressione specifici. Una segnalazione upstream è
contesto; una verifica superata deve esercitare l'implementazione effettiva del candidato.

| Confine | Problema affrontato | Comportamento richiesto |
| --- | --- | --- |
| Apertura del canale | Una dimensione del pacchetto pari a zero può impedire l'avanzamento dell'invio ([1504](https://github.com/mscdex/ssh2/issues/1504)) | Rifiuta i parametri di canale non validi del peer |
| Credito di ricezione | Dati in eccesso possono portare la finestra in negativo ([1505](https://github.com/mscdex/ssh2/issues/1505)) | Rifiuta i byte in eccesso prima della consegna; preserva il credito valido |
| Credito di invio | La regolazione della finestra può andare in overflow rispetto all'intervallo del protocollo | Rifiuta l'overflow; non gonfiare il credito utilizzabile |
| Scritture parcheggiate | La chiusura di un canale può lasciare irrisolto uno scrittore in coda ([1509](https://github.com/mscdex/ssh2/pull/1509)) | Risolve le scritture possedute alla chiusura terminale |
| Cifratura dei pacchetti | Scritture annidate possono riutilizzare uno stato di nonce mutabile ([1523](https://github.com/mscdex/ssh2/pull/1523)) | Riserva lo stato nonce/contatore prima dei callback |
| Chiusura SFTP | La chiusura avviata dal server può mancare di conferma ([1522](https://github.com/mscdex/ssh2/issues/1522)) | Risponde una volta e risolve le operazioni pendenti |
| Stream SFTP | OPEN/CLOSE pendenti e annullamento possono lasciare gli handle irrisolti | Preserva la conferma e la proprietà della pulizia |
| Trust dell'host | Decisioni memorizzate nella cache, voci revocate e race al primo utilizzo | Osserva la revoca corrente; serializza e conferma le scritture al primo utilizzo |
| Pattern dell'host | Espressioni regolari con backtracking possono monopolizzare la CPU | Corrispondenza wildcard limitata |
| Decodifica delle chiavi | Testo in formato PEM può essere scambiato per una chiave valida | Decodifica e valida il materiale effettivo della chiave |
| Firma tramite agent | Frame sovradimensionati o algoritmi restituiti non corrispondenti | Limita l'input e valida il contratto della firma |
| Invio comandi | Il completamento perso può essere scambiato per un fallimento sicuro | Segnala l'esito sconosciuto e vieta la ripetizione alla cieca |

Non tutte le righe sono difetti upstream. Il trust dell'host, i lease delle connessioni, l'accesso ai file delle chiavi
e la classificazione degli esiti correggono o consolidano anche il precedente wrapper di Xec.
Questa distinzione è importante quando si valutano sia la provenienza che l'impatto.

## Modifiche intenzionali alla compatibilità {#intentional-compatibility-changes}

Il pacchetto non dispone di `Server`, `HTTPAgent`, `HTTPSAgent`, bridge Pageant o
bridge Cygwin pubblici. Non mantiene vecchi rami di compatibilità Node, PuTTY PPK,
firme SHA1, DSA, CBC/RC4 o compressione. Non esiste alcun percorso di importazione pubblico verso
il motore di protocollo.

Alcuni file privati di protocollo upstream rimangono in JavaScript; le dichiarazioni dell'API pubblica
sono mantenute in TypeScript. Il pacchetto non è descritto come una riscrittura completa
in TypeScript. Non ha dipendenze npm esterne a runtime. Le firme
IEEE-P1363 native eliminano la dipendenza ASN.1; l'implementazione OpenSSH bcrypt mirata e attribuita
utilizza SHA512 nativo invece di TweetNaCl. Il sorgente ereditato
rimane documentato nei file di licenza e provenienza.

Un server che richiede un algoritmo rimosso fallisce la negoziazione. Correggi la policy di quel server
oppure seleziona un altro client esplicitamente approvato; non esiste alcun fallback silenzioso di
compatibilità.

## Migrazione di un'applicazione {#migrating-an-application}

| Utilizzo precedente | API attuale |
| --- | --- |
| `new ssh2.Client()` e callback `ready` | `await new SSHClient().connect(config)` |
| `NodeSSH` di Xec da `@xec-sh/core/ssh` | `SSHClient` da `@xec-sh/ssh` |
| `execCommand(command)` | `exec(command, options)` |
| `cwd` a basso livello o concatenazione di argv | Core `$.ssh(target).cd(path)` e template taggati |
| Handle di trasporto grezzo | Metodi tipizzati per canali/sottosistemi/forwarding |
| Mappa di connessioni per applicazione | `SSHConnectionPool` e lease espliciti |
| Patch pnpm solo nella root | Sorgente proprietario e normale archivio SSH pubblicato |
| Successo dedotto dopo la disconnessione | Ispeziona l'esito, riconcilia lo stato remoto, poi decidi |

I verificatori di host personalizzati ricevono i byte grezzi della chiave e restituiscono un booleano o una Promise.
La selezione dell'hash e gli overload di callback di trasporto sono stati rimossi. Non effettuare il porting di
`hostVerifier: () => true` per comodità: predisponi gli host noti oppure un
pin verificato in modo indipendente.

Non viene dichiarata alcuna superiorità di throughput o avvio senza misurazioni
comparabili. Meno livelli di ownership e nessuna build nativa di installazione sono
modifiche strutturali; la latenza effettiva dipende dal runtime, dal server e dal carico di lavoro.

## Confini di verifica {#verification-boundaries}

Il sorgente include test nativi di crittografia/chiavi/agent/protocollo, una fixture server ssh2
indipendente, regressioni di connessione e annullamento e un gate per consumer impacchettato.
Quest'ultimo deve installare gli esatti archivi Core e SSH in fase di rilascio,
anziché reimpacchettare una variante non qualificata.

I controlli di interoperabilità del runtime e i test sul sorgente non sostituiscono la CI su Linux/Windows
o l'accettazione sugli artefatti installati. Un gate di rilascio superato qualifica quei
precisi byte e scenari, non ogni possibile peer o un parco macchine di produzione.

## Vedi anche {#see-also}

- [Libreria SSH](./overview.md)
- [Trust e crittografia](./security.md)
- [Canali e file](./channels-and-files.md)
- [Release verificate](../ops/release.md)
