---
title: "Cibles Docker"
description: "Configuration de cibles de conteneurs Docker pour l'exécution conteneurisée"
slug: "/fr/docs/configuration/targets/docker-targets"
locale: "fr"
canonicalId: "configuration/targets/docker-targets"
canonicalSha256: "4a2f834f61fc9851"
---

# Cibles Docker {#docker-targets}

Les cibles Docker exécutent des commandes à l'intérieur de conteneurs. Déclarez-les sous `targets.containers` dans `.xec/config.yaml` ; référencez-les via `containers.<name>`.

Une cible désigne soit un conteneur existant (`container:`), soit une image (`image:`). Les deux se comportent différemment.

## Conteneur existant {#existing-container}

Avec `container:`, chaque commande correspond à un `docker exec` dans ce conteneur en cours d'exécution :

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

Le conteneur doit déjà être en cours d'exécution ; Xec ne le démarre pas.

## Conteneur éphémère {#ephemeral-container}

Avec `image:`, chaque commande s'exécute dans un nouveau conteneur créé à partir de cette image, supprimé une fois la commande terminée :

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

Deux commandes consécutives s'exécutent dans deux conteneurs différents — l'état ne persiste pas entre elles. Utilisez `container:` lorsque la persistance est nécessaire.

## Référence {#reference}

Champs que la CLI transmet à l'adaptateur Docker :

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

Si `container` et `image` sont tous deux définis, `image` l'emporte et les commandes s'exécutent dans de nouveaux conteneurs.

Les autres clés d'une entrée de conteneur (`ports`, `network`, `restart`, `privileged`, `labels`, `healthcheck`, `tty`, `runMode`, limites de ressources) sont acceptées par l'analyseur mais ne sont pas transmises à la connexion. Le cycle de vie des conteneurs — création, démarrage, mise en réseau, publication de ports — relève de l'[API fluide Docker](../../targets/docker/overview.md) dans les scripts ou de la [commande docker](../../commands/built-in/docker.md), et non du YAML des cibles.

## Variables d'environnement {#environment-variables}

`env` est appliqué à chaque commande exécutée sur la cible :

```yaml
targets:
  containers:
    ci:
      image: node:22
      env:
        CI: "true"
        NODE_ENV: test
```

## Exemples {#examples}

### Tests contre un conteneur de base de données {#tests-against-a-database-container}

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

### Environnement de build reproductible {#reproducible-build-environment}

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

## Dépannage {#troubleshooting}

```bash
# Test the target
xec in containers.app "echo ok"

# Verbose output
xec --verbose in containers.app "echo ok"

# Show the resolved target configuration
xec config get targets.containers.app
```

Échecs fréquents :

- **No such container** — le nom `container:` ne correspond pas à un conteneur en cours d'exécution. Vérifiez avec `docker ps`.
- **Échecs de téléchargement d'image** — l'`image:` n'est pas disponible localement et ne peut pas être téléchargée. Téléchargez-la d'abord.
- **Permission refusée sur les fichiers montés** — l'utilisateur du conteneur n'est pas propriétaire du chemin monté. Définissez `user:` pour qu'il corresponde à l'UID de l'hôte.

## Étapes suivantes {#next-steps}

- [Cibles Kubernetes](./kubernetes-targets.md) - Configuration de pods
- [Cibles SSH](./ssh-targets.md) - Configuration d'hôtes distants

## Voir aussi {#see-also}

- [Exécution Docker](../../targets/docker/overview.md) - L'adaptateur Docker et l'API fluide
- [Commande in](../../commands/built-in/in.md) - Exécuter des commandes dans des conteneurs
- [Commande docker](../../commands/built-in/docker.md) - Gérer des conteneurs, images et réseaux
