---
title: "watch"
description: "Monitora directory delimitate ed esegue comandi, task o script"
slug: "/it/docs/commands/built-in/watch"
locale: "it"
canonicalId: "commands/built-in/watch"
canonicalSha256: "6b3ef19a55d62c93"
---

# watch {#watch}

Monitora i file su un target locale, SSH, Docker o Kubernetes ed esegue un'azione quando vengono rilevate modifiche. Usa una directory sorgente ridotta invece dell'intero checkout quando i file generati e le dipendenze non sono rilevanti.

## Sintassi {#synopsis}

```bash
xec watch <target> [paths...] [options]
```

## Argomenti {#arguments}

- `<target>`: `local`, `hosts.name`, `containers.name` o `pods.name`.
- `[paths...]`: directory da monitorare; per impostazione predefinita è la directory corrente.

## Opzioni {#options}

| Opzione | Significato |
| --- | --- |
| `--command <command>` | Esegue un comando shell sul target selezionato. |
| `--task <task>` | Esegue un task Xec configurato. |
| `--script <script>` | Esegue uno script JavaScript o TypeScript tramite Xec. |
| `--pattern <pattern>` | Include un pattern sul nome base; può essere ripetuto. |
| `--exclude <pattern>` | Esclude percorsi; la semantica dipende dal target, descritta sotto. |
| `-d, --debounce <ms>` | Ritarda l'azione dopo una raffica di modifiche; predefinito `300`. |
| `--initial` | Esegue una volta dopo che il watcher è pronto. |
| `--poll` | Usa il polling del filesystem per un target **locale**. |
| `--interval <ms>` | Intervallo di polling locale o intervallo di fallback remoto; predefinito `1000`. |
| `-p, --profile <profile>` | Seleziona un profilo di configurazione. |
| `-i, --interactive` | Richiede interattivamente target, percorsi e azione. |
| `-c, --config <path>` | Seleziona un file di configurazione. |
| `--dry-run` | Stampa il target, i percorsi e l'azione selezionati senza avviarli. |
| `--quiet`, `--verbose` | Controlla l'output diagnostico. |

Fornisci una sola azione: `--command`, `--task` o `--script`.

## Esempi {#examples}

```bash
xec watch local src --pattern '*.ts' --command 'pnpm test'
xec watch local src --script ./scripts/build.ts --initial
xec watch local src styles --pattern '*.ts' --pattern '*.css' --task build
xec watch local src --poll --interval 1000 --command 'pnpm build'
xec watch hosts.dev /app/src --command 'systemctl reload myapp'
xec watch containers.app /src --pattern '*.js' --command 'npm run build'
xec watch pods.frontend /app --exclude node_modules --task reload
xec watch local --interactive
```

## Sintassi dei pattern {#pattern-syntax}

`--pattern` confronta un **nome base** (basename), non un intero percorso relativo. Usa pattern semplici con `*` e `?`, ad esempio `*.ts` o `config?.json`. Ripeti l'opzione per più tipi di file. L'espansione tra graffe e i glob ricorsivi sui percorsi non rientrano nel contratto supportato dal matcher.

Nel codice sorgente attuale, tutti i segni di punteggiatura presenti in un pattern per i nomi dei file vengono interpretati alla lettera, tranne `*` e `?`. Ad esempio, `*.ts` seleziona `report.ts` e ignora `reports`.

Un percorso posizionale locale come `src/**/*.ts` seleziona `src` come radice da monitorare e confronta ricorsivamente il suo segmento finale del nome base. È preferibile usare una radice esplicita e `--pattern '*.ts'`; questo rende anche chiaro l'ambito scansionato.

## Pattern di esclusione {#exclude-patterns}

Per il monitoraggio locale, le esclusioni sono frammenti di percorso letterali. Usa `node_modules`, `.git`, `dist` o `.test.`; `**/*.test.*` non è un glob di esclusione locale.

```bash
xec watch local src --exclude .test. --exclude generated --task build
```

Sui target remoti, le esclusioni vengono passate a `inotifywait --exclude`, il cui matcher è un'espressione regolare. Il fallback remoto basato su `stat` non fornisce eventi di esclusione per singolo file.

## Tipi di azione {#action-types}

I comandi vengono eseguiti sul target selezionato. Gli script utilizzano il loader di script di Xec con il target selezionato e il motore di esecuzione nel proprio contesto. I task utilizzano la definizione di task configurata nel progetto. Un'azione fallita viene segnalata e il monitoraggio prosegue.

## Debouncing {#debouncing}

Le modifiche all'interno dell'intervallo di quiete vengono aggregate in una singola azione pianificata. Un intervallo più lungo riduce il lavoro mentre si salvano più file:

```bash
xec watch local src --task build --debounce 1000
```

Il debouncing non è uno scheduler di build: una modifica successiva può avviare un'azione mentre una precedente è ancora in esecuzione. I workflow che devono serializzare o coordinare le build devono gestire tale policy tramite l'[API workflow di Ops](../../ops/workflow.md).

## Polling vs watcher nativi {#polling-vs-native-watchers}

