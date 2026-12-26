---
sidebar_position: 3
sidebar_label: "Filosofia"
title: "Filosofia e principi di progettazione"
description: "Decidi cosa appartiene a un test, a un task o a un comando e come gestire gli errori di esecuzione."
slug: "/it/docs/introduction/philosophy"
locale: "it"
canonicalId: "introduction/philosophy"
canonicalSha256: "37defeb11d789f73"
---

# Filosofia e principi di progettazione {#philosophy--design-principles}

Un negozio accetta campioni gratuiti ma rifiuta i centesimi frazionari. Dove dovrebbe
risiedere questa regola? Mettila nel test del catalogo. Dai al test un nome stabile
con un task Xec. Sviluppatori e CI possono ora eseguire `xec run check` senza
reimplementare la regola.

## Filosofia di base {#core-philosophy}

### Scrivi una volta, esegui ovunque {#write-once-execute-anywhere}

Xec fornisce ai comandi locali, SSH, Docker e Kubernetes un'API di esecuzione
comune. È comunque il target a determinare quali programmi, file e permessi sono
disponibili. Per riprodurre un risultato, porta gli stessi input e strumenti in ogni
destinazione.

## Principi di progettazione {#design-principles}

### 1. Inizia in piccolo {#1-simplicity-without-sacrifice}

Un task con nome dotato di un solo `command` è sufficiente per eseguire un test. Introduci
TypeScript quando l'azione successiva dipende dal risultato.

### 2. Mantieni i dati separati dai comandi {#2-safety-by-default}

Usa un array di argomenti per valori come i nomi dei file. Controlla quali file
il chiamante può selezionare prima di passarli a un programma.

### 3. Componi gli strumenti esistenti {#3-composability}

Lascia che il test runner riporti le asserzioni e lo strumento di build ordini i pacchetti.
Xec coordina le operazioni che attraversano questi confini.

### 4. Rendi le esecuzioni riproducibili {#4-predictable-behavior}

Esegui il commit di task, test e lockfile insieme. Documenta la directory di
lavoro e il runtime richiesto.

### 5. Rendi chiaro il passo successivo {#5-developer-ergonomics}

Indica la regola non rispettata e l'elemento interessato. “Prezzo non valido per tazza” dice
all'editor del catalogo esattamente dove guardare.

### 6. Aggiungi capacità quando necessario {#6-progressive-enhancement}

Aggiungi un parametro al task quando il negozio guadagna un secondo catalogo. Aggiungi un
[comando personalizzato](../commands/custom/creating-commands.md) quando i chiamanti
hanno bisogno dei propri flag e della guida dedicata.

### 7. Fermati sugli errori obbligatori {#7-fail-fast-fail-clearly}

Un controllo del catalogo fallito deve impedire la pubblicazione. Un report opzionale
può avere una policy diversa. Rendi questa scelta visibile al sito di chiamata.

### 8. Pulisci le risorse possedute {#8-resource-management}

Registra la pulizia quando acquisisci una risorsa. Chiudi un engine di tua proprietà
dopo che i suoi comandi si sono conclusi. Lascia al proprio proprietario un engine condiviso.

### 9. Riutilizza l'interfaccia pubblica {#9-extensibility}

Usa [Kit](../kit/index.md) per un selettore da terminale e
[Ops](../ops/pipeline.md) per i passaggi dipendenti. Mantieni le scelte specifiche
del progetto all'interno del progetto.

### 10. Misura prima di aggiungere concorrenza {#10-performance-consciousness}

Cronometra i singoli controlli. Esegui insieme controlli indipendenti solo quando
dispongono di memoria sufficiente e percorsi di output separati.

## Il metodo Xec {#the-xec-way}

### Scegli l'eseguibile {#think-in-commands-not-apis}

La [prima automazione](../guides/automation/first-automation.md) usa un
task. Quando un'applicazione Node esistente deve eseguire quello stesso test,
può chiamare direttamente Core. Questo esempio autonomo viene eseguito dalla root del
progetto con `@xec-sh/core` installato.

```typescript
import { $ } from '@xec-sh/core';

try {
  const result = await $.execute({
    command: process.execPath,
    args: ['--test', 'test/catalog.test.mjs'],
    shell: false,
  });
  process.stdout.write(result.stdout);
} finally {
  await $.dispose();
}
```

### Componi un'operazione alla volta {#compose-dont-complicate}

L'esempio usa l'eseguibile Node corrente e lo stesso file di test.
La regola di business ha un'unica implementazione.

### Conosci i valori predefiniti {#trust-the-defaults}

Un codice di uscita diverso da zero rifiuta il comando per impostazione predefinita. Lascia che quel rifiuto
si propaghi quando il chiamante richiede il successo.

### Gestisci le uscite attese {#handle-errors-explicitly}

Se uno strumento documenta uno stato diverso da zero come risposta attesa, usa
`.nothrow()` e ispeziona il risultato. Gestisci gli altri errori separatamente.
Vedi [gestione degli errori](../core/execution-engine/features/error-handling.md).

### Controlla tipi e comportamento {#leverage-type-safety}

TypeScript può verificare le opzioni che passi a Core. Esegui il comando
contro un errore noto per testare la policy che hai costruito attorno ad esso.

## Errori comuni {#anti-patterns-to-avoid}

### Dare lo stesso lavoro a due strumenti {#dont-fight-the-abstraction}

Se la CI ripete i comandi di un task, una correzione locale può lasciare indietro la CI.
Fai in modo che la CI invochi direttamente il task.

### Perdere un errore {#dont-ignore-errors}

Un blocco catch che registra il messaggio e ritorna può lasciar proseguire un rilascio dopo
un controllo fallito. Preserva l'errore quando aggiungi contesto.

### Avviare la pulizia troppo presto {#dont-assume-synchronous-behavior}

Una promise rifiutata può lasciare altro lavoro in esecuzione. Attendi che ogni writer
abbia terminato prima di eliminarne lo spazio di lavoro.

### Fidarsi di input arbitrari {#dont-bypass-security-features}

Un programma può trattare un nome di file che inizia con `-` come un'opzione anche
quando non viene eseguita alcuna shell. Valida gli input e usa un delimitatore di fine opzioni
dove l'eseguibile lo supporta.

## Conclusione {#conclusion}

Inizia con un [controllo funzionante](../guides/automation/first-automation.md).
Usa la [guida ai workflow](../guides/automation/workflow-design.md) per
decidere quando aggiungere un target, un grafo di build o un passaggio di deployment.
