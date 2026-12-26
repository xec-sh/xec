---
title: "logs"
description: "Visualize e transmita logs de qualquer alvo"
slug: "/pt-br/docs/commands/built-in/logs"
locale: "pt-br"
canonicalId: "commands/built-in/logs"
canonicalSha256: "4ccb14bc843ee153"
---

# logs {#logs}

Visualize e transmita logs de alvos em ambiente local, hosts SSH, contêineres Docker e pods Kubernetes com recursos avançados de filtragem e análise.

## Sinopse {#synopsis}

```bash
xec logs [options] [target] [path]
xec l [options] [target] [path]  # Alias
```

## Descrição {#description}

O comando `logs` oferece visualização e streaming unificados de logs em todos os tipos de alvo do seu ambiente Xec. Ele oferece suporte a streaming de logs em tempo real, filtragem por padrões, consultas baseadas em tempo e tarefas de análise de logs. Quando nenhum alvo é especificado, ele inicia um modo interativo para ajudar você a selecionar alvos e configurar opções de visualização.

## Argumentos {#arguments}

- `[target]` - Especificação do alvo (opcional para o modo interativo)
- `[path]` - Caminho do arquivo de log (obrigatório para alvos SSH/locais, opcional para contêineres/pods)

### Formato do Alvo {#target-format}

- `local` - Sistema de arquivos local
- `hosts.name` - Host SSH
- `containers.name` - Contêiner Docker
- `pods.name` - Pod Kubernetes
- `containers.*` - Todos os contêineres (suporte a curingas)
- `hosts.web-*` - Correspondência por padrão

## Opções {#options}

### Opções Comuns {#common-options}

- `-o, --output <format>` - Formato de saída: `text` (padrão), `json`, `yaml`, `csv`
- `-c, --config <path>` - Caminho para o arquivo de configuração

### Opções Gerais {#general-options}

- `-p, --profile <profile>` - Perfil de configuração a usar
- `-v, --verbose` - Habilita saída detalhada com informações de depuração
- `-q, --quiet` - Suprime saída de progresso e metadados
- `--dry-run` - Pré-visualiza as operações de log sem executar

### Opções de Visualização de Logs {#log-viewing-options}

- `-f, --follow` - Acompanha a saída de logs (transmite novos logs em tempo real)
- `-n, --tail <lines>` - Número de linhas a exibir a partir do final (padrão: 50)
- `--since <time>` - Exibe logs a partir de um instante (ex.: 10m, 1h, 2d)
- `--until <time>` - Exibe logs até um instante
- `-t, --timestamps` - Exibe timestamps nas linhas de log
- `--previous` - Exibe logs do contêiner anterior (apenas Kubernetes)

### Opções Específicas de Contêiner/Pod {#containerpod-specific-options}

- `--container <name>` - Nome do contêiner (para pods com múltiplos contêineres)

### Opções de Filtragem {#filtering-options}

- `-g, --grep <pattern>` - Filtra logs por padrão regex
- `-v, --invert` - Inverte a correspondência do grep (exclui linhas correspondentes)
- `-A, --after <lines>` - Exibe N linhas após a correspondência do grep
- `-B, --before <lines>` - Exibe N linhas antes da correspondência do grep
- `-C, --context <lines>` - Exibe N linhas antes e depois da correspondência do grep

### Opções de Formato de Saída {#output-format-options}

- `--no-color` - Desabilita a saída colorida para níveis de log
- `--json` - Exibe logs como JSON com metadados
- `--prefix` - Prefixa cada linha com o nome do alvo
- `--timestamps` - Adiciona timestamps às linhas de log

### Opções Multi-Alvo {#multi-target-options}

- `--parallel` - Visualiza logs de múltiplos alvos em paralelo
- `--aggregate` - Agrega logs de múltiplas fontes (ordenados por tempo)

### Integração com Tarefas {#task-integration}

- `--task <task>` - Executa uma tarefa de análise de logs sobre os logs

## Exemplos {#examples}

### Visualização Básica de Logs {#basic-log-viewing}

Visualize logs recentes de diferentes tipos de alvo:

```bash
# View container logs
xec logs containers.app

# View SSH host logs
xec logs hosts.web-1 /var/log/nginx/access.log

# View Kubernetes pod logs
xec logs pods.api --tail 100

# View local log file
xec logs local /var/log/system.log
```

