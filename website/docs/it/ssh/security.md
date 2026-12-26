---
title: "Trust e crittografia SSH"
description: "Comprendere l'autenticazione dell'host, gli algoritmi nativi, la decodifica limitata delle chiavi e i limiti della pulizia locale."
slug: "/it/docs/ssh/security"
locale: "it"
canonicalId: "ssh/security"
canonicalSha256: "86b0473980dfb158"
---

# Trust e crittografia SSH {#ssh-trust-and-cryptography}

La cifratura SSH autentica un server solo quando la sua chiave viene verificata
rispetto a una fonte attendibile. Il client adotta per impostazione predefinita
una verifica rigorosa dell'host; la connessione a un server sconosciuto genera un
errore.

Questa pagina descrive l'implementazione pubblicata nella versione 0.13.0. È un
contratto tecnico e una guida per la revisione, non una dichiarazione di
certificazione di sicurezza indipendente.

## Trust dell'host {#host-trust}

| Policy | Comportamento |
| --- | --- |
| `strict`, predefinita | Richiede una chiave attendibile corrispondente già esistente |
| `accept-new` | Registra una chiave precedentemente sconosciuta; rifiuta una chiave modificata o revocata |
| `off` | Disabilita esplicitamente l'autenticazione dell'host |
| `expectedHostFingerprint` | Richiede un pin SHA256 verificato in modo indipendente |
| `hostVerifier` | Delega la decisione a un verificatore esplicito booleano/Promise |

Un pin e un verificatore personalizzato non possono essere combinati. Ciascuno
dei due sostituisce la decisione di `known_hosts` per quella connessione e non
consulta inoltre tale file per verificare eventuali revoche. Un verificatore
personalizzato deve restituire esattamente `true` per accettare la chiave.
Considera `accept-new` come fiducia al primo utilizzo, non come verifica
indipendente. Né una connessione riuscita né `SSHClient.probeHostKey` stabiliscono
l'autenticità di un'impronta osservata. `off` è appropriato esclusivamente per
fixture monouso intenzionalmente non autenticate.

Il file di trust predefinito è `~/.ssh/known_hosts`; imposta `knownHostsPath`
per utilizzare un file di proprietà dell'applicazione. Vengono riconosciute le
voci host OpenSSH in chiaro e sottoposte a hash, i pattern di hostname, le
negazioni e le voci `@revoked`. La revoca prevale su qualsiasi voce di
autorizzazione altrimenti corrispondente. I nomi host DNS vengono confrontati
senza distinzione tra maiuscole e minuscole. I certificati host e
`@cert-authority` non sono considerati attendibili implicitamente.

Ogni verifica legge il file corrente. Un pool rivalida una connessione prima di
un nuovo lease. Modificare il trust non termina da remoto le operazioni
esistenti; l'applicazione deve decidere come dismettere le sessioni già attive.

### Scritture al primo utilizzo {#first-use-writes}

Un writer `accept-new` acquisisce `<knownHostsPath>.xec-lock`, rilegge il file
di trust, aggiunge in coda la propria decisione e sincronizza il file. Gli altri
verificatori rifiutano il trust mentre tale aggiornamento è attivo o irrisolto.
Un risultato perso di scrittura, sincronizzazione o chiusura mantiene il lock e
segnala `EHOSTKEYSTORE`; nessuna euristica basata su TTL o PID lo sottrae.

Conserva il file irrisolto e il lock come prova diagnostica. Un percorso di
ripristino sicuro consiste nel preparare un file di trust separato con chiavi
verificate in modo indipendente, quindi selezionarlo esplicitamente tramite
`knownHostsPath`. Riutilizzare il file originale richiede di accertare che il
relativo writer si sia arrestato e di riconciliare la voce incerta prima di
rilasciare esattamente quel lock. La libreria non dispone di alcuna API
automatica di sblocco o riconciliazione. Altro software che scrive sullo stesso
file deve essere coordinato separatamente; il lock di Xec non è una transazione
a livello di intero filesystem.

## Chiavi e firma {#keys-and-signing}

Le chiavi private vengono decodificate, non accettate solo perché il loro testo
somiglia a un formato PEM. Il parsing asimmetrico PEM, la firma e la verifica
utilizzano la crittografia nativa `KeyObject`. Gli input pubblici accettano PEM
non cifrati, contenitori di chiavi private OpenSSH, righe di chiavi pubbliche
OpenSSH e blob binari di chiavi pubbliche SSH; un input DER arbitrario non è un
formato di chiave supportato. I contenitori OpenSSH hanno lunghezze dei campi
limitate e una sola chiave privata; le parti pubblica e privata devono
corrispondere.

PKCS8 cifrato e PEM cifrato legacy vengono rifiutati prima del parsing nativo
della chiave: il lavoro della KDF incorporata non è limitato dall'API di runtime.
Usa un contenitore OpenSSH cifrato entro i limiti indicati di seguito oppure un
agente SSH che gestisce lo sblocco della chiave. PEM accetta una sola busta
corrispondente di chiave pubblica/privata e non inoltra mai una passphrase al
parsing nativo. Rietichettare dati cifrati non abilita la decifratura nativa. La
stessa policy si applica alla validazione, ai file di chiave e
all'autenticazione, inclusi gli handler di autenticazione personalizzati.

