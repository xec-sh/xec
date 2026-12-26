---
title: "Docker-Targets"
description: "Docker-Container-Targets für containerisierte Ausführung konfigurieren"
slug: "/de/docs/configuration/targets/docker-targets"
locale: "de"
canonicalId: "configuration/targets/docker-targets"
canonicalSha256: "4a2f834f61fc9851"
---

# Docker-Targets {#docker-targets}

Docker-Targets führen Befehle innerhalb von Containern aus. Deklarieren Sie sie unter `targets.containers` in `.xec/config.yaml` und referenzieren Sie sie als `containers.<name>`.

Ein Target benennt entweder einen bestehenden Container (`container:`) oder ein Image (`image:`). Beide verhalten sich unterschiedlich.

## Bestehender Container {#existing-container}

Mit `container:` ist jeder Befehl ein `docker exec` in diesem laufenden Container:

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

Der Container muss bereits laufen; Xec startet ihn nicht.

## Ephemerer Container {#ephemeral-container}

Mit `image:` läuft jeder Befehl in einem frischen Container aus diesem Image, der nach Beendigung des Befehls wieder entfernt wird:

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

Zwei aufeinanderfolgende Befehle laufen in zwei verschiedenen Containern — Zustand bleibt zwischen ihnen nicht erhalten. Verwenden Sie `container:`, wenn er erhalten bleiben muss.

## Referenz {#reference}

Felder, die die CLI an den Docker-Adapter weiterleitet:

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

Wenn sowohl `container` als auch `image` gesetzt sind, gewinnt `image`, und Befehle laufen in frischen Containern.

Andere Schlüssel unter einem Container-Eintrag (`ports`, `network`, `restart`, `privileged`, `labels`, `healthcheck`, `tty`, `runMode`, Ressourcenlimits) werden vom Parser akzeptiert, aber nicht an die Verbindung weitergeleitet. Der Container-Lebenszyklus — Erstellen, Starten, Vernetzen, Veröffentlichen von Ports — gehört zur [Docker Fluent API](../../targets/docker/overview.md) in Skripten oder zum [docker-Befehl](../../commands/built-in/docker.md), nicht in die Target-YAML.

## Umgebungsvariablen {#environment-variables}

`env` wird auf jeden Befehl angewendet, der auf dem Target ausgeführt wird:

```yaml
targets:
  containers:
    ci:
      image: node:22
      env:
        CI: "true"
        NODE_ENV: test
```

## Beispiele {#examples}

### Tests gegen einen Datenbank-Container {#tests-against-a-database-container}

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

### Reproduzierbare Build-Umgebung {#reproducible-build-environment}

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

## Fehlerbehebung {#troubleshooting}

```bash
# Test the target
xec in containers.app "echo ok"

# Verbose output
xec --verbose in containers.app "echo ok"

# Show the resolved target configuration
xec config get targets.containers.app
```

Häufige Fehler:

- **No such container** — der `container:`-Name stimmt mit keinem laufenden Container überein. Prüfen Sie `docker ps`.
- **Image pull failures** — das `image:` ist lokal nicht verfügbar und kann nicht gepullt werden. Ziehen Sie es zuerst.
- **Permission denied on mounted files** — der Container-Benutzer besitzt den gemounteten Pfad nicht. Setzen Sie `user:`, sodass er mit der Host-UID übereinstimmt.

## Nächste Schritte {#next-steps}

- [Kubernetes-Targets](./kubernetes-targets.md) - Pod-Konfiguration
- [SSH-Targets](./ssh-targets.md) - Konfiguration entfernter Hosts

## Siehe auch {#see-also}

- [Docker-Ausführung](../../targets/docker/overview.md) - Der Docker-Adapter und die Fluent API
- [in-Befehl](../../commands/built-in/in.md) - Befehle in Containern ausführen
- [docker-Befehl](../../commands/built-in/docker.md) - Container, Images und Netzwerke verwalten