### Streaming de Logs em Tempo Real {#real-time-log-streaming}

Transmita logs ao vivo com a flag `--follow`:

```bash
# Stream container logs
xec logs containers.app -f

# Stream with limited initial lines
xec logs hosts.web-1 /var/log/app.log -f --tail 20

# Stream from specific container in pod
xec logs pods.worker --container sidecar -f
```

### Filtragem por Tempo {#time-based-filtering}

Filtre logs por intervalo de tempo:

```bash
# Logs from last hour
xec logs containers.db --since 1h

# Logs from specific time range
xec logs hosts.api /var/log/app.log --since "2h ago" --until "1h ago"

# Recent logs with timestamps
xec logs pods.frontend --since 30m --timestamps
```

### Filtragem por Padrão e Busca {#pattern-filtering-and-search}

Use filtragem no estilo grep para análise de logs:

```bash
# Find error logs
xec logs containers.app --grep "ERROR|FATAL"

# Exclude debug logs
xec logs hosts.web-1 /var/log/app.log --grep "DEBUG" --invert

# Search with context lines
xec logs pods.api --grep "exception" --context 5

# Complex regex patterns
xec logs containers.* --grep "user.*login.*failed" --before 2 --after 3
```

### Visualização de Logs Multi-Alvo {#multi-target-log-viewing}

Visualize logs de múltiplos alvos simultaneamente:

```bash
# Parallel viewing with prefixes
xec logs containers.* --parallel --prefix

# Sequential viewing from pattern
xec logs hosts.web-* /var/log/nginx/error.log

# Mixed target types
xec logs "containers.app,hosts.backup" --parallel
```

Leituras paralelas e agregadas finitas aguardam cada fonte admitida. Uma fonte com falha faz o comando falhar, preservando a saída das fontes bem-sucedidas. Acompanhar múltiplas fontes com `--parallel --follow` cancela e encerra os demais fluxos se um deles falhar.

`--aggregate` ordena um resultado finito. Combiná-lo com `--follow` é rejeitado antes de conectar. Use `--parallel --follow --prefix` para saída ao vivo de múltiplas fontes. `--dry-run` exibe as operações selecionadas sem abrir um fluxo de log.

### Recursos Específicos de Contêiner e Pod {#container-and-pod-specific-features}

Aproveite recursos específicos de contêineres e pods:

```bash
# Kubernetes pod logs with timestamps
xec logs pods.database --timestamps --since 10m

# Previous container instance (after restart)
xec logs pods.api --previous

# Specific container in multi-container pod
xec logs pods.worker --container init --tail 50

# Docker logs with since parameter
xec logs containers.web --since 5m --timestamps
```

### Formatação de Saída {#output-formatting}

Controle o formato e a aparência da saída:

```bash
# JSON output for parsing
xec logs containers.app --json --tail 10

# Disable colors for pipelines
xec logs hosts.web-1 /var/log/app.log --no-color

# Add prefixes for multi-target clarity
xec logs containers.* --prefix --tail 20

# Combined formatting options
xec logs pods.api --json --timestamps --since 1h
```

### Tarefas de Análise de Logs {#log-analysis-tasks}

Execute tarefas de análise sobre os dados de log:

```bash
# Run custom analysis task
xec logs hosts.web-* /var/log/access.log --task analyze-traffic

# Error analysis across containers
xec logs containers.* --task find-errors --since 1d

# Performance analysis with custom task
xec logs pods.database --task performance-check
```

### Modo Interativo {#interactive-mode}

Use o modo interativo para visualização guiada de logs:

```bash
# Start interactive mode
xec logs

# The interactive mode will guide you through:
# - Selecting log source type (container, pod, file, syslog)
# - Choosing specific targets
# - Configuring viewing options (tail, follow, search)
# - Setting time ranges and filters
# - Choosing output formats
```

### Casos de Uso Avançados {#advanced-use-cases}

Operações e fluxos de trabalho complexos de log:

```bash
# Follow logs with filtering and context
xec logs containers.app -f --grep "ERROR|WARN" --context 2

# Multi-target error hunting
xec logs "containers.*,pods.*" --grep "exception" --parallel --prefix

# Time-windowed analysis
xec logs hosts.api-* /var/log/app.log --since "1h ago" --grep "slow.*query" --context 3

# JSON output for log aggregation
xec logs containers.microservice-* --json --since 30m | jq '.[] | select(.level == "ERROR")'

# Continuous monitoring setup
xec logs pods.critical-service -f --grep "CRITICAL|FATAL" --timestamps
```

