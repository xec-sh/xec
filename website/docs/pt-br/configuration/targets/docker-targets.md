---
title: "Alvos Docker"
description: "Configurando alvos de contêiner Docker para execução em contêiner"
slug: "/pt-br/docs/configuration/targets/docker-targets"
locale: "pt-br"
canonicalId: "configuration/targets/docker-targets"
canonicalSha256: "4a2f834f61fc9851"
---

# Alvos Docker {#docker-targets}

Alvos Docker executam comandos dentro de contêineres. Declare-os em `targets.containers` no arquivo `.xec/config.yaml`; referencie-os como `containers.<name>`.

Um alvo nomeia um contêiner existente (`container:`) ou uma imagem (`image:`). Os dois se comportam de forma diferente.

## Contêiner Existente {#existing-container}

Com `container:`, cada comando é um `docker exec` naquele contêiner em execução:

```yaml
targets:
  containers:
    app:
      container: my-app-container
      user: node
      workdir: /app
      env:
        NODE_ENV: production
```

```bash
xec in containers.app "ps aux"
```

O contêiner já deve estar em execução; o Xec não o inicia.

## Contêiner Efêmero {#ephemeral-container}

Com `image:`, cada comando é executado em um novo contêiner a partir dessa imagem, removido após a saída do comando:

```yaml
targets:
  containers:
    build:
      image: node:22-alpine
      workdir: /src
      volumes:
        - ./src:/src
      env:
        CI: "true"
```

```bash
xec in containers.build "npm test"
```

Dois comandos consecutivos são executados em dois contêineres diferentes — o estado não persiste entre eles. Use `container:` quando precisar de persistência.

## Referência {#reference}

Campos que a CLI repassa ao adaptador Docker:

```yaml
targets:
  containers:
    example:
      # Identification (exactly one)
      container: existing-container  # exec in a running container
      image: ubuntu:24.04            # or: fresh container per command

      # Both modes
      user: "1000:1000"              # user ID or name
      workdir: /workspace            # working directory inside the container
      env:                           # environment for every command
        DEBUG: "1"

      # Ephemeral mode only
      volumes:
        - ./src:/app                 # host:container
        - ./config:/config:ro        # read-only mount
```

Se tanto `container` quanto `image` estiverem definidos, `image` vence e os comandos são executados em novos contêineres.

Outras chaves em uma entrada de contêiner (`ports`, `network`, `restart`, `privileged`, `labels`, `healthcheck`, `tty`, `runMode`, limites de recursos) são aceitas pelo parser, mas não são repassadas à conexão. O ciclo de vida do contêiner — criar, iniciar, configurar rede, publicar portas — pertence à [API fluente do Docker](../../targets/docker/overview.md) em scripts ou ao [comando docker](../../commands/built-in/docker.md), e não ao YAML de alvos.

## Variáveis de Ambiente {#environment-variables}

`env` é aplicado a cada comando executado no alvo:

```yaml
targets:
  containers:
    ci:
      image: node:22
      env:
        CI: "true"
        NODE_ENV: test
```

## Exemplos {#examples}

### Testes Contra um Contêiner de Banco de Dados {#tests-against-a-database-container}

```yaml
targets:
  containers:
    postgres:
      container: dev-postgres
      user: postgres
```

```bash
xec in containers.postgres "psql -c 'select 1'"
```

### Ambiente de Build Reproduzível {#reproducible-build-environment}

```yaml
targets:
  containers:
    builder:
      image: golang:1.23
      workdir: /build
      volumes:
        - .:/build
```

```bash
xec in containers.builder "go build ./..."
```

## Solução de Problemas {#troubleshooting}

```bash
# Test the target
xec in containers.app "echo ok"

# Verbose output
xec --verbose in containers.app "echo ok"

# Show the resolved target configuration
xec config get targets.containers.app
```

Falhas comuns:

- **Contêiner inexistente** — o nome em `container:` não corresponde a um contêiner em execução. Verifique com `docker ps`.
- **Falhas ao fazer pull da imagem** — a `image:` não está disponível localmente e não pode ser baixada. Faça o pull antes.
- **Permissão negada em arquivos montados** — o usuário do contêiner não é dono do caminho montado. Defina `user:` para corresponder ao UID do host.

## Próximos Passos {#next-steps}

- [Alvos Kubernetes](./kubernetes-targets.md) - Configuração de pods
- [Alvos SSH](./ssh-targets.md) - Configuração de hosts remotos

## Veja Também {#see-also}

- [Execução Docker](../../targets/docker/overview.md) - O adaptador Docker e a API fluente
- [Comando in](../../commands/built-in/in.md) - Executando comandos em contêineres
- [Comando docker](../../commands/built-in/docker.md) - Gerenciando contêineres, imagens e redes
