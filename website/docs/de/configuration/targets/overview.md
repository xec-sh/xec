---
title: "Ziele – Übersicht"
description: "Ausführungsziele in Xec verstehen"
slug: "/de/docs/configuration/targets/overview"
locale: "de"
canonicalId: "configuration/targets/overview"
canonicalSha256: "2f7c6b6aac6d1180"
---

# Ziele – Übersicht {#targets-overview}

Ziele (Targets) legen fest, wo Befehle ausgeführt werden. Ein Ziel wird einmalig in `.xec/config.yaml` deklariert und anschließend über seinen Namen von der Befehlszeile, aus Tasks und aus Skripten heraus referenziert.

## Zieltypen {#target-types}

Xec unterstützt vier Zieltypen:

### 1. Lokal {#1-local}

Der Rechner, auf dem Xec läuft. Steht ohne weitere Konfiguration jederzeit als `local` zur Verfügung:

```bash
xec in local "make build"
```

### 2. SSH-Hosts {#2-ssh-hosts}

Entfernte Server, deklariert unter `targets.hosts`:

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/prod_key
```

### 3. Docker-Container {#3-docker-containers}

Container, deklariert unter `targets.containers` — entweder ein bestehender Container oder ein neuer pro Befehl:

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

### 4. Kubernetes-Pods {#4-kubernetes-pods}

Pods, deklariert unter `targets.pods`:

```yaml
targets:
  pods:
    api:
      namespace: production
      pod: "-l app=api"
      container: app
```

## Zielauflösung {#target-resolution}

Ziele werden in Punktnotation referenziert:

```bash
xec in hosts.production "ls -la"
xec in containers.app "ps aux"
xec in pods.api "env"
```

Muster wählen mehrere Ziele gleichzeitig aus — sowohl Platzhalter (Wildcards) als auch geschweifte Klammern (Brace Expansion) werden unterstützt:

```bash
# All hosts matching a wildcard, in parallel
xec on "hosts.web-*" "uptime" --parallel

# Brace expansion
xec on "hosts.web-{1,2,3}" "systemctl status nginx"
```

## Standardwerte {#defaults}

`targets.defaults` legt Werte fest, die von jedem Ziel geerbt werden; typspezifische Blöcke gelten jeweils pro Typ. Ein einzelnes Ziel überschreibt beide:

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

## Umgebungsvariablen {#environment-variables}

Jeder Zieltyp akzeptiert `env`, das auf jeden dort ausgeführten Befehl angewendet wird:

```yaml
targets:
  hosts:
    app:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
```

## Mehrere Ziele in Tasks {#multiple-targets-in-tasks}

Ein Task-Schritt kann über mehrere Ziele hinweg ausgeführt werden:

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

Siehe [Mehrstufige Tasks](../tasks/multi-step-tasks.md).

## Verbindungsverhalten {#connection-behaviour}

SSH-Verbindungen werden automatisch gepoolt und wiederverwendet; Docker- und Kubernetes-Befehle laufen über `docker` und `kubectl`. Poolgrößen, sudo und SFTP-Limits sind prozessweite Adapterkonfigurationen in `@xec-sh/core` und keine zielspezifischen YAML-Werte — siehe [Verbindungskonfiguration](../../targets/ssh/connection-config.md).

## Bewährte Praktiken {#best-practices}

### Aussagekräftige Namen verwenden {#use-meaningful-names}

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

### Zugangsdaten in Geheimnissen ablegen {#keep-credentials-in-secrets}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      passphrase: ${secrets.ssh_passphrase}
```

### Umgebungen mit Profilen variieren {#vary-environments-with-profiles}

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

Siehe [Profile](../profiles/overview.md).

## Fehlerbehebung {#troubleshooting}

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

## Nächste Schritte {#next-steps}

- [SSH-Ziele](./ssh-targets.md) – Konfiguration entfernter Server
- [Docker-Ziele](./docker-targets.md) – Container-Konfiguration
- [Kubernetes-Ziele](./kubernetes-targets.md) – Pod-Konfiguration

## Siehe auch {#see-also}

- [in-Befehl](../../commands/built-in/in.md) – Befehle auf Zielen ausführen
- [on-Befehl](../../commands/built-in/on.md) – Befehle auf SSH-Hosts ausführen
