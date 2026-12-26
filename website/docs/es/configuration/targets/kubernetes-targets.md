---
title: "Destinos de Kubernetes"
description: "Configuración de destinos de pods de Kubernetes para la ejecución en clústeres"
slug: "/es/docs/configuration/targets/kubernetes-targets"
locale: "es"
canonicalId: "configuration/targets/kubernetes-targets"
canonicalSha256: "8a82471be3031e4f"
---

# Destinos de Kubernetes {#kubernetes-targets}

Los destinos de Kubernetes ejecutan comandos dentro de pods mediante `kubectl exec`. Decláralos bajo `targets.pods` en `.xec/config.yaml`; referéncialos como `pods.<name>`.

## Configuración básica {#basic-configuration}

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

`kubectl` debe estar instalado y autenticado contra el clúster.

## Referencia {#reference}

Campos que la CLI reenvía al adaptador de Kubernetes:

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

Un valor de `pod` que empieza por `-l` se resuelve al primer pod que coincida con el selector de etiquetas antes de ejecutar la llamada exec:

```yaml
targets:
  pods:
    frontend:
      namespace: production
      pod: "-l app=frontend"
```

Otras claves bajo una entrada de pod (`selector`, `timeout`, `shell`, límites de búfer por destino) son aceptadas por el analizador, pero no se reenvían a la conexión.

## Especificar un clúster de forma explícita {#naming-a-cluster-explicitly}

Sin `context`, un destino pertenece a cualquier contexto que resulte ser `kubectl config current-context`: un destino que dice `production` puede ejecutarse silenciosamente contra staging. Los destinos de producción deben especificar su clúster por nombre:

```yaml
targets:
  pods:
    prod-api:
      context: prod-cluster
      namespace: production
      pod: "-l app=api"
```

## Variables de entorno {#environment-variables}

`env` se aplica a cada comando ejecutado en el destino:

```yaml
targets:
  pods:
    worker:
      namespace: jobs
      pod: "-l app=worker"
      env:
        QUEUE: high-priority
```

## Ejemplos {#examples}

### Migración de base de datos {#database-migration}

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

### Depuración de un pod específico {#debugging-a-specific-pod}

```yaml
targets:
  pods:
    debug:
      namespace: staging
      pod: api-server-7d9c5b4f8-x2n4l
      tty: true
      stdin: true
```

## Solución de problemas {#troubleshooting}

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

Fallos comunes:

- **Pod no encontrado**: el nombre del pod está obsoleto (los pods se reemplazan en cada despliegue) o el selector no coincide con nada. Prefiere selectores `-l` frente a nombres literales de pods.
- **Clúster incorrecto**: no se estableció `context` y `current-context` apunta a otro lugar.
- **Contenedor no encontrado**: el pod tiene varios contenedores y `container:` no nombra ninguno de ellos. Lístalos con `kubectl get pod <name> -o jsonpath='{.spec.containers[*].name}'`.

## Próximos pasos {#next-steps}

- [Destinos SSH](./ssh-targets.md) - Configuración de hosts remotos
- [Destinos Docker](./docker-targets.md) - Configuración de contenedores

## Véase también {#see-also}

- [Ejecución en Kubernetes](../../targets/kubernetes/overview.md) - El adaptador de Kubernetes y la API de pods
- [Comando in](../../commands/built-in/in.md) - Ejecución de comandos en pods
- [Comando forward](../../commands/built-in/forward.md) - Reenvío de puertos
- [Comando logs](../../commands/built-in/logs.md) - Transmisión de registros
