---
title: "Struttura del file di configurazione"
description: "Campi di configurazione, precedenza delle sorgenti e limiti implementati a runtime"
slug: "/it/docs/configuration/config-file"
locale: "it"
canonicalId: "configuration/config-file"
canonicalSha256: "609d5eb3fbf64b4f"
---

# Struttura del file di configurazione {#configuration-file-structure}

Il file di progetto descrive valori riutilizzabili, target di esecuzione e task. La
versione del formato è `version: '1.0'`; è indipendente dalla versione del pacchetto Xec
installato. `name` e `description` sono metadati facoltativi.

## Posizione del file {#file-location}

A partire dalla directory di lavoro, la ricerca preferisce la directory antenata più
vicina contenente `.xec/config.yaml` o `.xec/config.yml`, quindi il `package.json` più
vicino con `workspaces`, infine la radice `.git` più vicina. In assenza di riscontri,
ricade sulla directory di lavoro.

All'interno della radice scelta, `.xec/config.yaml` e `.xec/config.yml` precedono i file
`xec.yaml` e `xec.yml` nella directory radice. Se la directory di lavoro è diversa,
anche i suoi candidati `.xec` vengono controllati prima dei file nella radice. Viene
utilizzato il primo file di progetto trovato; questi candidati non vengono uniti tutti
insieme.

```bash
pnpm exec xec config validate
pnpm exec xec config --config .xec/preview.yaml validate
```

Un'opzione `--config` esplicita sostituisce la ricerca automatica del progetto per un
comando che supporta tale opzione. `XEC_CONFIG` aggiunge invece un file con priorità
maggiore alla configurazione individuata. Nessuna delle due rimuove i livelli globale,
d'ambiente o di profilo.

## Struttura principale {#root-structure}

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example
targets:
  local:
    type: local
tasks:
  runtime:
    command: node --version
profiles:
  staging:
    vars:
      app:
        name: example-staging
```

### Formato del file {#file-format}

Usa YAML UTF-8 e racchiudi tra virgolette i valori che devono rimanere stringhe.
L'indentazione a due spazi mantiene leggibili i mapping. Evita chiavi di mapping
duplicate: non possono rappresentare livelli di configurazione separati.

## Variabili {#variables-section}

Le variabili sono dati di configurazione riutilizzabili: stringhe, numeri, booleani,
array e oggetti annidati.

### Interpolazione {#variable-interpolation}

| Riferimento | Significato |
| --- | --- |
| `${vars.app.name}` o `${app.name}` | Una variabile di configurazione |
| `${env.HOME}` | Una variabile d'ambiente del processo |
| `${env.DEPLOY_ENV:staging}` | Variabile d'ambiente con fallback letterale |
| `${params.message}` | Un parametro del task, risolto per quella invocazione |
| `${secrets.api_key}` o `${secret:api_key}` | Un valore dal provider di segreti selezionato |
| `${cmd:git rev-parse --short HEAD}` | Stdout rifilato di un comando shell eseguito al caricamento |

Il separatore di fallback è `:`, non `:-` come in Bash. Un riferimento non risolto
fallisce; non viene sostituito silenziosamente con un valore vuoto. Non chiamare una
variabile di configurazione `env`, `params`, `cmd` o `secret`, che sono namespace
riservati.

### Sostituzione di comandi {#command-substitution}

Un riferimento a comando è configurazione eseguibile. Esamina e approva il file esatto
prima di caricarlo con l'[attendibilità della configurazione](../commands/built-in/config.md#configuration-trust).
Un comando che fallisce fa fallire il caricamento. Il salvataggio tramite
`ConfigurationManager` mantiene il template originale anziché scrivere su disco segreti
o stdout risolti.

Il codice sorgente attuale tratta parametri, override d'ambiente, segreti e stdout dei
comandi come dati terminali; non li valuta ricorsivamente come nuovi template. Questa
correzione di sicurezza è più recente rispetto alla versione pubblicata 0.12.0. Prima
dell'aggiornamento, non passare valori non attendibili in definizioni di comandi shell
interpolate.

## Target {#targets-section}

```yaml
targets:
  defaults:
    timeout: 30000
  local:
    type: local
  hosts:
    staging:
      host: staging.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
      hostKeyChecking: strict
  containers:
    worker:
      container: existing-worker
  pods:
    api:
      namespace: staging
      selector: app=api
