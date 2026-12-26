---
title: "Visão Geral de Perfis"
description: "Gerenciando configurações específicas de ambiente com perfis"
slug: "/pt-br/docs/configuration/profiles/overview"
locale: "pt-br"
canonicalId: "configuration/profiles/overview"
canonicalSha256: "e633c896158edf3b"
---

# Visão Geral de Perfis {#profiles-overview}

Os perfis permitem gerenciar diferentes configurações para vários ambientes (desenvolvimento, homologação, produção) ou cenários. Eles oferecem uma maneira limpa de sobrescrever valores da configuração base sem duplicar arquivos de configuração inteiros.

## O Que São Perfis? {#what-are-profiles}

Perfis são conjuntos de configuração nomeados que podem:
- Sobrescrever variáveis globais
- Modificar configurações de alvos
- Definir valores específicos do ambiente
- Herdar de outros perfis
- Ser ativados por linha de comando ou variáveis de ambiente

## Estrutura Básica de Perfil {#basic-profile-structure}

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

## Ativação de Perfil {#profile-activation}

### Variável de Ambiente {#environment-variable}

```bash
# Set profile via environment
export XEC_PROFILE=production
xec run deploy
```

### Flag por Comando {#per-command-flag}

Alguns comandos (`on`, `in`, `copy`, `logs`, `watch`, `forward`, `inspect`) aceitam uma flag de perfil diretamente:

```bash
xec on -p production hosts.web "systemctl restart app"
```

Não há uma flag global `--profile` nem uma chave de configuração `defaultProfile` — use `XEC_PROFILE` para selecionar um perfil para toda uma sessão.

## Sobrescrita de Variáveis {#variable-overrides}

Perfis podem sobrescrever quaisquer variáveis definidas na configuração principal:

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

## Sobrescrita de Alvos {#target-overrides}

Modifique configurações de alvos por ambiente:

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

## Herança de Perfis {#profile-inheritance}

Perfis podem estender outros perfis:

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

## Cadeias de Herança {#inheritance-chains}

`extends` aceita um único perfil pai (herança múltipla não é suportada). Em vez disso, construa configurações em camadas como uma cadeia:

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

## Variáveis de Ambiente em Perfis {#environment-variables-in-profiles}

Defina variáveis de ambiente para a execução de comandos:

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

## Configuração Condicional {#conditional-configuration}

### Tarefas Específicas de Perfil {#profile-specific-tasks}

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

### Detecção de Perfil em Scripts {#profile-detection-in-scripts}

O perfil ativo fica disponível para os scripts por meio do ambiente:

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

## Arquivos de Perfil {#profile-files}

Perfis que não estão definidos inline em `config.yaml` são procurados automaticamente em `.xec/profiles/<name>.yaml`:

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

## Seleção Dinâmica de Perfil {#dynamic-profile-selection}

Selecione o perfil no shell antes de invocar o Xec:

```bash
# Based on git branch
branch=$(git branch --show-current)
XEC_PROFILE=$([ "$branch" = "main" ] && echo production || echo staging) xec run deploy

# Based on CI environment
XEC_PROFILE=${CI:+ci} xec run test
```

## Validação de Perfis {#profile-validation}

Garanta que as configurações de perfil sejam válidas:

```bash
# Validate configuration (including the active profile)
XEC_PROFILE=production xec config validate

# Show a profile definition
xec config get profiles.staging
```

## Padrões Comuns {#common-patterns}

### Perfil de Desenvolvimento {#development-profile}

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

### Perfil de Homologação {#staging-profile}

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

### Perfil de Produção {#production-profile}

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

## Perfis Específicos por Região {#region-specific-profiles}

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

## Feature Flags {#feature-flags}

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

## Composição de Perfis {#profile-composition}

`extends` aceita um único pai, portanto componha bases em uma cadeia — cada camada estende a anterior:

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

## Prioridade de Perfis {#profile-priority}

As fontes de configuração são mescladas nesta ordem (as posteriores sobrescrevem as anteriores):

1. Padrões integrados
2. Configuração global (`~/.xec/config.yaml`)
3. Configuração do projeto (`.xec/config.yaml`)
4. Arquivo `XEC_CONFIG` e variáveis de ambiente `XEC_*`
5. Perfil ativo (cadeia de herança resolvida do pai primeiro)

O perfil ativo é a fonte de maior prioridade — seus valores prevalecem sobre todos os outros.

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

## Testando com Perfis {#testing-with-profiles}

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

## Perfis de CI/CD {#cicd-profiles}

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

## Boas Práticas {#best-practices}

### 1. Use Nomes Descritivos {#1-use-descriptive-names}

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

### 2. Herde Configurações Comuns {#2-inherit-common-settings}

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

### 3. Mantenha os Segredos Separados {#3-keep-secrets-separate}

```yaml
profiles:
  production:
    vars:
      apiKey: ${secrets.prod_api_key}  # Good
      # apiKey: "sk-12345"             # Bad
```

### 4. Documente os Perfis {#4-document-profiles}

```yaml
profiles:
  # Production environment profile.
  # Requires: VPN connection, prod credentials
  # Region: us-east-1
  production:
    vars:
      environment: production
```

### 5. Valide Alterações em Perfis {#5-validate-profile-changes}

```bash
# Before switching profiles
XEC_PROFILE=new-profile xec config validate
XEC_PROFILE=new-profile xec run smoke-test
```

## Solução de Problemas {#troubleshooting}

### Perfil Não Encontrado {#profile-not-found}

```bash
# List profile definitions
xec config list --path profiles

# Check the profile definition
xec config get profiles.correct-name
```

### Variável Não Sobrescrita {#variable-not-overridden}

```yaml
# Check inheritance chain
profiles:
  child:
    extends: parent  # Check parent profile
    vars:
      myVar: value  # Ensure correct path
```

### Herança Circular {#circular-inheritance}

```yaml
# Avoid circular references
profiles:
  a:
    extends: b  # Error if b extends a
  b:
    extends: a
```

## Veja Também {#see-also}

- [Comando de Configuração](../../commands/built-in/config.md) - Gerenciamento de perfis
- [Variáveis](../variables/overview.md) - Sistema de variáveis
- [Variáveis de Ambiente](../variables/environment.md) - Configuração de ambiente
