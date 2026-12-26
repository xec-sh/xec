---
title: "Vue d'ensemble des cibles"
description: "Comprendre les cibles d'exécution dans Xec"
slug: "/fr/docs/configuration/targets/overview"
locale: "fr"
canonicalId: "configuration/targets/overview"
canonicalSha256: "2f7c6b6aac6d1180"
---

# Vue d'ensemble des cibles {#targets-overview}

Les cibles définissent où les commandes s'exécutent. Une cible est déclarée une fois dans `.xec/config.yaml`, puis référencée par son nom depuis la ligne de commande, les tâches et les scripts.

## Types de cibles {#target-types}

Xec prend en charge quatre types de cibles :

### 1. Locale {#1-local}

La machine sur laquelle Xec s'exécute. Toujours disponible sous le nom `local` sans aucune configuration :

```bash
xec in local "make build"
```

### 2. Hôtes SSH {#2-ssh-hosts}

Serveurs distants, déclarés sous `targets.hosts` :

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/prod_key
```

### 3. Conteneurs Docker {#3-docker-containers}

Conteneurs, déclarés sous `targets.containers` — un conteneur existant ou un nouveau conteneur par commande :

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

### 4. Pods Kubernetes {#4-kubernetes-pods}

Pods, déclarés sous `targets.pods` :

```yaml
targets:
  pods:
    api:
      namespace: production
      pod: "-l app=api"
      container: app
```

## Résolution des cibles {#target-resolution}

Les cibles sont référencées avec la notation par points :

```bash
xec in hosts.production "ls -la"
xec in containers.app "ps aux"
xec in pods.api "env"
```

Les motifs sélectionnent plusieurs cibles à la fois — les jokers et l'expansion d'accolades fonctionnent tous deux :

```bash
# All hosts matching a wildcard, in parallel
xec on "hosts.web-*" "uptime" --parallel

# Brace expansion
xec on "hosts.web-{1,2,3}" "systemctl status nginx"
```

## Valeurs par défaut {#defaults}

`targets.defaults` définit les valeurs héritées par chaque cible ; les blocs spécifiques à un type s'appliquent par type. Une cible individuelle surcharge les deux :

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

## Variables d'environnement {#environment-variables}

Chaque type de cible accepte `env`, appliqué à chaque commande exécutée dessus :

```yaml
targets:
  hosts:
    app:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
```

## Cibles multiples dans les tâches {#multiple-targets-in-tasks}

Une étape de tâche peut s'exécuter sur plusieurs cibles :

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

Voir [Tâches multi-étapes](../tasks/multi-step-tasks.md).

## Comportement des connexions {#connection-behaviour}

Les connexions SSH sont mises en pool et réutilisées automatiquement ; les commandes Docker et Kubernetes passent par `docker` et `kubectl`. Les tailles de pool, `sudo` et les limites SFTP relèvent de la configuration d'adaptateur à l'échelle du processus dans `@xec-sh/core`, et non du YAML par cible — voir [Configuration des connexions](../../targets/ssh/connection-config.md).

## Bonnes pratiques {#best-practices}

### Utiliser des noms explicites {#use-meaningful-names}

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

### Conserver les identifiants dans les secrets {#keep-credentials-in-secrets}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      passphrase: ${secrets.ssh_passphrase}
```

### Varier les environnements avec des profils {#vary-environments-with-profiles}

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

Voir [Profils](../profiles/overview.md).

## Dépannage {#troubleshooting}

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

## Prochaines étapes {#next-steps}

- [Cibles SSH](./ssh-targets.md) - Configuration des serveurs distants
- [Cibles Docker](./docker-targets.md) - Configuration des conteneurs
- [Cibles Kubernetes](./kubernetes-targets.md) - Configuration des pods

## Voir aussi {#see-also}

- [Commande in](../../commands/built-in/in.md) - Exécuter des commandes sur des cibles
- [Commande on](../../commands/built-in/on.md) - Exécuter des commandes sur des hôtes SSH
