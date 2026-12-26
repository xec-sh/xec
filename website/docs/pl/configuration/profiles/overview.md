---
title: "Przegląd profili"
description: "Zarządzanie konfiguracjami specyficznymi dla środowisk za pomocą profili"
slug: "/pl/docs/configuration/profiles/overview"
locale: "pl"
canonicalId: "configuration/profiles/overview"
canonicalSha256: "e633c896158edf3b"
---

# Przegląd profili {#profiles-overview}

Profile umożliwiają zarządzanie różnymi konfiguracjami dla poszczególnych środowisk (deweloperskiego, staging, produkcyjnego) lub scenariuszy. Zapewniają przejrzysty sposób nadpisywania bazowych wartości konfiguracyjnych bez duplikowania całych plików konfiguracyjnych.

## Czym są profile? {#what-are-profiles}

Profile to nazwane zestawy konfiguracji, które pozwalają:
- Nadpisywać zmienne globalne
- Modyfikować konfiguracje celów
- Ustawiać wartości specyficzne dla środowiska
- Dziedziczyć ustawienia z innych profili
- Aktywować się poprzez wiersz poleceń lub zmienne środowiskowe

## Podstawowa struktura profilu {#basic-profile-structure}

```yaml
profiles:
  development:
    vars:
      environment: dev
      debug: true
      logLevel: debug
    
  production:
    vars:
      environment: prod
      debug: false
      logLevel: error
```

## Aktywacja profilu {#profile-activation}

### Zmienna środowiskowa {#environment-variable}

```bash
# Set profile via environment
export XEC_PROFILE=production
xec run deploy
```

### Flaga na poziomie polecenia {#per-command-flag}

Niektóre polecenia (`on`, `in`, `copy`, `logs`, `watch`, `forward`, `inspect`) przyjmują flagę profilu bezpośrednio:

```bash
xec on -p production hosts.web "systemctl restart app"
```

Nie istnieje globalna flaga `--profile` ani klucz konfiguracyjny `defaultProfile` — użyj zmiennej `XEC_PROFILE`, aby wybrać profil dla całej sesji.

## Nadpisywanie zmiennych {#variable-overrides}

Profile mogą nadpisywać dowolne zmienne zdefiniowane w głównej konfiguracji:

```yaml
# Base configuration
vars:
  appName: myapp
  version: "1.0.0"
  replicas: 1

profiles:
  production:
    vars:
      replicas: 3      # Override replicas
      version: stable  # Override version
      # appName inherited as "myapp"
```

## Nadpisywanie celów {#target-overrides}

Modyfikowanie konfiguracji celów dla poszczególnych środowisk:

```yaml
# Base targets
targets:
  hosts:
    app-server:
      host: localhost
      port: 2222

profiles:
  production:
    targets:
      hosts:
        app-server:
          host: prod.example.com
          port: 22
          username: deploy
```

## Dziedziczenie profili {#profile-inheritance}

Profile mogą rozszerzać inne profile:

```yaml
profiles:
  base:
    vars:
      region: us-east-1
      monitoring: enabled
  
  staging:
    extends: base
    vars:
      environment: staging
      replicas: 2
  
  production:
    extends: base
    vars:
      environment: production
      replicas: 5
      highAvailability: true
```

## Łańcuchy dziedziczenia {#inheritance-chains}

Klucz `extends` przyjmuje pojedynczy profil nadrzędny (dziedziczenie wielobazowe nie jest obsługiwane). Zamiast tego buduj warstwowe konfiguracje jako łańcuch:

```yaml
profiles:
  base:
    vars:
      encryption: true
      auditLog: enabled
  
  hardened:
    extends: base
    vars:
      caching: true
      compression: true
  
  production:
    extends: hardened
    vars:
      environment: production
```

## Zmienne środowiskowe w profilach {#environment-variables-in-profiles}

Ustawianie zmiennych środowiskowych na czas wykonywania poleceń:

```yaml
profiles:
  development:
    env:
      NODE_ENV: development
      DEBUG: "*"
      API_URL: http://localhost:3000
  
  production:
    env:
      NODE_ENV: production
      DEBUG: ""
      API_URL: https://api.example.com
```

