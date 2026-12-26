---
title: "forward"
description: "Encaminhe portas de alvos remotos para a máquina local"
slug: "/pt-br/docs/commands/built-in/forward"
locale: "pt-br"
canonicalId: "commands/built-in/forward"
canonicalSha256: "89cb639e31cc7713"
---

# forward {#forward}

Encaminhe portas entre o sistema local e alvos remotos (hosts SSH, contêineres Docker, pods Kubernetes).

## Sinopse {#synopsis}

```bash
xec forward [options] <target> <port-mapping>
xec fwd [options] <target> <port-mapping>  # Alias
```

## Descrição {#description}

O comando `forward` estabelece túneis de encaminhamento de portas entre a sua máquina local e alvos remotos. Ele oferece suporte ao encaminhamento de portas SSH, mapeamento de portas de contêineres Docker e encaminhamento de portas de pods Kubernetes.

## Argumentos {#arguments}

- `<target>` - Alvo de origem do encaminhamento (host SSH, contêiner Docker ou pod Kubernetes)
- `<port-mapping>` - Especificação de mapeamento de portas (veja o Formato de Mapeamento de Portas abaixo)

### Formato de Mapeamento de Portas {#port-mapping-format}

Os mapeamentos de portas podem ser especificados como:
- `PORT` - Encaminha o mesmo número de porta (local:PORT → remoto:PORT)
- `LOCAL:REMOTE` - Encaminha uma porta local para uma porta remota diferente
- `0:REMOTE` - Seleciona automaticamente uma porta local disponível
- `PORT1,PORT2` - Encaminha múltiplas portas (separadas por vírgula)
- `LOCAL1:REMOTE1,LOCAL2:REMOTE2` - Múltiplos mapeamentos personalizados

## Opções {#options}

### Opções Comuns {#common-options}

- `-o, --output <format>` - Formato de saída: `text` (padrão), `json`, `yaml`, `csv`
- `-c, --config <path>` - Caminho para o arquivo de configuração

### Opções Gerais {#general-options}

- `-p, --profile <profile>` - Perfil de configuração a ser usado
- `-i, --interactive` - Modo interativo para configurar o encaminhamento de portas
- `-b, --bind <address>` - Endereço de bind local (padrão: 127.0.0.1)
- `-r, --reverse` - Encaminhamento reverso de portas (remoto para local) - apenas alvos SSH
- `--background` - Executa o encaminhamento de portas em segundo plano
- `-v, --verbose` - Habilita saída detalhada
- `-q, --quiet` - Suprime a saída
- `--dry-run` - Pré-visualiza o encaminhamento de portas sem estabelecê-lo

## Exemplos {#examples}

### Encaminhamento Básico de Portas {#basic-port-forwarding}

Encaminhe portas de serviços comuns:

```bash
# Forward PostgreSQL from SSH host
xec forward hosts.db 5432

# Forward MySQL from Docker container
xec forward containers.mysql 3306

# Forward Redis from Kubernetes pod
xec forward pods.redis 6379
```

### Mapeamento Personalizado de Portas {#custom-port-mapping}

Mapeie para portas locais diferentes:

```bash
# Forward remote port 80 to local port 8080
xec forward pods.webapp 8080:80

# Forward remote PostgreSQL to local port 15432
xec forward hosts.database 15432:5432

# Forward multiple services
xec forward hosts.server 8080:80,8443:443
```

### Seleção Automática de Portas {#auto-port-selection}

Deixe o Xec escolher portas locais disponíveis:

```bash
# Auto-select local port for remote service
xec forward hosts.api 0:3000

# Auto-select for multiple ports
xec forward containers.app 0:8080,0:9090
```

### Diferentes Endereços de Bind {#different-bind-addresses}

Controle o endereço de bind local:

```bash
# Bind to all interfaces (accessible from network)
xec forward --bind 0.0.0.0 hosts.web 8080:80

# Bind to specific interface
xec forward --bind 192.168.1.100 containers.api 3000

# Default: localhost only (127.0.0.1)
xec forward hosts.db 5432
```

### Modo em Segundo Plano {#background-mode}

Execute o encaminhamento de portas em segundo plano:

```bash
# Start forwarding in background
xec forward --background pods.service 8080

# Multiple background forwards
xec forward --background hosts.db 5432
xec forward --background hosts.cache 6379
```

### Modo Interativo {#interactive-mode}

Use prompts interativos para configuração:

```bash
# Interactive setup
xec forward -i

# Prompts for:
# - Target type (SSH/Docker/Kubernetes)
# - Specific target selection
# - Remote port
# - Local port configuration
# - Additional options
```

## Tipos de Alvos {#target-types}

### Hosts SSH {#ssh-hosts}

Encaminhe portas através de túneis SSH:

```bash
# Basic SSH forwarding
xec forward hosts.prod 3000

# Multiple SSH forwards
xec forward hosts.gateway 80,443,3306

# Custom SSH host configuration
xec forward hosts.bastion 22222:22
```

### Contêineres Docker {#docker-containers}

