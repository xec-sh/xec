---
title: "Visão geral das variáveis"
description: "Entendendo o sistema de variáveis na configuração do Xec"
slug: "/pt-br/docs/configuration/variables/overview"
locale: "pt-br"
canonicalId: "configuration/variables/overview"
canonicalSha256: "235c22a4a23ea287"
---

# Visão geral das variáveis {#variables-overview}

As variáveis fornecem valores de configuração dinâmicos que podem ser reutilizados em toda a sua configuração do Xec. Elas permitem configurações flexíveis e DRY (Don't Repeat Yourself) que se adaptam a diferentes ambientes e contextos.

## Tipos de variáveis {#variable-types}

### Variáveis simples {#simple-variables}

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

### Variáveis complexas {#complex-variables}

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

## Interpolação de variáveis {#variable-interpolation}

### Interpolação básica {#basic-interpolation}

```yaml
vars:
  name: myapp
  version: "1.2.3"
  tag: "${name}:${version}"  # Result: myapp:1.2.3

tasks:
  deploy:
    command: docker run ${tag}
```

### Variáveis aninhadas {#nested-variables}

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

### Acesso a arrays {#array-access}

Os elementos de array são endereçados com notação de índice por ponto (a sintaxe com colchetes como `${servers[0]}` não é suportada):

```yaml
vars:
  servers:
    - primary.example.com
    - secondary.example.com
  
  primaryServer: ${servers.0}
  backupServer: ${servers.1}
```

## Fontes de variáveis {#variable-sources}

### 1. Variáveis de configuração {#1-configuration-variables}

Definidas na seção `vars`:

```yaml
vars:
  appName: myapp
  version: "2.0.0"
```

### 2. Variáveis de ambiente {#2-environment-variables}

Acesse o ambiente do sistema:

```yaml
vars:
  home: ${env.HOME}
  user: ${env.USER}
  customPath: ${env.CUSTOM_PATH}
  
  # With defaults (everything after ':' is the default)
  apiUrl: ${env.API_URL:http://localhost:3000}
  logLevel: ${env.LOG_LEVEL:info}
```

### 3. Segredos {#3-secrets}

Acesse valores seguros:

```yaml
vars:
  apiKey: ${secrets.api_key}
  dbPassword: ${secrets.database_password}
  sshKey: ${secrets.deploy_key}
```

### 4. Parâmetros de tarefa {#4-task-parameters}

Acesse parâmetros de tarefa:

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

### 5. Substituição de comando {#5-command-substitution}

`${cmd:command}` executa um comando shell **no momento do carregamento da configuração** e substitui por seu stdout sem espaços extras nas pontas:

```yaml
vars:
  git_sha: ${cmd:git rev-parse --short HEAD}
  build_date: ${cmd:date +%Y-%m-%d}
  current_user: ${cmd:whoami}
```

Mantenha esses comandos rápidos — eles são executados em todo carregamento de configuração. Se o comando falhar, o carregamento falha com um erro descritivo. A saída resolvida nunca é gravada de volta no disco quando a configuração é salva.

:::danger Uma configuração que usa isso é código executável

O comando é executado como você, com suas credenciais, sempre que qualquer comando xec
lê o arquivo. Uma configuração chega via `git clone` como todo o resto,
então, sem uma barreira de proteção, entrar em um diretório e executar `xec` executaria os
comandos de seu autor.

Por isso, o Xec se recusa a carregar uma configuração que contenha `${cmd:...}` até que
você a tenha aprovado, e mostra o que ela executaria:

```console
$ xec config get vars.sha
Error: /srv/app/.xec/config.yaml runs commands when it is loaded, and has
not been approved.

    git rev-parse --short HEAD

These run as you, with your credentials, every time any xec command reads
this configuration. Review them, then approve with:

    xec config trust
```

A aprovação é registrada em relação ao **conteúdo** do arquivo, portanto editá-lo faz
perguntar novamente — uma configuração aprovada não pode ser silenciosamente alterada para
outra diferente. `xec config trust --revoke` revoga a aprovação; `--list` mostra
tudo o que está aprovado.

Em um pipeline que executa uma configuração sua, `XEC_TRUST_CONFIG=1` aprova
para aquela execução sem registrar nada. Defina-o apenas quando a
configuração for sua.

Configurações que não usam substituição de comando nunca são bloqueadas e nunca
pedem confirmação.
:::

## Escopo de variáveis {#variable-scope}

### Escopo global {#global-scope}

Disponível em toda parte:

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

### Escopo de perfil {#profile-scope}

Sobrescreva variáveis globais:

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

### Escopo de tarefa {#task-scope}

Tarefas não possuem sua própria seção `vars:` — use parâmetros de tarefa com valores padrão para valores locais à tarefa:

```yaml
tasks:
  scoped:
    params:
      - name: taskVar
        default: "only-in-this-task"
    command: echo ${params.taskVar}
```

### Escopo de etapa {#step-scope}

A saída de uma etapa pode ser registrada como uma variável para etapas posteriores. O valor registrado é a **saída sem espaços extras nas pontas como uma string**:

```yaml
tasks:
  multi-step:
    steps:
      - command: echo "test"
        register: output
      
      - command: echo "Result: ${output}"
        # output only available after registration
```

## Valores padrão {#default-values}

Os valores padrão usam apenas dois-pontos — tudo após o primeiro `:` é o valor padrão. A sintaxe no estilo Bash `:-` **não** é suportada (com `${env.PORT:-8080}`, o padrão seria literalmente `-8080`):

```yaml
vars:
  port: ${env.PORT:8080}
  
  # Nested defaults
  database:
    host: ${env.DB_HOST:localhost}
    port: ${env.DB_PORT:5432}
    name: ${env.DB_NAME:development}
```

Uma referência sem valor padrão falha no carregamento da configuração quando não pode ser resolvida:

```yaml
vars:
  required: ${env.REQUIRED_VAR}       # Fails if not set
  optional: ${env.OPTIONAL_VAR:default}  # Has default
```

## O que a interpolação pode e não pode fazer {#what-interpolation-can-and-cannot-do}

A interpolação é uma **busca de caminho**, não uma linguagem de expressões. Não há chamadas de método, aritmética ou operadores ternários dentro de `${...}`:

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

Para valores computados, execute um comando shell no carregamento com `${cmd:...}`:

```yaml
vars:
  name: "My App"
  slug: ${cmd:echo "My App" | tr ' ' '-' | tr '[:upper:]' '[:lower:]'}
  host_count: ${cmd:wc -l < hosts.txt}
```

A lógica condicional pertence às cláusulas `when:` da tarefa (que suportam `==`, `!=`, `<`, `<=`, `>`, `>=`, `&&`, `||`, `!` e parênteses) ou a etapas de script.

## Ordem de resolução de variáveis {#variable-resolution-order}

As fontes de configuração são mescladas nesta ordem — fontes posteriores sobrescrevem as anteriores:

1. **Padrões integrados** - Menor prioridade
2. **Configuração global** - `~/.xec/config.yaml`
3. **Configuração do projeto** - `.xec/config.yaml` (ou `xec.yaml`)
4. **Arquivo `XEC_CONFIG`** - Arquivo extra referenciado pela variável de ambiente
5. **Variáveis de ambiente `XEC_*`** - por ex., `XEC_VARS_PORT=9000` define `vars.port`
6. **Perfil ativo** - Selecionado via `XEC_PROFILE`; maior prioridade

Parâmetros de tarefa (`${params.name}`) são fornecidos por invocação e resolvidos em seu próprio namespace, fora dessa mesclagem.

## Escapando variáveis {#escaping-variables}

Apenas sequências `${...}` são interpoladas. Para gerar um `${...}` literal, escape-o com uma barra invertida:

```yaml
vars:
  literal: "costs \${amount} dollars"   # stays ${amount}
  price: "Price: $100"                  # no ${...}, left untouched
  command: echo $HOME                   # shell variable, untouched by Xec
```

## Melhores práticas {#best-practices}

### 1. Use nomes descritivos {#1-use-descriptive-names}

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

### 2. Agrupe variáveis relacionadas {#2-group-related-variables}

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

### 3. Forneça valores padrão {#3-provide-defaults}

```yaml
vars:
  # Always provide sensible defaults
  port: ${env.PORT:8080}
  environment: ${env.NODE_ENV:development}
```

### 4. Documente variáveis {#4-document-variables}

```yaml
vars:
  # Maximum number of retry attempts for API calls
  maxRetries: 3
  
  # API endpoint URL (must include protocol)
  apiUrl: https://api.example.com
```

### 5. Valide cedo {#5-validate-early}

Referências sem valores padrão falham no carregamento da configuração quando não resolvidas, de modo que valores obrigatórios aparecem imediatamente:

```yaml
vars:
  apiKey: ${secrets.api_key}       # load fails if the secret is missing
  dbHost: ${env.DB_HOST}           # load fails if DB_HOST is not set
```

```bash
# Check the configuration before running tasks
xec config validate
```

## Problemas comuns {#common-issues}

### Referências circulares {#circular-references}

```yaml
# This causes infinite loop
vars:
  a: ${b}
  b: ${a}  # Error: circular reference
```

### Variáveis indefinidas {#undefined-variables}

```yaml
vars:
  # This fails if MISSING is not defined
  value: ${env.MISSING}
  
  # Use default to prevent failure
  value: ${env.MISSING:default}
```

### Incompatibilidades de tipo {#type-mismatches}

Uma variável que contém o valor inteiro mantém seu tipo YAML (número, booleano, objeto); uma variável incorporada em uma string maior é convertida em string:

```yaml
vars:
  port: 8080         # Number — stays a number in ${port}
  portString: "8080" # String

tasks:
  connect:
    command: connect --port ${port}
```

## Depurando variáveis {#debugging-variables}

### Mostrar valores resolvidos {#show-resolved-values}

```bash
# Show all variables
xec config list --path vars

# Show specific variable
xec config get vars.database.host

# Debug configuration loading
XEC_DEBUG=true xec run task
```

## Próximos passos {#next-steps}

- [Variáveis de ambiente](./environment.md) - Usando variáveis de ambiente

## Veja também {#see-also}

- [Arquivo de configuração](../config-file.md) - Definição de variáveis
- [Perfis](../profiles/overview.md) - Variáveis específicas de perfil
- [Melhores práticas](../advanced/best-practices.md) - Padrões de variáveis
