---
title: "Descripción general de perfiles"
description: "Gestión de configuraciones específicas por entorno mediante perfiles"
slug: "/es/docs/configuration/profiles/overview"
locale: "es"
canonicalId: "configuration/profiles/overview"
canonicalSha256: "e633c896158edf3b"
---

# Descripción general de perfiles {#profiles-overview}

Los perfiles te permiten gestionar distintas configuraciones para diferentes entornos (desarrollo, staging, producción) o escenarios. Ofrecen una forma limpia de sobrescribir valores de configuración base sin duplicar archivos de configuración completos.

## ¿Qué son los perfiles? {#what-are-profiles}

Los perfiles son conjuntos de configuración con nombre que pueden:
- Sobrescribir variables globales
- Modificar configuraciones de objetivos
- Definir valores específicos del entorno
- Heredar de otros perfiles
- Activarse mediante línea de comandos o variables de entorno

## Estructura básica de un perfil {#basic-profile-structure}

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

## Activación de perfiles {#profile-activation}

### Variable de entorno {#environment-variable}

```bash
# Set profile via environment
export XEC_PROFILE=production
xec run deploy
```

### Opción por comando {#per-command-flag}

Algunos comandos (`on`, `in`, `copy`, `logs`, `watch`, `forward`, `inspect`) aceptan directamente una opción de perfil:

```bash
xec on -p production hosts.web "systemctl restart app"
```

No existe una opción global `--profile` ni una clave de configuración `defaultProfile`: usa `XEC_PROFILE` para seleccionar un perfil para toda una sesión.

## Sobrescritura de variables {#variable-overrides}

Los perfiles pueden sobrescribir cualquier variable definida en la configuración principal:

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

## Sobrescritura de objetivos {#target-overrides}

Modifica configuraciones de objetivos según el entorno:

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

## Herencia de perfiles {#profile-inheritance}

Los perfiles pueden extender otros perfiles:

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

## Cadenas de herencia {#inheritance-chains}

`extends` acepta un único perfil padre (no se admite la herencia múltiple). En su lugar, construye configuraciones en capas como una cadena:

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

## Variables de entorno en perfiles {#environment-variables-in-profiles}

Define variables de entorno para la ejecución de comandos:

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

## Configuración condicional {#conditional-configuration}

### Tareas específicas de perfil {#profile-specific-tasks}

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

### Detección del perfil en scripts {#profile-detection-in-scripts}

El perfil activo está disponible para los scripts a través del entorno:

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

## Archivos de perfil {#profile-files}

Los perfiles que no están definidos en línea dentro de `config.yaml` se buscan automáticamente en `.xec/profiles/<name>.yaml`:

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

## Selección dinámica de perfiles {#dynamic-profile-selection}

Selecciona el perfil en el shell antes de invocar Xec:

```bash
# Based on git branch
branch=$(git branch --show-current)
XEC_PROFILE=$([ "$branch" = "main" ] && echo production || echo staging) xec run deploy

# Based on CI environment
XEC_PROFILE=${CI:+ci} xec run test
```

## Validación de perfiles {#profile-validation}

Asegúrate de que las configuraciones de perfil sean válidas:

```bash
# Validate configuration (including the active profile)
XEC_PROFILE=production xec config validate

# Show a profile definition
xec config get profiles.staging
```

## Patrones comunes {#common-patterns}

### Perfil de desarrollo {#development-profile}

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

### Perfil de staging {#staging-profile}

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

### Perfil de producción {#production-profile}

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

## Perfiles específicos por región {#region-specific-profiles}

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

## Banderas de funcionalidades {#feature-flags}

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

## Composición de perfiles {#profile-composition}

`extends` recibe un único padre, así que compón las configuraciones base en cadena: cada capa extiende a la anterior:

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

## Prioridad de perfiles {#profile-priority}

Las fuentes de configuración se combinan en este orden (las posteriores sobrescriben a las anteriores):

1. Valores predeterminados integrados
2. Configuración global (`~/.xec/config.yaml`)
3. Configuración del proyecto (`.xec/config.yaml`)
4. Archivo `XEC_CONFIG` y variables de entorno `XEC_*`
5. Perfil activo (la cadena de herencia se resuelve comenzando por el padre)

El perfil activo es la fuente de mayor prioridad: sus valores prevalecen sobre todo lo demás.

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

## Pruebas con perfiles {#testing-with-profiles}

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

## Perfiles en CI/CD {#cicd-profiles}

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

## Buenas prácticas {#best-practices}

### 1. Usa nombres descriptivos {#1-use-descriptive-names}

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

### 2. Hereda ajustes comunes {#2-inherit-common-settings}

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

### 3. Mantén los secretos separados {#3-keep-secrets-separate}

```yaml
profiles:
  production:
    vars:
      apiKey: ${secrets.prod_api_key}  # Good
      # apiKey: "sk-12345"             # Bad
```

### 4. Documenta los perfiles {#4-document-profiles}

```yaml
profiles:
  # Production environment profile.
  # Requires: VPN connection, prod credentials
  # Region: us-east-1
  production:
    vars:
      environment: production
```

### 5. Valida los cambios de perfil {#5-validate-profile-changes}

```bash
# Before switching profiles
XEC_PROFILE=new-profile xec config validate
XEC_PROFILE=new-profile xec run smoke-test
```

## Solución de problemas {#troubleshooting}

### Perfil no encontrado {#profile-not-found}

```bash
# List profile definitions
xec config list --path profiles

# Check the profile definition
xec config get profiles.correct-name
```

### Variable no sobrescrita {#variable-not-overridden}

```yaml
# Check inheritance chain
profiles:
  child:
    extends: parent  # Check parent profile
    vars:
      myVar: value  # Ensure correct path
```

### Herencia circular {#circular-inheritance}

```yaml
# Avoid circular references
profiles:
  a:
    extends: b  # Error if b extends a
  b:
    extends: a
```

## Véase también {#see-also}

- [Comando de configuración](../../commands/built-in/config.md) - Gestión de perfiles
- [Variables](../variables/overview.md) - Sistema de variables
- [Variables de entorno](../variables/environment.md) - Configuración de entorno
