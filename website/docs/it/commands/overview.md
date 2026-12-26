---
title: "Panoramica del sistema di comandi"
description: "Scegliere tra comandi integrati, script, task o comandi nativi di progetto"
slug: "/it/docs/commands/overview"
locale: "it"
canonicalId: "commands/overview"
canonicalSha256: "84c795c58d2bbd4b"
---

# Panoramica del sistema di comandi {#command-system-overview}

Xec offre a un progetto un'unica interfaccia operatore per l'esecuzione locale e
remota. Inizia con un comando integrato per una singola operazione. Mantieni
l'orchestrazione riutilizzabile in TypeScript o nella configurazione ed esponi un
comando nativo quando necessita di propri argomenti, opzioni e guida.

## Scegliere un'interfaccia {#command-types}

| Esigenza | Interfaccia | Esempio |
| --- | --- | --- |
| Ispezionare un host SSH configurato | Comando integrato | `xec on hosts.staging node --version` |
| Riutilizzare una sequenza con nome | Task di configurazione | `xec run check` |
| Diramare su risultati tipizzati o implementare il ripristino | Script TypeScript | `xec run .xec/scripts/check.ts` |
| Offrire un'operazione di progetto convalidata | Comando nativo di progetto | `xec deploy --help`, dopo averlo definito |
| Integrare l'esecuzione in un'altra applicazione | Libreria Core/Ops | Importa l'API in quell'applicazione |

I progetti definiscono `deploy`, `build`, `test` e `release`. Riutilizza
[`workspaceRelease`](../ops/release.md#use-the-library-in-another-workspace)
per un rilascio pnpm con opzioni native e ripristino. Gli strumenti di build
esistenti possono mantenere il proprio grafo dei pacchetti e la propria cache.

## Comandi integrati {#1-built-in-commands}

| Comando | Scopo |
| --- | --- |
| [run](built-in/run.md) | Esegue uno script, un task, un programma inline o un REPL |
| [on](built-in/on.md) | Esegue comandi su host SSH |
| [in](built-in/in.md) | Esegue comandi in un container o pod Kubernetes |
| [copy](built-in/copy.md) | Trasferisce file tra percorsi di origine e destinazione |
| [forward](built-in/forward.md) | Esegue il port forwarding |
| [logs](built-in/logs.md) | Legge o segue i log del target |
| [watch](built-in/watch.md) | Esegue un'azione dichiarata al modificarsi dei file |
| `docker` | Opera sulle risorse Docker tramite l'API Docker condivisa |
| [config](built-in/config.md) | Ispeziona e modifica la configurazione |
| [inspect](built-in/inspect.md) | Ispeziona target, task e metadati di progetto |
| [secrets](built-in/secrets.md) | Gestisce valori tramite un provider di segreti |
| [new](built-in/new.md) | Genera lo scaffolding di un progetto, script, comando, task o profilo |
| [doctor](built-in/doctor.md) | Ispeziona l'ambiente di esecuzione locale |
| [completion](built-in/completion.md) | Genera il completamento della shell |

Usa l'installazione fissata nel progetto, ad esempio `pnpm exec xec`, in modo
che il terminale locale, la CI e gli agenti IA utilizzino la stessa versione.
L'opzione `--help` del comando installato funge da riferimento per le opzioni di
quella versione.

## Struttura dei comandi {#command-structure}

```bash
pnpm exec xec [global-options] <command> [command-options] [arguments]
pnpm exec xec --cwd ./project config validate
pnpm exec xec run .xec/scripts/check.ts -- --format json
```

I flag radice precedono il comando. `--config`, `--profile` e `--dry-run` sono
specifici del comando, non controlli radice universali. `--` separa gli argomenti
propri di uno script dalle opzioni di Xec.

### Risoluzione dei comandi {#command-resolution}

Un task può essere invocato anche tramite il suo nome (`xec check`) quando nessun
comando registrato possiede quel nome. `xec run check` rende esplicita
l'intenzione di eseguire un task. I comandi integrati e dinamici hanno la
precedenza sulla forma abbreviata del task. Per eseguire un eseguibile locale in
modo non ambiguo, usa `xec -- <executable> [arguments]`. Il codice sorgente
attuale preserva gli argv letterali e bypassa il rilevamento del progetto per
questa forma; l'esecuzione remota richiede un target esplicito `on`, `in` o task.

## Comandi nativi di progetto {#command-development}

Posiziona i file JavaScript o TypeScript in `.xec/commands/`. Esporta
`command(program)`, `setup(program)` o una funzione di registrazione predefinita.
Registra argomenti, opzioni, sottocomandi e azioni con il programma Commander
fornito. Tale schema gestisce il parsing e la guida generata; non aggiungere un
comando di inoltro con un secondo parser dietro di esso.

Il codice di progetto può utilizzare le variabili globali di scripting di Xec e
le API pubbliche Core/Ops. Non importare le classi base private della CLI di Xec.
Consulta [comandi personalizzati](custom/creating-commands.md) per la registrazione
e il rilevamento.

## Target e concorrenza {#target-selection}

```bash
pnpm exec xec on "hosts.*" node --version
pnpm exec xec on "hosts.*" node --version --parallel --max-concurrent 4
pnpm exec xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### Esecuzione parallela {#parallel-execution}

`on` è sequenziale per impostazione predefinita; richiedi un parallelismo limitato
per operazioni indipendenti. Racchiudi i pattern di target tra virgolette in modo
che la shell chiamante non li espanda. Nomi qualificati come `hosts.staging`,
`containers.worker` e `pods.api` evitano ambiguità. Un comando copy accetta due
endpoint, non un'origine, un target e una destinazione come tre argomenti
separati.

## Piani, output ed errori {#error-handling}

### Anteprima {#dry-run-mode}

Usa l'opzione `--dry-run` supportata da un comando prima di un effetto, quando
utile. È un contratto di anteprima di proprietà di quel comando, non una sandbox
per codice arbitrario. Il codice sorgente attuale rifiuta la valutazione dei
comandi in fase di caricamento durante i dry run supportati; la versione
pubblicata 0.12.0 non contiene tutte queste protezioni.

### Output e stato di uscita {#exit-codes}

Anche l'output machine-readable è specifico del comando. Ad esempio,
`xec config --output json validate` restituisce un singolo documento di
validazione. Un flag di output generico non può trasformare lo stdout arbitrario
di uno script in una ricevuta strutturata.

Una risposta SSH persa o un timeout locale non dimostrano che un effetto remoto
non si sia verificato. Ispeziona la stessa operazione e lo stato del target
prima di riprovare. Per i fallimenti gestiti e l'annullamento consulta
[codici di uscita](cli-reference.md#exit-codes).

## Vedi anche {#see-also}

- [Riferimento CLI](./cli-reference.md)
- [Configurazione](../configuration/overview.md)
- [Creazione di comandi personalizzati](./custom/creating-commands.md)
- [Script portabili](../introduction/portable-scripts.md)
