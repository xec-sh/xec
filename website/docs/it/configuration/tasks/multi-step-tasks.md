---
title: "Task multi-step"
description: "Componi task con ordinamento prevedibile, parallelismo limitato, pulizia esplicita e risultati sui fallimenti"
slug: "/it/docs/configuration/tasks/multi-step-tasks"
locale: "it"
canonicalId: "configuration/tasks/multi-step-tasks"
canonicalSha256: "deaf81ff55532efd"
---

# Task multi-step {#multi-step-tasks}

Una pipeline coordina comandi che appartengono a una singola operazione. Può
interrompere il lavoro in coda dopo un fallimento ed eseguire una pulizia
esplicita. Non fornisce una transazione durevole, un rollback automatico dei
servizi né una consegna exactly-once.

Il contratto di esecuzione corretto riportato di seguito è disponibile in
**Xec 0.13.0**. La versione pubblicata 0.12.0 perde alcuni valori predefiniti
ereditati e può saltare `alwaysRun` dopo un fail-fast; vedi il
[confine di versione](./overview.md#version-boundary).

## Struttura base multi-step {#basic-multi-step-structure}

```yaml
version: "1.0"
tasks:
  check:
    description: Validate this package
    timeout: 2m
    steps:
      - name: Type-check
        command: pnpm typecheck
      - name: Test
        command: pnpm test
```

Per impostazione predefinita gli step vengono eseguiti in sequenza. Il comando
successivo parte solo dopo che il comando precedente è terminato. `timeout` si
applica a ciascun comando, non all'intera pipeline.

## Tipi di step {#step-types}

Uno step sceglie esattamente uno tra `command`, `task` o `script`:

```yaml
version: "1.0"
tasks:
  types:
    command: pnpm typecheck
  check:
    steps:
      - name: Reuse the type check
        task: types
      - name: Test
        command: pnpm test
      - name: Write the report
        script: .xec/scripts/report.ts
        args: [--format, json]
```

Il file del report è uno script di proprietà del progetto. I task annidati
ereditano i parametri e poi applicano i propri valori predefiniti per i valori
mancanti. Parametri obbligatori mancanti, cicli e annidamenti oltre dieci task
falliscono in modo esplicito. Gli argomenti degli script sono stringhe passate
tramite il contesto script di Xec; un task annidato riceve parametri, non `args`.

## Ambito di esecuzione {#execution-scope}

Il target, l'ambiente, la directory di lavoro e il timeout dei comandi del task
contenitore fluiscono negli step e nei task annidati. `step.target` seleziona un
target diverso per quello step; `step.env` sovrascrive l'ambiente del task e
l'ambiente del chiamante ha la priorità massima. Uno step non definisce un
proprio `workdir` né un proprio `timeout`. Anche le opzioni ereditate dal
chiamante hanno la precedenza sui valori predefiniti di un task annidato. Usa un
task di primo livello separato o un handle di esecuzione TypeScript esplicito
quando è necessario un ambito distinto.

`step.targets` supporta il fan-out limitato dei comandi. Non può essere combinato
con un singolo target, uno step script o task annidato, né con gestori di
ripristino a oggetto. Componi task separati per singolo target quando il
ripristino dipende dalla macchina che ha fallito.

## Esecuzione condizionale {#conditional-execution}

```yaml
version: "1.0"
tasks:
  check:
    params:
      - name: tests
        type: boolean
        default: true
    steps:
      - command: pnpm typecheck
      - command: pnpm test
        when: '${params.tests} == true'
```

Una condizione può essere un booleano, un numero o una stringa di espressione;
lo zero numerico equivale a falso. Una condizione falsa registra uno step
saltato. Un'espressione malformata o un valore non risolto costituiscono un
errore, non uno skip riuscito. Le condizioni usano il valutatore di espressioni
della configurazione; non eseguono codice JavaScript arbitrario né comandi di
shell.

## Output registrato {#registered-output}

```yaml
version: "1.0"
tasks:
  revision:
    steps:
      - command: git rev-parse --short HEAD
        register: revision
      - command: printf 'Revision: %s\n' ${vars.revision}
```

`register` memorizza lo stdout privato degli spazi iniziali e finali in `vars`
per gli step sequenziali successivi. Non è un parser JSON né un artefatto
persistente. È possibile registrare un output vuoto. Gli step falliti o saltati
non forniscono un nuovo valore. Il testo memorizzato resta dato puro, anche quando
contiene `${cmd:...}`. Gli step paralleli non possono registrare output da cui
altri step dipendono.

## Fallimento e pulizia {#failure-and-cleanup}

```yaml
version: "1.0"
tasks:
  check:
    failFast: true
    steps:
      - name: Run checks
        command: pnpm test
      - name: Summarize
        command: pnpm report
      - name: Release the test fixture
        command: pnpm fixture:release
        alwaysRun: true
```

Il progetto deve fornire `report` e `fixture:release`. La pulizia deve agire
solo sulle risorse possedute da questa operazione ed essere sicura anche quando
la fase di setup non è terminata.

| Impostazione | Effetto |
| --- | --- |
| `failFast: true` (predefinito) | Interrompe l'avvio degli step ordinari dopo un fallimento non gestito |
| `failFast: false` | Continua gli step ordinari mantenendo lo stato di fallimento |
| `onFailure: continue` o `ignore` | Accetta esplicitamente questo step fallito per continuare la pipeline e considerarne riuscito il risultato aggregato; lo step rimane fallito nei risultati |
| `onFailure: abort` | Interrompe gli step ordinari in coda anche quando fail-fast è disabilitato |
| `onSuccess: abort` | Termina il lavoro ordinario dopo questo step riuscito |
| `alwaysRun: true` | Esegue questo step anche quando il lavoro ordinario si è interrotto |

Un errore nella valutazione della condizione non può essere accettato come
condizione riuscita da un gestore di errori. Anche un fallimento nella pulizia fa
fallire la pipeline. I risultati restano nell'ordine del sorgente con indici
stabili e motivi di skip, in modo che nomi visualizzati duplicati non modifichino
la classificazione dei fallimenti.

## Retry e ripristino {#retry-and-recovery}

Un `onFailure` a oggetto può specificare `retry` e `delay` per un **singolo
comando su un solo target**. Viene ritentato solo un codice di uscita diverso da
zero confermato. Un timeout, un trasporto cancellato o un risultato sconosciuto
non vengono ripetuti alla cieca. L'autore del task deve comunque assicurarsi che
ripetere un comando completato con fallimento sia sicuro.

Una volta esauriti i tentativi, `onFailure.command` o `onFailure.task` può
eseguire un'azione di ripristino esplicita. Scegline una sola. Il relativo
risultato viene registrato separatamente come `recovery`; anche una pulizia
riuscita non trasforma l'azione originale fallita in un successo. Se anche il
ripristino fallisce, entrambi gli errori restano disponibili.

Per un deployment, ispeziona lo stato effettivo dell'operazione prima di decidere
se ritentare. Usa l'[API Pipeline](../../ops/pipeline.md) o il proprietario
nativo del deployment del sistema quando è richiesto il relativo contratto di
stato e rollback; la sola pianificazione in YAML non fornisce quel contratto.

## Esecuzione parallela {#parallel-execution}

```yaml
version: "1.0"
tasks:
  independent-checks:
    parallel: true
    maxConcurrent: 2
    steps:
      - name: Package A
        command: pnpm --filter package-a test
      - name: Package B
        command: pnpm --filter package-b test
```

Usala soltanto per operazioni indipendenti. Il limite predefinito di parallelismo
è 8. Il fail-fast ferma gli step in coda ma attende quelli già avviati. Gli step
`alwaysRun` formano una fase ordinata di pulizia dopo che tutto il lavoro
ordinario avviato si è concluso, impedendo alla pulizia di entrare in competizione
con un worker ancora in esecuzione.

Gli script in-process non possono essere eseguiti in una pipeline parallela,
nemmeno tramite un task annidato. I loro effetti sul processo o sullo stato
globale non possono essere isolati da una Promise. Usa step a comando per
processi di programma isolati, oppure lascia che un programma TypeScript gestisca
esplicitamente la propria concorrenza.

## Vedi anche {#see-also}

- [Contratto dei task e confine di rilascio](./overview.md)
- [Task con comandi e script](./simple-tasks.md)
- [Parametri e configurazione](../variables/overview.md)
- [API Pipeline](../../ops/pipeline.md)
