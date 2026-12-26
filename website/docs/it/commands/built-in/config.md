---
title: "config"
description: "Ispeziona e modifica la configurazione del progetto, i target, le variabili e i task"
slug: "/it/docs/commands/built-in/config"
locale: "it"
canonicalId: "commands/built-in/config"
canonicalSha256: "213c8db2cf57f69c"
---

# config {#config}

`xec config` modifica la configurazione del progetto attraverso lo stesso loader, lo stesso schema e le stesse definizioni dei target usati in fase di esecuzione. Le modifiche preservano i commenti e le altre impostazioni non correlate nel file di progetto.

```bash
xec config [command]
xec conf [command]
xec cfg [command]
```

## Lettura della configurazione {#read-configuration}

```bash
xec config list
xec config list --path targets
xec config list --output json
xec config get targets.hosts.staging.host
xec config view --defaults
```

`list` legge la configurazione risolta. `--path` seleziona un sottoalbero annidato. Anche `list` accetta `--json`. `get` seleziona un singolo valore usando la notazione a punti. `view --defaults` distingue i valori predefiniti ereditati nella vista leggibile.

## Modifica dei valori {#edit-values}

```bash
xec config set name example
xec config set vars.REGION eu-west-1
xec config set targets.hosts.staging.port 2222 --json
xec config set vars.FEATURES '["search","reports"]' --json
xec config unset vars.OLD_REGION
```

I valori restano stringhe a meno che `--json` non analizzi un valore JSON. `set` e `unset` accettano `--dry-run` per mostrare la modifica proposta preservando il file. Una modifica aggiorna il documento del progetto e mantiene la configurazione ereditata nella sorgente originale.

```bash
xec config set vars.REGION eu-central-1 --dry-run
xec config --dry-run unset vars.OLD_REGION
```

## Modifica interattiva {#interactive-editing}

Esegui `xec config` in un terminale per esplorare target, variabili, task, valori predefiniti e impostazioni personalizzate. L'editor interattivo utilizza i prompt di Kit. L'annullamento termina la modifica corrente prima che venga salvata.

I comandi interattivi richiedono sia input che output su terminale. Le esecuzioni in CI, con input reindirizzato, con `--quiet` e le modalità con output per macchine richiedono argomenti espliciti per le operazioni che li supportano.

## Target {#targets}

```bash
xec config targets list
xec config targets add
xec config targets edit hosts.staging
xec config targets delete hosts.staging
xec config targets delete hosts.staging --force
```

`add` richiede in modo interattivo un host SSH, un container Docker o un pod Kubernetes insieme alle relative impostazioni di connessione. `edit` apre la definizione indicata. Un identificatore qualificato seleziona esattamente la voce desiderata, ad esempio `hosts.staging` o `containers.worker`. Un nome semplice è accettato quando identifica univocamente una definizione.

`delete` chiede conferma. `--force` conferma esplicitamente l'eliminazione della definizione indicata per l'automazione. `add`, `edit` e `delete` supportano `--dry-run`.

## Variabili {#variables}

```bash
xec config vars list
xec config vars set REGION eu-west-1
xec config vars set EMPTY ''
xec config vars set REGION
xec config vars delete REGION --force
xec config vars import .env.local
xec config vars export .env.export
```

Fornendo un valore a `vars set`, tale valore viene scritto direttamente, inclusa la stringa vuota. Omettendo il valore si apre un prompt. I nomi delle variabili usano lettere maiuscole, cifre e trattini bassi, iniziando con una lettera o un trattino basso.

`import` legge le assegnazioni dal file `.env` indicato. `export` scrive le variabili correnti nel file indicato. I riferimenti `$secret:` memorizzati vengono emessi come commenti che rimandano il lettore a `xec secrets get`.

`vars delete` richiede conferma in un terminale a meno che non sia presente `--force`. `set`, `delete` e `import` accettano `--dry-run`.

## Task {#tasks}

```bash
xec config tasks list
xec config tasks view build
xec config tasks create
xec config tasks validate
xec config tasks delete build --force
```

`view` mostra il task indicato. `create` apre un editor interattivo delle definizioni. `validate` verifica le forme di task supportate dall'esecutore. `delete` chiede conferma per il task indicato esatto, con `--force` per l'automazione. `create` e `delete` accettano `--dry-run`.

## Valori predefiniti {#defaults}

```bash
xec config defaults view
xec config defaults ssh
xec config defaults docker
xec config defaults k8s
xec config defaults commands
```

I quattro editor scrivono i valori predefiniti dei target o dei comandi al termine con successo dell'intero flusso di prompt. Ciascuno accetta `--dry-run`. I file ordinari possono mantenere impliciti i valori predefiniti. Usa `config set` per una modifica esplicita non presidiata.

Il codice sorgente attuale ricava l'editor dei valori predefiniti dei comandi dalle opzioni e dai sottocomandi nativi registrati. Non propone più gli schemi inesistenti `exec`, `sync` o il solo alias `cp`. Le chiavi sconosciute e i controlli validi solo per la singola invocazione vengono rifiutati. Questa modifica è più recente della versione pubblicata 0.12.0.

## Validazione e doctor {#validation-and-doctor}

```bash
xec config validate
xec config doctor --dry-run
xec config doctor
xec config doctor --defaults
```

`validate` carica la configurazione e segnala eventuali problemi relativi allo schema, ai target e alle definizioni dei task. Gli errori di validazione producono uno stato di uscita di errore. `validate --output json` restituisce un unico documento con `valid`, `errors` e `warnings`. `doctor --output json` include le proprie modifiche e il risultato della validazione in un unico documento.

`doctor` normalizza la versione della configurazione e propone i metadati di progetto mancanti. Nel codice sorgente attuale valida l'intero candidato proposto prima di scrivere qualsiasi correzione; anche opzioni non valide per i comandi nativi bloccano la scrittura. `--dry-run` valida e mostra in anteprima quel candidato senza salvarlo. `--defaults` aggiunge la baseline condivisa (`version: '1.0'` e il target locale), non un secondo inventario di ogni valore predefinito della CLI o degli adapter.

Queste correzioni relative a validazione e valori predefiniti sono più recenti della versione npm 0.12.0. In quella release, esamina le modifiche proposte ed esegui una validazione esplicita dopo la modifica. I metadati sono facoltativi e un target Kubernetes può legittimamente selezionare i pod per etichetta senza un nome esplicito del pod.

## Attendibilità della configurazione {#configuration-trust}

Una configurazione che contiene sostituzioni di comandi può eseguire codice durante il caricamento. L'approvazione è associata al contenuto del file esaminato.

```bash
xec config trust
xec config trust --list
xec config trust --revoke
```

`trust` cerca il file `.xec/config.yaml` o `.xec/config.yml` più vicino senza caricarne i comandi, quindi richiede l'approvazione. `--list` mostra le approvazioni esistenti. `--revoke` rimuove l'approvazione per la configurazione di progetto selezionata.

## Guide correlate {#related-guides}

- [File di configurazione](../../configuration/config-file.md)
- [Validazione della configurazione](../../configuration/advanced/validation.md)
- [Inspect](./inspect.md)
- [Secrets](./secrets.md)