```

Queste sono dichiarazioni; questo esempio non crea l'host, il container o il pod.
Usa riferimenti qualificati come `hosts.staging` quando un altro target potrebbe avere
lo stesso nome breve. Per la configurazione SSH il campo è `user`; l'API Core
programmatica usa `username`. Verifica la chiave host verificata prima di connetterti.

Imposta una scadenza di esecuzione in `targets.defaults.timeout` o nello specifico task.
Non esiste un'impostazione di esecuzione `timeout` a livello radice né `XEC_TIMEOUT`. I
valori predefiniti specifici dell'adattatore vanno sotto `targets.defaults.ssh`,
`.docker` o `.kubernetes`; consulta il [riferimento ai target](./targets/overview.md) per
i campi supportati.

## Task {#tasks-section}

```yaml
tasks:
  runtime:
    command: node --version
  message:
    params:
      - name: text
        type: string
        default: Ready
    env:
      MESSAGE: ${params.text}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: message
        args:
          text: Checks completed
```

Un task usa un comando, uno script o un elenco di passaggi. I passaggi possono eseguire
comandi, script o un altro task con nome. Non si deve dedurre una funzionalità non
supportata da una chiave YAML arbitraria: pianificazione, caching dei task, hook di eventi
e rollback automatico non sono implementati dall'esecutore di task della configurazione.
Il codice sorgente attuale rifiuta esplicitamente queste dichiarazioni precedentemente
accettate.

I valori predefiniti di task e passaggi, il fan-out, la cancellazione e le politiche di
fallimento sono descritti nella [guida ai task](./tasks/simple-tasks.md). Uno script può
implementare un flusso di lavoro più ricco tramite Ops. Un comando di ripristino non
dimostra che il ripristino sia riuscito; verifica la postcondizione prima di segnalare il
successo.

## Profili {#profiles-section}

```yaml
profiles:
  base:
    vars:
      environment: development
  staging:
    extends: base
    vars:
      environment: staging
    targets:
      local:
        type: local
        env:
          NODE_ENV: ${vars.environment}
```

Un profilo sovrascrive `vars` e `targets`. Selezionane uno con `XEC_PROFILE=staging`,
con l'opzione `profile` della libreria o con l'opzione `--profile` dichiarata da un
comando CLI. Non è un flag radice universale; `xec run` usa `XEC_PROFILE`. Un file
separato `.xec/profiles/staging.yaml` contiene il corpo del profilo, senza il wrapper
`profiles:`. I profili ereditati devono esistere; mantieni esplicita la loro relazione.

## Valori predefiniti dei comandi {#commands-section}

```yaml
commands:
  on:
    parallel: true
    maxConcurrent: 4
  logs:
    tail: 100
  docker:
    service:
      redis:
        port: '16379'
