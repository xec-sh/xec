---
title: "on"
description: "Execute comandos em hosts SSH"
slug: "/pt-br/docs/commands/built-in/on"
locale: "pt-br"
canonicalId: "commands/built-in/on"
canonicalSha256: "aaf4263dad12af43"
---

# on {#on}

Execute comandos em hosts SSH.

## Sinopse {#synopsis}

```bash
xec on [options] <hosts> [command...]
```

## Descrição {#description}

O comando `on` executa comandos, scripts ou tarefas em hosts SSH remotos. Ele oferece execução SSH unificada com suporte a operações paralelas, correspondência de padrões e conexões SSH diretas.

## Argumentos {#arguments}

- `<hosts>` - Especificação de host SSH (com suporte a padrões)
- `[command...]` - Comando a ser executado (opcional para os modos REPL/interativo)

### Especificação de Host {#host-specification}

Os hosts podem ser especificados como:
- `hosts.name` - Host SSH configurado
- `hosts.*` - Todos os hosts SSH configurados
- `hosts.web-*` - Correspondência de padrões
- `{hosts.web1,hosts.web2}` - Múltiplos hosts específicos
- `user@hostname` - Conexão SSH direta
- `hostname` - Conexão direta (usa o usuário atual)

## Opções {#options}

### Opções Comuns {#common-options}

- `-o, --output <format>` - Formato de saída: `text` (padrão), `json`, `yaml`, `csv`
- `-c, --config <path>` - Caminho para o arquivo de configuração

### Opções Gerais {#general-options}

- `-p, --profile <profile>` - Perfil de configuração a ser usado
- `-i, --interactive` - Modo interativo para selecionar hosts e opções
- `--task <task>` - Executa uma tarefa configurada nos hosts
- `--repl` - Inicia uma sessão REPL com `$target` disponível
- `-t, --timeout <duration>` - Tempo limite do comando (ex.: `30s`, `5m`)
- `-e, --env <key=value>` - Variáveis de ambiente (pode ser usado várias vezes)
- `-d, --cwd <path>` - Diretório de trabalho no host remoto
- `-u, --user <user>` - Usuário sob o qual executar o comando (sobrescreve a configuração)
- `--parallel` - Executa em múltiplos hosts em paralelo
- `--max-concurrent <n>` - Máximo de execuções simultâneas (padrão: 10)
- `--fail-fast` - Para na primeira falha no modo paralelo
- `--max-failures <n>` - Para após `n` falhas ou uma porcentagem da frota (`20%`)
- `-v, --verbose` - Habilita saída detalhada
- `-q, --quiet` - Suprime a saída
- `--dry-run` - Pré-visualiza a execução sem executar

## Exemplos {#examples}

### Execução Básica de Comandos {#basic-command-execution}

Execute comandos simples em hosts SSH:

```bash
# Single host
xec on hosts.web-1 "uptime"

# Multiple hosts with pattern
xec on hosts.web-* "df -h"

# All SSH hosts
xec on hosts.* "date"

# Direct SSH connection
xec on deploy@server.com "ls -la"
```

### Execução Paralela {#parallel-execution}

Execute comandos em múltiplos hosts simultaneamente:

```bash
# Check service status on all web servers
xec on hosts.web-* "systemctl status nginx" --parallel

# Deploy to multiple servers
xec on hosts.app-* "./deploy.sh" --parallel --max-concurrent 5

# Stop on first failure
xec on hosts.* "npm test" --parallel --fail-fast

# Or tolerate a few: stop once a fifth of the fleet has failed
xec on hosts.* "./deploy.sh" --parallel --max-failures 20%
```

Saídas idênticas são agrupadas, de modo que a máquina que diverge é a que você
vê, em vez da que você precisa procurar:

```console
$ xec on hosts.web-* "cat /etc/os-release | head -1" --parallel
web-1, web-2, web-4, web-5
  PRETTY_NAME="Ubuntu 24.04.1 LTS"
web-3
  PRETTY_NAME="Ubuntu 22.04.5 LTS"
✓ 5/5 in 1.2s
```

Ambos os limites impedem que novos hosts *iniciem*. Os hosts que já estão em
execução têm permissão para concluir, portanto seus resultados são relatados em
vez de descartados, e qualquer host que nunca iniciou é nomeado.

### Execução de Scripts {#script-execution}

Execute scripts com contexto SSH:

