---
title: "Panoramica delle variabili"
description: "Comprendere il sistema delle variabili nella configurazione di Xec"
slug: "/it/docs/configuration/variables/overview"
locale: "it"
canonicalId: "configuration/variables/overview"
canonicalSha256: "235c22a4a23ea287"
---

# Panoramica delle variabili {#variables-overview}

Le variabili forniscono valori di configurazione dinamici che possono essere riutilizzati in tutta la configurazione di Xec. Consentono configurazioni flessibili e conformi al principio DRY (Don't Repeat Yourself), in grado di adattarsi a diversi ambienti e contesti.

## Tipi di variabili {#variable-types}

### Variabili semplici {#simple-variables}

```yaml
vars:
  # Strings
  appName: myapp
  environment: production
  
  # Numbers
  port: 8080
  replicas: 3
  timeout: 30000
  
  # Booleans
  debug: false
  enableCache: true
```

### Variabili complesse {#complex-variables}

```yaml
vars:
  # Objects
  database:
    host: db.example.com
    port: 5432
    name: production_db
    credentials:
      username: dbuser
      password: ${secrets.db_password}
  
  # Arrays
  servers:
    - web1.example.com
    - web2.example.com
    - web3.example.com
  
  # Mixed structures
  config:
    features:
      - name: feature-a
        enabled: true
      - name: feature-b
        enabled: false
    settings:
      maxConnections: 100
      timeout: 30s
```

## Interpolazione delle variabili {#variable-interpolation}

### Interpolazione di base {#basic-interpolation}

```yaml
vars:
  name: myapp
  version: "1.2.3"
  tag: "${name}:${version}"  # Result: myapp:1.2.3

tasks:
  deploy:
    command: docker run ${tag}
```

### Variabili annidate {#nested-variables}

```yaml
vars:
  env: production
  region: us-east-1
  endpoint: "https://api.${region}.example.com/${env}"
  
  database:
    host: db.example.com
    port: 5432
    url: "postgres://${database.host}:${database.port}/mydb"
```

### Accesso agli array {#array-access}

Gli elementi degli array vengono indirizzati con la notazione a indice puntato (la sintassi con parentesi quadre come `${servers[0]}` non è supportata):

```yaml
vars:
  servers:
    - primary.example.com
    - secondary.example.com
  
  primaryServer: ${servers.0}
  backupServer: ${servers.1}
```

## Sorgenti delle variabili {#variable-sources}

### 1. Variabili di configurazione {#1-configuration-variables}

Definite nella sezione `vars`:

```yaml
vars:
  appName: myapp
  version: "2.0.0"
```

### 2. Variabili d'ambiente {#2-environment-variables}

Accesso all'ambiente di sistema:

```yaml
vars:
  home: ${env.HOME}
  user: ${env.USER}
  customPath: ${env.CUSTOM_PATH}
  
  # With defaults (everything after ':' is the default)
  apiUrl: ${env.API_URL:http://localhost:3000}
  logLevel: ${env.LOG_LEVEL:info}
```

### 3. Segreti {#3-secrets}

Accesso ai valori protetti:

```yaml
vars:
  apiKey: ${secrets.api_key}
  dbPassword: ${secrets.database_password}
  sshKey: ${secrets.deploy_key}
```

### 4. Parametri dei task {#4-task-parameters}

Accesso ai parametri dei task:

```yaml
tasks:
  deploy:
    params:
      - name: version
        required: true
    command: |
      docker pull myapp:${params.version}
      docker run myapp:${params.version}
```

### 5. Sostituzione di comandi {#5-command-substitution}

`${cmd:command}` esegue un comando shell **al momento del caricamento della configurazione** e sostituisce il suo stdout privato degli spazi bianchi alle estremità:

```yaml
vars:
  git_sha: ${cmd:git rev-parse --short HEAD}
  build_date: ${cmd:date +%Y-%m-%d}
  current_user: ${cmd:whoami}
```

Mantieni questi comandi rapidi — vengono eseguiti a ogni caricamento della configurazione. Se il comando fallisce, il caricamento fallisce con un errore descrittivo. L'output risolto non viene mai riscritto su disco quando la configurazione viene salvata.

:::danger Una configurazione che usa questa funzionalità è codice eseguibile

Il comando viene eseguito con la tua identità e le tue credenziali ogni volta che un comando xec
legge il file. Una configurazione arriva tramite `git clone` come qualsiasi altro file,
quindi, senza un controllo preventivo, entrare in una directory ed eseguire `xec` avvierebbe i comandi
del suo autore.

Per questo motivo Xec rifiuta di caricare una configurazione che contiene `${cmd:...}` finché
non l'hai approvata, mostrandoti cosa eseguirebbe:

```console
$ xec config get vars.sha
Error: /srv/app/.xec/config.yaml runs commands when it is loaded, and has
not been approved.

    git rev-parse --short HEAD

These run as you, with your credentials, every time any xec command reads
this configuration. Review them, then approve with:

    xec config trust
```

L'approvazione viene registrata in base al **contenuto** del file, quindi modificarlo comporta una nuova
richiesta — una configurazione approvata non può essere modificata silenziosamente in
un'altra. `xec config trust --revoke` la revoca; `--list` mostra
tutto ciò che è stato approvato.

In una pipeline che esegue una configurazione di tua proprietà, `XEC_TRUST_CONFIG=1` approva
per quella singola esecuzione senza registrare nulla. Impostalo solo quando la
configurazione è tua.

Le configurazioni che non usano la sostituzione di comandi non sono mai bloccate e non richiedono mai
conferma.
:::

## Ambito delle variabili {#variable-scope}

### Ambito globale {#global-scope}

Disponibili ovunque:

```yaml
vars:
  globalVar: "available-everywhere"

tasks:
  use-global:
    command: echo ${globalVar}

profiles:
  prod:
    vars:
      url: "https://${globalVar}.example.com"
```

### Ambito di profilo {#profile-scope}

Sovrascrivono le variabili globali:

```yaml
vars:
  environment: development

profiles:
  production:
    vars:
      environment: production  # Overrides global

tasks:
  show-env:
    command: echo ${environment}  # Uses profile value
```

### Ambito di task {#task-scope}

I task non hanno una propria sezione `vars:` — usa i parametri dei task con valori predefiniti per i valori locali al task:

```yaml
tasks:
  scoped:
    params:
      - name: taskVar
        default: "only-in-this-task"
    command: echo ${params.taskVar}
```

### Ambito di step {#step-scope}

L'output di uno step può essere registrato come variabile per gli step successivi. Il valore registrato è l'**output dello step come stringa, privato degli spazi bianchi alle estremità**:

```yaml
tasks:
  multi-step:
    steps:
      - command: echo "test"
        register: output
      
      - command: echo "Result: ${output}"
        # output only available after registration
```

## Valori predefiniti {#default-values}

I valori predefiniti usano i due punti semplici — tutto ciò che segue il primo `:` è il valore predefinito. La sintassi in stile Bash `:-` **non** è supportata (con `${env.PORT:-8080}` il valore predefinito sarebbe letteralmente `-8080`):

```yaml
vars:
  port: ${env.PORT:8080}
  
  # Nested defaults
  database:
    host: ${env.DB_HOST:localhost}
    port: ${env.DB_PORT:5432}
    name: ${env.DB_NAME:development}
```

Un riferimento privo di valore predefinito fa fallire il caricamento della configurazione quando non può essere risolto:

```yaml
vars:
  required: ${env.REQUIRED_VAR}       # Fails if not set
  optional: ${env.OPTIONAL_VAR:default}  # Has default
```

## Cosa può e cosa non può fare l'interpolazione {#what-interpolation-can-and-cannot-do}

L'interpolazione è una **ricerca di percorso**, non un linguaggio di espressioni. Non ci sono chiamate a metodi, operazioni aritmetiche o operatori ternari dentro `${...}`:

```yaml
vars:
  name: "My App"
  servers: [web1, web2, web3]

  first: ${servers.0}              # ✅ path lookup
  greeting: "Hello ${name}"        # ✅ string composition
  # lower: ${name.toLowerCase()}   # ❌ not supported
  # port: ${base + offset}         # ❌ not supported
  # replicas: ${env == 'prod' ? 5 : 1}  # ❌ not supported
```

Per i valori calcolati, esegui un comando shell al momento del caricamento con `${cmd:...}`:

```yaml
vars:
  name: "My App"
  slug: ${cmd:echo "My App" | tr ' ' '-' | tr '[:upper:]' '[:lower:]'}
  host_count: ${cmd:wc -l < hosts.txt}
```

La logica condizionale appartiene alle clausole `when:` dei task (che supportano `==`, `!=`, `<`, `<=`, `>`, `>=`, `&&`, `||`, `!` e le parentesi) oppure agli step di script.

## Ordine di risoluzione delle variabili {#variable-resolution-order}

Le sorgenti di configurazione vengono unite in questo ordine — le sorgenti successive sovrascrivono le precedenti:

1. **Valori predefiniti integrati** - Priorità più bassa
2. **Configurazione globale** - `~/.xec/config.yaml`
3. **Configurazione di progetto** - `.xec/config.yaml` (o `xec.yaml`)
4. **File `XEC_CONFIG`** - File aggiuntivo referenziato dalla variabile d'ambiente
5. **Variabili d'ambiente `XEC_*`** - es. `XEC_VARS_PORT=9000` imposta `vars.port`
6. **Profilo attivo** - Selezionato tramite `XEC_PROFILE`; priorità più alta

I parametri dei task (`${params.name}`) vengono forniti a ogni invocazione e risolti nel proprio namespace, al di fuori di questa unione.

## Escape delle variabili {#escaping-variables}

Solo le sequenze `${...}` vengono interpolate. Per produrre un `${...}` letterale, esegui l'escape con un backslash:

```yaml
vars:
  literal: "costs \${amount} dollars"   # stays ${amount}
  price: "Price: $100"                  # no ${...}, left untouched
  command: echo $HOME                   # shell variable, untouched by Xec
```

## Best practice {#best-practices}

### 1. Usa nomi descrittivi {#1-use-descriptive-names}

```yaml
# Good
vars:
  apiEndpoint: https://api.example.com
  maxRetries: 3

# Bad
vars:
  url: https://api.example.com
  n: 3
```

### 2. Raggruppa le variabili correlate {#2-group-related-variables}

```yaml
vars:
  database:
    host: db.example.com
    port: 5432
    name: myapp
  
  cache:
    host: cache.example.com
    port: 6379
```

### 3. Fornisci valori predefiniti {#3-provide-defaults}

```yaml
vars:
  # Always provide sensible defaults
  port: ${env.PORT:8080}
  environment: ${env.NODE_ENV:development}
```

### 4. Documenta le variabili {#4-document-variables}

```yaml
vars:
  # Maximum number of retry attempts for API calls
  maxRetries: 3
  
  # API endpoint URL (must include protocol)
  apiUrl: https://api.example.com
```

### 5. Valida in anticipo {#5-validate-early}

I riferimenti senza valori predefiniti fanno fallire il caricamento della configurazione quando non sono risolvibili, facendo emergere subito i valori obbligatori:

```yaml
vars:
  apiKey: ${secrets.api_key}       # load fails if the secret is missing
  dbHost: ${env.DB_HOST}           # load fails if DB_HOST is not set
```

```bash
# Check the configuration before running tasks
xec config validate
```

## Problemi comuni {#common-issues}

### Riferimenti circolari {#circular-references}

```yaml
# This causes infinite loop
vars:
  a: ${b}
  b: ${a}  # Error: circular reference
```

### Variabili non definite {#undefined-variables}

```yaml
vars:
  # This fails if MISSING is not defined
  value: ${env.MISSING}
  
  # Use default to prevent failure
  value: ${env.MISSING:default}
```

### Incongruenze di tipo {#type-mismatches}

Una variabile che costituisce l'intero valore mantiene il proprio tipo YAML (numero, booleano, oggetto); una variabile incorporata in una stringa più lunga viene convertita in stringa:

```yaml
vars:
  port: 8080         # Number — stays a number in ${port}
  portString: "8080" # String

tasks:
  connect:
    command: connect --port ${port}
```

## Debug delle variabili {#debugging-variables}

### Mostra i valori risolti {#show-resolved-values}

```bash
# Show all variables
xec config list --path vars

# Show specific variable
xec config get vars.database.host

# Debug configuration loading
XEC_DEBUG=true xec run task
```

## Prossimi passi {#next-steps}

- [Variabili d'ambiente](./environment.md) - Utilizzo delle variabili d'ambiente

## Vedi anche {#see-also}

- [File di configurazione](../config-file.md) - Definizione delle variabili
- [Profili](../profiles/overview.md) - Variabili specifiche del profilo
- [Best practice](../advanced/best-practices.md) - Pattern per le variabili
