---
title: "Kubernetes-Ziele"
description: "Konfigurieren von Kubernetes-Pod-Zielen für die Ausführung im Cluster"
slug: "/de/docs/configuration/targets/kubernetes-targets"
locale: "de"
canonicalId: "configuration/targets/kubernetes-targets"
canonicalSha256: "8a82471be3031e4f"
---

# Kubernetes-Ziele {#kubernetes-targets}

Kubernetes-Ziele führen Befehle über `kubectl exec` in Pods aus. Deklarieren Sie sie unter `targets.pods` in `.xec/config.yaml` und referenzieren Sie sie als `pods.<name>`.

## Grundkonfiguration {#basic-configuration}

```yaml
targets:
  pods:
    api:
      namespace: production
      pod: api-server-7d9c5b4f8-x2n4l
      container: app
```

```bash
xec in pods.api "ps aux"
```

`kubectl` muss installiert und gegenüber dem Cluster authentifiziert sein.

## Referenz {#reference}

Felder, die die CLI an den Kubernetes-Adapter weiterleitet:

```yaml
targets:
  pods:
    example:
      # Pod identification
      pod: api-server-abc123        # pod name, or a label selector: "-l app=api"
      namespace: production          # default: "default"
      container: app                 # container within the pod (default: first)

      # Cluster selection
      context: prod-cluster          # kubectl context; default: current-context
      kubeconfig: ~/.kube/prod       # kubeconfig file; default: ambient

      # Exec behaviour
      tty: true                      # allocate a TTY
      stdin: true                    # keep stdin open
      execFlags: ["--request-timeout=30s"]  # extra flags passed to kubectl exec

      # Environment for every command on this target
      env:
        DEPLOY_ENV: production
```

Ein `pod`-Wert, der mit `-l` beginnt, wird vor dem Ausführen des `exec`-Aufrufs auf den ersten Pod aufgelöst, der zum Label-Selektor passt:

```yaml
targets:
  pods:
    frontend:
      namespace: production
      pod: "-l app=frontend"
```

Andere Schlüssel unter einem Pod-Eintrag (`selector`, `timeout`, `shell`, zielspezifische Pufferlimits) werden vom Parser akzeptiert, aber nicht an die Verbindung weitergeleitet.

## Cluster explizit benennen {#naming-a-cluster-explicitly}

Ohne `context` gehört ein Ziel zu dem Kontext, auf den `kubectl config current-context` gerade zufällig zeigt – ein Ziel namens `production` kann stillschweigend gegen Staging laufen. Produktionsziele sollten ihren Cluster explizit benennen:

```yaml
targets:
  pods:
    prod-api:
      context: prod-cluster
      namespace: production
      pod: "-l app=api"
```

## Umgebungsvariablen {#environment-variables}

`env` wird auf jeden Befehl angewendet, der auf dem Ziel ausgeführt wird:

```yaml
targets:
  pods:
    worker:
      namespace: jobs
      pod: "-l app=worker"
      env:
        QUEUE: high-priority
```

## Beispiele {#examples}

### Datenbankmigration {#database-migration}

```yaml
targets:
  pods:
    db-migrate:
      context: prod-cluster
      namespace: production
      pod: "-l app=api"
      container: app
```

```bash
xec in pods.db-migrate "npm run migrate"
```

### Debuggen eines bestimmten Pods {#debugging-a-specific-pod}

```yaml
targets:
  pods:
    debug:
      namespace: staging
      pod: api-server-7d9c5b4f8-x2n4l
      tty: true
      stdin: true
```

## Fehlerbehebung {#troubleshooting}

```bash
# Test the target
xec in pods.api "echo ok"

# Verbose output
xec --verbose in pods.api "echo ok"

# Show the resolved target configuration
xec config get targets.pods.api

# Check what kubectl itself sees
kubectl --context prod-cluster -n production get pods
```

Häufige Fehlerursachen:

- **Pod nicht gefunden** – der Pod-Name ist veraltet (Pods werden bei jedem Deployment ersetzt) oder der Selektor liefert keine Treffer. Bevorzugen Sie `-l`-Selektoren gegenüber literalen Pod-Namen.
- **Falscher Cluster** – kein `context` gesetzt und `current-context` zeigt auf einen anderen Cluster.
- **Container nicht gefunden** – der Pod hat mehrere Container und `container:` benennt keinen davon. Listen Sie sie mit `kubectl get pod <name> -o jsonpath='{.spec.containers[*].name}'` auf.

## Nächste Schritte {#next-steps}

- [SSH-Ziele](./ssh-targets.md) - Konfiguration von Remote-Hosts
- [Docker-Ziele](./docker-targets.md) - Container-Konfiguration

## Siehe auch {#see-also}

- [Kubernetes-Ausführung](../../targets/kubernetes/overview.md) - Der Kubernetes-Adapter und die Pod-API
- [in-Befehl](../../commands/built-in/in.md) - Befehle in Pods ausführen
- [forward-Befehl](../../commands/built-in/forward.md) - Portweiterleitung
- [logs-Befehl](../../commands/built-in/logs.md) - Log-Streaming