```bash
# Execute TypeScript script
xec on hosts.db-master ./scripts/backup.ts

# Execute JavaScript file
xec on hosts.worker ./migrate.js

# Script with $target context
xec on hosts.app ./deploy-script.js
```

### Execução de Tarefas {#task-execution}

Execute tarefas configuradas nos hosts:

```bash
# Run deploy task
xec on hosts.production --task deploy

# Run backup task on all databases
xec on hosts.db-* --task backup --parallel

# Run health check task
xec on hosts.* --task health-check
```

### Modo REPL {#repl-mode}

Inicie um REPL com contexto SSH:

```bash
# Start REPL for single host
xec on hosts.dev --repl

# Access host in REPL
# > await $target`ls -la`
# > const mem = await $target`free -m`
```

### Modo Interativo {#interactive-mode}

Use prompts interativos para configuração:

```bash
# Interactive host selection and execution
xec on --interactive

# Prompts for:
# - Host selection (single/multiple)
# - Execution type (command/script/task/REPL)
# - Execution options (parallel, timeout, etc.)
```

### Variáveis de Ambiente {#environment-variables}

Defina variáveis de ambiente para a execução remota:

```bash
# Single variable
xec on hosts.app -e NODE_ENV=production "node server.js"

# Multiple variables
xec on hosts.worker -e DB_HOST=localhost -e DB_PORT=5432 "./process.sh"

# Override PATH
xec on hosts.build -e PATH=/custom/bin:$PATH "which node"
```

### Diretório de Trabalho {#working-directory}

Defina o diretório de trabalho remoto:

```bash
# Change to specific directory
xec on hosts.app -d /var/www/html "git pull"

# Run from user home
xec on hosts.backup -d ~ "./backup.sh"

# Temporary directory
xec on hosts.temp -d /tmp "rm -rf old-files-*"
```

### Controle de Timeout {#timeout-control}

Defina tempos limite de execução:

```bash
# 30 second timeout
xec on hosts.test -t 30s "npm test"

# 5 minute timeout for longer operations
xec on hosts.build -t 5m "make all"

# 1 hour for backup operations
xec on hosts.backup -t 1h "./full-backup.sh"
```

### Sobrescrita de Usuário {#user-override}

Execute como um usuário diferente:

```bash
# Run as root
xec on hosts.app -u root "apt-get update"

# Run as deploy user
xec on hosts.production -u deploy "./deploy.sh"

# Override configured user
xec on hosts.db -u postgres "psql -c 'SELECT version()'"
```

## Uso Avançado {#advanced-usage}

### Correspondência de Padrões {#pattern-matching}

Use padrões para selecionar múltiplos hosts:

```bash
# Wildcard matching
xec on hosts.web-* "nginx -t"

# Brace expansion
xec on {hosts.web1,hosts.web2,hosts.db1} "uptime"

# All hosts
xec on hosts.* "uname -a"

# Complex patterns
xec on "hosts.{prod,staging}-web-*" "systemctl status"
```

### Conexões SSH Diretas {#direct-ssh-connections}

Conecte-se a hosts que não estão na configuração:

```bash
# User@host format
xec on admin@192.168.1.100 "ls -la"

# Hostname only (uses current user)
xec on example.com "date"

# Multiple direct connections
xec on user@host1,user@host2 "uptime" --parallel
```

### Controle de Execução Paralela {#parallel-execution-control}

Ajuste fino da execução paralela:

```bash
# Limited concurrency
xec on hosts.* "heavy-task.sh" --parallel --max-concurrent 3

# Fail fast on error
xec on hosts.prod-* "test.sh" --parallel --fail-fast

# Progress reporting
xec on hosts.* "backup.sh" --parallel -v
```

### Encadeamento de Comandos {#command-chaining}

Execute múltiplos comandos:

```bash
# Sequential commands
xec on hosts.app "cd /app && git pull && npm install && npm run build"

# Conditional execution
xec on hosts.db "pg_isready && pg_dump mydb > backup.sql"

# Pipe operations
xec on hosts.log "tail -f /var/log/app.log | grep ERROR"
```

### Contexto de Script {#script-context}

Os scripts têm acesso ao contexto SSH:

```javascript
// deploy.js
const hostname = await $target`hostname`.text();
console.log(`Deploying to ${hostname}`);

await $target`cd /app && git pull`;
await $target`npm install`;
await $target`npm run build`;
```

## Configuração {#configuration}

Configure os hosts SSH em `.xec/config.yaml`:

