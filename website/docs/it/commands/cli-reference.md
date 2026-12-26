---
title: "Riferimento CLI"
description: "Sintassi dei comandi installati, ambito delle opzioni, ambiente e contratti di errore"
slug: "/it/docs/commands/cli-reference"
locale: "it"
canonicalId: "commands/cli-reference"
canonicalSha256: "a5f00d64443b2d45"
---

# Riferimento CLI {#cli-reference}

Usa la CLI fissata nel progetto, ad esempio `pnpm exec xec`. Gli esempi seguenti presuppongono tale installazione. I nomi dei comandi predefiniti e gli alias sono dichiarati in `apps/xec/src/utils/command-manifest.ts`; ciascun comando possiede il proprio schema nativo delle opzioni.

## Sintassi {#synopsis}

```bash
xec [root-options] <command> [command-options] [arguments]
xec [root-options] run <script-file> -- [script-arguments]
xec [root-options] run <task-name> [task-parameters]
xec [root-options] -- <executable> [arguments]
```

Una forma abbreviata per un task (`xec check`) è disponibile solo quando nessun comando registrato possiede quel nome. `deploy`, `build` e `test` sono definizioni di progetto, non workflow predefiniti. Controllane la guida o la definizione del task nel progetto prima di usarli.

## Opzioni globali {#global-options}

| Opzione | Significato |
| --- | --- |
| `-h, --help` | Mostra la guida principale o del comando selezionato |
| `-V, --version` | Mostra la versione installata della CLI |
| `--cwd <path>` | Imposta la directory di lavoro prima del rilevamento e dell'esecuzione |
| `-v, --verbose` | Abilita la diagnostica dettagliata |
| `-q, --quiet` | Sopprime la presentazione non essenziale di Xec |
| `--no-color` | Disabilita la presentazione a colori |
| `-e, --eval <code>` | Valuta codice nel runtime di script di Xec |
| `--repl` | Apre il runtime di script interattivo |

### Ambito delle opzioni {#output-control}

Posiziona le opzioni principali prima del nome del comando. I flag brevi possono avere un significato diverso all'interno di un comando: `-v` globale significa verbose; `logs -v` inverte il filtro. La modalità quiet non può sopprimere output arbitrario emesso dal codice del progetto.

```bash
xec --version
xec --cwd ./project config validate
xec -e 'console.log(process.version)'
xec -- node --version
```

Per l'esecuzione locale esplicita, `xec -- <executable> [arguments]` preserva ogni argomento come dato. Spazi, virgolette, simboli di dollaro e operatori shell non vengono reinterpretati. Richiedi esplicitamente una shell quando è quella l'operazione desiderata, ad esempio `xec -- sh -c 'printf "%s\\n" hello | wc -l'` su POSIX. Il codice sorgente attuale salta il rilevamento dei comandi e della configurazione del progetto per questa forma e non tenta mai di indovinare un host, container o pod. Usa `on` o `in` per l'esecuzione remota. Queste correzioni su argv e rilevamento sono più recenti della versione npm 0.12.0.

## Opzioni dei comandi {#command-options}

Usa `xec <command> --help` e la guida dei sottocomandi per conoscere lo schema installato. `--config`, `--profile`, `--dry-run` e `--output` non sono flag globali. Il loro supporto e ambito appartengono all'operazione selezionata.

