---
title: "copy"
description: "Copier des fichiers et des répertoires entre cibles"
slug: "/fr/docs/commands/built-in/copy"
locale: "fr"
canonicalId: "commands/built-in/copy"
canonicalSha256: "5b38083cf450e5d7"
---

# copy {#copy}

Copier des fichiers et des répertoires entre cibles (local, hôtes SSH, conteneurs Docker, pods Kubernetes).

## Synopsis {#synopsis}

```bash
xec copy [options] <source> <destination>
xec cp [options] <source> <destination>  # Alias
```

## Description {#description}

La commande `copy` transfère des fichiers et des répertoires entre différentes cibles de votre environnement Xec. Elle prend en charge la copie entre toute combinaison du système de fichiers local, d'hôtes SSH, de conteneurs Docker et de pods Kubernetes.

## Arguments {#arguments}

- `<source>` - Chemin source au format `[target:]path`
- `<destination>` - Chemin de destination au format `[target:]path`

### Format des chemins {#path-format}

Les chemins peuvent être spécifiés sous la forme :
- `path` - Chemin local (relatif ou absolu)
- `local:path` - Chemin local explicite
- `hosts.name:path` - Chemin sur un hôte SSH
- `containers.name:path` - Chemin dans un conteneur Docker
- `pods.name:path` - Chemin dans un pod Kubernetes

## Options {#options}

### Options communes {#common-options}

- `-o, --output <format>` - Format de sortie : `text` (par défaut), `json`, `yaml`, `csv`
- `-c, --config <path>` - Chemin vers le fichier de configuration

### Options générales {#general-options}

- `-p, --profile <profile>` - Profil de configuration à utiliser
- `-i, --interactive` - Mode interactif pour sélectionner les fichiers et les options
- `-r, --recursive` - Copier les répertoires de manière récursive
- `--preserve` - Préserver les attributs des fichiers (horodatages, permissions)
- `-f, --force` - Forcer l'écrasement des fichiers existants
- `--parallel` - Copier plusieurs fichiers en parallèle
- `--max-concurrent <n>` - Nombre maximal d'opérations de copie simultanées (par défaut : 4)
- `-v, --verbose` - Activer la sortie détaillée
- `-q, --quiet` - Supprimer la sortie
- `--dry-run` - Prévisualiser les opérations de copie sans les exécuter

## Exemples {#examples}

### Copie basique de fichier {#basic-file-copy}

Copier un fichier unique de la machine locale vers une cible distante :

```bash
# Copy file to SSH host
xec copy ./config.json hosts.web-server:/etc/app/config.json

# Copy file from Docker container
xec copy containers.app:/app/data.csv ./backup/data.csv

# Copy file from Kubernetes pod
xec copy pods.database:/var/lib/mysql/backup.sql ./backups/
```

### Copie de répertoire {#directory-copy}

Copier des répertoires entiers avec l'option `-r` :

```bash
# Copy directory to Docker container
xec copy -r ./src containers.app:/app/src

# Copy directory from SSH host
xec copy -r hosts.backup:/var/backups/ ./local-backups/

# Copy with attribute preservation
xec copy -r --preserve ./build/ hosts.prod:/var/www/html/
```

### Cibles multiples {#multiple-targets}

Copier depuis ou vers plusieurs cibles à l'aide de jokers :

```bash
# Copy from all containers
xec copy containers.*:/app/config.json ./configs/{name}.json

# Copy to multiple SSH hosts
xec copy ./deploy.sh hosts.web-*:/tmp/deploy.sh

# Copy between multiple targets
xec copy containers.app:/data/* hosts.backup:/backup/app/
```

### Copie entre cibles hétérogènes {#cross-target-copy}

Copier directement entre différents types de cibles :

```bash
# From Docker to SSH
xec copy containers.db:/backup.sql hosts.backup:/var/backups/

# From SSH to Kubernetes
xec copy hosts.source:/data/* pods.processor:/input/

# From Kubernetes to Docker
xec copy pods.app:/logs/* containers.logstash:/data/
```

### Utilisation avancée {#advanced-usage}

```bash
# Interactive mode - prompts for options
xec copy -i

# Parallel copy with concurrency limit
xec copy --parallel --max-concurrent 8 ./files/* hosts.storage:/data/

# Force overwrite existing files
xec copy -f ./config.new hosts.*:/etc/app/config.json

# Dry run to preview operations
xec copy --dry-run -r ./dist/ containers.app:/app/
```

## Motifs et jokers {#patterns-and-wildcards}

La commande `copy` prend en charge plusieurs formes de correspondance de motifs :

- `*` - Correspond à n'importe quels caractères
- `?` - Correspond à un seul caractère
- `{a,b,c}` - Expansion d'accolades
- `**` - Correspondance récursive (lorsqu'elle est utilisée dans des chemins)

```bash
# Copy all log files
xec copy hosts.server:/var/log/*.log ./logs/

# Copy specific file types
xec copy ./src/**/*.js containers.app:/app/src/

# Copy from multiple specific targets
xec copy {hosts.web1,hosts.web2}:/etc/nginx/nginx.conf ./configs/
```

## Résolution des cibles {#target-resolution}

Les cibles sont résolues à partir de votre fichier `.xec/config.yaml` :

```yaml
targets:
  hosts:
    web-server:
      type: ssh
      host: 192.168.1.100
      username: deploy
  containers:
    app:
      type: docker
      container: my-app
  pods:
    database:
      type: k8s
      namespace: default
      pod: mysql-abc123
```

## Considérations de performance {#performance-considerations}

- Utilisez `--parallel` pour les opérations portant sur plusieurs fichiers
- Ajustez `--max-concurrent` en fonction de la capacité réseau
- Les fichiers volumineux sont transmis en flux continu (streaming), sans être chargés en mémoire
- Un indicateur de progression s'affiche pour les opérations longues

## Gestion des erreurs {#error-handling}

La commande gère proprement les erreurs courantes :

- Fichier source introuvable
- Permission refusée sur la destination
- Problèmes de connectivité réseau
- Cible inaccessible
- Espace disque insuffisant

Utilisez `-v, --verbose` pour obtenir des informations d'erreur détaillées.

## Notes de sécurité {#security-notes}

- Privilégier l'authentification par clé SSH plutôt que par mot de passe
- Permissions de fichiers préservées avec `--preserve`
- Fichiers temporaires nettoyés en cas d'échec
- Données sensibles non journalisées en mode verbeux

## Commandes associées {#related-commands}

- [on](on.md) - Exécuter des commandes sur des hôtes SSH
- [in](in.md) - Exécuter des commandes dans des conteneurs ou des pods
- [watch](watch.md) - Surveiller les modifications de fichiers

## Configuration {#configuration}

Les valeurs par défaut de la commande peuvent être définies dans `.xec/config.yaml` :

```yaml
commands:
  copy:
    recursive: true
    preserve: true
    maxConcurrent: 8
```

## Codes de sortie {#exit-codes}

- `0` - Succès
- `1` - Erreur générale
- `2` - Arguments invalides
- `3` - Source introuvable
- `4` - Erreur de destination
- `5` - Erreur réseau
