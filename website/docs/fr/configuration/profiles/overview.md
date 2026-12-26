---
title: "Vue d'ensemble des profils"
description: "Gérer des configurations spécifiques à chaque environnement à l'aide des profils"
slug: "/fr/docs/configuration/profiles/overview"
locale: "fr"
canonicalId: "configuration/profiles/overview"
canonicalSha256: "e633c896158edf3b"
---

# Vue d'ensemble des profils {#profiles-overview}

Les profils vous permettent de gérer différentes configurations selon les environnements (développement, préproduction, production) ou les scénarios. Ils offrent un moyen propre de surcharger les valeurs de configuration de base sans dupliquer l'ensemble des fichiers de configuration.

## Que sont les profils ? {#what-are-profiles}

Les profils sont des ensembles de configuration nommés qui peuvent :
- Surcharger des variables globales
- Modifier la configuration des cibles
- Définir des valeurs spécifiques à l'environnement
- Hériter d'autres profils
- Être activés via la ligne de commande ou des variables d'environnement

## Structure de base d'un profil {#basic-profile-structure}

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

## Activation des profils {#profile-activation}

### Variable d'environnement {#environment-variable}

```bash
# Set profile via environment
export XEC_PROFILE=production
xec run deploy
```

### Drapeau par commande {#per-command-flag}

Certaines commandes (`on`, `in`, `copy`, `logs`, `watch`, `forward`, `inspect`) acceptent directement un drapeau de profil :

```bash
xec on -p production hosts.web "systemctl restart app"
```

Il n'existe ni drapeau global `--profile` ni clé de configuration `defaultProfile` — utilisez `XEC_PROFILE` pour sélectionner un profil pour toute une session.

## Surcharges de variables {#variable-overrides}

Les profils peuvent surcharger n'importe quelle variable définie dans la configuration principale :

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

## Surcharges de cibles {#target-overrides}

Modifier les configurations de cibles par environnement :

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

## Héritage de profils {#profile-inheritance}

Les profils peuvent étendre d'autres profils :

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

## Chaînes d'héritage {#inheritance-chains}

`extends` accepte un seul profil parent (l'héritage multiple n'est pas pris en charge). Construisez plutôt des configurations en couches sous forme de chaîne :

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

## Variables d'environnement dans les profils {#environment-variables-in-profiles}

Définir des variables d'environnement pour l'exécution des commandes :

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

## Configuration conditionnelle {#conditional-configuration}

### Tâches spécifiques à un profil {#profile-specific-tasks}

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

### Détection du profil dans les scripts {#profile-detection-in-scripts}

Le profil actif est accessible aux scripts via l'environnement :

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

## Fichiers de profil {#profile-files}

Les profils qui ne sont pas définis en ligne dans `config.yaml` sont recherchés automatiquement dans `.xec/profiles/<name>.yaml` :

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

## Sélection dynamique du profil {#dynamic-profile-selection}

Sélectionnez le profil dans le shell avant d'invoquer Xec :

```bash
# Based on git branch
branch=$(git branch --show-current)
XEC_PROFILE=$([ "$branch" = "main" ] && echo production || echo staging) xec run deploy

# Based on CI environment
XEC_PROFILE=${CI:+ci} xec run test
```

## Validation des profils {#profile-validation}

Assurez-vous que les configurations de profils sont valides :

```bash
# Validate configuration (including the active profile)
XEC_PROFILE=production xec config validate

# Show a profile definition
xec config get profiles.staging
```

## Modèles courants {#common-patterns}

### Profil de développement {#development-profile}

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

### Profil de préproduction {#staging-profile}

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

### Profil de production {#production-profile}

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

## Profils spécifiques à une région {#region-specific-profiles}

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

## Indicateurs de fonctionnalités {#feature-flags}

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

## Composition de profils {#profile-composition}

`extends` acceptant un seul parent, composez des bases sous forme de chaîne — chaque couche étend la précédente :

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

## Priorité des profils {#profile-priority}

Les sources de configuration sont fusionnées dans cet ordre (les suivantes surchargent les précédentes) :

1. Valeurs par défaut intégrées
2. Configuration globale (`~/.xec/config.yaml`)
3. Configuration du projet (`.xec/config.yaml`)
4. Fichier `XEC_CONFIG` et variables d'environnement `XEC_*`
5. Profil actif (chaîne d'héritage résolue en commençant par le parent)

Le profil actif est la source la plus prioritaire — ses valeurs l'emportent sur tout le reste.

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

## Tester avec des profils {#testing-with-profiles}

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

## Profils CI/CD {#cicd-profiles}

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

## Bonnes pratiques {#best-practices}

### 1. Utiliser des noms explicites {#1-use-descriptive-names}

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

### 2. Hériter des paramètres communs {#2-inherit-common-settings}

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

### 3. Garder les secrets séparés {#3-keep-secrets-separate}

```yaml
profiles:
  production:
    vars:
      apiKey: ${secrets.prod_api_key}  # Good
      # apiKey: "sk-12345"             # Bad
```

### 4. Documenter les profils {#4-document-profiles}

```yaml
profiles:
  # Production environment profile.
  # Requires: VPN connection, prod credentials
  # Region: us-east-1
  production:
    vars:
      environment: production
```

### 5. Valider les modifications de profil {#5-validate-profile-changes}

```bash
# Before switching profiles
XEC_PROFILE=new-profile xec config validate
XEC_PROFILE=new-profile xec run smoke-test
```

## Dépannage {#troubleshooting}

### Profil introuvable {#profile-not-found}

```bash
# List profile definitions
xec config list --path profiles

# Check the profile definition
xec config get profiles.correct-name
```

### Variable non surchargée {#variable-not-overridden}

```yaml
# Check inheritance chain
profiles:
  child:
    extends: parent  # Check parent profile
    vars:
      myVar: value  # Ensure correct path
```

### Héritage circulaire {#circular-inheritance}

```yaml
# Avoid circular references
profiles:
  a:
    extends: b  # Error if b extends a
  b:
    extends: a
```

## Voir aussi {#see-also}

- [Commande de configuration](../../commands/built-in/config.md) - Gestion des profils
- [Variables](../variables/overview.md) - Système de variables
- [Variables d'environnement](../variables/environment.md) - Configuration de l'environnement