Il monitoraggio locale nativo utilizza `fs.watch` di Node e dipende dalle notifiche del sistema operativo. Seleziona `--poll` per un filesystem in cui tali notifiche non sono affidabili. Il polling scansiona le radici selezionate a ogni intervallo e osserva identità del file, dimensione e metadati di modifica; può rilevare sostituzioni atomiche anche quando chi scrive preserva l'orario di modifica.

Il polling comporta un carico sul filesystem proporzionale ai file selezionati. Non rileva modifiche create e rimosse interamente tra due scansioni. Nessuna delle due modalità è un registro durevole degli eventi.

## Implementazione del monitoraggio remoto {#remote-watching-implementation}

I target SSH, Docker e Kubernetes eseguono `inotifywait` attraverso l'esecuzione dei comandi del proprio target. Quando tale strumento non è disponibile, la shell remota ripiega sul confronto dell'orario massimo di modifica dei file. `--interval` viene arrotondato a secondi interi, con un minimo di un secondo. Sono supportati sia `stat` GNU che BSD.

Questo fallback segnala modifiche a livello di directory, non una sequenza senza perdite di aggiunte ed eliminazioni di file; una modifica che lascia invariato l'orario massimo di modifica potrebbe non essere rilevata. `--poll` seleziona il backend locale `FileWatcher` e non forza un trasporto remoto diverso. Non esiste alcuna garanzia di riconnessione automatica quando un processo di monitoraggio remoto o una connessione si interrompe.

## Gestione degli errori {#error-handling}

Il watcher locale diventa pronto solo dopo che tutte le radici sono state accettate. Radici mancanti o illeggibili falliscono prima del messaggio di prontezza o dell'azione iniziale. Un errore successivo del watcher o una chiusura inattesa fa fallire il comando in primo piano e rilascia le relative risorse di monitoraggio. I fallimenti delle azioni sono separati: vengono registrati mentre il watcher continua a osservare.

## Gestione dei segnali {#signal-handling}

Il primo `SIGINT` o `SIGTERM` annulla il comando e attende la pulizia delle azioni di sua proprietà e del watcher. Xec segnala il tempo trascorso per la pulizia. Un secondo segnale di terminazione forza esplicitamente l'uscita; può lasciare la pulizia incompleta. Non esiste un gestore `SIGUSR1` per il ricaricamento della configurazione.

## Codici di uscita {#exit-codes}

Lo stato di uscita è `130` dopo `SIGINT` e `143` dopo `SIGTERM`. Un dry run riuscito restituisce `0`; gli errori di configurazione o di runtime del watcher utilizzano i [codici di uscita della CLI](../cli-reference.md#exit-codes) condivisi, inclusi `10` per un percorso mancante e `11` per permesso negato.

## Configurazione {#configuration}

I valori predefiniti del comando appartengono a `commands.watch` in `.xec/config.yaml`:

```yaml
commands:
  watch:
    debounce: 300
    poll: false
    interval: 1000
    initial: false
```

## Monitoraggio programmatico {#programmatic-watching}

Il watcher condiviso è disponibile da `@xec-sh/loader/watch`. I suoi valori predefiniti differiscono dalla CLI: un debounce di `200` ms, solo estensioni di script ed esclusioni per `node_modules`, `.git`, `dist`, `coverage` e `.turbo`. Imposta `extensions: []` per osservare ogni tipo di file. `ignore` contiene frammenti di percorso letterali.

Nel codice sorgente attuale, sia i watcher nativi sia quelli che usano il polling cercano questi frammenti nei percorsi relativi a ciascuna radice selezionata. Ad esempio, se specifichi esplicitamente `dist/src` come radice da monitorare, i filtri predefiniti includono `dist/src/index.ts` e continuano a escludere `dist/src/dist/generated.ts`.

```typescript
import { FileWatcher } from '@xec-sh/loader/watch';

const watcher = new FileWatcher(['src', 'styles'], {
  poll: true, pollInterval: 1000, extensions: [],
});
watcher.on('change', event => console.log(event.type, event.relativePath));
watcher.on('error', error => { console.error(error); process.exitCode = 1; });
watcher.once('ready', () => console.log('All roots are watched'));
watcher.start();
// The owner later calls watcher.close().
```

Collega i listener prima di `start()`. `ready` indica che ogni radice selezionata è monitorata; `error` chiude il watcher e `close` segnala tale confine del ciclo di vita. Gli eventi contengono un `path` assoluto e un `relativePath` relativo alla radice di monitoraggio. `persistent` è `true` per impostazione predefinita; usa `false` solo per un watcher in background che non deve mantenere attivo il processo. `close()` è idempotente. Avviare un watcher già avviato non crea alcuna sottoscrizione duplicata; un watcher chiuso non può essere riavviato.

Il chiamante è responsabile dell'eventuale build iniziale. Il watcher non sintetizza alcuna modifica iniziale dei file né serializza i gestori asincroni degli eventi.

## Comandi correlati {#related-commands}

- [run](run.md): esegue script e task.
- [on](on.md): esegue comandi su host SSH.
- [in](in.md): esegue comandi in container o pod.
- [logs](logs.md): ispeziona i log dei target.
