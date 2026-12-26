---
title: "Panoramica dei profili"
description: "Gestione delle configurazioni specifiche per ambiente con i profili"
slug: "/it/docs/configuration/profiles/overview"
locale: "it"
canonicalId: "configuration/profiles/overview"
canonicalSha256: "e633c896158edf3b"
---

# Panoramica dei profili {#profiles-overview}

I profili consentono di gestire configurazioni diverse per vari ambienti (sviluppo, staging, produzione) o scenari. Offrono un modo pulito per sovrascrivere i valori della configurazione di base senza duplicare interi file di configurazione.

## Cosa sono i profili? {#what-are-profiles}

I profili sono insiemi di configurazione denominati che possono:
- Sovrascrivere le variabili globali
- Modificare le configurazioni dei target
- Impostare valori specifici per ambiente
- Ereditare da altri profili
- Essere attivati tramite riga di comando o variabili d'ambiente

## Struttura di base del profilo {#basic-profile-structure}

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

## Attivazione del profilo {#profile-activation}

### Variabile d'ambiente {#environment-variable}

```bash
# Set profile via environment
export XEC_PROFILE=production
xec run deploy
```

### Flag per comando {#per-command-flag}

Alcuni comandi (`on`, `in`, `copy`, `logs`, `watch`, `forward`, `inspect`) accettano direttamente un flag per il profilo:

```bash
xec on -p production hosts.web "systemctl restart app"
```

Non esiste un flag globale `--profile` né una chiave di configurazione `defaultProfile` — usa `XEC_PROFILE` per selezionare un profilo per un'intera sessione.

## Sovrascrittura delle variabili {#variable-overrides}

I profili possono sovrascrivere qualsiasi variabile definita nella configurazione principale:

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

## Sovrascrittura dei target {#target-overrides}

Modifica le configurazioni dei target per ciascun ambiente:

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

## Ereditarietà dei profili {#profile-inheritance}

I profili possono estendere altri profili:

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

## Catene di ereditarietà {#inheritance-chains}

`extends` accetta un singolo profilo genitore (l'ereditarietà multipla non è supportata). Costruisci invece configurazioni a strati sotto forma di catena:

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

## Variabili d'ambiente nei profili {#environment-variables-in-profiles}

Imposta variabili d'ambiente per l'esecuzione dei comandi:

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

## Configurazione condizionale {#conditional-configuration}

### Task specifici per profilo {#profile-specific-tasks}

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

### Rilevamento del profilo negli script {#profile-detection-in-scripts}

Il profilo attivo è disponibile negli script tramite l'ambiente:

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

## File dei profili {#profile-files}

I profili che non sono definiti inline in `config.yaml` vengono cercati automaticamente in `.xec/profiles/<name>.yaml`:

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

## Selezione dinamica del profilo {#dynamic-profile-selection}

Seleziona il profilo nella shell prima di invocare Xec:

```bash
# Based on git branch
branch=$(git branch --show-current)
XEC_PROFILE=$([ "$branch" = "main" ] && echo production || echo staging) xec run deploy

# Based on CI environment
XEC_PROFILE=${CI:+ci} xec run test
```

## Validazione dei profili {#profile-validation}

Assicurati che le configurazioni dei profili siano valide:

```bash
# Validate configuration (including the active profile)
XEC_PROFILE=production xec config validate

# Show a profile definition
xec config get profiles.staging
```

## Pattern comuni {#common-patterns}

### Profilo di sviluppo {#development-profile}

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

### Profilo di staging {#staging-profile}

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

### Profilo di produzione {#production-profile}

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

## Profili specifici per regione {#region-specific-profiles}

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

## Feature flag {#feature-flags}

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

## Composizione dei profili {#profile-composition}

`extends` accetta un singolo genitore, quindi componi le configurazioni di base come una catena — ogni livello estende il precedente:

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

## Priorità dei profili {#profile-priority}

Le sorgenti di configurazione vengono unite in questo ordine (le successive sovrascrivono le precedenti):

1. Valori predefiniti integrati
2. Configurazione globale (`~/.xec/config.yaml`)
3. Configurazione di progetto (`.xec/config.yaml`)
4. File `XEC_CONFIG` e variabili d'ambiente `XEC_*`
5. Profilo attivo (catena di ereditarietà risolta a partire dal genitore)

Il profilo attivo è la sorgente con priorità più alta — i suoi valori prevalgono su tutto il resto.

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

## Test con i profili {#testing-with-profiles}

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

## Profili CI/CD {#cicd-profiles}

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

## Best practice {#best-practices}

### 1. Usa nomi descrittivi {#1-use-descriptive-names}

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

### 2. Eredita le impostazioni comuni {#2-inherit-common-settings}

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

### 3. Mantieni separati i segreti {#3-keep-secrets-separate}

```yaml
profiles:
  production:
    vars:
      apiKey: ${secrets.prod_api_key}  # Good
      # apiKey: "sk-12345"             # Bad
```

### 4. Documenta i profili {#4-document-profiles}

```yaml
profiles:
  # Production environment profile.
  # Requires: VPN connection, prod credentials
  # Region: us-east-1
  production:
    vars:
      environment: production
```

### 5. Valida le modifiche ai profili {#5-validate-profile-changes}

```bash
# Before switching profiles
XEC_PROFILE=new-profile xec config validate
XEC_PROFILE=new-profile xec run smoke-test
```

## Risoluzione dei problemi {#troubleshooting}

### Profilo non trovato {#profile-not-found}

```bash
# List profile definitions
xec config list --path profiles

# Check the profile definition
xec config get profiles.correct-name
```

### Variabile non sovrascritta {#variable-not-overridden}

```yaml
# Check inheritance chain
profiles:
  child:
    extends: parent  # Check parent profile
    vars:
      myVar: value  # Ensure correct path
```

### Ereditarietà circolare {#circular-inheritance}

```yaml
# Avoid circular references
profiles:
  a:
    extends: b  # Error if b extends a
  b:
    extends: a
```

## Vedi anche {#see-also}

- [Comando di configurazione](../../commands/built-in/config.md) - Gestione dei profili
- [Variabili](../variables/overview.md) - Sistema delle variabili
- [Variabili d'ambiente](../variables/environment.md) - Configurazione dell'ambiente
