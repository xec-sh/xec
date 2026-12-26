---
title: "in"
description: "Execute comandos em contêineres Docker ou pods Kubernetes"
slug: "/pt-br/docs/commands/built-in/in"
locale: "pt-br"
canonicalId: "commands/built-in/in"
canonicalSha256: "d24a224d44294ded"
---

# in {#in}

Execute comandos dentro de contêineres Docker ou pods Kubernetes.

## Sinopse {#synopsis}

```bash
xec in [options] <target> [command...]
```

## Descrição {#description}

O comando `in` executa comandos, scripts ou tarefas dentro de contêineres Docker e pods Kubernetes. Ele fornece uma interface unificada para execução em contêineres entre diferentes runtimes.

## Argumentos {#arguments}

- `<target>` - Contêiner ou pod de destino (aceita padrões)
- `[command...]` - Comando a ser executado (opcional, assume shell interativo por padrão)

### Padrões de Alvo {#target-patterns}

- `containers.name` - Contêiner Docker específico
- `pods.name` - Pod Kubernetes específico
- `containers.*` - Todos os contêineres Docker
- `pods.*` - Todos os pods Kubernetes
- `{containers.web,containers.api}` - Múltiplos alvos específicos

## Opções {#options}

### Opções Comuns {#common-options}

- `-o, --output <format>` - Formato de saída: `text` (padrão), `json`, `yaml`, `csv`
- `-c, --config <path>` - Caminho para o arquivo de configuração

### Opções Gerais {#general-options}

- `-p, --profile <profile>` - Perfil de configuração a ser utilizado
- `-i, --interactive` - Modo interativo (anexa ao contêiner)
- `--task <task>` - Executar uma tarefa configurada no alvo
- `--repl` - Iniciar uma sessão REPL com `$target` disponível
- `-t, --timeout <duration>` - Tempo limite do comando (ex.: 30s, 5m)
- `-e, --env <key=value>` - Variáveis de ambiente (pode ser usado várias vezes)
- `-d, --cwd <path>` - Diretório de trabalho dentro do contêiner
- `-u, --user <user>` - Usuário sob o qual o comando será executado
- `--parallel` - Executar em múltiplos alvos em paralelo
- `--max-concurrent <n>` - Máximo de execuções simultâneas (padrão: 10)
- `--fail-fast` - Interromper na primeira falha no modo paralelo
- `--max-failures <n>` - Interromper após `n` falhas ou uma proporção da frota (`20%`)
- `-v, --verbose` - Habilitar saída detalhada
- `-q, --quiet` - Suprimir saída
- `--dry-run` - Pré-visualizar a execução sem executar

## Exemplos {#examples}

### Execução Básica de Comandos {#basic-command-execution}

Execute comandos simples em contêineres:

```bash
# Execute in Docker container
xec in containers.app "ls -la"

# Execute in Kubernetes pod
xec in pods.webapp "date"

# Check running processes
xec in containers.db "ps aux"

# Run package manager commands
xec in containers.node "npm test"
```

### Shell Interativo {#interactive-shell}

Inicie sessões de shell interativo:

```bash
# Interactive shell in container (default)
xec in containers.app

# Interactive shell with specific user
xec in -u root containers.web

# Interactive shell with custom working directory
xec in -d /app containers.api
```

### Execução de Scripts {#script-execution}

Execute scripts com o contexto do contêiner:

```bash
# Execute TypeScript script
xec in containers.app ./scripts/deploy.ts

# Execute JavaScript file
xec in pods.worker ./migrate.js

# Script with $target context available
xec in containers.test ./test-runner.js
```

### Execução de Tarefas {#task-execution}

Execute tarefas configuradas em contêineres:

```bash
# Run test task
xec in containers.app --task test

# Run build task
xec in pods.builder --task build

# Run custom task
xec in containers.* --task migrate --parallel
```

### Modo REPL {#repl-mode}

Inicie o REPL com o contexto do contêiner:

```bash
# Start REPL with $target available
xec in containers.app --repl

# REPL for debugging
xec in pods.api --repl

# Access container filesystem in REPL
# > await $target`ls -la`
# > const config = await $target`cat /app/config.json`
```

### Execução em Múltiplos Alvos {#multiple-target-execution}

Execute em múltiplos alvos:

```bash
# Run on all containers
xec in containers.* "date"

# Parallel execution
xec in containers.* "npm test" --parallel

# Specific containers
xec in {containers.web,containers.api} "health-check"
```

### Variáveis de Ambiente {#environment-variables}

Defina variáveis de ambiente para a execução:

```bash
# Single environment variable
xec in containers.app -e NODE_ENV=production "npm start"

# Multiple environment variables
xec in pods.worker -e DB_HOST=localhost -e DB_PORT=5432 "./run.sh"

# Override container defaults
xec in containers.test -e DEBUG=true "pytest"

# Forward a variable from this environment, the way `docker run -e` does
xec in containers.app -e AWS_REGION "aws s3 ls"
```

#### Valores do cofre de segredos {#values-from-the-secret-store}

`secret://name` lê o valor do cofre desta máquina e o entrega através do ambiente do processo remoto:

```bash
xec secrets set pgpw            # prompts, or reads stdin when piped
xec in containers.app -e PGPASSWORD=secret://pgpw "psql -c '\\dt'"
```

O valor nunca passa a fazer parte de uma linha de comando — nem no histórico do shell, nem em um log que ecoa a invocação, nem no `ps` em nenhuma das máquinas — e ele é registrado no mascarador antes de trafegar, de modo que é ocultado em saídas, eventos e mensagens de erro mesmo que o comando o imprima.

Uma referência a uma chave que ninguém possui falha antes que qualquer coisa seja executada em qualquer lugar, indicando o nome da chave, em vez de falhar no meio de um deploy.

### Diretório de Trabalho {#working-directory}

Defina o diretório de trabalho para o comando:

```bash
# Change to specific directory
xec in containers.app -d /app/src "npm test"

# Run from project root
xec in pods.builder -d /workspace "make build"

# Temporary directory
xec in containers.temp -d /tmp "./cleanup.sh"
```

### Controle de Timeout {#timeout-control}

Defina tempos limite de execução:

```bash
# 30 second timeout
xec in containers.app -t 30s "npm test"

# 5 minute timeout
xec in pods.migration -t 5m "./migrate.js"

# 1 hour timeout for long tasks
xec in containers.backup -t 1h "./backup.sh"
```

### Contexto de Usuário {#user-context}

Execute comandos como um usuário específico:

```bash
# Run as root
xec in -u root containers.app "apt-get update"

# Run as application user
xec in -u app containers.web "npm install"

# Run as numeric UID
xec in -u 1000 pods.worker "./script.sh"
```

## Tipos de Alvo {#target-types}

### Contêineres Docker {#docker-containers}

Execute em contêineres Docker:

```bash
# Named container
xec in containers.myapp "ls"

# Container by ID
xec in containers.abc123 "date"

# All running containers
xec in containers.* "health-check" --parallel
```

### Pods Kubernetes {#kubernetes-pods}

Execute em pods Kubernetes:

```bash
# Pod in default namespace
xec in pods.webapp "kubectl version"

# Pod with specific container
xec in pods.multi-container "date"
# (uses container from config)

# All pods matching pattern
xec in pods.worker-* "./process.sh" --parallel
```

## Uso Avançado {#advanced-usage}

### Execução Paralela {#parallel-execution}

Execute comandos em múltiplos alvos simultaneamente:

```bash
# Test all services
xec in containers.* --task test --parallel

# Deploy to multiple pods
xec in pods.app-* "./deploy.sh" --parallel

# Collect logs from all containers
xec in containers.* "tail -n 100 /var/log/app.log" --parallel
```

### Encadeamento de Comandos {#command-chaining}

Encadeie múltiplos comandos:

```bash
# Multiple commands
xec in containers.app "cd /app && npm test && npm build"

# Pipe commands
xec in pods.processor "cat data.json | jq '.items[]' | wc -l"

# Conditional execution
xec in containers.db "pg_isready && psql -c 'SELECT 1'"
```

### Contexto de Script {#script-context}

Os scripts têm acesso ao contexto do contêiner:

