---
title: "Validazione della configurazione"
description: "Verifica la configurazione, interpreta il risultato e aggiungi controlli preliminari espliciti senza eseguire un deploy."
slug: "/it/docs/configuration/advanced/validation"
locale: "it"
canonicalId: "configuration/advanced/validation"
canonicalSha256: "2ffc2465c3fd1ac8"
---

# Validazione della configurazione {#configuration-validation}

Verifica la configurazione prima di eseguire un'operazione. Distingui tre domande:
il documento è caricabile, la sua configurazione è supportata e il target
previsto è in grado di eseguire l'operazione? Una verifica della configurazione
riuscita attesta soltanto i controlli effettivamente eseguiti; non è una ricevuta
di deploy.

:::warning Limitazione di Xec 0.13.0
La CLI può segnalare una configurazione predefinita valida dopo che un file YAML
malformato è stato ignorato dal loader non rigoroso. Non usare `xec config validate`
da solo come controllo di ammissione fail-closed per un file non attendibile o
appena modificato. Il controllo rigoroso esplicito tramite libreria illustrato
di seguito rifiuta i fallimenti di caricamento. Questa limitazione permane
nella 0.13.0. La prossima release rifiuterà i file di configurazione malformati
o illeggibili in ogni modalità del loader e rifiuterà un file selezionato
esplicitamente se mancante. I percorsi di rilevamento opzionali potranno
comunque essere assenti. Finché quella release non sarà installata, usa il
controllo rigoroso descritto di seguito.
:::

## Cosa viene verificato {#validation-levels}

| Livello | Controlli | Non garantisce |
| --- | --- | --- |
| Caricamento | Parsing YAML, selezione della sorgente, risoluzione dei profili e interpolazione dei valori | Che ogni file atteso sia stato caricato da un chiamante non rigoroso |
| Configurazione | Sintassi della versione, campi dei target, definizioni dei task, ereditarietà dei profili, provider di segreti supportati e impostazioni predefinite dei comandi CLI | Connettività remota o prontezza dell'applicazione |
| Preflight dell'operazione | Controlli implementati esplicitamente dal task o dall'applicazione | Rollback automatico, esecuzione exactly-once o autorizzazione a modificare un target |

La validazione può caricare la configurazione. Un `${cmd:...}` configurato è
codice eseguibile e i provider di segreti possono leggere stato esterno. Usa
`evaluateCommands: false` per un controllo tramite libreria che debba rifiutare
tali valutazioni. Un rifiuto significa che il valore non è stato determinato
secondo tale policy.

### Validazione dello schema {#1-schema-validation}
Il validatore controlla i campi di configurazione supportati. Non garantisce una
verifica JSON Schema completa di ogni valore arbitrario sotto `vars`.

### Validazione semantica {#2-semantic-validation}
Il parsing dei task, l'ereditarietà dei profili e gli schemi dei valori
predefiniti dei comandi eseguono controlli diversi. Valori di runtime mancanti
o la risoluzione dei target possono fallire più tardi, durante l'esecuzione.

### Validazione a runtime {#3-runtime-validation}
Esegui probe espliciti e delimitati contro il target previsto. La validazione
della configurazione di per sé non esegue alcun test di prontezza remoto.

## Struttura della configurazione {#configuration-schema}

### Struttura {#schema-structure}
Una configurazione ha un campo `version` e i campi opzionali `vars`, `targets`,
`tasks`, `profiles`, `scripts`, `commands` e `secrets`. Consulta il
[riferimento della configurazione](../config-file.md) per ciascun contratto supportato.

### Tipi {#type-validation}
Mantieni numeri e booleani tipizzati in YAML. Le sovrascritture tramite
variabili d'ambiente sono stringhe; valida le conversioni specifiche
dell'applicazione invece di dare per scontata una coercizione automatica.

## Ispezionare una configurazione {#validation-commands}

### Validazione di base {#basic-validation}

Esegui questi comandi in un progetto con una configurazione revisionata:

```bash
pnpm exec xec config validate
pnpm exec xec config --output json validate
pnpm exec xec config --config .xec/config.yaml --profile staging validate
pnpm exec xec config tasks validate
```

