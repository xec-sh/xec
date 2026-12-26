---
title: "run"
description: "Esegue un task di progetto, un programma JavaScript o TypeScript locale oppure una valutazione interattiva"
slug: "/it/docs/commands/built-in/run"
locale: "it"
canonicalId: "commands/built-in/run"
canonicalSha256: "de555a7a4f405345"
source_files:
  - apps/xec/src/commands/run.ts
  - apps/xec/src/utils/task-params.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
  - packages/ops/src/adapters/loader-adapter.ts
---

# run {#run}

`xec run` seleziona un task con nome oppure carica un file JavaScript/TypeScript locale. Usa un
[comando di progetto](../custom/creating-commands.md) quando un'operazione richiede opzioni proprie,
guida e un'interfaccia CLI riutilizzabile.

## Sinossi {#synopsis}

```bash
xec run [fileOrTask] [args...] [options]
xec r [fileOrTask] [args...] [options]
xec run -e 'console.log("hello")'
xec run --repl
```

Usa `pnpm exec xec` per una CLI fissata al progetto corrente. `run` viene eseguito sotto
il runtime che ha avviato Xec; non seleziona Node, Bun o Deno tramite un
flag di runtime per singolo comando.

## Scelta di un file o di un task {#choosing-a-file-or-task}

Un nome contenente `.`, `/` o `\` viene trattato come percorso di file. Altrimenti Xec cerca
un task configurato, quindi un file esistente senza estensione. Usa `./script` per
selezionare un file esplicitamente. I file JavaScript e TypeScript passano attraverso il
loader degli script; non si tratta di un esecutore generico di shebang o binari arbitrari.

```bash
pnpm exec xec run .xec/scripts/report.ts
pnpm exec xec run check
```

Anche un campo `script:` nella configurazione di un task è un percorso di file, non codice sorgente inline.

## Opzioni {#options}

| Opzione | Comportamento |
| --- | --- |
| `-e, --eval <code>` | Valuta JavaScript locale con il contesto script di Xec |
| `--typescript` | Abilita la trasformazione TypeScript per la valutazione inline/REPL; i file `.ts` sono gestiti dal loader |
| `--repl` | Avvia il valutatore interattivo |
| `--watch` | Osserva un file script e lo riesegue in un nuovo processo a ogni modifica |
| `-p, --param <key=value>` | Parametro nominale del task; ripetibile per più parametri |
| `-c, --config <path>` | Seleziona un file di configurazione dei task esplicito invece del rilevamento dei file di progetto |
| `--dry-run` | `main` protetto: anteprima senza caricare/valutare programmi né valori di configurazione eseguibili |
| `--verbose`, `--quiet` | Controlla la diagnostica del comando |

La modalità watch si applica all'esecuzione di file, non ai task con nome né a `--eval`. Riesegue il
programma; non fornisce proprietà dell'applicazione, health check o rollback.
Usa il gestore runtime dell'applicazione quando tali garanzie sono necessarie.

I flag generici per il formato di output non convertono l'output `console.log` di uno script arbitrario
in JSON strutturato. Un programma destinato all'automazione deve emettere il proprio
risultato stabile leggibile dalle macchine e usare un codice di uscita diverso da zero o un'eccezione in caso di errore.

## Argomenti dello script {#script-arguments}

```bash
pnpm exec xec run .xec/scripts/report.ts -- --format json --limit 20
```

Il separatore `--` impedisce che i flag specifici dello script vengano consumati da Xec. Lo
script riceve le stringhe rimanenti tramite `args` e il proprio contesto script;
Xec non deduce uno schema di argomenti per l'applicazione.

```typescript
// .xec/scripts/report.ts — run through xec, which supplies args.
console.log(JSON.stringify({ arguments: args }));
```

Gli script vengono eseguiti localmente anche quando selezionano un target di comando SSH/container/pod.
Solo i comandi invocati tramite quel target vengono eseguiti lì. Operazioni arbitrarie sul filesystem e
richieste HTTP rimangono nel processo JavaScript locale.

## Parametri dei task {#task-parameters}

```bash
pnpm exec xec run report --format json --limit 20
pnpm exec xec run report -p format=json -p limit=20
pnpm exec xec run report -p 'tags=["api","worker"]'
```

I valori riconoscono booleani, numeri e JSON valido. Le regole di quoting della shell si applicano comunque;
le stringhe JSON richiedono virgolette doppie all'interno dell'argomento racchiuso tra apici dalla shell. I nomi con punti
restano chiavi letterali anziché creare oggetti annidati. Le coppie esplicite `-p` hanno la
precedenza sui parametri analizzati dai token finali del task. Gli argomenti del task senza nome
vengono rifiutati.

La definizione dei parametri del task controlla i valori obbligatori, i valori predefiniti, i tipi e
i limiti. Passare un parametro non autorizza a trattarne il contenuto come codice sorgente shell.
Vedi [parametri dei task](../../configuration/tasks/simple-tasks.md#parameters).

## Anteprima e confine tra release {#preview-and-release-boundary}

La versione pubblicata **0.12.0** non rispetta il dry-run per l'esecuzione di script/eval e presenta un'interpolazione
non sicura dei comandi YAML grezzi. Non utilizzare il dry-run di quella release come garanzia di assenza di effetti
né passare input non fidati ai suoi comandi YAML.

In **Xec 0.13.0**, `--dry-run` non carica script, non valuta codice inline,
non avvia la REPL, non risolve i target dei task, non esegue condizioni né inizializza provider di secret.
Se la configurazione richiede `${cmd:...}` o un valore di un provider di secret, l'anteprima fallisce con
un motivo esplicito di valore sconosciuto, anche quando tale configurazione era precedentemente ritenuta fidata.
Le anteprime dei task mostrano le operazioni dichiarate con i valori non valutati. Non sono
ricevute di esecuzione, verifiche di disponibilità dei target né un rollback simulato.

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run .xec/scripts/report.ts --dry-run
```

Conferma che sia installata la release contenente tali correzioni prima di fare affidamento
sul nuovo comportamento.

## Errori e risultati {#errors-and-results}

Un task fallito fa fallire la CLI. Il codice di uscita diverso da zero di un comando completato viene
preservato. L'annullamento o la perdita di conferma possono lasciare un esito sconosciuto;
ispeziona l'operazione sottostante prima di riprovare un effetto collaterale.

I chiamanti tramite libreria usano `TaskManager.run()` e ispezionano `TaskResult.success`. Il fallimento
di un task può essere restituito come risultato anziché rifiutato come Promise. Uno script
che cattura un fallimento ed esce normalmente ha dichiarato il successo al proprio chiamante.

`run` è implementato da `RunCommand`, `TaskManager`, `TaskExecutor` e dall'adapter condiviso
`ScriptLoader`. Configurazione e task risiedono in `@xec-sh/ops`; non esiste alcun
`ScriptRunner` separato né un motore di configurazione duplicato specifico della CLI.

## Vedi anche {#see-also}

- [Task](../../configuration/tasks/overview.md)
- [CLI, script e API di libreria](../../introduction/when-to-use.md)
- [Comandi di progetto](../custom/creating-commands.md)
- [Riferimento comandi](../cli-reference.md)