Encaminhe portas de contêineres Docker:

```bash
# Forward from running container
xec forward containers.webapp 8080

# Forward multiple container ports
xec forward containers.stack 3000,3001,3002

# Uses Docker networking internally
xec forward containers.db 27017
```

### Pods Kubernetes {#kubernetes-pods}

Encaminhe portas de pods Kubernetes:

```bash
# Forward from pod
xec forward pods.frontend 3000

# Forward with namespace (from config)
xec forward pods.backend 8080

# Multiple pod ports
xec forward pods.monitoring 9090,9093,3000
```

## Uso Avançado {#advanced-usage}

### Encaminhamento de Múltiplas Portas {#multiple-port-forwarding}

Encaminhe múltiplas portas simultaneamente:

```bash
# Forward web and API ports
xec forward hosts.server 80,443,3000,8080

# Different local/remote mappings
xec forward containers.stack 8080:80,8443:443,13306:3306

# Mix auto and fixed ports
xec forward pods.services 0:9090,8080:8080,0:3000
```

### Cadeias de Túneis {#tunnel-chains}

Crie cenários complexos de encaminhamento:

```bash
# Forward through jump host (configured in SSH)
xec forward hosts.internal-db 5432

# Access container through SSH tunnel
xec forward hosts.docker-host 8080:80

# Kubernetes through bastion
xec forward hosts.k8s-bastion 6443:6443
```

### Descoberta de Serviços {#service-discovery}

Use com padrões de descoberta de serviços:

```bash
# Forward all database ports
xec forward hosts.db 5432,6379,27017

# Forward monitoring stack
xec forward pods.monitoring 3000,9090,9093,8086

# Forward development services
xec forward containers.dev 3000,3001,4200,8080
```

## Configuração {#configuration}

Defina opções padrão de encaminhamento em `.xec/config.yaml`:

```yaml
targets:
  hosts:
    database:
      type: ssh
      host: db.internal
      username: deploy
      # SSH config for tunneling
      localForward:
        - 5432:localhost:5432
        - 6379:localhost:6379

commands:
  forward:
    bind: "127.0.0.1"
    background: false
```

## Segurança de Rede {#network-security}

### Segurança do Endereço de Bind {#bind-address-security}

- `127.0.0.1` (padrão) - Acesso apenas local
- `0.0.0.0` - Acessível pela rede (use com cautela)
- IP específico - Faz o bind em uma interface de rede específica

### Considerações de Firewall {#firewall-considerations}

```bash
# Local-only (safe default)
xec forward hosts.db 5432

# Network accessible (requires firewall rules)
xec forward --bind 0.0.0.0 hosts.api 8080

# Check local port usage
netstat -an | grep LISTEN
```

## Solução de Problemas {#troubleshooting}

### Problemas Comuns {#common-issues}

**Porta já em uso:**
```bash
# Use different local port
xec forward hosts.service 18080:8080

# Or auto-select
xec forward hosts.service 0:8080
```

**Permissão negada (portas < 1024):**
```bash
# Use higher local port
xec forward hosts.web 8080:80

# Or use sudo (not recommended)
sudo xec forward hosts.web 80
```

**Conexão recusada:**
- Verifique se o serviço de destino está em execução
- Verifique as regras de firewall
- Confirme a configuração do alvo

### Depuração {#debugging}

```bash
# Verbose output for debugging
xec forward -v hosts.service 3000

# Dry run to test configuration
xec forward --dry-run pods.app 8080:80

# Check active forwards
ps aux | grep "xec forward"
netstat -an | grep LISTEN
```

## Limpeza {#cleanup}

Os encaminhamentos de portas são encerrados automaticamente quando:
- O processo é finalizado (Ctrl+C)
- A sessão do terminal é encerrada
- O sistema é desligado

Para encaminhamentos em segundo plano:
```bash
# Find forward processes
ps aux | grep "xec forward"

# Kill specific forward
kill <pid>

# Kill all forwards
pkill -f "xec forward"
```

## Considerações de Desempenho {#performance-considerations}

- O encaminhamento SSH adiciona sobrecarga de criptografia
- O encaminhamento Docker usa socat para eficiência
- O encaminhamento Kubernetes usa kubectl nativo
- Múltiplas portas compartilham o mesmo túnel quando possível

## Limitações {#limitations}

- O encaminhamento reverso (`-r`) está disponível apenas para alvos SSH
- Encaminhamento UDP não é suportado
- Encaminhamento dinâmico de portas (SOCKS) não está disponível
- Máximo de 65535 portas por alvo

## Comandos Relacionados {#related-commands}

- [on](on.md) - Executa comandos em hosts SSH
- [in](in.md) - Executa comandos em contêineres/pods
- [copy](copy.md) - Transfere arquivos de/para alvos

## Códigos de Saída {#exit-codes}

- `0` - Sucesso, encaminhamento estabelecido
- `1` - Erro geral
- `2` - Argumentos inválidos
- `3` - Alvo não encontrado
- `4` - Falha ao fazer bind da porta
- `5` - Erro de rede