`--config` seleziona il file e `--profile` seleziona l'ambiente. `tasks
validate` controlla le definizioni dei task; non li esegue. `config validate`
non dispone delle opzioni `--runtime`, `--strict`, `--targets`, `--errors-only`
o `--report`. Usa `xec config --help` e la guida dei sottocomandi per lo schema
effettivo del comando installato.

### Validazione dettagliata {#detailed-validation}
Il risultato JSON separa errori e avvisi. Segue lo stesso percorso di validazione
dell'output leggibile dall'utente, con gli stessi limiti.

Ispeziona separatamente i valori risolti:

```bash
pnpm exec xec config list --path targets
pnpm exec xec config get vars.region
pnpm exec xec config --profile staging view
pnpm exec xec inspect tasks check --explain
```

La configurazione risolta può contenere valori sensibili. Evita di raccogliere
un'intera configurazione in un log CI condiviso; seleziona solo i campi necessari
per la diagnosi.

### Validazione selettiva {#selective-validation}
`config tasks validate` controlla le definizioni dei task. Per un'altra sezione,
selezionala con `config list --path` e aggiungi il controllo tipizzato
dell'applicazione proprietaria; non esiste un'opzione generica `--targets` o
`--variables` per la validazione.

## Rifiutare esplicitamente gli errori di caricamento {#custom-validation}

### Script di validazione {#validation-scripts}

Installa `@xec-sh/ops` come dipendenza di progetto fissata. Salva questo codice
come `.xec/check-config.ts` ed esegui `pnpm exec xec run .xec/check-config.ts`:

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
  configFilePath: '.xec/config.yaml',
  strict: true,
  evaluateCommands: false,
});

await manager.load();
const diagnostics = await manager.validate();
if (diagnostics.length > 0) {
  throw new Error(diagnostics.map(item => `${item.path}: ${item.message}`).join('\n'));
}
console.log('Configuration loaded and validated');
```

Un file selezionato mancante o malformato viene rifiutato. Il caricamento rigoroso
rifiuta sia gli avvisi sia gli errori di validazione. Questo controllo tramite
Ops non sostituisce la validazione da parte della CLI delle opzioni dei comandi
integrati; usali entrambi quando la configurazione dichiara `commands`. Se la
validazione necessita di un segreto o di un provider eseguibile, definisci
esplicitamente il relativo ambito consentito invece di sostituirlo con un valore
vuoto.

### Validazione pre-esecuzione {#pre-execution-validation}

Un task di script YAML fa riferimento a quel file; non contiene JavaScript inline:

```yaml
version: "1.0"
tasks:
  check-config:
    script: .xec/check-config.ts
  check:
    steps:
      - task: check-config
      - command: pnpm typecheck
```

### Regole applicative {#validation-rules}

Usa un primo passaggio esplicito per il preflight. I campi `hooks`, `dependsOn`,
`schedule` e regole `validation` arbitrarie nei task non sono implementati. Per
i grafi delle dipendenze, usa l'[API Pipeline](../../ops/pipeline.md); per regole
specifiche dell'applicazione, scrivi una funzione tipizzata richiamata dal task.

## Diagnosticare una configurazione rifiutata {#common-validation-errors}

| Diagnostica | Verifica |
| --- | --- |
| Errore di caricamento YAML | La sintassi e il file esatto selezionato da `--config` o `configFilePath` |
| Versione mancante o non valida | Una `version` di configurazione come `"1.0"`; distinta dalla versione del pacchetto Xec |
| Porta SSH non valida | Un numero compreso tra 1 e 65535 |
| Riferimento a container o pod mancante | I campi target `container`/`image` oppure `pod`/`selector` |
| Task non valido | Esattamente uno tra `command`, `script` o `steps`, oltre ai campi di task supportati |
| Errore di ereditarietà del profilo | Il profilo base indicato esiste e l'ereditarietà è aciclica |
| Provider di segreti non supportato | Un provider implementato: `local`, `env` o `git` |
| Impostazione predefinita di comando non valida | Nome e tipo dell'opzione nello schema CLI reale di quel comando |

### Campi obbligatori mancanti {#missing-required-fields}
Valida la configurazione effettiva e conferma che sia stata caricata la sorgente
prevista. I valori predefiniti possono fornire valori; la loro presenza non
dimostra che il file li abbia dichiarati.

### Riferimenti non validi {#invalid-references}
Verifica il target o l'identificatore del task annidato rispetto alla
configurazione prevista. Una forma sintatticamente valida da sola non dimostra
che una risorsa remota esista.

### Dipendenze circolari {#circular-dependencies}
Rimuovi i cicli nell'ereditarietà dei profili e nelle chiamate annidate tra
task. Per un DAG di dipendenze, usa l'API Pipeline anziché campi `dependsOn`
non supportati negli step dei task.

