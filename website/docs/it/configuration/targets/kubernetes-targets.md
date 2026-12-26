---
title: "Target Kubernetes"
description: "Configurazione dei target pod Kubernetes per l'esecuzione nei cluster"
slug: "/it/docs/configuration/targets/kubernetes-targets"
locale: "it"
canonicalId: "configuration/targets/kubernetes-targets"
canonicalSha256: "8a82471be3031e4f"
---

# Target Kubernetes {#kubernetes-targets}

I target Kubernetes eseguono comandi all'interno dei pod tramite `kubectl exec`. Dichiarali sotto `targets.pods` in `.xec/config.yaml`; fai riferimento a essi come `pods.<name>`.

## Configurazione di base {#basic-configuration}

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

`kubectl` deve essere installato e autenticato rispetto al cluster.

## Riferimento {#reference}

Campi che la CLI inoltra all'adapter Kubernetes:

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

Un valore `pod` che inizia con `-l` viene risolto nel primo pod corrispondente al selettore di etichette prima dell'esecuzione della chiamata exec:

```yaml
targets:
  pods:
    frontend:
      namespace: production
      pod: "-l app=frontend"
```

Altre chiavi sotto una voce pod (`selector`, `timeout`, `shell`, limiti di buffer per singolo target) sono accettate dal parser ma non vengono inoltrate alla connessione.

## Nominare un cluster esplicitamente {#naming-a-cluster-explicitly}

Senza `context`, un target appartiene a qualunque `kubectl config current-context` sia impostato in quel momento — un target chiamato `production` può essere eseguito silenziosamente contro staging. I target di produzione devono nominare esplicitamente il proprio cluster:

```yaml
targets:
  pods:
    prod-api:
      context: prod-cluster
      namespace: production
      pod: "-l app=api"
```

## Variabili d'ambiente {#environment-variables}

`env` viene applicato a ogni comando eseguito sul target:

```yaml
targets:
  pods:
    worker:
      namespace: jobs
      pod: "-l app=worker"
      env:
        QUEUE: high-priority
```

## Esempi {#examples}

### Migrazione del database {#database-migration}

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

### Debug di un pod specifico {#debugging-a-specific-pod}

```yaml
targets:
  pods:
    debug:
      namespace: staging
      pod: api-server-7d9c5b4f8-x2n4l
      tty: true
      stdin: true
```

## Risoluzione dei problemi {#troubleshooting}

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

Errori comuni:

- **Pod non trovato** — il nome del pod è obsoleto (i pod vengono sostituiti a ogni deploy) oppure il selettore non corrisponde ad alcun pod. Preferisci selettori `-l` rispetto ai nomi letterali dei pod.
- **Cluster errato** — nessun `context` impostato e `current-context` punta altrove.
- **Container non trovato** — il pod ha più container e `container:` non ne indica nessuno. Elencali con `kubectl get pod <name> -o jsonpath='{.spec.containers[*].name}'`.

## Passi successivi {#next-steps}

- [Target SSH](./ssh-targets.md) - Configurazione di host remoti
- [Target Docker](./docker-targets.md) - Configurazione di container

## Vedi anche {#see-also}

- [Esecuzione Kubernetes](../../targets/kubernetes/overview.md) - L'adapter Kubernetes e l'API dei pod
- [Comando in](../../commands/built-in/in.md) - Esecuzione di comandi nei pod
- [Comando forward](../../commands/built-in/forward.md) - Port forwarding
- [Comando logs](../../commands/built-in/logs.md) - Streaming dei log
