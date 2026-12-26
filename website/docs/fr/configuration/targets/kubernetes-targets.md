---
title: "Cibles Kubernetes"
description: "Configurer les cibles de pods Kubernetes pour l'exécution sur cluster"
slug: "/fr/docs/configuration/targets/kubernetes-targets"
locale: "fr"
canonicalId: "configuration/targets/kubernetes-targets"
canonicalSha256: "8a82471be3031e4f"
---

# Cibles Kubernetes {#kubernetes-targets}

Les cibles Kubernetes exécutent des commandes à l'intérieur des pods via `kubectl exec`. Déclarez-les sous `targets.pods` dans `.xec/config.yaml` ; référencez-les avec `pods.<name>`.

## Configuration de base {#basic-configuration}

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

`kubectl` doit être installé et authentifié auprès du cluster.

## Référence {#reference}

Champs transmis par la CLI à l'adaptateur Kubernetes :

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

Une valeur `pod` commençant par `-l` est résolue vers le premier pod correspondant au sélecteur d'étiquettes avant le lancement de l'appel exec :

```yaml
targets:
  pods:
    frontend:
      namespace: production
      pod: "-l app=frontend"
```

D'autres clés sous une entrée de pod (`selector`, `timeout`, `shell`, limites de tampon par cible) sont acceptées par l'analyseur mais ne sont pas transmises à la connexion.

## Nommer un cluster explicitement {#naming-a-cluster-explicitly}

Sans `context`, une cible appartient au `kubectl config current-context` actif à cet instant — une cible nommée `production` peut s'exécuter silencieusement sur la préproduction. Les cibles de production doivent nommer explicitement leur cluster :

```yaml
targets:
  pods:
    prod-api:
      context: prod-cluster
      namespace: production
      pod: "-l app=api"
```

## Variables d'environnement {#environment-variables}

`env` est appliqué à chaque commande exécutée sur la cible :

```yaml
targets:
  pods:
    worker:
      namespace: jobs
      pod: "-l app=worker"
      env:
        QUEUE: high-priority
```

## Exemples {#examples}

### Migration de base de données {#database-migration}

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

### Débogage d'un pod spécifique {#debugging-a-specific-pod}

```yaml
targets:
  pods:
    debug:
      namespace: staging
      pod: api-server-7d9c5b4f8-x2n4l
      tty: true
      stdin: true
```

## Dépannage {#troubleshooting}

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

Échecs fréquents :

- **Pod introuvable** — le nom du pod est obsolète (les pods sont remplacés à chaque déploiement) ou le sélecteur ne correspond à rien. Préférez les sélecteurs `-l` aux noms de pods littéraux.
- **Mauvais cluster** — aucun `context` défini et `current-context` pointe ailleurs.
- **Conteneur introuvable** — le pod comporte plusieurs conteneurs et `container:` n'en désigne aucun. Listez-les avec `kubectl get pod <name> -o jsonpath='{.spec.containers[*].name}'`.

## Étapes suivantes {#next-steps}

- [Cibles SSH](./ssh-targets.md) - Configuration d'hôtes distants
- [Cibles Docker](./docker-targets.md) - Configuration de conteneurs

## Voir aussi {#see-also}

- [Exécution Kubernetes](../../targets/kubernetes/overview.md) - L'adaptateur Kubernetes et l'API de pod
- [Commande in](../../commands/built-in/in.md) - Exécuter des commandes dans des pods
- [Commande forward](../../commands/built-in/forward.md) - Redirection de ports
- [Commande logs](../../commands/built-in/logs.md) - Diffusion de journaux