### Incongruenze di tipo {#type-mismatches}
Usa il tipo di parametro dichiarato dal task e converti esplicitamente gli input
esterni. Una stringa come `"8080"` non diventa automaticamente un valore di
porta a livello applicativo.

Le variabili sono dati, non una dichiarazione di schema: definire `vars.port`
non stabilisce un minimo, un massimo o una regola di business. Dichiara i tipi
dei parametri dei task dove applicabile e valida i vincoli di dominio nel
codice. Per valori non definiti, usa un valore predefinito intenzionale solo
quando ha un significato operativo valido.

## Variabili {#variable-validation}

### Variabili non definite {#undefined-variables}
Fornisci esplicitamente i valori richiesti. Un valore predefinito deve
rappresentare una scelta valida, non nascondere una credenziale, un target o
un'identità di rilascio mancante.

### Risoluzione {#variable-resolution}
Usa `config get vars.NAME` per un valore selezionato. I parametri dei task si
risolvono nel contesto di invocazione; ispezionare una definizione non fornisce
i relativi input di runtime.

### Riferimenti circolari {#circular-references}
Mantieni aciclici i riferimenti tra variabili dichiarate. Il controllo
dell'autoreferenza diretta da parte del validatore non garantisce che ogni
possibile grafo di interpolazione venga risolto.

## Target {#target-validation}

### Connettività {#connectivity-testing}
Scegli esplicitamente un probe di sola lettura e una scadenza. Un probe
riuscito dimostra soltanto la capacità e il target osservati in quel momento.

### SSH {#ssh-target-validation}
Lo schema controlla l'host e la porta. Autenticazione, attendibilità della chiave
host e permessi dei comandi sono stabiliti dall'operazione SSH, non dalla
validazione YAML.

### Docker {#docker-target-validation}
Dichiara un container o un'immagine ed elenchi di volumi/porte tipizzati
correttamente. L'adattatore Docker gestisce inventario, errori del daemon e
prontezza; la validazione non scarica le immagini.

### Kubernetes {#kubernetes-target-validation}
Dichiara un pod o un selettore e il namespace/contesto previsto. L'operazione
Kubernetes stabilisce l'accesso al cluster, la selezione delle risorse e i
permessi.

## Task {#task-validation}

### Forma di esecuzione {#task-structure}
Ogni task seleziona una forma: un comando, un percorso di script o un elenco di
step. I campi eseguibili non supportati vengono rifiutati invece di essere
trattati come funzionalità attive.

### Dipendenze degli step {#step-dependencies}
Usa step ordinati o la modalità parallela limitata del task. Uno step YAML non
ha un contratto DAG `dependsOn`; l'API separata Pipeline invece sì.

### Parametri {#parameter-validation}
Dichiara `required`, `type` e i vincoli applicabili come `values` per enum o
`min`/`max` numerici. Verifica le regole di business trasversali ai campi nella
funzione proprietaria.

## Profili {#profile-validation}

### Ereditarietà {#inheritance-chain}
Mantieni definito il profilo base e aciclica la catena `extends`. Valida il
profilo effettivamente selezionato dall'operatore, inclusi i file di profilo
separati.

