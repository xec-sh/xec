---
title: "Visão Geral de Alvos"
description: "Entendendo os alvos de execução no Xec"
slug: "/pt-br/docs/configuration/targets/overview"
locale: "pt-br"
canonicalId: "configuration/targets/overview"
canonicalSha256: "2f7c6b6aac6d1180"
---

# Visão Geral de Alvos {#targets-overview}

Alvos definem onde os comandos são executados. Um alvo é declarado uma única vez em `.xec/config.yaml` e depois referenciado pelo nome na linha de comando, em tarefas e em scripts.

## Tipos de Alvos {#target-types}

O Xec oferece suporte a quatro tipos de alvos:

### 1. Local {#1-local}

A máquina em que o Xec é executado. Sempre disponível como `local` sem qualquer configuração:

```bash
xec in local "make build"
```

### 2. Hosts SSH {#2-ssh-hosts}

Servidores remotos, declarados em `targets.hosts`:

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/prod_key
```

### 3. Contêineres Docker {#3-docker-containers}

Contêineres, declarados em `targets.containers` — um contêiner existente ou um novo a cada comando:

```yaml
targets:
  containers:
    app:
      container: my-app-container   # exec in a running container
    build:
      image: node:22                # fresh container per command
      volumes:
        - .:/src
```

### 4. Pods Kubernetes {#4-kubernetes-pods}

Pods, declarados em `targets.pods`:

```yaml
targets:
  pods:
    api:
      namespace: production
      pod: "-l app=api"
      container: app
```

## Resolução de Alvos {#target-resolution}

Alvos são referenciados com notação de ponto:

```bash
xec in hosts.production "ls -la"
xec in containers.app "ps aux"
xec in pods.api "env"
```

Padrões selecionam vários alvos de uma vez — tanto curingas quanto expansão de chaves funcionam:

```bash
# All hosts matching a wildcard, in parallel
xec on "hosts.web-*" "uptime" --parallel

# Brace expansion
xec on "hosts.web-{1,2,3}" "systemctl status nginx"
```

## Padrões {#defaults}

`targets.defaults` define valores herdados por todo alvo; blocos específicos de tipo se aplicam por tipo. Um alvo individual sobrescreve ambos:

```yaml
targets:
  defaults:
    ssh:
      user: deploy        # every SSH host logs in as deploy
      port: 22

  hosts:
    web:
      host: web.example.com          # inherits user and port
    special:
      host: special.example.com
      port: 2222                     # overrides only the port
```

## Variáveis de Ambiente {#environment-variables}

Todo tipo de alvo aceita `env`, aplicado a cada comando executado nele:

```yaml
targets:
  hosts:
    app:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
```

## Múltiplos Alvos em Tarefas {#multiple-targets-in-tasks}

Uma etapa de tarefa pode ser executada em vários alvos:

```yaml
targets:
  hosts:
    web-1:
      host: web1.example.com
      user: deploy
    web-2:
      host: web2.example.com
      user: deploy

tasks:
  restart-web:
    targets:
      - hosts.web-1
      - hosts.web-2
    command: systemctl restart nginx
```

Consulte [Tarefas em Múltiplas Etapas](../tasks/multi-step-tasks.md).

## Comportamento de Conexão {#connection-behaviour}

Conexões SSH são mantidas em pool e reutilizadas automaticamente; comandos Docker e Kubernetes passam por `docker` e `kubectl`. Tamanhos de pool, sudo e limites de SFTP são configurações de adaptador em todo o processo no `@xec-sh/core`, não no YAML por alvo — consulte [Configuração de Conexão](../../targets/ssh/connection-config.md).

## Boas Práticas {#best-practices}

### Use Nomes Significativos {#use-meaningful-names}

```yaml
# Good - the name says what it is
targets:
  hosts:
    web-production:
      host: web1.prod.example.com
      user: deploy

# Bad - unclear
targets:
  hosts:
    srv2:
      host: 10.0.0.2
      user: root
```

### Mantenha Credenciais em Segredos {#keep-credentials-in-secrets}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      passphrase: ${secrets.ssh_passphrase}
```

### Varie Ambientes com Perfis {#vary-environments-with-profiles}

```yaml
profiles:
  dev:
    targets:
      hosts:
        app:
          host: localhost
          port: 2222
  prod:
    targets:
      hosts:
        app:
          host: app.example.com
```

Consulte [Perfis](../profiles/overview.md).

## Solução de Problemas {#troubleshooting}

```bash
# Test a target
xec in hosts.production "echo ok"

# Verbose output
xec --verbose in hosts.production "echo ok"

# Show the resolved configuration
xec config get targets.hosts.production

# Validate the whole config file
xec config validate
```

## Próximos Passos {#next-steps}

- [Alvos SSH](./ssh-targets.md) - Configuração de servidor remoto
- [Alvos Docker](./docker-targets.md) - Configuração de contêiner
- [Alvos Kubernetes](./kubernetes-targets.md) - Configuração de pod

## Veja Também {#see-also}

- [Comando in](../../commands/built-in/in.md) - Executando comandos em alvos
- [Comando on](../../commands/built-in/on.md) - Executando comandos em hosts SSH