```bash
xec config --config .xec/preview.yaml validate
xec config --output json validate
xec on hosts.staging node --version --timeout 30s
xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### Concorrenza {#parallel-execution}

`copy` accetta esattamente due endpoint e non dispone dell'opzione `--timeout`. `on` è sequenziale a meno che non venga fornito `--parallel`; il suo limite di concorrenza predefinito è 10. `copy` utilizza un limite di 4 quando viene richiesta la copia parallela. I limiti descrivono il lavoro concorrente, non una promessa di accelerazione lineare.

### Script {#2-script-file-execution}

```bash
xec run .xec/scripts/report.ts -- --format json
xec run hello --message 'Hello from a task'
xec run hello -p message=Hello
```

### Parametri dei task {#3-task-execution}

Gli esempi di task richiedono un task `hello` dichiarato con un parametro `message`. Gli argomenti sconosciuti di uno script vengono inoltrati; i parametri dei task devono essere nominati e vengono validati rispetto alla definizione del task. Un parametro di task chiamato `profile` non è un selettore di profilo. Seleziona la configurazione del task con `XEC_PROFILE`.

Un file `.ts`, `.js` o `.mjs` può essere invocato anche direttamente. Lo script viene eseguito localmente con `args`, `argv`, `$` e le utilità di scripting documentate. Il suo motore di esecuzione determina dove vengono eseguiti i comandi shell. La trasformazione TypeScript utilizza il loader di Xec; non è necessario un bootstrap separato con `tsx` o `ts-node`.

### Comandi dinamici {#5-dynamic-commands}

Il progetto possiede i comandi in `.xec/commands/`. La loro funzione di registrazione esportata riceve l'istanza nativa del programma Commander. Inserisci la validazione e la guida in quello schema e richiama le API pubbliche Core/Ops nell'azione. Un comando dinamico è codice di programma attendibile e può produrre effetti anche durante il caricamento del modulo; `--help` o un flag `--dry-run` personalizzato non costituisce una sandbox generale.

## Precedenza della configurazione {#configuration-precedence}

I livelli di configurazione, dal più basso al più alto, sono: baseline predefinita, file globale, file di progetto, file `XEC_CONFIG` aggiuntivo, valori `XEC_*`, profilo attivo. Le opzioni esplicite del comando vengono poi applicate dal comando CLI proprietario. I parametri dei task rappresentano uno spazio dei nomi di invocazione separato.

### Valori predefiniti di CLI e comandi {#1-command-line-options}

Il codice sorgente attuale risolve i valori predefiniti dei comandi dallo schema effettivo di quel comando: i valori espliciti della CLI prevalgono sulla configurazione, che prevale sui valori predefiniti del parser. Conserva i valori espliciti `false`, `0` e le stringhe vuote e rifiuta le chiavi sconosciute. Queste correzioni non sono presenti in npm 0.12.0; passa i valori critici in modo esplicito su quella release. Vedi [campi di configurazione](../configuration/config-file.md#commands-section).

## Variabili d'ambiente {#environment-variables}

| Variabile | Significato |
| --- | --- |
| `XEC_HOME_DIR` | Directory di configurazione globale invece di `~/.xec` |
| `XEC_CONFIG` | File di configurazione aggiuntivo, prioritario rispetto al file di progetto |
| `XEC_PROFILE` | Profilo di configurazione attivo |
| `XEC_COMMANDS_PATH` | Directory aggiuntive per comandi dinamici |
| `XEC_DEBUG` | Diagnostica aggiuntiva nel sottosistema pertinente |
| `XEC_NO_INTERACTIVE` | Disabilita i prompt di scaffolding; anche le esecuzioni non su terminale non possono aprire prompt |
| `NO_COLOR`, `FORCE_COLOR=0` | Controlli standard per i colori |

Le sostituzioni di percorso usano il minuscolo e sostituiscono ogni trattino basso con un punto: `XEC_VARS_APP_NAME=web` significa `vars.app.name = 'web'`. I valori restano stringhe. Non esistono controlli di esecuzione universali chiamati `XEC_TIMEOUT`, `XEC_PARALLEL`, `XEC_SHELL` o `XEC_VERBOSE`. Usa le opzioni reali del comando o le impostazioni di target/task.

```bash
XEC_PROFILE=staging xec run check
XEC_VARS_APP_NAME=example xec config get vars.app.name
XEC_CONFIG=.xec/override.yaml xec config validate
```

Queste assegnazioni utilizzano la sintassi della shell POSIX. Su Windows imposta le variabili d'ambiente di processo usando la sintassi della shell chiamante; Xec non riscrive la shell host.

## Anteprima e output leggibile da macchina {#preview-and-machine-output}

Un dry run supportato deve identificare ciò che è noto senza eseguire l'effetto. Il codice sorgente attuale rifiuta la sostituzione di comandi nella configurazione durante un dry run; le anteprime di script/eval non valutano il programma e quindi non possono enumerarne gli effetti. `new` rifiuta esplicitamente le anteprime non supportate anziché scrivere file dietro un flag `--dry-run`. Queste protezioni sono più recenti di npm 0.12.0.

Usa l'output strutturato solo dove il comando definisce un risultato strutturato. `xec config --output json validate` restituisce `valid`, `errors` e `warnings`. Non analizzare testo colorato come ricevuta di deploy e non dare per scontato che un flag di output generico serializzi tutto ciò che stampa uno script di progetto.

### Rilascio del workspace {#workspace-release}

Dopo aver [registrato il comando](../ops/release.md#use-the-library-in-another-workspace), esegui `pnpm exec xec release --help`. Seleziona un'operazione per invocazione.

| Operazione | Effetto con conferma |
| --- | --- |
| `--list-packages` | Stampa l'inventario pubblico in ordine di dipendenza. Nessuna versione o conferma richiesta. |
| `--prepare` | Effettua il commit delle versioni, compila, verifica gli archivi e crea il tag locale. Aggiungi `--offline` per le dipendenze in cache. |
| `--push` | Esegue il push atomico del branch configurato e del tag esatto. |
| `--ship` o `--resume` | Richiede la CI di push configurata, riconcilia gli upload sul registro e verifica GitHub. Aggiungi `--managed-registry` solo per la pubblicazione su Omnitron. |
| `--github-only` | Verifica tutti gli upload esistenti e ripristina GitHub. Solo questa operazione accetta `--workspace <path>`. |

Fornisci una versione esatta senza una `v` iniziale. Usa `--dry-run` per un piano locale e `--yes` per eseguire l'operazione selezionata. Il piano non interroga servizi remoti. Mantieni la stessa [baseline delle note](../ops/release.md#changelog-and-release-notes) tra i tentativi di spedizione e ripristino.

## Codici di uscita {#exit-codes}

Il gestore errori condiviso mappa gli errori riconosciuti come segue. Errori nativi del parser, semplici errori lanciati e codici di uscita espliciti del progetto possono avere un'altra provenienza; il solo codice `1` non classifica l'esito remoto di un'operazione.

| Codice | Significato |
| --- | --- |
| 0 | Comando completato con successo |
| 1 | Errore generico o non classificato |
| 2 | `ValidationError` |
| 3 | `ConfigurationError` |
| 4 | `ModuleError` |
| 5 | `TaskError` |
| 6 | `RecipeError` |
| 7 | `NetworkError` |
| 8 | `FileSystemError` |
| 9 | `TimeoutError` |
| 10 | `ENOENT` |
| 11 | `EACCES` |
| 12 / 13 | `ENOTDIR` / `EISDIR` |
| 130 / 143 | Annullamento `SIGINT` / `SIGTERM` |

Un comando figlio completato mantiene il proprio codice di uscita diverso da zero, anche in modalità quiet. Per un comando diretto riuscito, stdout e stderr mantengono il proprio stream e gli spazi bianchi; la modalità quiet sopprime entrambi gli stream catturati. I comandi falliti usano stderr per la diagnostica. Il codice sorgente attuale include un'anteprima oscurata di ciascuno stream catturato, limitata a 16 KiB, e segnala esplicitamente il troncamento. Gli errori JSON/YAML mantengono `exitCode`, `signal`, `stdout`, `stderr` e `outputTruncated` quando disponibili; la modalità debug non aggiunge testo attorno a quel documento. Le cause di comandi annidati utilizzano la stessa anteprima. Questo corregge l'assenza di output/stato in npm 0.12.0. Il limite si applica alla visualizzazione diagnostica, non al contratto di cattura del risultato di Core.

### Annullamento {#cancellation}

Il codice sorgente attuale interrompe l'ambito di esecuzione proprietario al primo segnale di terminazione e attende la relativa pulizia. Continuano a valere le scadenze proprie dell'operazione. Un secondo segnale forza l'uscita e segnala una pulizia incompleta. Questo percorso di annullamento coordinato è più recente della versione pubblicata 0.12.0.

Preferisci il ritorno o il lancio di un'eccezione da uno script rispetto a `process.exit()`, che aggira la pulizia attesa. L'annullamento locale o la perdita del trasporto non dimostra che una mutazione remota sia stata annullata. Riconcilia lo stato del target prima di riprovare.

## Risoluzione dei problemi {#debugging-and-troubleshooting}

```bash
xec --version
xec <command> --help
xec config validate
xec inspect tasks
XEC_DEBUG=true xec <command> --help
```

Sostituisci `<command>` con il comando che stai diagnosticando. Confronta la versione installata e la relativa guida con il lockfile del progetto. Non eliminare una cache condivisa né riavviare servizi solo per diagnosticare l'analisi dei comandi.

### Misurazione delle prestazioni {#performance-profiling}

Per una segnalazione sulla latenza, registra il comando, la versione installata, il runtime, la piattaforma, lo stato freddo/caldo della cache e misurazioni ripetute. Non esiste una garanzia universale in millisecondi o memoria per gli handshake SSH, la compilazione dei moduli o il rilevamento del progetto.

## Vedi anche {#see-also}

- [Scelta dell'interfaccia di comando](./overview.md)
- [File di configurazione](../configuration/config-file.md)
- [Run](./built-in/run.md)
- [Comandi personalizzati](./custom/creating-commands.md)
- [Script portabili](../introduction/portable-scripts.md)