```

Il codice sorgente attuale li valida rispetto allo stesso albero di opzioni Commander che
analizza la CLI. Usa nomi canonici dei comandi (`copy`, non `cp`), nomi di opzioni in
camelCase e nomi reali dei sottocomandi annidati. I valori configurati sovrascrivono i
valori predefiniti del parser; prevalgono invece i valori espliciti passati da CLI,
inclusi `false`, `0` e una stringa vuota. Chiavi sconosciute causano un errore prima che
l'operazione proprietaria venga avviata.

I comandi che utilizzano questa sezione sono `on`, `in`, `copy`, `forward`, `watch`,
`logs` e `docker`. I controlli di invocazione come `config`, `profile`, `dryRun` e
`output` devono essere selezionati dalla riga di comando. Non esiste un contenitore
generico `commands.defaults`. Queste correzioni di precedenza e validazione non sono
presenti in npm 0.12.0; con quella versione, passa le opzioni critiche in modo esplicito
e verifica il comportamento effettivo.

## Script {#scripts-section}

Lo schema esistente contiene `scripts.env`, `scripts.globals` e `scripts.sandbox`, ma
il loader degli script non implementa tali controlli. Anche `profile.env` alimenta
`scripts.env` e non è un modo affidabile per configurare i processi. Non usare nessuno
di essi come confine di sicurezza.

Imposta esplicitamente i valori di processo nello script o in un mapping `env` del
task/target. Importa i moduli in modo esplicito. Per l'isolamento, usa un container reale
o un altro confine di esecuzione e verificane le restrizioni.

## Segreti {#secrets-section}

```yaml
secrets:
  provider: env
```

I provider implementati sono `local`, `env` e `git`. Il provider d'ambiente legge per
impostazione predefinita le variabili `SECRET_*`. Il provider locale memorizza segreti
cifrati; configurane l'archiviazione tramite il [comando secrets](../commands/built-in/secrets.md).
Nomi dichiarati come `vault`, `aws-secrets`, `1password` e `dotenv` non hanno alcuna
implementazione e vengono rifiutati.

La configurazione del provider viene selezionata prima dell'interpolazione generale delle
variabili; non dare per scontato che un'espressione `${...}` all'interno della
configurazione del provider sia già stata risolta. Passa al provider la configurazione
concreta richiesta dalla sua API.

## Estensioni non supportate {#extensions-section}

La versione pubblicata 0.12.0 accettava un array `extensions` ma non caricava nulla da
esso. Il codice sorgente attuale rimuove tale schema e rifiuta la chiave prima
dell'inizializzazione o della sostituzione dei comandi. Inserisci un comando nativo in
`.xec/commands/`, importa un normale pacchetto da uno script oppure dichiara i task
direttamente. Non esiste alcun manifest delle estensioni né alcun ciclo di vita di
installazione delle estensioni.

## Precedenza della configurazione {#configuration-precedence}

| Priorità, dalla più bassa alla più alta | Sorgente |
| --- | --- |
| 1 | Base integrata |
| 2 | Configurazione globale |
| 3 | File di progetto o file `--config` esplicito |
| 4 | File `XEC_CONFIG` aggiuntivo |
| 5 | Override basati su percorso `XEC_*` |
| 6 | Profilo attivo |

Ad esempio, `XEC_VARS_APP_NAME=web` scrive la stringa `web` in `vars.app.name`. Tutti i
trattini bassi separano i componenti del percorso; questo meccanismo non può esprimere un
trattino basso letterale in una chiave. I parametri dei task sono dati di invocazione
separati. Il codice sorgente attuale rifiuta inoltre definizioni eseguibili di
task/profili fornite tramite percorsi d'ambiente anziché tramite file di configurazione
esaminati.

## Validazione {#schema-validation}

```bash
pnpm exec xec config --output json validate
pnpm exec xec config doctor --dry-run
```

La CLI verifica la configurazione e lo schema dei valori predefiniti dei comandi nativi.
Non dimostra l'accesso remoto, la correttezza degli script o lo stato di salute del
deployment. `doctor` è una modifica esplicita: esamina le modifiche proposte prima di
applicarle. Non è prevista alcuna migrazione automatica da un presunto formato di
configurazione precedente.

## Vedi anche {#see-also}

- [Panoramica della configurazione](./overview.md)
- [CLI di configurazione](../commands/built-in/config.md)
- [Variabili](./variables/overview.md)
- [Task](./tasks/simple-tasks.md)
- [Target](./targets/overview.md)
