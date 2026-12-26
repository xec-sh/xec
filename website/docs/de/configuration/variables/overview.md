---
title: "Variablenübersicht"
description: "Das Variablensystem in der Xec-Konfiguration verstehen"
slug: "/de/docs/configuration/variables/overview"
locale: "de"
canonicalId: "configuration/variables/overview"
canonicalSha256: "235c22a4a23ea287"
---

# Variablenübersicht {#variables-overview}

Variablen stellen dynamische Konfigurationswerte bereit, die in der gesamten Xec-Konfiguration wiederverwendet werden können. Sie ermöglichen flexible, redundanzfreie (DRY – Don't Repeat Yourself) Konfigurationen, die sich an verschiedene Umgebungen und Kontexte anpassen.

## Variablentypen {#variable-types}

### Einfache Variablen {#simple-variables}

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

### Komplexe Variablen {#complex-variables}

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

## Variableninterpolation {#variable-interpolation}

### Grundlegende Interpolation {#basic-interpolation}

```yaml
vars:
  name: myapp
  version: "1.2.3"
  tag: "${name}:${version}"  # Result: myapp:1.2.3

tasks:
  deploy:
    command: docker run ${tag}
```

### Verschachtelte Variablen {#nested-variables}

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

### Array-Zugriff {#array-access}

Array-Elemente werden über die Punkt-Index-Notation adressiert (eine Klammer-Syntax wie `${servers[0]}` wird nicht unterstützt):

```yaml
vars:
  servers:
    - primary.example.com
    - secondary.example.com
  
  primaryServer: ${servers.0}
  backupServer: ${servers.1}
```

## Variablenquellen {#variable-sources}

### 1. Konfigurationsvariablen {#1-configuration-variables}

Im Abschnitt `vars` definiert:

```yaml
vars:
  appName: myapp
  version: "2.0.0"
```

### 2. Umgebungsvariablen {#2-environment-variables}

Zugriff auf die Systemumgebung:

```yaml
vars:
  home: ${env.HOME}
  user: ${env.USER}
  customPath: ${env.CUSTOM_PATH}
  
  # With defaults (everything after ':' is the default)
  apiUrl: ${env.API_URL:http://localhost:3000}
  logLevel: ${env.LOG_LEVEL:info}
```

### 3. Secrets {#3-secrets}

Zugriff auf geschützte Werte:

```yaml
vars:
  apiKey: ${secrets.api_key}
  dbPassword: ${secrets.database_password}
  sshKey: ${secrets.deploy_key}
```

### 4. Task-Parameter {#4-task-parameters}

Zugriff auf Task-Parameter:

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

### 5. Befehlsersetzung {#5-command-substitution}

`${cmd:command}` führt **beim Laden der Konfiguration** einen Shell-Befehl aus und setzt dessen getrimmte Standardausgabe (stdout) ein:

```yaml
vars:
  git_sha: ${cmd:git rev-parse --short HEAD}
  build_date: ${cmd:date +%Y-%m-%d}
  current_user: ${cmd:whoami}
```

Halten Sie diese Befehle schnell – sie werden bei jedem Laden der Konfiguration ausgeführt. Schlägt der Befehl fehl, schlägt auch das Laden mit einer aussagekräftigen Fehlermeldung fehl. Die aufgelöste Ausgabe wird beim Speichern der Konfiguration niemals auf die Festplatte zurückgeschrieben.

:::danger Eine Konfiguration, die dies nutzt, ist ausführbarer Code

Der Befehl wird unter Ihrem Benutzerkonto und mit Ihren Anmeldedaten ausgeführt, sobald ein beliebiger `xec`-Befehl die Datei liest. Eine Konfiguration gelangt genau wie alles andere per `git clone` auf das System – ohne Schutzmechanismus würde also allein das Betreten eines Verzeichnisses und Ausführen von `xec` die Befehle des Autors ausführen.

Xec verweigert daher das Laden einer Konfiguration mit `${cmd:...}`, bis Sie diese freigegeben haben, und zeigt Ihnen an, was ausgeführt würde:

```console
$ xec config get vars.sha
Error: /srv/app/.xec/config.yaml runs commands when it is loaded, and has
not been approved.

    git rev-parse --short HEAD

These run as you, with your credentials, every time any xec command reads
this configuration. Review them, then approve with:

    xec config trust
```

Die Freigabe wird anhand des **Inhalts** der Datei gespeichert, sodass jede Bearbeitung eine erneute Bestätigung erfordert – eine freigegebene Konfiguration kann nicht unbemerkt in eine andere geändert werden. `xec config trust --revoke` widerruft die Freigabe; `--list` zeigt alle freigegebenen Konfigurationen an.

In einer Pipeline, die eine eigene Konfiguration ausführt, erteilt `XEC_TRUST_CONFIG=1` die Freigabe für diesen einen Lauf, ohne etwas dauerhaft zu speichern. Setzen Sie diese Variable nur, wenn die Konfiguration von Ihnen stammt.

Konfigurationen ohne Befehlsersetzung unterliegen niemals dieser Prüfung und fragen auch nicht nach einer Bestätigung.
:::

## Gültigkeitsbereich von Variablen {#variable-scope}

### Globaler Bereich {#global-scope}

Überall verfügbar:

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

### Profilbereich {#profile-scope}

Globale Variablen überschreiben:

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

### Task-Bereich {#task-scope}

Tasks haben keinen eigenen `vars:`-Abschnitt – verwenden Sie Task-Parameter mit Standardwerten für task-lokale Werte:

```yaml
tasks:
  scoped:
    params:
      - name: taskVar
        default: "only-in-this-task"
    command: echo ${params.taskVar}
```

### Schrittbereich {#step-scope}

Die Ausgabe eines Schritts lässt sich als Variable für nachfolgende Schritte registrieren. Der registrierte Wert ist die **getrimmte Ausgabe des Schritts als Zeichenkette**:

```yaml
tasks:
  multi-step:
    steps:
      - command: echo "test"
        register: output
      
      - command: echo "Result: ${output}"
        # output only available after registration
```

## Standardwerte {#default-values}

Standardwerte verwenden einen einfachen Doppelpunkt – alles nach dem ersten `:` ist der Standardwert. Die Bash-Syntax `:-` wird **nicht** unterstützt (bei `${env.PORT:-8080}` wäre der Standardwert buchstäblich `-8080`):

```yaml
vars:
  port: ${env.PORT:8080}
  
  # Nested defaults
  database:
    host: ${env.DB_HOST:localhost}
    port: ${env.DB_PORT:5432}
    name: ${env.DB_NAME:development}
```

Eine Referenz ohne Standardwert lässt das Laden der Konfiguration fehlschlagen, wenn sie nicht aufgelöst werden kann:

```yaml
vars:
  required: ${env.REQUIRED_VAR}       # Fails if not set
  optional: ${env.OPTIONAL_VAR:default}  # Has default
```

## Was Interpolation kann und was nicht {#what-interpolation-can-and-cannot-do}

Interpolation ist eine **Pfadabfrage**, keine Ausdruckssprache. Innerhalb von `${...}` gibt es keine Methodenaufrufe, Arithmetik oder ternären Operatoren:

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

Für berechnete Werte führen Sie beim Laden einen Shell-Befehl mit `${cmd:...}` aus:

```yaml
vars:
  name: "My App"
  slug: ${cmd:echo "My App" | tr ' ' '-' | tr '[:upper:]' '[:lower:]'}
  host_count: ${cmd:wc -l < hosts.txt}
```

Bedingte Logik gehört in `when:`-Klauseln von Tasks (die `==`, `!=`, `<`, `<=`, `>`, `>=`, `&&`, `||`, `!` und Klammern unterstützen) oder in Skriptschritte.

## Reihenfolge der Variablenauflösung {#variable-resolution-order}

Konfigurationsquellen werden in dieser Reihenfolge zusammengeführt – spätere Quellen überschreiben frühere:

1. **Integrierte Standardwerte** – Niedrigste Priorität
2. **Globale Konfiguration** – `~/.xec/config.yaml`
3. **Projektkonfiguration** – `.xec/config.yaml` (oder `xec.yaml`)
4. **`XEC_CONFIG`-Datei** – Zusätzliche Datei, auf die die Umgebungsvariable verweist
5. **`XEC_*`-Umgebungsvariablen** – z. B. setzt `XEC_VARS_PORT=9000` den Wert `vars.port`
6. **Aktives Profil** – Über `XEC_PROFILE` ausgewählt; höchste Priorität

Task-Parameter (`${params.name}`) werden pro Aufruf übergeben und außerhalb dieser Zusammenführung in ihrem eigenen Namensraum aufgelöst.

## Variablen maskieren {#escaping-variables}

Nur `${...}`-Sequenzen werden interpoliert. Um ein buchstäbliches `${...}` auszugeben, maskieren Sie es mit einem Backslash:

```yaml
vars:
  literal: "costs \${amount} dollars"   # stays ${amount}
  price: "Price: $100"                  # no ${...}, left untouched
  command: echo $HOME                   # shell variable, untouched by Xec
```

## Bewährte Praktiken {#best-practices}

### 1. Aussagekräftige Namen verwenden {#1-use-descriptive-names}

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

### 2. Zusammengehörige Variablen gruppieren {#2-group-related-variables}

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

### 3. Standardwerte angeben {#3-provide-defaults}

```yaml
vars:
  # Always provide sensible defaults
  port: ${env.PORT:8080}
  environment: ${env.NODE_ENV:development}
```

### 4. Variablen dokumentieren {#4-document-variables}

```yaml
vars:
  # Maximum number of retry attempts for API calls
  maxRetries: 3
  
  # API endpoint URL (must include protocol)
  apiUrl: https://api.example.com
```

### 5. Frühzeitig validieren {#5-validate-early}

Referenzen ohne Standardwerte lassen das Laden der Konfiguration fehlschlagen, wenn sie nicht aufgelöst werden können, sodass fehlende Pflichtwerte sofort auffallen:

```yaml
vars:
  apiKey: ${secrets.api_key}       # load fails if the secret is missing
  dbHost: ${env.DB_HOST}           # load fails if DB_HOST is not set
```

```bash
# Check the configuration before running tasks
xec config validate
```

## Häufige Probleme {#common-issues}

### Zirkuläre Referenzen {#circular-references}

```yaml
# This causes infinite loop
vars:
  a: ${b}
  b: ${a}  # Error: circular reference
```

### Nicht definierte Variablen {#undefined-variables}

```yaml
vars:
  # This fails if MISSING is not defined
  value: ${env.MISSING}
  
  # Use default to prevent failure
  value: ${env.MISSING:default}
```

### Typkonflikte {#type-mismatches}

Eine Variable, die den gesamten Wert darstellt, behält ihren YAML-Typ (Zahl, Wahrheitswert, Objekt); eine Variable, die in eine längere Zeichenkette eingebettet ist, wird in eine Zeichenkette umgewandelt:

```yaml
vars:
  port: 8080         # Number — stays a number in ${port}
  portString: "8080" # String

tasks:
  connect:
    command: connect --port ${port}
```

## Variablen debuggen {#debugging-variables}

### Aufgelöste Werte anzeigen {#show-resolved-values}

```bash
# Show all variables
xec config list --path vars

# Show specific variable
xec config get vars.database.host

# Debug configuration loading
XEC_DEBUG=true xec run task
```

## Nächste Schritte {#next-steps}

- [Umgebungsvariablen](./environment.md) – Umgebungsvariablen verwenden

## Siehe auch {#see-also}

- [Konfigurationsdatei](../config-file.md) – Variablendefinition
- [Profile](../profiles/overview.md) – Profilspezifische Variablen
- [Bewährte Praktiken](../advanced/best-practices.md) – Variablenmuster
