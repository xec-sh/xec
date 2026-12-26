---
sidebar_label: "Template Literal"
title: "API dei Template Literal"
description: "Separare la sintassi affidabile dei comandi dai dati degli argomenti, con contratti espliciti per shell e argv"
slug: "/it/docs/core/execution-engine/template-literals"
locale: "it"
canonicalId: "core/execution-engine/template-literals"
canonicalSha256: "d6e0c2ac207d8c37"
---

# API dei Template Literal {#template-literals-api}

Un tagged template separa il comando che hai scritto dai valori ricevuti a runtime.
Le parti letterali rappresentano sintassi di programma affidabile; i valori sostituiti
sono argomenti. Mantieni questo confine quando i valori provengono da un utente, dalla
configurazione, da un file, da un'API o da un altro comando.

```typescript
import { $ } from '@xec-sh/core';

const file = 'README.md';
const result = await $`wc -c -- ${file}`;
console.log(result.stdout);
```

Questo esempio usa strumenti POSIX. Scegli strumenti disponibili sul target di
esecuzione; l'interpolazione sicura non rende portabili la sintassi shell o i programmi.

## Utilizzo di base {#basic-usage}

Un template è un programma shell. Gli operatori nel testo letterale, come `|`, `&&` e
`>`, vengono interpretati dalla shell selezionata. Gli operatori all'interno di un valore
interpolato rimangono dati.

```typescript
import { $ } from '@xec-sh/core';

const value = 'text; with $(shell syntax)';
const result = await $`printf '%s\n' ${value}`;
console.log(result.stdout);
```

Usa un separatore `--` esplicito laddove il programma invocato lo supporti. L'escaping
impedisce che un valore diventi codice sorgente shell; non può impedire a un programma
di trattare un argomento come `--delete` alla stregua di un'opzione.

## Escaping automatico {#automatic-escaping}

Il quoting segue la shell di destinazione: parole POSIX tra apici singoli, stringhe
letterali di PowerShell o la codifica supportata da `cmd.exe`. La shell viene
selezionata tramite la configurazione dell'engine o del target, non dedotta
dall'argomento stesso.

**Confine di rilascio:** la gestione delle virgolette circostanti e le regole fail-closed
descritte di seguito sono correzioni introdotte in **Xec 0.13.0**, non nella versione
pubblicata 0.12.0. Nella 0.12.0, posiziona le sostituzioni scalari al di fuori delle
virgolette letterali; usa array di argomenti espliciti con `shell: false` quando sono
necessari dati arbitrari esatti.

In Xec 0.13.0 sono supportati anche i normali valori scalari tra virgolette in POSIX e
PowerShell. Non aggiungere virgolette semplicemente per fare l'escaping di un argomento:
lo fa già Xec.

```typescript
import { $ } from '@xec-sh/core';

const name = 'Engineer';
await $`printf '%s\n' ${name}`;
```

Le espansioni shell complesse, gli here-document, i letterali tra virgolette ANSI-C e
l'interpolazione dopo un carattere di escape o all'interno di un commento vengono
rifiutati quando un template contiene valori. Gli array racchiusi tra virgolette vengono
rifiutati perché una singola parola tra virgolette non può rappresentare più argomenti.
Risolvi un'operazione separatamente o usa uno script con array di argomenti espliciti;
non aggirare il rifiuto con `.raw` per input non attendibili.

L'espansione percentuale, l'espansione ritardata e le interruzioni di riga di `cmd.exe`
non possono essere neutralizzate in modo affidabile tramite quoting con `^` tra le
diverse modalità di invocazione. Il ramo `main` rafforzato rifiuta tali valori
interpolati e l'interpolazione all'interno di virgolette letterali di `cmd`. L'esecuzione
diretta tramite argv è il percorso appropriato. I byte NUL vengono rifiutati perché le
stringhe degli argomenti del sistema operativo non possono contenerli.

## Argomenti diretti senza shell {#direct-arguments-without-a-shell}

Usa l'oggetto comando pubblico quando disponi di un eseguibile e di un array di
argomenti:

```typescript
import { $ } from '@xec-sh/core';

const values = ['a b', '%PATH%', '$(not executed)', 'line1\nline2'];
const result = await $.execute({
  command: process.execPath,
  args: ['-e', 'console.log(JSON.stringify(process.argv.slice(1)))', '--', ...values],
  shell: false,
});
console.log(result.stdout);
```