```javascript
// deploy.js
const output = await $target`npm run build`.text();
console.log(output);

await $target`cp -r dist/* /var/www/`;
```

### Testes Interativos {#interactive-testing}

Use o modo interativo para depuração:

```bash
# Debug container issues
xec in -i containers.broken

# Inspect pod filesystem
xec in -i pods.debug

# Test connectivity
xec in -i containers.network
```

## Configuração {#configuration}

Configure os padrões em `.xec/config.yaml`:

```yaml
targets:
  containers:
    app:
      type: docker
      container: my-app
      workdir: /app
      user: node
      shell: /bin/bash
    
  pods:
    worker:
      type: k8s
      namespace: production
      pod: worker-deployment-abc123
      container: worker  # For multi-container pods

commands:
  in:
    timeout: "1m"
    parallel: false
    env:
      - NODE_ENV=production
```

## Recursos Específicos do Docker {#docker-specific-features}

### Opções do Docker Exec {#docker-exec-options}

O comando é mapeado para `docker exec` com opções:

```bash
# Basic execution
xec in containers.app "ls"
# → docker exec app ls

# With user and workdir
xec in -u root -d /tmp containers.app "pwd"
# → docker exec -u root -w /tmp app pwd

# Interactive
xec in -i containers.app
# → docker exec -it app /bin/sh
```

### Estados do Contêiner {#container-states}

- O contêiner deve estar em execução
- Use o nome ou ID do contêiner
- Aceita correspondência por padrões nos nomes

## Recursos Específicos do Kubernetes {#kubernetes-specific-features}

### Opções do Kubectl Exec {#kubectl-exec-options}

O comando é mapeado para `kubectl exec` com opções:

```bash
# Basic execution
xec in pods.webapp "ls"
# → kubectl exec webapp -- ls

# With namespace (from config)
xec in pods.webapp "date"
# → kubectl exec -n production webapp -- date

# Specific container in pod
xec in pods.multi "ps"
# → kubectl exec multi -c app -- ps
```

### Seleção de Pods {#pod-selection}

- O pod deve estar no estado Running
- Namespace obtido da configuração
- Seleção de contêiner para pods multicontêiner

## Tratamento de Erros {#error-handling}

O comando trata erros comuns:

- Contêiner/pod não encontrado
- Contêiner não está em execução
- Comando não encontrado no contêiner
- Permissão negada
- Timeout excedido

Use `-v, --verbose` para obter informações detalhadas sobre erros.

## Considerações de Desempenho {#performance-considerations}

- Os comandos são executados diretamente nos contêineres (sem sobrecarga de SSH)
- Execução paralela para múltiplos alvos
- Processamento em streaming para saídas grandes
- Eficiente para operações em lote

## Notas de Segurança {#security-notes}

- Respeita as permissões de usuário do contêiner
- Variáveis de ambiente não são registradas em log
- Comandos sensíveis devem usar `--quiet`
- Modo interativo para entrada segura de dados

## Solução de Problemas {#troubleshooting}

### Contêiner Não Encontrado {#container-not-found}

```bash
# List available containers
docker ps

# Check configuration
xec inspect containers
```

### Pod Não Está Pronto {#pod-not-ready}

```bash
# Check pod status
kubectl get pods

# Wait for pod ready
kubectl wait --for=condition=ready pod/webapp
```

### Permissão Negada {#permission-denied}

```bash
# Run as root
xec in -u root containers.app "chmod +x script.sh"

# Check container user
xec in containers.app "whoami"
```

## Comandos Relacionados {#related-commands}

- [on](on.md) - Executar comandos em hosts SSH
- [run](run.md) - Executar scripts e tarefas
- [logs](logs.md) - Visualizar logs de contêineres/pods

## Saída {#output}

`stdout` carrega a resposta; `stderr` carrega tudo o que é dito sobre produzi-la. Com um único alvo, o `stdout` dele é repassado byte a byte, portanto `xec in app "cat /etc/hosts" > hosts` grava o arquivo e nada além disso. Com vários alvos, saídas idênticas são agrupadas para que aquela que diverge fique visível. O próprio `stderr` de um comando sempre chega a `stderr`, sem precisar de `--verbose`.

`-o json` substitui tudo isso por um único documento — o mesmo formato que [on](on.md) produz, de modo que um script que lê um lê o outro.

## Códigos de Saída {#exit-codes}

- `0` - Todos os alvos obtiveram sucesso
- O próprio código de saída do comando, quando exatamente um alvo foi executado e saiu com código diferente de zero — portanto `xec in app "test -f /etc/passwd"` pode ser usado em um `if`
- `1` - Qualquer outro caso: um alvo que não pôde ser alcançado, um padrão que não correspondeu a nada ou vários alvos falhando sem um único código para reportar
