---
title: "Target Docker"
description: "Configurazione dei target container Docker per l'esecuzione containerizzata"
slug: "/it/docs/configuration/targets/docker-targets"
locale: "it"
canonicalId: "configuration/targets/docker-targets"
canonicalSha256: "4a2f834f61fc9851"
---

# Target Docker {#docker-targets}

I target Docker eseguono comandi all'interno di container. Dichiarali sotto `targets.containers` in `.xec/config.yaml`; fai riferimento a essi come `containers.<name>`.

Un target indica un container esistente (`container:`) oppure un'immagine (`image:`). I due si comportano in modo diverso.

## Container esistente {#existing-container}

Con `container:`, ogni comando è un `docker exec` in quel container in esecuzione:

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

Il container deve essere già in esecuzione; Xec non lo avvia.

## Container effimero {#ephemeral-container}

Con `image:`, ogni comando viene eseguito in un nuovo container creato da quell'immagine e rimosso dopo l'uscita del comando:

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

Due comandi consecutivi vengono eseguiti in due container diversi — lo stato non persiste tra l'uno e l'altro. Usa `container:` quando deve persistere.

## Riferimento {#reference}

Campi che la CLI inoltra all'adattatore Docker:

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

Se sono impostati sia `container` sia `image`, vince `image` e i comandi vengono eseguiti in nuovi container.

Altre chiavi sotto una voce di container (`ports`, `network`, `restart`, `privileged`, `labels`, `healthcheck`, `tty`, `runMode`, limiti delle risorse) sono accettate dal parser ma non vengono inoltrate alla connessione. Il ciclo di vita del container — creazione, avvio, rete, pubblicazione delle porte — appartiene alla [API fluente Docker](../../targets/docker/overview.md) negli script oppure al [comando docker](../../commands/built-in/docker.md), non al file YAML dei target.

## Variabili d'ambiente {#environment-variables}

`env` viene applicato a ogni comando eseguito sul target:

```yaml
targets:
  containers:
    ci:
      image: node:22
      env:
        CI: "true"
        NODE_ENV: test
```

## Esempi {#examples}

### Test contro un container database {#tests-against-a-database-container}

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

### Ambiente di build riproducibile {#reproducible-build-environment}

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

## Risoluzione dei problemi {#troubleshooting}

```bash
# Test the target
xec in containers.app "echo ok"

# Verbose output
xec --verbose in containers.app "echo ok"

# Show the resolved target configuration
xec config get targets.containers.app
```

Errori comuni:

- **No such container** — il nome `container:` non corrisponde a un container in esecuzione. Controlla `docker ps`.
- **Image pull failures** — l'`image:` non è disponibile localmente e non può essere scaricata. Scaricala prima con pull.
- **Permission denied on mounted files** — l'utente del container non è proprietario del percorso montato. Imposta `user:` in modo che corrisponda all'UID dell'host.

## Passi successivi {#next-steps}

- [Target Kubernetes](./kubernetes-targets.md) - Configurazione dei pod
- [Target SSH](./ssh-targets.md) - Configurazione degli host remoti

## Vedi anche {#see-also}

- [Esecuzione Docker](../../targets/docker/overview.md) - L'adattatore Docker e la API fluente
- [Comando in](../../commands/built-in/in.md) - Esecuzione di comandi nei container
- [Comando docker](../../commands/built-in/docker.md) - Gestione di container, immagini e reti