Questo preserva i confini degli argomenti senza un parser shell. Il programma invocato
interpreta comunque le proprie opzioni e il proprio input; valida tale semantica
separatamente. Un adattatore remoto potrebbe dover codificare argv per il proprio
trasporto, quindi consulta il contratto del target anziché dare per scontato che ogni
protocollo remoto offra argv nativo.

## Tipi di dati e relativa gestione {#data-types-and-their-handling}

| Valore | Rappresentazione |
| --- | --- |
| Stringa | Un argomento sottoposto a escaping |
| Numero o booleano | Il relativo valore testuale |
| Array | Argomenti separati sottoposti a escaping; un array vuoto non contribuisce con alcun argomento |
| Oggetto semplice | Testo JSON come singolo argomento |
| `null` o `undefined` | Un argomento vuoto, preservandone la posizione |
| Promise/thenable | Attesa prima del rendering |
| Risultato di esecuzione | Il relativo output testuale rifilato |

Chiama una funzione per usarne il valore restituito; l'interpolazione di un riferimento a
funzione non la invoca. Evita oggetti non serializzabili come input dei comandi: gli
oggetti circolari possono ripiegare sulla propria rappresentazione testuale, che non
costituisce un contratto di dati utile.

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
await $`wc -c -- ${files}`;

const flags = process.env['VERBOSE'] === '1' ? ['--verbose'] : [];
await $`git status ${flags}`;
```

Non usare `undefined` per omettere un flag: contribuisce con un argomento vuoto.
Costruisci un array contenente gli argomenti effettivamente necessari.

## Promise e valori asincroni {#promises-and-async-values}

Il risultato restituito da un comando rimane un dato nell'operazione successiva:

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
await $`printf 'Revision: %s\n' ${revision}`;
```

I valori Promise vengono attesi prima dell'avvio del comando. La creazione di una Promise
di input può avviare del lavoro di per sé, quindi la pigrizia di un template non equivale
a un'anteprima priva di effetti collaterali di tutto il codice usato per costruirne gli
input.

## Modalità Raw - Senza escaping {#raw-mode---without-escaping}

`$.exec(command)` accetta una stringa di comando completa e affidabile. `$.raw` è un
tagged template che inserisce i valori alla lettera. Entrambi concedono deliberatamente
al proprio input l'autorità di programma shell.

```typescript
import { $ } from '@xec-sh/core';

// Static program source owned by this script.
const command = 'git status --short';
const result = await $.exec(command);
console.log(result.stdout);
```

Non costruire queste stringhe con parametri utente, risposte API, segreti o stdout di
comandi. Un file di configurazione locale non è automaticamente affidabile solo perché
si trova su disco. I comandi dei task YAML nel ramo `main` rafforzato usano lo stesso
confine letterale/dati di Core; non trasformano ogni valore risolto in codice sorgente
`.raw`.

## Lavorare con l'ambiente {#working-with-environment}

Passa l'ambiente esplicito tramite l'API dei comandi:

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node --version`.env({ NODE_ENV: 'test' });
console.log(result.stdout);
```

Usa il contratto environment/stdin del target per le credenziali e registra i segreti
per l'oscuramento diagnostico. L'escaping non è oscuramento: inserire un segreto in un
argomento può esporlo tramite i metadati del processo anche se la shell non può eseguirlo
come codice.

## Gestione degli errori nei Template Literal {#error-handling-in-template-literals}

Per impostazione predefinita, i comandi generano un rifiuto in caso di errore.
`.nothrow()` consente di ispezionare il risultato di un comando completato; controlla
`ok` o `exitCode`. Non trasforma la perdita del trasporto o la cancellazione non
confermata in un successo.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) console.log('Working tree has changes');
else if (!result.ok) throw new Error(`git diff failed: ${result.exitCode}`);
```

Attendi il comando il cui completamento è rilevante. Una conferma persa non prova che
un'operazione remota non abbia fatto nulla, e ripetere un comando richiede una decisione
specifica per quell'operazione.

## Debug dei Template Literal {#debugging-template-literals}

La modalità verbose e gli eventi `command:start` descrivono l'esecuzione. Non sono API
di dry-run. `ProcessPromise.toString()` non espone un piano di comando risolto. Per
un'automazione revisionabile, separa la validazione pura di input/piani dall'esecuzione
e mantieni i provider con effetti collaterali fuori dai percorsi di anteprima.

## Vedi anche {#see-also}

- [Configurazione della shell locale](../../targets/local/shell-config.md)
- [Script portatili](../../introduction/portable-scripts.md)
- [Contratto di valori e anteprima dei task](../../configuration/tasks/overview.md)
- [Errori di esecuzione](./features/error-handling.md)
