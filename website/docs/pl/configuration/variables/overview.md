---
title: "Przegląd zmiennych"
description: "Zrozumienie systemu zmiennych w konfiguracji Xec"
slug: "/pl/docs/configuration/variables/overview"
locale: "pl"
canonicalId: "configuration/variables/overview"
canonicalSha256: "235c22a4a23ea287"
---

# Przegląd zmiennych {#variables-overview}

Zmienne zapewniają dynamiczne wartości konfiguracyjne, które można wielokrotnie wykorzystywać w całej konfiguracji Xec. Umożliwiają tworzenie elastycznych konfiguracji zgodnych z zasadą DRY (Don't Repeat Yourself), które dostosowują się do różnych środowisk i kontekstów.

## Typy zmiennych {#variable-types}

### Zmienne proste {#simple-variables}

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

### Zmienne złożone {#complex-variables}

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

## Interpolacja zmiennych {#variable-interpolation}

### Podstawowa interpolacja {#basic-interpolation}

```yaml
vars:
  name: myapp
  version: "1.2.3"
  tag: "${name}:${version}"  # Result: myapp:1.2.3

tasks:
  deploy:
    command: docker run ${tag}
```

### Zmienne zagnieżdżone {#nested-variables}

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

### Dostęp do tablic {#array-access}

Do elementów tablic odwołujemy się za pomocą notacji kropkowej z indeksem (składnia nawiasowa taka jak `${servers[0]}` nie jest obsługiwana):

```yaml
vars:
  servers:
    - primary.example.com
    - secondary.example.com
  
  primaryServer: ${servers.0}
  backupServer: ${servers.1}
```

## Źródła zmiennych {#variable-sources}

### 1. Zmienne konfiguracyjne {#1-configuration-variables}

Definiowane w sekcji `vars`:

```yaml
vars:
  appName: myapp
  version: "2.0.0"
```

### 2. Zmienne środowiskowe {#2-environment-variables}

Dostęp do zmiennych środowiskowych systemu:

```yaml
vars:
  home: ${env.HOME}
  user: ${env.USER}
  customPath: ${env.CUSTOM_PATH}
  
  # With defaults (everything after ':' is the default)
  apiUrl: ${env.API_URL:http://localhost:3000}
  logLevel: ${env.LOG_LEVEL:info}
```

### 3. Sekrety {#3-secrets}

Dostęp do poufnych wartości:

```yaml
vars:
  apiKey: ${secrets.api_key}
  dbPassword: ${secrets.database_password}
  sshKey: ${secrets.deploy_key}
```

### 4. Parametry zadań {#4-task-parameters}

Dostęp do parametrów zadań:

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

### 5. Podstawianie poleceń {#5-command-substitution}

`${cmd:command}` uruchamia polecenie powłoki **w czasie ładowania konfiguracji** i podstawia jego przycięte standardowe wyjście (trimmed stdout):

```yaml
vars:
  git_sha: ${cmd:git rev-parse --short HEAD}
  build_date: ${cmd:date +%Y-%m-%d}
  current_user: ${cmd:whoami}
```

Polecenia te powinny być szybkie — wykonują się przy każdym ładowaniu konfiguracji. Jeśli polecenie zakończy się niepowodzeniem, ładowanie przerywa się z opisowym komunikatem błędu. Rozwiązany wynik nigdy nie jest zapisywany z powrotem na dysk podczas zapisywania konfiguracji.

:::danger Konfiguracja wykorzystująca tę funkcję to kod wykonywalny

Polecenie uruchamia się jako Ty, z Twoimi poświadczeniami, za każdym razem, gdy dowolne polecenie xec
odczytuje ten plik. Konfiguracja trafia do projektu przez `git clone` tak jak wszystko inne,
więc bez mechanizmu kontroli samo wejście do katalogu i uruchomienie `xec` spowodowałoby wykonanie
poleceń jej autora.

Dlatego Xec odmawia załadowania konfiguracji zawierającej `${cmd:...}`, dopóki
jej nie zatwierdzisz, i pokazuje, co zamierza uruchomić:

```console
$ xec config get vars.sha
Error: /srv/app/.xec/config.yaml runs commands when it is loaded, and has
not been approved.

    git rev-parse --short HEAD

These run as you, with your credentials, every time any xec command reads
this configuration. Review them, then approve with:

    xec config trust
```

Zatwierdzenie jest rejestrowane względem **zawartości** pliku, więc jego edycja spowoduje
ponowne zapytanie — zatwierdzonej konfiguracji nie można po cichu podmienić na
inną. Polecenie `xec config trust --revoke` cofa zatwierdzenie, a `--list` wyświetla
wszystkie zatwierdzone konfiguracje.

W potoku CI/CD uruchamiającym konfigurację, której jesteś właścicielem, zmienna `XEC_TRUST_CONFIG=1`
zatwierdza wykonanie dla tego konkretnego uruchomienia bez zapisywania czegokolwiek. Ustawiaj ją wyłącznie tam,
gdzie konfiguracja należy do Ciebie.

Konfiguracje, które nie używają podstawiania poleceń, nigdy nie podlegają tej bramce i nigdy
nie wyświetlają monitu o zatwierdzenie.
:::

## Zakres zmiennych {#variable-scope}

### Zakres globalny {#global-scope}

Dostępne wszędzie:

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

### Zakres profilu {#profile-scope}

Nadpisywanie zmiennych globalnych:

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

### Zakres zadania {#task-scope}

Zadania nie mają własnej sekcji `vars:` — dla wartości lokalnych zadania używaj parametrów zadania z wartościami domyślnymi:

```yaml
tasks:
  scoped:
    params:
      - name: taskVar
        default: "only-in-this-task"
    command: echo ${params.taskVar}
```

### Zakres kroku {#step-scope}

Wyjście kroku można zarejestrować jako zmienną dla kolejnych kroków. Zarejestrowana wartość to **przycięte wyjście kroku jako ciąg znaków**:

```yaml
tasks:
  multi-step:
    steps:
      - command: echo "test"
        register: output
      
      - command: echo "Result: ${output}"
        # output only available after registration
```

## Wartości domyślne {#default-values}

Wartości domyślne używają zwykłego dwukropka — wszystko po pierwszym znaku `:` stanowi wartość domyślną. Składnia w stylu Bash `:-` **nie** jest obsługiwana (przy `${env.PORT:-8080}` wartością domyślną byłoby dosłownie `-8080`):

```yaml
vars:
  port: ${env.PORT:8080}
  
  # Nested defaults
  database:
    host: ${env.DB_HOST:localhost}
    port: ${env.DB_PORT:5432}
    name: ${env.DB_NAME:development}
```

Odwołanie bez wartości domyślnej powoduje błąd ładowania konfiguracji, gdy nie można go rozwiązać:

```yaml
vars:
  required: ${env.REQUIRED_VAR}       # Fails if not set
  optional: ${env.OPTIONAL_VAR:default}  # Has default
```

## Co interpolacja potrafi, a czego nie {#what-interpolation-can-and-cannot-do}

Interpolacja to **wyszukiwanie ścieżki**, a nie język wyrażeń. Wewnątrz `${...}` nie ma wywołań metod, arytmetyki ani operatorów trójargumentowych:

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

Dla wartości obliczanych uruchom polecenie powłoki w czasie ładowania za pomocą `${cmd:...}`:

```yaml
vars:
  name: "My App"
  slug: ${cmd:echo "My App" | tr ' ' '-' | tr '[:upper:]' '[:lower:]'}
  host_count: ${cmd:wc -l < hosts.txt}
```

Logika warunkowa należy do klauzul `when:` w zadaniach (które obsługują `==`, `!=`, `<`, `<=`, `>`, `>=`, `&&`, `||`, `!` oraz nawiasy) lub do kroków skryptowych.

## Kolejność rozwiązywania zmiennych {#variable-resolution-order}

Źródła konfiguracji są scalane w następującej kolejności — późniejsze źródła nadpisują wcześniejsze:

1. **Wbudowane wartości domyślne** — najniższy priorytet
2. **Konfiguracja globalna** — `~/.xec/config.yaml`
3. **Konfiguracja projektu** — `.xec/config.yaml` (lub `xec.yaml`)
4. **Plik `XEC_CONFIG`** — dodatkowy plik wskazywany przez zmienną środowiskową
5. **Zmienne środowiskowe `XEC_*`** — np. `XEC_VARS_PORT=9000` ustawia `vars.port`
6. **Aktywny profil** — wybierany przez `XEC_PROFILE`; najwyższy priorytet

Parametry zadań (`${params.name}`) są przekazywane przy każdym wywołaniu i rozwiązywane we własnej przestrzeni nazw, poza tym scalaniem.

## Znak ucieczki dla zmiennych {#escaping-variables}

Interpolowane są wyłącznie sekwencje `${...}`. Aby wypisać dosłowne `${...}`, poprzedź je ukośnikiem odwrotnym:

```yaml
vars:
  literal: "costs \${amount} dollars"   # stays ${amount}
  price: "Price: $100"                  # no ${...}, left untouched
  command: echo $HOME                   # shell variable, untouched by Xec
```

## Dobre praktyki {#best-practices}

### 1. Stosuj opisowe nazwy {#1-use-descriptive-names}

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

### 2. Grupuj powiązane zmienne {#2-group-related-variables}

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

### 3. Zapewniaj wartości domyślne {#3-provide-defaults}

```yaml
vars:
  # Always provide sensible defaults
  port: ${env.PORT:8080}
  environment: ${env.NODE_ENV:development}
```

### 4. Dokumentuj zmienne {#4-document-variables}

```yaml
vars:
  # Maximum number of retry attempts for API calls
  maxRetries: 3
  
  # API endpoint URL (must include protocol)
  apiUrl: https://api.example.com
```

### 5. Waliduj wcześnie {#5-validate-early}

Odwołania bez wartości domyślnych powodują błąd ładowania konfiguracji, gdy nie da się ich rozwiązać, dzięki czemu brakujące wymagane wartości są od razu widoczne:

```yaml
vars:
  apiKey: ${secrets.api_key}       # load fails if the secret is missing
  dbHost: ${env.DB_HOST}           # load fails if DB_HOST is not set
```

```bash
# Check the configuration before running tasks
xec config validate
```

## Częste problemy {#common-issues}

### Odwołania cykliczne {#circular-references}

```yaml
# This causes infinite loop
vars:
  a: ${b}
  b: ${a}  # Error: circular reference
```

### Niezdefiniowane zmienne {#undefined-variables}

```yaml
vars:
  # This fails if MISSING is not defined
  value: ${env.MISSING}
  
  # Use default to prevent failure
  value: ${env.MISSING:default}
```

### Niezgodność typów {#type-mismatches}

Zmienna stanowiąca całą wartość zachowuje swój typ YAML (liczba, wartość logiczna, obiekt); zmienna osadzona w dłuższym ciągu znaków jest konwertowana na tekst:

```yaml
vars:
  port: 8080         # Number — stays a number in ${port}
  portString: "8080" # String

tasks:
  connect:
    command: connect --port ${port}
```

## Debugowanie zmiennych {#debugging-variables}

### Wyświetlanie rozwiązanych wartości {#show-resolved-values}

```bash
# Show all variables
xec config list --path vars

# Show specific variable
xec config get vars.database.host

# Debug configuration loading
XEC_DEBUG=true xec run task
```

## Następne kroki {#next-steps}

- [Zmienne środowiskowe](./environment.md) — korzystanie ze zmiennych środowiskowych

## Zobacz także {#see-also}

- [Plik konfiguracyjny](../config-file.md) — definiowanie zmiennych
- [Profile](../profiles/overview.md) — zmienne specyficzne dla profili
- [Dobre praktyki](../advanced/best-practices.md) — wzorce pracy ze zmiennymi