## Konfiguracja warunkowa {#conditional-configuration}

### Zadania specyficzne dla profilu {#profile-specific-tasks}

```yaml
tasks:
  deploy:
    command: |
      if [ "${profile}" = "production" ]; then
        ./deploy-prod.sh
      else
        ./deploy-dev.sh
      fi
```

### Wykrywanie profilu w skryptach {#profile-detection-in-scripts}

Aktywny profil jest dostępny dla skryptów poprzez środowisko:

```yaml
tasks:
  smart-deploy:
    script: |
      const profile = process.env.XEC_PROFILE;
      if (profile === 'production') {
        await $`./production-checks.sh`;
      }
      await $`./deploy.sh`;
```

## Pliki profili {#profile-files}

Profile niezdefiniowane bezpośrednio w pliku `config.yaml` są automatycznie wyszukiwane w `.xec/profiles/<name>.yaml`:

```yaml
# .xec/profiles/prod.yaml
extends: base
vars:
  environment: production
  replicas: 5
targets:
  hosts:
    web:
      host: prod-web.example.com
```

```bash
# Activates .xec/profiles/prod.yaml
XEC_PROFILE=prod xec run deploy
```

## Dynamiczny wybór profilu {#dynamic-profile-selection}

Wybieranie profilu w powłoce przed wywołaniem Xec:

```bash
# Based on git branch
branch=$(git branch --show-current)
XEC_PROFILE=$([ "$branch" = "main" ] && echo production || echo staging) xec run deploy

# Based on CI environment
XEC_PROFILE=${CI:+ci} xec run test
```

## Walidacja profili {#profile-validation}

Weryfikacja poprawności konfiguracji profili:

```bash
# Validate configuration (including the active profile)
XEC_PROFILE=production xec config validate

# Show a profile definition
xec config get profiles.staging
```

## Typowe wzorce {#common-patterns}

### Profil deweloperski {#development-profile}

```yaml
profiles:
  development:
    vars:
      environment: dev
      debug: true
      logLevel: debug
      replicas: 1
      cache: false
    
    targets:
      hosts:
        app:
          host: localhost
          port: 2222
      containers:
        db:
          image: postgres:15
          ports: ["5432:5432"]
    
    env:
      NODE_ENV: development
      DEBUG: "*"
```

### Profil staging {#staging-profile}

```yaml
profiles:
  staging:
    extends: development
    vars:
      environment: staging
      debug: false
      logLevel: info
      replicas: 2
      cache: true
    
    targets:
      hosts:
        app:
          host: staging.example.com
          port: 22
```

### Profil produkcyjny {#production-profile}

```yaml
profiles:
  production:
    vars:
      environment: prod
      debug: false
      logLevel: error
      replicas: 5
      cache: true
      monitoring: enabled
      alerting: enabled
    
    targets:
      hosts:
        app:
          host: prod.example.com
          username: deploy
          privateKey: ~/.ssh/prod_key
      
      kubernetes:
        context: production-cluster
        namespace: production
    
    env:
      NODE_ENV: production
      LOG_LEVEL: error
```

## Profile specyficzne dla regionu {#region-specific-profiles}

```yaml
profiles:
  us-east:
    vars:
      region: us-east-1
      availability_zones:
        - us-east-1a
        - us-east-1b
    targets:
      hosts:
        api:
          host: api-us-east.example.com
  
  eu-west:
    vars:
      region: eu-west-1
      availability_zones:
        - eu-west-1a
        - eu-west-1b
    targets:
      hosts:
        api:
          host: api-eu-west.example.com
```

## Flagi funkcji {#feature-flags}

```yaml
profiles:
  feature-x-enabled:
    vars:
      features:
        x: true
        y: false
    
  feature-y-enabled:
    vars:
      features:
        x: false
        y: true
  
  all-features:
    vars:
      features:
        x: true
        y: true
```

## Kompozycja profili {#profile-composition}