## Configuração de Alvos {#target-configuration}

Os alvos são resolvidos a partir do seu `.xec/config.yaml`:

```yaml
targets:
  hosts:
    web-1:
      type: ssh
      host: 192.168.1.100
      username: deploy
      logPath: /var/log/nginx/access.log  # Default log path
    api-server:
      type: ssh
      host: api.example.com
      username: app
      
  containers:
    app:
      type: docker
      container: my-app-container
    database:
      type: docker
      container: postgres-db
      
  pods:
    frontend:
      type: k8s
      namespace: production
      pod: frontend-abc123
    worker:
      type: k8s
      namespace: default
      pod: worker-def456
      container: main  # Default container for multi-container pods
```

## Especificações de Tempo {#time-specifications}

Os valores de tempo aceitam múltiplos formatos:

### Tempo Relativo {#relative-time}
- `5s`, `30s` - Segundos
- `10m`, `45m` - Minutos
- `2h`, `12h` - Horas
- `1d`, `7d` - Dias

### Tempo Absoluto {#absolute-time}
- `2024-01-01T10:00:00Z` - Formato ISO 8601
- `2024-01-01 10:00:00` - Formato padrão
- `Jan 1 10:00` - Formato Syslog

### Formato Legível {#human-friendly}
- `1h ago`, `30m ago` - Descrições relativas
- `yesterday`, `today` - Referências de dias

## Filtragem de Padrões de Log {#log-pattern-filtering}

A opção `--grep` oferece suporte a padrões regex completos:

```bash
# Basic patterns
--grep "ERROR"                    # Simple string match
--grep "ERROR|WARN|FATAL"        # Multiple levels
--grep "user.*login.*failed"     # Complex patterns
--grep "^\d{4}-\d{2}-\d{2}"      # Timestamp patterns
--grep "exception.*stack"        # Multi-word patterns

# With context
--grep "ERROR" --context 3        # 3 lines before and after
--grep "ERROR" --before 2 --after 5  # Asymmetric context

# Inverted matching
--grep "DEBUG|TRACE" --invert     # Exclude debug logs
```

## Formatos de Saída {#output-formats}

Quando stdout não é um terminal (um pipe, CI, `NO_COLOR`), a saída contém apenas as
linhas de log: sem cor, sem spinner, sem banner, e as correspondências de grep não são
envolvidas por sequências ANSI. `--no-color` força o mesmo comportamento em um terminal.
O modo de acompanhamento transmite as linhas para o pipe conforme elas chegam.

### Saída Padrão {#standard-output}
Formato padrão legível por humanos com coloração opcional:

```
2024-01-01 10:00:00 [INFO] Application started
2024-01-01 10:00:01 [ERROR] Database connection failed
2024-01-01 10:00:02 [WARN] Retrying connection
```

### Saída JSON {#json-output}
Saída estruturada para processamento programático:

```json
{
  "target": "containers.app",
  "timestamp": "2024-01-01T10:00:00Z",
  "message": "Application started"
}
```

### Saída com Prefixo {#prefixed-output}
Saída multi-alvo com identificação do alvo:

```
[app [docker]] 2024-01-01 10:00:00 Application started
[web-1 [ssh]] 2024-01-01 10:00:01 HTTP request processed
[api [k8s]] 2024-01-01 10:00:02 API call completed
```

## Tarefas de Análise de Logs {#log-analysis-tasks-1}

Crie tarefas de análise personalizadas na sua configuração:

```yaml
tasks:
  analyze-errors:
    description: Analyze error patterns in logs
    steps:
      - name: Count errors
        command: |
          grep -c "ERROR" "$LOG_PATH" || echo "0"
      - name: Find common errors
        command: |
          grep "ERROR" "$LOG_PATH" | sort | uniq -c | sort -nr | head -10
          
  performance-check:
    description: Check for performance issues
    steps:
      - name: Slow queries
        command: |
          grep -i "slow.*query" "$LOG_PATH" | wc -l
      - name: High memory usage
        command: |
          grep -i "memory.*high" "$LOG_PATH" | tail -5
```

## Considerações de Desempenho {#performance-considerations}

