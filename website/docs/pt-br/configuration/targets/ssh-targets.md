---
title: "Alvos SSH"
description: "Configurando alvos de host SSH para execução remota"
slug: "/pt-br/docs/configuration/targets/ssh-targets"
locale: "pt-br"
canonicalId: "configuration/targets/ssh-targets"
canonicalSha256: "8dbacf6f5a8c0e7a"
---

# Alvos SSH {#ssh-targets}

Alvos SSH executam comandos em hosts remotos. Declare-os em `targets.hosts` no arquivo `.xec/config.yaml`; referencie-os como `hosts.<name>`.

## Configuração Básica {#basic-configuration}

```yaml
targets:
  hosts:
    web-server:
      host: web.example.com
      user: deploy
      privateKey: ~/.ssh/id_rsa
```

```bash
xec on hosts.web-server "uptime"
```

## Referência {#reference}

Campos que a CLI encaminha para a conexão SSH:

```yaml
targets:
  hosts:
    server:
      # Required
      host: server.example.com       # Hostname or IP address

      # Authentication (key or password)
      user: deploy                   # SSH username
      privateKey: ~/.ssh/id_rsa      # Path to private key
      password: ${secrets.password}  # Password (store as a secret)
      passphrase: ${secrets.phrase}  # Key passphrase

      # Connection
      port: 22                       # SSH port (default: 22)
      hostKeyChecking: accept-new    # accept-new | strict | off
      knownHostsPath: ~/.ssh/known_hosts

      # Environment for every command on this target
      env:
        NODE_ENV: production
```

Outras chaves dentro de uma entrada de host são aceitas pelo parser, mas não alteram a conexão. Pool de conexões, sudo, concorrência SFTP e keep-alive são configurações de adaptador em nível de processo no `@xec-sh/core`, não no YAML por alvo — veja [Configuração de Conexão](../../targets/ssh/connection-config.md) e [Sudo e Segurança](../../targets/ssh/sudo-security.md).

## Autenticação {#authentication}

### Chave Privada {#private-key}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      passphrase: ${secrets.key_passphrase}  # only if the key is encrypted
```

`privateKey` é um caminho único. Não há integração com SSH agent: um alvo precisa de uma chave ou de uma senha.

### Senha {#password}

```yaml
targets:
  hosts:
    legacy:
      host: old-server.example.com
      user: admin
      password: ${secrets.legacy_password}  # never hardcode
```

## Verificação de Chave de Host {#host-key-checking}

`hostKeyChecking` usa `accept-new` por padrão: a chave do host é registrada na primeira conexão e qualquer divergência posterior é recusada.

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      hostKeyChecking: strict        # refuse hosts not already in known_hosts

    test-fixture:
      host: localhost
      port: 2222
      user: test
      hostKeyChecking: off           # disposable hosts whose keys change on rebuild
      knownHostsPath: ./test/known_hosts
```

Use `off` apenas para hosts descartáveis, como contêineres de teste.

## Variáveis de Ambiente {#environment-variables}

`env` é aplicado a cada comando executado no alvo:

```yaml
targets:
  hosts:
    app-server:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
        API_URL: https://api.example.com
```

## Organizando Hosts {#organizing-hosts}

Hosts relacionados são entradas separadas; uma convenção de nomenclatura os mantém endereçáveis:

```yaml
targets:
  hosts:
    web-1:
      host: web1.example.com
      user: deploy
    web-2:
      host: web2.example.com
      user: deploy
    db-primary:
      host: db1.example.com
      user: dba
```

As tarefas podem executar uma etapa em vários hosts — veja [Tarefas Multi-Etapas](../tasks/multi-step-tasks.md).

## Exemplos {#examples}

### Servidor Web de Produção {#production-web-server}

```yaml
targets:
  hosts:
    production-web:
      host: prod-web.example.com
      user: deploy
      privateKey: ~/.ssh/prod_deploy_key
      hostKeyChecking: strict
      env:
        NODE_ENV: production
        PORT: "3000"
```

### Servidor de Desenvolvimento {#development-server}

```yaml
targets:
  hosts:
    dev-server:
      host: dev.example.com
      user: developer
      privateKey: ~/.ssh/id_rsa
      env:
        NODE_ENV: development
        DEBUG: "*"
```

## Solução de Problemas {#troubleshooting}

```bash
# Test the connection
xec on hosts.production-web "echo ok"

# Verbose output
xec --verbose on hosts.production-web "echo ok"

# Show the resolved target configuration
xec config get targets.hosts.production-web
```

Falhas comuns:

- **Permission denied** — `user` incorreto, caminho de chave incorreto ou permissões da chave inválidas. As chaves devem estar com `chmod 600`.
- **Host key verification failed** — a chave do host mudou desde que foi registrada. Remova a entrada desatualizada de `known_hosts` ou aponte `knownHostsPath` para o arquivo correto.
- **Connection refused** — `port` incorreta ou o daemon `sshd` não está em execução no alvo.

## Práticas de Segurança {#security-practices}

- Prefira autenticação por chave em vez de senhas.
- Mantenha senhas e frases-chave em [segredos](../../commands/built-in/secrets.md) (`${secrets.name}`), nunca no YAML.
- Use `hostKeyChecking: strict` para alvos de produção.
- Coloque apenas as variáveis necessárias em `env`; segredos não pertencem a esse campo.

## Próximos Passos {#next-steps}

- [Alvos Docker](./docker-targets.md) - Configuração de contêineres
- [Alvos Kubernetes](./kubernetes-targets.md) - Configuração de pods

## Veja Também {#see-also}

- [Execução SSH](../../targets/ssh/overview.md) - O adaptador SSH em si: sudo, SFTP, túneis
- [Comando on](../../commands/built-in/on.md) - Executando comandos em hosts SSH
- [Comando copy](../../commands/built-in/copy.md) - Copiando arquivos via SSH
- [Comando forward](../../commands/built-in/forward.md) - Tunelamento SSH