### Unione {#profile-merging}
Usa `config --profile staging view` per ispezionare la vista effettiva
selezionata. In questo loader i profili sovrascrivono la configurazione del
progetto e quella derivata dall'ambiente; consulta
[precedenza delle sorgenti](../../ops/config.md#config-sources-priority-order).

## Verificare l'ambiente previsto {#environment-validation}

### Controlli dell'ambiente {#environment-checks}

La validazione della configurazione non si connette ai server SSH, non scarica
immagini Docker, non interroga Kubernetes e non ispeziona lo stato di salute
dell'applicazione. Aggiungi controlli di sola lettura sullo stesso target
esplicito che eseguirà l'operazione. Ad esempio, dopo aver revisionato e
registrato la chiave host SSH:

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
  const result = await server`node --version`.timeout('10s');
  console.log(result.stdout.trim());
} finally {
  await dispose();
}
```

Questo script autonomo rilascia il proprio engine predefinito nel blocco
`finally`. In un'applicazione condivisa, il proprietario di tale engine ne
controlla il rilascio. Verifica solo le capacità necessarie all'operazione. Un
server raggiungibile non implica spazio su disco disponibile, permessi
sufficienti o un servizio sano; verifica questi requisiti tramite l'API
dell'applicazione proprietaria. Un probe fallito non deve mai ripiegare
sull'esecuzione locale.

### Controlli delle risorse {#resource-validation}
Misura disco, memoria o capacità di servizio richiesti tramite l'API ordinaria
del target. Non usare la capacità della macchina locale come prova per un target
remoto.

## Automazione e report {#continuous-validation}

### Feedback in pre-commit {#pre-commit-hooks}
Un controllo in pre-commit può ridurre i tempi di feedback dopo una modifica.
Limitalo agli input modificati; il suo successo non autorizza un deploy
successivo.

### Integrazione CI {#cicd-integration}

Esegui il controllo rigoroso esplicito e i controlli sui progetti interessati
prima di una mutazione. Fissa la CLI e le librerie nel lockfile, installa le
dipendenze congelate e riutilizza i risultati positivi solo per gli esatti input
verificati. Un controllo in pre-commit è un feedback utile; il percorso di
deploy mantiene comunque la propria decisione di ammissione.

### Accettazione dell'operazione {#automated-testing}
Verifica sia i percorsi di errore sia quelli di successo: file mancanti, YAML
malformati, campi di task non supportati, trust rifiutato e target non
disponibili. Usa fixture monouso; i test di configurazione non devono effettuare
deploy in produzione come effetto collaterale.

### Risultato CLI strutturato {#validation-reports}

#### Salvare un report {#generate-reports}

```bash
pnpm exec xec config --output json validate > validation.json
```

#### Campi del report {#report-format}

Il risultato ha questa struttura:

```json
{
  "valid": true,
  "errors": [],
  "warnings": []
}
```

La CLI imposta un codice di uscita diverso da zero per gli errori segnalati. Gli
avvisi sono separati dagli errori. Preserva lo stato di uscita e la diagnostica;
non dedurre mai il successo dall'esistenza del file di output. La limitazione del
loader della 0.13.0 descritta sopra si applica anche a questo risultato JSON. Non
esistono un report HTML integrato né un test di connettività implicito.

## Policy di validazione {#best-practices}

### Validare al confine di input {#1-validate-early-and-often}
Rifiuta gli input non validi prima di avviare un effetto, poi passa i valori
validati all'operazione invece di rieseguire il parsing su dati diversi in
seguito.

### Usare un loader rigoroso esplicito {#2-use-strict-mode}
Per la 0.13.0, usa il controllo tramite libreria illustrato sopra quando un file
ignorato deve essere un errore bloccante. Non esiste un equivalente CLI
`config validate --strict`.

### Mantenere i controlli riproducibili {#3-automate-validation}
Fissa la toolchain e le dipendenze. Lega i risultati di accettazione
riutilizzabili alle effettive identità di configurazione e artefatto, non solo a
un timestamp.

### Spiegare ogni regola {#4-document-validation-rules}
Descrivi l'errore e l'azione correttiva accanto al task o all'API proprietaria.
Non dichiarare dati arbitrari in `vars.validation` come policy eseguibile.

### Separare i controlli statici da quelli live {#5-progressive-validation}
Esegui i controlli statici durante la preparazione. Verifica lo stato mutevole
del target in prossimità dell'operazione che ne dipende, senza ripetere build o
test invariati.

## Risoluzione dei problemi {#troubleshooting}

### Individuare l'errore {#validation-failures}

Conferma innanzitutto la versione installata, il file selezionato e il profilo
attivo. Riconduci l'errore al livello proprietario: caricamento YAML, validazione
della configurazione, risoluzione del target e infine esecuzione dell'operazione.
Un'anteprima non esegue l'operazione e non può dimostrarne l'esito a runtime.
Tieni i segreti fuori dagli allegati diagnostici.

### Correggere l'input proprietario {#common-solutions}
Correggi il documento, il target o il parametro selezionato. Non ritentare una
mutazione per verificare se un errore di configurazione è scomparso e non
silenziare gli avvisi di caricamento.

## Applicare il risultato {#next-steps}
Procedi solo quando gli input richiesti e le osservazioni sul target sono
accertati. Mantieni una decisione di ripristino esplicita per gli esiti
sconosciuti dell'operazione; una validazione riuscita non può trasformare un
deploy non confermato in un fallimento noto.

## Vedi anche {#see-also}

- [Sorgenti e campi di configurazione](../config-file.md)
- [Comandi CLI di configurazione](../../commands/built-in/config.md)
- [Task e relativi limiti di esecuzione](../tasks/overview.md)
- [Valori d'ambiente](../variables/environment.md)
- [Risoluzione dei problemi di configurazione](./troubleshooting.md)
