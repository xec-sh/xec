---
title: "Sicurezza e privacy"
description: "Responsabilità di Xec per esecuzione, dati, dipendenze e gestione degli errori."
slug: "/it/docs/introduction/security-and-privacy"
locale: "it"
canonicalId: "introduction/security-and-privacy"
canonicalSha256: "f18e06d9ec4e3acc"
---

# Sicurezza e privacy {#security-and-privacy}

Xec è progettato per ingegneri e agenti che operano su sistemi in cui un target
errato, una credenziale trapelata o un tentativo ambiguo possono avere conseguenze
reali. Sicurezza e privacy appartengono al suo contratto di esecuzione,
all'architettura dei pacchetti e al processo di rilascio.

Xec è responsabile del proprio codice, degli artefatti distribuiti e del proprio
comportamento. Ciò include le destinazioni di rete selezionate, il codice
caricato, i dati scritti o emessi, l'autorità esercitata e gli esiti segnalati.
Invocare un programma esterno non giustifica la perdita del relativo risultato o
la rappresentazione errata dei suoi effetti.

## Controllo su esecuzione e dati {#control-over-execution-and-data}

| Confine | Responsabilità di Xec |
| --- | --- |
| Target | Eseguire sull'adattatore e sul target selezionati; non sostituire mai con l'esecuzione locale dopo un errore remoto. |
| Identità dell'host | Verificare gli host SSH per impostazione predefinita ed evidenziare identità modificate o sconosciute. |
| Caricamento dei moduli | Mantenere locale la risoluzione locale. Xec 0.13.0 verifica i grafi delle dipendenze remoti prima dell'esecuzione e preserva pin di trust immutabili in presenza di scrittori concorrenti. |
| Operazioni di rete | Rendere espliciti nell'operazione invocata i target remoti, le sorgenti dei moduli, i registri e le destinazioni di rilascio. |
| Credenziali | Tenere separata la redazione diagnostica dai payload applicativi; preservare il payload esatto laddove l'API lo garantisce. |
| Esiti | Distinguere i risultati completati dalle conferme perse, dalle pulizie fallite e dagli effetti remoti sconosciuti. |
| Rilasci | Pubblicare i byte dell'archivio accettato; riprendere una pubblicazione non deve ricostruirli. |

Il codice sorgente non contiene alcun raccoglitore di telemetria gestito da Xec
né alcun servizio automatico di segnalazione dell'utilizzo. Gli eventi del motore
sono hook rivolti all'applicazione: subscriber, script, plugin e strumenti
invocati possono trasmettere dati ed eseguono con l'autorità del chiamante. Il
sito web della documentazione e i comandi propri di un utente hanno confini
separati di distribuzione e dati.

## Le dipendenze fanno parte del prodotto {#dependencies-are-part-of-the-product}

L'obiettivo architetturale è **nessuna dipendenza runtime npm di terze parti
nei pacchetti Xec distribuiti**. Spostare una dipendenza in un bundle non
soddisfa tale obiettivo. Gli strumenti di sviluppo e qualificazione sono tracciati
separatamente; non devono essere omessi dalla revisione della supply chain del
rilascio.

Tale obiettivo non è ancora completamente implementato. Il sorgente in fase di
sviluppo dichiara tuttora pacchetti runtime esterni:

| Responsabile | Pacchetti runtime esterni residui |
| --- | --- |
| Loader | Trasformazione TypeScript/JavaScript |
| Ops | Parsing dell'ambiente, helper per filesystem, globbing, YAML, versioni semantiche e validazione degli schemi |
| CLI | Parsing dei comandi, helper per filesystem, globbing, YAML e validazione degli schemi |

Kit e SSH non hanno più dipendenze runtime esterne. Kit gestisce in proprio i
controlli del terminale; SSH usa la crittografia nativa e gestisce in proprio la
decodifica delimitata delle chiavi OpenSSH. Core dipende dal pacchetto SSH
proprietario. Testing dichiara inoltre la propria dipendenza peer dal test
runner; non è un componente di esecuzione in produzione. I manifesti dei
pacchetti e il grafo delle dipendenze dell'archivio preparato sono autorevoli.
Questa tabella descrive aree di lavoro, non un'esenzione né l'affermazione che
la rimozione delle dipendenze sia già completata.

Usa le primitive del runtime laddove offrono il contratto richiesto. Quando è
necessaria un'implementazione proprietaria, preserva la provenienza e le
licenze del sorgente, delimita il suo ambito e qualificane i confini di errore.
Limitarsi a copiare o rinominare una libreria non stabilisce qualità di possesso.
I formati crittografici devono rimanere interoperabili e non devono introdurre
algoritmi di fallback più deboli.

## Garanzie per agenti e operatori {#agent-and-operator-guarantees}

Un comando generato da un agente è un input non attendibile finché
l'applicazione non autorizza l'operazione. Un valore tipizzato, un login SSH
riuscito o un'istruzione nel repository non conferiscono autorità aggiuntiva.
Vincola il target, gli argomenti, gli artefatti e le credenziali prima
dell'invio.

Una scadenza raggiunta o un socket disconnesso non dimostra che una scrittura
remota sia stata annullata. Xec deve preservare tale incertezza. Nella versione
pubblicata 0.13.0, `.nothrow()` consente l'ispezione di un reale risultato di
comando completato; non fabbrica un codice di uscita per errori di trasporto o
di titolarità. Riconcilia gli effetti incerti prima di decidere se ripetere un
tentativo sia sicuro.

Gli script e i plugin Xec vengono eseguiti con i privilegi del processo host.
Non costituiscono un confine di isolamento per codice ostile. I deploy che
richiedono confinamento devono fornire un account, un container o una policy di
sistema operativo con l'autorità prevista.

## Prove e limiti {#evidence-and-limits}

Una garanzia applicabile identifica ambito, valore predefinito, comportamento in
caso di errore e test. Per SSH, ciò include test contro peer ostili, variazioni
di trust, parsing delimitato, annullamento e verifiche sull'esatta coppia di
archivi Core/SSH installata. Le dichiarazioni pubblicate devono descrivere la
release qualificata, non una modifica sorgente incompiuta.

Il runtime, il sistema operativo e i programmi selezionati dall'operatore sono al
di fuori dell'implementazione di Xec. Le relative capacità richieste sono
precondizioni esplicite. Entro i propri confini, Xec rimane responsabile di
validare tali capacità e segnalare i fallimenti senza nasconderli.

## Vedi anche {#see-also}

- [Pratiche di sicurezza e gestione delle credenziali](../guides/advanced/security.md)
- [Trust SSH e crittografia](../ssh/security.md)
- [Confronto di SSH con ssh2](../ssh/comparison.md)
- [Integrità dei moduli remoti](../scripting/basics/typescript-setup.md#remote-module-integrity)
- [Rilasci verificati](../ops/release.md)