`extends` przyjmuje jednego rodzica, dlatego komponuj konfiguracje bazowe jako łańcuch — każda warstwa rozszerza poprzednią:

```yaml
profiles:
  # Security baseline
  secure:
    vars:
      tls: true
      authentication: required
      encryption: aes256
  
  # Performance layer on top of the security baseline
  secure-fast:
    extends: secure
    vars:
      caching: true
      compression: gzip
      connectionPool: 10
  
  # Final profile
  production:
    extends: secure-fast
    vars:
      environment: production
```

## Priorytet profili {#profile-priority}

Źródła konfiguracji są łączone w następującej kolejności (późniejsze nadpisuje wcześniejsze):

1. Wbudowane wartości domyślne
2. Konfiguracja globalna (`~/.xec/config.yaml`)
3. Konfiguracja projektu (`.xec/config.yaml`)
4. Plik `XEC_CONFIG` oraz zmienne środowiskowe `XEC_*`
5. Aktywny profil (łańcuch dziedziczenia rozwiązywany od rodzica)

Aktywny profil jest źródłem o najwyższym priorytecie — jego wartości wygrywają ze wszystkimi pozostałymi.

```yaml
# Base
vars:
  value: "base"

profiles:
  parent:
    vars:
      value: "parent"
  
  child:
    extends: parent
    vars:
      value: "child"  # This wins when child profile is active
```

## Testowanie z użyciem profili {#testing-with-profiles}

```yaml
profiles:
  test:
    vars:
      environment: test
      database: test_db
      mockServices: true
    
    targets:
      containers:
        test-db:
          image: postgres:15
          env:
            POSTGRES_DB: test_db
    
    env:
      NODE_ENV: test
      MOCK_EXTERNAL_APIS: true
```

## Profile CI/CD {#cicd-profiles}

```yaml
profiles:
  ci:
    vars:
      environment: ci
      parallel: true
      failFast: true
    
    env:
      CI: true
      TERM: dumb
      NO_COLOR: true
```

## Najlepsze praktyki {#best-practices}

### 1. Stosuj opisowe nazwy {#1-use-descriptive-names}

```yaml
# Good
profiles:
  production-us-east:
  staging-eu-west:
  development-local:

# Bad
profiles:
  p1:
  s2:
  d3:
```

### 2. Dziedzicz wspólne ustawienia {#2-inherit-common-settings}

```yaml
profiles:
  base:
    vars:
      company: acme
      team: platform
  
  production:
    extends: base
    vars:
      environment: production
```

### 3. Przechowuj sekrety oddzielnie {#3-keep-secrets-separate}

```yaml
profiles:
  production:
    vars:
      apiKey: ${secrets.prod_api_key}  # Good
      # apiKey: "sk-12345"             # Bad
```

### 4. Dokumentuj profile {#4-document-profiles}

```yaml
profiles:
  # Production environment profile.
  # Requires: VPN connection, prod credentials
  # Region: us-east-1
  production:
    vars:
      environment: production
```

### 5. Waliduj zmiany w profilach {#5-validate-profile-changes}

```bash
# Before switching profiles
XEC_PROFILE=new-profile xec config validate
XEC_PROFILE=new-profile xec run smoke-test
```

## Rozwiązywanie problemów {#troubleshooting}

### Nie znaleziono profilu {#profile-not-found}

```bash
# List profile definitions
xec config list --path profiles

# Check the profile definition
xec config get profiles.correct-name
```

### Zmienna nie została nadpisana {#variable-not-overridden}

```yaml
# Check inheritance chain
profiles:
  child:
    extends: parent  # Check parent profile
    vars:
      myVar: value  # Ensure correct path
```

### Cykliczne dziedziczenie {#circular-inheritance}

```yaml
# Avoid circular references
profiles:
  a:
    extends: b  # Error if b extends a
  b:
    extends: a
```

## Zobacz także {#see-also}

- [Polecenie Configuration](../../commands/built-in/config.md) - Zarządzanie profilami
- [Zmienne](../variables/overview.md) - System zmiennych
- [Zmienne środowiskowe](../variables/environment.md) - Konfiguracja środowiska