```yaml
targets:
  hosts:
    web-1:
      type: ssh
      host: 192.168.1.10
      username: deploy
      port: 22
      privateKey: ~/.ssh/id_rsa
    
    db-master:
      type: ssh
      host: db.example.com
      username: admin
      password: $SSH_PASSWORD  # From environment
      
    bastion:
      type: ssh
      host: bastion.example.com
      username: jump
      # SSH config for ProxyJump handled

commands:
  on:
    parallel: true
    maxConcurrent: 10
    timeout: "1m"
```

## Recursos SSH {#ssh-features}

### Opções de Conexão {#connection-options}

O comando respeita a configuração SSH:

```bash
# Uses SSH config file
xec on hosts.configured "date"

# Direct connection with defaults
xec on new-host.com "uptime"

# Connection pooling for efficiency
xec on hosts.* "quick-check" --parallel
```

### Autenticação {#authentication}

Suporta múltiplos métodos de autenticação:
- Chaves SSH (preferencial)
- Agente SSH
- Autenticação por senha
- ProxyJump da configuração SSH

### Pooling de Conexões {#connection-pooling}

As conexões são mantidas em pool para maior eficiência:
- Reutiliza conexões existentes
- Comandos paralelos compartilham conexões
- Limpeza automática ao encerrar

## Tratamento de Erros {#error-handling}

O comando trata erros de SSH de forma controlada:

- Conexão recusada
- Falha na autenticação
- Host inacessível
- Comando não encontrado
- Permissão negada
- Tempo limite excedido

Use `-v, --verbose` para obter informações detalhadas sobre erros.

## Considerações de Desempenho {#performance-considerations}

- O pooling de conexões reduz a sobrecarga
- Execução paralela para múltiplos hosts
- Streaming para saídas grandes
- Eficiente para operações em lote

## Notas de Segurança {#security-notes}

- Chaves SSH são preferidas em relação a senhas
- Senhas lidas de variáveis de ambiente
- Dados sensíveis não são registrados em log
- Respeita o `known_hosts` do SSH

## Solução de Problemas {#troubleshooting}

### Problemas de Conexão {#connection-issues}

```bash
# Test SSH connection
ssh -v user@host

# Check SSH config
cat ~/.ssh/config

# Verify host key
ssh-keyscan hostname
```

### Problemas de Autenticação {#authentication-problems}

```bash
# Check SSH agent
ssh-add -l

# Test with specific key
xec on hosts.server "date"
# Check config for correct key path
```

### Problemas de Timeout {#timeout-issues}

```bash
# Increase timeout for slow connections
xec on hosts.remote -t 5m "long-running-task"

# Check network latency
ping hostname
```

## Comandos Relacionados {#related-commands}

- [in](in.md) - Executa em contêineres/pods
- [run](run.md) - Executa scripts e tarefas
- [forward](forward.md) - Encaminhamento de portas SSH

## Saída {#output}

`stdout` transporta a resposta; `stderr` transporta tudo o que é dito sobre
como produzi-la. Progresso, avisos, falhas por host e o resumo final são todos
diagnósticos, portanto `xec on web-1 "cat /etc/hosts" > hosts` grava o arquivo
e nada além disso.

Com um único host, seu `stdout` é repassado byte a byte — sem corte, sem
prefixo. Com vários hosts, a saída é agrupada conforme mostrado acima, e o
relatório agrupado é a própria resposta, indo portanto para `stdout`.

O próprio `stderr` de um comando sempre chega a `stderr`. Ele não precisa de
`--verbose`.

`-o json` substitui tudo isso por um único documento:

```json
{
  "command": "uptime",
  "ok": false,
  "total": 3,
  "succeeded": 2,
  "failed": 1,
  "durationMs": 812,
  "targets": [
    { "target": "web-1", "ok": true, "exitCode": 0, "stdout": "…", "stderr": "", "durationMs": 210 }
  ],
  "skipped": []
}
```

Todos os campos estão sempre presentes, incluindo os vazios.

## Códigos de Saída {#exit-codes}

- `0` - Todos os hosts obtiveram sucesso
- O próprio código de saída do comando, quando exatamente um host foi executado
  e saiu com código diferente de zero — de modo que
  `xec on web-1 "test -f /etc/nginx.conf"` pode ser usado em um `if`
- `1` - Qualquer outra situação: um host que não pôde ser alcançado, um padrão
  que não correspondeu a nada, vários hosts falhando sem um único código para
  relatar
