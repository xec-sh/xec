---
title: "Profile – Übersicht"
description: "Umgebungsspezifische Konfigurationen mit Profilen verwalten"
slug: "/de/docs/configuration/profiles/overview"
locale: "de"
canonicalId: "configuration/profiles/overview"
canonicalSha256: "e633c896158edf3b"
---

# Profile – Übersicht {#profiles-overview}

Mit Profilen verwalten Sie unterschiedliche Konfigurationen für verschiedene Umgebungen (Entwicklung, Staging, Produktion) oder Szenarien. Sie bieten eine saubere Möglichkeit, Basiswerte der Konfiguration zu überschreiben, ohne ganze Konfigurationsdateien zu duplizieren.

## Was sind Profile? {#what-are-profiles}

Profile sind benannte Konfigurationssätze, die Folgendes können:
- Globale Variablen überschreiben
- Zielkonfigurationen anpassen
- Umgebungsspezifische Werte festlegen
- Von anderen Profilen erben
- Über Befehlszeilen-Flags oder Umgebungsvariablen aktiviert werden

## Grundlegende Profilstruktur {#basic-profile-structure}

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

## Profilaktivierung {#profile-activation}

### Umgebungsvariable {#environment-variable}

```bash
# Set profile via environment
export XEC_PROFILE=production
xec run deploy
```

### Befehlsspezifisches Flag {#per-command-flag}

Einige Befehle (`on`, `in`, `copy`, `logs`, `watch`, `forward`, `inspect`) akzeptieren direkt ein Profil-Flag:

```bash
xec on -p production hosts.web "systemctl restart app"
```

Es gibt kein globales Flag `--profile` und keinen Konfigurationsschlüssel `defaultProfile` — verwenden Sie `XEC_PROFILE`, um ein Profil für eine gesamte Sitzung auszuwählen.

## Variablenüberschreibungen {#variable-overrides}

Profile können beliebige Variablen überschreiben, die in der Hauptkonfiguration definiert sind:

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

## Zielüberschreibungen {#target-overrides}

Passen Sie Zielkonfigurationen je nach Umgebung an:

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

## Profilvererbung {#profile-inheritance}

Profile können andere Profile erweitern:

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

## Vererbungsketten {#inheritance-chains}

`extends` akzeptiert ein einzelnes Elternprofil (Mehrfachvererbung wird nicht unterstützt). Bauen Sie geschichtete Konfigurationen stattdessen als Kette auf:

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

## Umgebungsvariablen in Profilen {#environment-variables-in-profiles}

Legen Sie Umgebungsvariablen für die Befehlsausführung fest:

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

## Bedingte Konfiguration {#conditional-configuration}

### Profilspezifische Tasks {#profile-specific-tasks}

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

### Profilerkennung in Skripten {#profile-detection-in-scripts}

Das aktive Profil steht Skripten über die Umgebung zur Verfügung:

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

## Profildateien {#profile-files}

Profile, die nicht inline in `config.yaml` definiert sind, werden automatisch in `.xec/profiles/<name>.yaml` gesucht:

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

## Dynamische Profilauswahl {#dynamic-profile-selection}

Wählen Sie das Profil in der Shell aus, bevor Sie Xec aufrufen:

```bash
# Based on git branch
branch=$(git branch --show-current)
XEC_PROFILE=$([ "$branch" = "main" ] && echo production || echo staging) xec run deploy

# Based on CI environment
XEC_PROFILE=${CI:+ci} xec run test
```

## Profilvalidierung {#profile-validation}

Stellen Sie sicher, dass Profilkonfigurationen gültig sind:

```bash
# Validate configuration (including the active profile)
XEC_PROFILE=production xec config validate

# Show a profile definition
xec config get profiles.staging
```

## Häufige Muster {#common-patterns}

### Entwicklungsprofil {#development-profile}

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

### Staging-Profil {#staging-profile}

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

### Produktionsprofil {#production-profile}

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

## Regionsspezifische Profile {#region-specific-profiles}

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

## Feature-Flags {#feature-flags}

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

## Profilkomposition {#profile-composition}

`extends` akzeptiert genau ein Elternprofil. Setzen Sie Basislinien daher als Kette zusammen — jede Schicht erweitert die vorherige:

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

## Profilpriorität {#profile-priority}

Konfigurationsquellen werden in dieser Reihenfolge zusammengeführt (spätere überschreiben frühere):

1. Integrierte Standardwerte
2. Globale Konfiguration (`~/.xec/config.yaml`)
3. Projektkonfiguration (`.xec/config.yaml`)
4. `XEC_CONFIG`-Datei und `XEC_*`-Umgebungsvariablen
5. Aktives Profil (Vererbungskette wird beginnend beim Elternprofil aufgelöst)

Das aktive Profil hat die höchste Priorität — seine Werte setzen sich gegen alle anderen durch.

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

## Testen mit Profilen {#testing-with-profiles}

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

## CI/CD-Profile {#cicd-profiles}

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

## Bewährte Praktiken {#best-practices}

### 1. Aussagekräftige Namen verwenden {#1-use-descriptive-names}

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

### 2. Gemeinsame Einstellungen vererben {#2-inherit-common-settings}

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

### 3. Geheimnisse getrennt halten {#3-keep-secrets-separate}

```yaml
profiles:
  production:
    vars:
      apiKey: ${secrets.prod_api_key}  # Good
      # apiKey: "sk-12345"             # Bad
```

### 4. Profile dokumentieren {#4-document-profiles}

```yaml
profiles:
  # Production environment profile.
  # Requires: VPN connection, prod credentials
  # Region: us-east-1
  production:
    vars:
      environment: production
```

### 5. Profiländerungen validieren {#5-validate-profile-changes}

```bash
# Before switching profiles
XEC_PROFILE=new-profile xec config validate
XEC_PROFILE=new-profile xec run smoke-test
```

## Fehlerbehebung {#troubleshooting}

### Profil nicht gefunden {#profile-not-found}

```bash
# List profile definitions
xec config list --path profiles

# Check the profile definition
xec config get profiles.correct-name
```

### Variable wird nicht überschrieben {#variable-not-overridden}

```yaml
# Check inheritance chain
profiles:
  child:
    extends: parent  # Check parent profile
    vars:
      myVar: value  # Ensure correct path
```

### Zirkuläre Vererbung {#circular-inheritance}

```yaml
# Avoid circular references
profiles:
  a:
    extends: b  # Error if b extends a
  b:
    extends: a
```

## Siehe auch {#see-also}

- [Konfigurationsbefehl](../../commands/built-in/config.md) – Profilverwaltung
- [Variablen](../variables/overview.md) – Variablensystem
- [Umgebungsvariablen](../variables/environment.md) – Umgebungskonfiguration