Le chiavi supportate sono Ed25519, RSA da 2048–8192 bit ed ECDSA
P-256/P-384/P-521. L'input della chiave è limitato a 1 MiB. I contenitori OpenSSH
cifrati limitano inoltre passphrase, salt e iterazioni bcrypt: rispettivamente
1024 byte, 16–64 byte e al massimo 64 round. Le chiavi al di fuori di questi
limiti falliscono esplicitamente. La derivazione della chiave bcrypt OpenSSH
utilizza un'implementazione proprietaria con attribuzione, basata su SHA512
nativo e vettori di test pubblicati: la crittografia nativa di runtime non
espone quella primitiva del contenitore. Non viene caricato alcun pacchetto
crittografico esterno né alcuna implementazione SHA in JavaScript.

La firma e la verifica ECDSA utilizzano firme native IEEE-P1363. I metodi
`sign`/`verify` di una chiave analizzata usano `r || s` a lunghezza fissa: 64, 96
o 132 byte per P-256, P-384 o P-521. Il protocollo li converte una sola volta
da/verso interi SSH canonici. Le risposte dell'agente utilizzano il formato wire
SSH dichiarato; il client non deduce il formato dal primo byte della firma.

I socket dell'agente e il contratto tipizzato `SSHAgent` supportano la firma
esterna. Il client socket integrato limita i frame a 1 MiB, le identità a 256 e
ciascuna richiesta socket a dieci secondi; l'algoritmo di firma restituito deve
corrispondere alla richiesta. `SSHAgent` è un'interfaccia di callback implementata
dall'applicazione, non un costruttore pubblico. I firmatari personalizzati sono
responsabili delle proprie callback e della policy di hash richiesta;
l'inoltro dell'agente richiede inoltre la loro implementazione opzionale di
`getStream`. I bridge Pageant/Cygwin e il parsing PuTTY PPK non fanno parte di
questo client. Un controllo in stile POSIX su Windows non può dimostrare la
sicurezza delle ACL; `checkKeyFilePermissions` segnala tale limitazione.

## Negoziazione {#negotiation}

| Livello | Policy |
| --- | --- |
| Scambio chiavi | Curve25519-SHA256; ECDH P-256/P-384/P-521; DH fisso group14-SHA256/group16-SHA512 quando disponibile |
| Firme dell'host | Ed25519, ECDSA e RSA-SHA256/SHA512 |
| Cifratura dei pacchetti | AES-128-GCM e AES-256-GCM |
| Cifratura opzionale dei pacchetti | OpenSSH ChaCha20-Poly1305 solo dopo verifica delle capacità native e known-answer test |
| Compressione | `none` |

Il client non propone firme SHA1, DSA, CBC, RC4, AES-CTR negoziato o
compressione zlib. AES-CTR può comunque essere utilizzato per decodificare un
contenitore di chiavi cifrato; non viene proposto come cifrario di trasporto. Le
voci `known_hosts` OpenSSH sottoposte a hash utilizzano il formato HMAC-SHA1
specificato per la ricerca locale degli hostname, non come firma di rete.

OpenSSH ChaCha20-Poly1305 adotta regole di framing e nonce diverse rispetto a
IETF ChaCha20-Poly1305. L'implementazione richiede ChaCha20 e Poly1305 nativi
raw; non sostituisce l'API AEAD IETF né ricorre a un fallback crittografico in
JavaScript. La disponibilità varia quindi in base al runtime. AES-GCM rimane il
percorso comune.

I pacchetti vengono autenticati prima della consegna. I contatori vengono
riservati prima che le callback possano causare scritture annidate. Le finestre
di ricezione, le dimensioni dei pacchetti dei canali e le code di rekey sono
limitate. Il client esegue il rekeying basato sulla durata e termina entro la
scadenza un rekey non confermato.

## Ambito delle garanzie {#scope-of-the-guarantees}

La cifratura non rende attendibile l'output remoto né ne autorizza l'uso come
comando, percorso o decisione di deployment. Applica l'autorizzazione
nell'applicazione consumatrice. Le conferme SFTP non forniscono una transazione
multi-file. La perdita del trasporto non dimostra che un comando o una
scrittura siano stati annullati.

I test di regressione del protocollo nativo e i test con peer indipendenti
verificano i percorsi supportati. Non dimostrano che ogni peer, provider FIPS,
sistema operativo o input ostile sia sicuro. Il [confronto](./comparison.md)
distingue tra funzionalità ereditate, nuove policy, compatibilità rimosse e
controlli di regressione concreti.

## Vedi anche {#see-also}

- [Connessioni e guasti](./connections.md)
- [Confronto con ssh2](./comparison.md)
- [Crittografia Node.js](https://nodejs.org/api/crypto.html)
- [Estensioni del protocollo OpenSSH](https://www.openssh.com/specs.html)
