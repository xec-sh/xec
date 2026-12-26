---
title: "inspect"
description: "Ispeziona task, target, variabili, script, comandi e il runtime locale"
slug: "/it/docs/commands/built-in/inspect"
locale: "it"
canonicalId: "commands/built-in/inspect"
canonicalSha256: "a87b764d2b2a0d3b"
---

# inspect {#inspect}

`xec inspect` legge le definizioni del progetto tramite i normali gestori di configurazione e task. Mostra le risorse selezionate, i valori risolti e i piani di esecuzione.

```bash
xec inspect [type] [name] [options]
xec i [type] [name] [options]
```

## Tipi di risorse {#resource-types}

| Tipo | Contenuto | Nome opzionale |
| --- | --- | --- |
| `tasks` | Definizioni e metadati dei task | Nome del task |
| `targets` | Host configurati, container, pod e target locali | Nome target qualificato o semplice |
| `vars` | Variabili di configurazione | Nome della variabile |
| `scripts` | File in `.xec/scripts` | Nome dello script |
| `commands` | Comandi integrati e comandi personalizzati rilevati | Nome del comando |
| `system` | Osservazioni sul runtime locale e sull'ambiente | Categoria di sistema |
| `cache` | Statistiche della cache dei moduli | `stats` o `clear` |
| `all` | Risorse del progetto e osservazioni di sistema | Filtro sul nome della risorsa |

L'esecuzione di `xec inspect` senza argomenti apre un menu Kit. Richiede un terminale interattivo. L'annullamento chiude l'ispezione corrente. Per pipe e CI, seleziona esplicitamente un tipo di risorsa.

## Task e piani di esecuzione {#tasks-and-execution-plans}

```bash
xec inspect tasks
xec inspect tasks deploy --explain
xec inspect tasks deploy --explain --output json
xec inspect tasks deploy --resolve
```

`--explain` richiede al gestore dei task il piano di esecuzione del task indicato e lo include nei metadati del risultato. `--resolve` include i valori interpolati oppure un errore di risoluzione insieme alla definizione originale.

## Target {#targets}

```bash
xec inspect targets
xec inspect targets hosts.staging
xec inspect targets hosts.staging --validate
```

Un identificatore qualificato seleziona l'ambito configurato corrispondente. Un nome semplice può mostrare voci provenienti da più gruppi di target. Per il target indicato, `--validate` ne risolve la definizione e segnala eventuali errori di risoluzione. Usa un comando di esecuzione o di health check per verificare la connettività remota.

## Variabili {#variables}

```bash
xec inspect vars
xec inspect vars REGION
xec inspect vars --resolve --output json
```

I risultati delle variabili includono il valore memorizzato, il relativo tipo e l'indicazione se contenga interpolazioni. `--resolve` aggiunge ai metadati il valore risolto o il relativo errore.

## Script e comandi {#scripts-and-commands}

```bash
xec inspect scripts
xec inspect commands
xec inspect commands deploy
```

L'ispezione degli script riporta i percorsi e i metadati da `.xec/scripts`. L'ispezione dei comandi utilizza il rilevamento dei comandi della CLI e segnala sia le definizioni integrate sia quelle personalizzate, inclusi eventuali errori di rilevamento.

## Sistema locale {#local-system}

```bash
xec inspect system
xec inspect system runtime --output json
xec inspect system hardware --explain
xec inspect system tools
```

Le categorie di sistema sono `runtime`, `os`, `hardware`, `environment`, `network`, `tools` e `project`. Le versioni degli strumenti provengono dai rispettivi comandi locali di versione. Gli strumenti mancanti vengono segnalati come non disponibili. Lo stesso percorso di ispezione viene eseguito nelle configurazioni di ambiente di sviluppo, test e produzione.

`--explain` mostra informazioni di sistema dettagliate in modalità testuale. L'output leggibile dalle macchine mantiene il risultato strutturato.

## Cache dei moduli {#module-cache}

```bash
xec inspect cache
xec inspect cache stats --output json
xec inspect cache clear
```

`stats` riporta le voci in memoria, le voci sul filesystem, la dimensione e la directory della cache. `clear` rimuove esplicitamente i moduli memorizzati nella cache tramite il loader dei moduli.

## Filtraggio e output {#filtering-and-output}

```bash
xec inspect targets --filter 'staging|worker'
xec inspect tasks --format tree
xec inspect tasks --output json
xec inspect vars --output yaml
xec inspect targets --output csv
```

`--filter` applica un'espressione regolare JavaScript case-insensitive al nome di ciascuna risorsa e ai relativi dati. `--format` seleziona `table`, `tree`, `json` o `yaml`. Il flag condiviso `--output` seleziona `text`, `json`, `yaml` o `csv` per l'automazione. Gli output JSON e YAML contengono i record completi delle risorse, inclusi i metadati.

| Opzione | Effetto |
| --- | --- |
| `-c, --config <path>` | Carica il file di configurazione specificato |
| `-p, --profile <name>` | Seleziona un profilo di configurazione |
| `-f, --filter <pattern>` | Filtra nomi e dati |
| `-r, --resolve` | Include i risultati dell'interpolazione |
| `-e, --explain` | Include il piano di un task specificato o una vista di sistema dettagliata |
| `--validate` | Valida le definizioni dei target specificati |
| `-v, --verbose` | Include diagnostica testuale aggiuntiva |

## Guide correlate {#related-guides}

- [Config](./config.md)
- [Configurazione dei task](../../configuration/tasks/overview.md)
- [Comandi personalizzati](../custom/creating-commands.md)
