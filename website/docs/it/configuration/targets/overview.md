---
title: "Panoramica dei target"
description: "Comprendere i target di esecuzione in Xec"
slug: "/it/docs/configuration/targets/overview"
locale: "it"
canonicalId: "configuration/targets/overview"
canonicalSha256: "2f7c6b6aac6d1180"
---

# Panoramica dei target {#targets-overview}

I target definiscono dove vengono eseguiti i comandi. Un target viene dichiarato una sola volta in `.xec/config.yaml` e poi referenziato per nome dalla riga di comando, dai task e dagli script.

## Tipi di target {#target-types}

Xec supporta quattro tipi di target:

### 1. Locale {#1-local}

La macchina su cui è in esecuzione Xec. È sempre disponibile come `local` senza alcuna configurazione:

```bash
xec in local "make build"
```

### 2. Host SSH {#2-ssh-hosts}

Server remoti, dichiarati sotto `targets.hosts`:

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/prod_key
```

### 3. Container Docker {#3-docker-containers}

Container, dichiarati sotto `targets.containers` — un container esistente oppure uno nuovo per ogni comando:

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

### 4. Pod Kubernetes {#4-kubernetes-pods}

Pod, dichiarati sotto `targets.pods`:

```yaml
targets:
  pods:
    api:
      namespace: production
      pod: "-l app=api"
      container: app
```

## Risoluzione dei target {#target-resolution}

I target vengono referenziati con la notazione a punti:

```bash
xec in hosts.production "ls -la"
xec in containers.app "ps aux"
xec in pods.api "env"
```

I pattern selezionano più target contemporaneamente — funzionano sia i caratteri jolly sia l'espansione tra parentesi graffe:

```bash
# All hosts matching a wildcard, in parallel
xec on "hosts.web-*" "uptime" --parallel

# Brace expansion
xec on "hosts.web-{1,2,3}" "systemctl status nginx"
```

## Valori predefiniti {#defaults}

`targets.defaults` imposta valori ereditati da ogni target; i blocchi specifici per tipo si applicano per ciascun tipo. Un singolo target sovrascrive entrambi:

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

## Variabili d'ambiente {#environment-variables}

Ogni tipo di target accetta `env`, applicato a ciascun comando eseguito su di esso:

```yaml
targets:
  hosts:
    app:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
```

## Più target nei task {#multiple-targets-in-tasks}

Uno step di un task può essere eseguito su più target:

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

Vedi [Task multi-step](../tasks/multi-step-tasks.md).

## Comportamento delle connessioni {#connection-behaviour}

Le connessioni SSH vengono messe in pool e riutilizzate automaticamente; i comandi Docker e Kubernetes passano attraverso `docker` e `kubectl`. Dimensioni del pool, sudo e limiti SFTP sono configurazioni dell'adapter a livello di processo in `@xec-sh/core`, non YAML per singolo target — vedi [Configurazione della connessione](../../targets/ssh/connection-config.md).

## Best practice {#best-practices}

### Usa nomi significativi {#use-meaningful-names}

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

### Conserva le credenziali nei segreti {#keep-credentials-in-secrets}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      passphrase: ${secrets.ssh_passphrase}
```

### Varia gli ambienti con i profili {#vary-environments-with-profiles}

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

Vedi [Profili](../profiles/overview.md).

## Risoluzione dei problemi {#troubleshooting}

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

## Passi successivi {#next-steps}

- [Target SSH](./ssh-targets.md) - Configurazione dei server remoti
- [Target Docker](./docker-targets.md) - Configurazione dei container
- [Target Kubernetes](./kubernetes-targets.md) - Configurazione dei pod

## Vedi anche {#see-also}

- [Comando in](../../commands/built-in/in.md) - Esecuzione di comandi sui target
- [Comando on](../../commands/built-in/on.md) - Esecuzione di comandi sugli host SSH