### Desempenho de Streaming {#streaming-performance}
- Use `--tail` para limitar o volume inicial de logs
- Aplique filtros `--grep` para reduzir a saída
- Considere `--since` para consultas limitadas no tempo

### Operações Multi-Alvo {#multi-target-operations}
- `--parallel` melhora o desempenho para múltiplos alvos
- A latência de rede afeta o desempenho de alvos SSH

### Arquivos de Log Grandes {#large-log-files}
- O streaming (`-f`) é mais eficiente do que leituras em lote grandes
- A filtragem baseada em tempo (`--since`, `--until`) reduz o processamento
- A filtragem grep ocorre na origem sempre que possível

## Tratamento de Erros {#error-handling}

Cenários comuns de erro e soluções:

### Alvo Não Encontrado {#target-not-found}
```bash
Error: Target 'containers.missing' not found
Solution: Check target configuration in .xec/config.yaml
```

### Arquivo de Log Não Encontrado {#log-file-not-found}
```bash
Error: No such file: /var/log/missing.log
Solution: Verify log file path exists on target
```

### Permissão Negada {#permission-denied}
```bash
Error: Permission denied: /var/log/secure
Solution: Ensure SSH user has read access to log files
```

### Contêiner Não Está em Execução {#container-not-running}
```bash
Error: Container 'app' is not running
Solution: Start container or check container name
```

## Considerações de Segurança {#security-considerations}

### Autenticação SSH {#ssh-authentication}
- Use autenticação por chave SSH sempre que possível
- Evite autenticação por senha em automação
- Configure corretamente a verificação de chaves de host SSH

### Conteúdo dos Logs {#log-content}
- Dados sensíveis nos logs são exibidos como estão
- Use `--grep` para filtrar informações sensíveis se necessário
- Considere políticas de rotação e retenção de logs

### Acesso a Arquivos {#file-access}
- Usuários SSH precisam de permissão de leitura nos arquivos de log
- Logs de contêineres são acessíveis via daemon Docker
- Logs do Kubernetes exigem permissões RBAC apropriadas

## Comandos Relacionados {#related-commands}

- [on](on.md) - Executa comandos em hosts SSH
- [in](in.md) - Executa comandos em contêineres/pods
- [copy](copy.md) - Copia arquivos entre alvos
- [forward](forward.md) - Encaminhamento de portas

## Configuração {#configuration}

Defina os padrões do comando em `.xec/config.yaml`:

```yaml
commands:
  logs:
    tail: 100              # Default number of lines
    timestamps: true       # Always show timestamps
    color: true           # Enable colors by default
    follow: false         # Default to batch mode
    prefix: false         # Disable prefixes by default
    since: null           # No default time filter
    grep: null            # No default pattern filter
```

## Códigos de Saída {#exit-codes}

- `0` - Sucesso
- `1` - Erro geral (alvo não encontrado, arquivo inacessível)
- `2` - Argumentos ou opções inválidos
- `3` - Erro de configuração
- `4` - Erro de rede/conexão
- `5` - Erro de processamento de logs

## Dicas e Boas Práticas {#tips-and-best-practices}

### Monitoramento Eficiente de Logs {#efficient-log-monitoring}
```bash
# Monitor critical services
xec logs containers.critical -f --grep "ERROR|FATAL" --timestamps

# Track deployment progress
xec logs pods.app -f --since 5m --grep "deploy|start|ready"

# Debug application issues
xec logs hosts.api /var/log/app.log --grep "exception" --context 5
```

### Fluxos de Análise de Logs {#log-analysis-workflows}
```bash
# Error trend analysis
xec logs containers.* --since 1d --grep "ERROR" --json | jq -r '.timestamp' | sort | uniq -c

# Performance monitoring
xec logs pods.database --grep "slow.*query" --context 2 --since 1h

# Security monitoring
xec logs hosts.* /var/log/auth.log --grep "failed.*login" --timestamps
```

### Integração com Automação {#automation-integration}
```bash
# CI/CD log monitoring
xec logs pods.deployment -f --grep "DEPLOY" --json > deployment.log

# Health check automation
xec logs containers.healthcheck --tail 1 --grep "healthy" > /dev/null && echo "OK"

# Alert on errors
xec logs pods.critical --since 5m --grep "FATAL" && ./send-alert.sh
```
