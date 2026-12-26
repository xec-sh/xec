---
title: "logs"
description: "Consulter et diffuser en continu les journaux depuis n'importe quelle cible"
slug: "/fr/docs/commands/built-in/logs"
locale: "fr"
canonicalId: "commands/built-in/logs"
canonicalSha256: "4ccb14bc843ee153"
---

# logs {#logs}

Consulter et diffuser en continu les journaux de cibles locales, d'hôtes SSH, de conteneurs Docker et de pods Kubernetes avec des capacités avancées de filtrage et d'analyse.

## Synopsis {#synopsis}

```bash
xec logs [options] [target] [path]
xec l [options] [target] [path]  # Alias
```

## Description {#description}

La commande `logs` fournit une consultation et une diffusion unifiées des journaux pour tous les types de cibles de votre environnement Xec. Elle prend en charge la diffusion en temps réel, le filtrage par motif, les requêtes temporelles et les tâches d'analyse de journaux. Lorsqu'aucune cible n'est spécifiée, elle lance un mode interactif pour vous aider à sélectionner les cibles et configurer les options d'affichage.

## Arguments {#arguments}

- `[target]` - Spécification de cible (facultatif en mode interactif)
- `[path]` - Chemin du fichier journal (requis pour les cibles SSH/locales, facultatif pour les conteneurs/pods)

### Format des cibles {#target-format}

- `local` - Système de fichiers local
- `hosts.name` - Hôte SSH
- `containers.name` - Conteneur Docker
- `pods.name` - Pod Kubernetes
- `containers.*` - Tous les conteneurs (prise en charge des jokers)
- `hosts.web-*` - Correspondance par motif

## Options {#options}

### Options communes {#common-options}

- `-o, --output <format>` - Format de sortie : `text` (par défaut), `json`, `yaml`, `csv`
- `-c, --config <path>` - Chemin vers le fichier de configuration

### Options générales {#general-options}

- `-p, --profile <profile>` - Profil de configuration à utiliser
- `-v, --verbose` - Activer la sortie détaillée avec informations de débogage
- `-q, --quiet` - Supprimer les sorties de progression et de métadonnées
- `--dry-run` - Prévisualiser les opérations sur les journaux sans les exécuter

### Options d'affichage des journaux {#log-viewing-options}

- `-f, --follow` - Suivre la sortie des journaux (diffuser les nouveaux journaux en temps réel)
- `-n, --tail <lines>` - Nombre de lignes à afficher depuis la fin (par défaut : 50)
- `--since <time>` - Afficher les journaux depuis un horodatage (par exemple `10m`, `1h`, `2d`)
- `--until <time>` - Afficher les journaux jusqu'à un horodatage
- `-t, --timestamps` - Afficher les horodatages avec les lignes de journal
- `--previous` - Afficher les journaux du conteneur précédent (Kubernetes uniquement)

### Options spécifiques aux conteneurs et pods {#containerpod-specific-options}

- `--container <name>` - Nom du conteneur (pour les pods multi-conteneurs)

### Options de filtrage {#filtering-options}

- `-g, --grep <pattern>` - Filtrer les journaux par expression régulière
- `-v, --invert` - Inverser la correspondance grep (exclure les lignes correspondantes)
- `-A, --after <lines>` - Afficher N lignes après une correspondance grep
- `-B, --before <lines>` - Afficher N lignes avant une correspondance grep
- `-C, --context <lines>` - Afficher N lignes avant et après une correspondance grep

### Options de format de sortie {#output-format-options}

- `--no-color` - Désactiver la coloration des niveaux de journal
- `--json` - Sortir les journaux au format JSON avec métadonnées
- `--prefix` - Préfixer chaque ligne avec le nom de la cible
- `--timestamps` - Ajouter les horodatages aux lignes de journal

### Options multi-cibles {#multi-target-options}

- `--parallel` - Consulter les journaux de plusieurs cibles en parallèle
- `--aggregate` - Agréger les journaux de plusieurs sources (triés chronologiquement)

### Intégration des tâches {#task-integration}

- `--task <task>` - Exécuter une tâche d'analyse sur les journaux

## Exemples {#examples}

### Consultation de base des journaux {#basic-log-viewing}

Consulter les journaux récents de différents types de cibles :

```bash
# View container logs
xec logs containers.app

# View SSH host logs
xec logs hosts.web-1 /var/log/nginx/access.log

# View Kubernetes pod logs
xec logs pods.api --tail 100

# View local log file
xec logs local /var/log/system.log
```

### Diffusion des journaux en temps réel {#real-time-log-streaming}

Diffuser les journaux en direct avec l'option `--follow` :

```bash
# Stream container logs
xec logs containers.app -f

# Stream with limited initial lines
xec logs hosts.web-1 /var/log/app.log -f --tail 20

# Stream from specific container in pod
xec logs pods.worker --container sidecar -f
```

### Filtrage temporel {#time-based-filtering}

Filtrer les journaux par plage temporelle :

```bash
# Logs from last hour
xec logs containers.db --since 1h

# Logs from specific time range
xec logs hosts.api /var/log/app.log --since "2h ago" --until "1h ago"

# Recent logs with timestamps
xec logs pods.frontend --since 30m --timestamps
```

### Filtrage par motif et recherche {#pattern-filtering-and-search}

Utiliser un filtrage de type grep pour analyser les journaux :

```bash
# Find error logs
xec logs containers.app --grep "ERROR|FATAL"

# Exclude debug logs
xec logs hosts.web-1 /var/log/app.log --grep "DEBUG" --invert

# Search with context lines
xec logs pods.api --grep "exception" --context 5

# Complex regex patterns
xec logs containers.* --grep "user.*login.*failed" --before 2 --after 3
```

### Consultation des journaux multi-cibles {#multi-target-log-viewing}

Consulter les journaux de plusieurs cibles simultanément :

```bash
# Parallel viewing with prefixes
xec logs containers.* --parallel --prefix

# Sequential viewing from pattern
xec logs hosts.web-* /var/log/nginx/error.log

# Mixed target types
xec logs "containers.app,hosts.backup" --parallel
```

Les lectures finies parallèles et agrégées attendent chaque source admise. Une source en échec fait échouer la commande tout en préservant la sortie des sources réussies. Le suivi de plusieurs sources avec `--parallel --follow` annule et attend la fin des autres flux si l'un d'eux échoue.

`--aggregate` trie un résultat fini. Le combiner avec `--follow` est rejeté avant toute connexion. Utilisez `--parallel --follow --prefix` pour obtenir une sortie multi-source en direct. `--dry-run` affiche les opérations sélectionnées sans ouvrir de flux de journaux.

### Fonctionnalités spécifiques aux conteneurs et pods {#container-and-pod-specific-features}

Exploiter les capacités propres aux conteneurs et aux pods :

```bash
# Kubernetes pod logs with timestamps
xec logs pods.database --timestamps --since 10m

# Previous container instance (after restart)
xec logs pods.api --previous

# Specific container in multi-container pod
xec logs pods.worker --container init --tail 50

# Docker logs with since parameter
xec logs containers.web --since 5m --timestamps
```

### Mise en forme de la sortie {#output-formatting}

Contrôler le format et l'apparence de la sortie :

```bash
# JSON output for parsing
xec logs containers.app --json --tail 10

# Disable colors for pipelines
xec logs hosts.web-1 /var/log/app.log --no-color

# Add prefixes for multi-target clarity
xec logs containers.* --prefix --tail 20

# Combined formatting options
xec logs pods.api --json --timestamps --since 1h
```

### Tâches d'analyse des journaux {#log-analysis-tasks}

Exécuter des tâches d'analyse sur les données de journaux :

```bash
# Run custom analysis task
xec logs hosts.web-* /var/log/access.log --task analyze-traffic

# Error analysis across containers
xec logs containers.* --task find-errors --since 1d

# Performance analysis with custom task
xec logs pods.database --task performance-check
```

### Mode interactif {#interactive-mode}

Utiliser le mode interactif pour une consultation guidée des journaux :

```bash
# Start interactive mode
xec logs

# The interactive mode will guide you through:
# - Selecting log source type (container, pod, file, syslog)
# - Choosing specific targets
# - Configuring viewing options (tail, follow, search)
# - Setting time ranges and filters
# - Choosing output formats
```

### Cas d'utilisation avancés {#advanced-use-cases}

Opérations et flux de travail complexes sur les journaux :

```bash
# Follow logs with filtering and context
xec logs containers.app -f --grep "ERROR|WARN" --context 2

# Multi-target error hunting
xec logs "containers.*,pods.*" --grep "exception" --parallel --prefix

# Time-windowed analysis
xec logs hosts.api-* /var/log/app.log --since "1h ago" --grep "slow.*query" --context 3

# JSON output for log aggregation
xec logs containers.microservice-* --json --since 30m | jq '.[] | select(.level == "ERROR")'

# Continuous monitoring setup
xec logs pods.critical-service -f --grep "CRITICAL|FATAL" --timestamps
```

## Configuration des cibles {#target-configuration}

Les cibles sont résolues à partir de votre fichier `.xec/config.yaml` :

```yaml
targets:
  hosts:
    web-1:
      type: ssh
      host: 192.168.1.100
      username: deploy
      logPath: /var/log/nginx/access.log  # Default log path
    api-server:
      type: ssh
      host: api.example.com
      username: app
      
  containers:
    app:
      type: docker
      container: my-app-container
    database:
      type: docker
      container: postgres-db
      
  pods:
    frontend:
      type: k8s
      namespace: production
      pod: frontend-abc123
    worker:
      type: k8s
      namespace: default
      pod: worker-def456
      container: main  # Default container for multi-container pods
```

## Spécifications temporelles {#time-specifications}

Les valeurs temporelles acceptent plusieurs formats :

### Temps relatif {#relative-time}
- `5s`, `30s` - Secondes
- `10m`, `45m` - Minutes
- `2h`, `12h` - Heures
- `1d`, `7d` - Jours

### Temps absolu {#absolute-time}
- `2024-01-01T10:00:00Z` - Format ISO 8601
- `2024-01-01 10:00:00` - Format standard
- `Jan 1 10:00` - Format Syslog

### Format naturel {#human-friendly}
- `1h ago`, `30m ago` - Descriptions relatives
- `yesterday`, `today` - Références de jour

## Filtrage des journaux par motif {#log-pattern-filtering}

L'option `--grep` prend en charge les expressions régulières complètes :

```bash
# Basic patterns
--grep "ERROR"                    # Simple string match
--grep "ERROR|WARN|FATAL"        # Multiple levels
--grep "user.*login.*failed"     # Complex patterns
--grep "^\d{4}-\d{2}-\d{2}"      # Timestamp patterns
--grep "exception.*stack"        # Multi-word patterns

# With context
--grep "ERROR" --context 3        # 3 lines before and after
--grep "ERROR" --before 2 --after 5  # Asymmetric context

# Inverted matching
--grep "DEBUG|TRACE" --invert     # Exclude debug logs
```

## Formats de sortie {#output-formats}

Lorsque stdout n'est pas un terminal (un tube, une CI, `NO_COLOR`), la sortie contient uniquement les lignes de journal : aucune couleur, aucun indicateur animé, aucune bannière, et les correspondances grep ne sont pas entourées de séquences ANSI. `--no-color` impose le même comportement sur un terminal. Le mode suivi diffuse les lignes dans le tube au fur et à mesure qu'elles arrivent.

### Sortie standard {#standard-output}
Format par défaut lisible par un humain avec coloration optionnelle :

```
2024-01-01 10:00:00 [INFO] Application started
2024-01-01 10:00:01 [ERROR] Database connection failed
2024-01-01 10:00:02 [WARN] Retrying connection
```

### Sortie JSON {#json-output}
Sortie structurée pour un traitement programmatique :

```json
{
  "target": "containers.app",
  "timestamp": "2024-01-01T10:00:00Z",
  "message": "Application started"
}
```

### Sortie préfixée {#prefixed-output}
Sortie multi-cibles avec identification de chaque cible :

```
[app [docker]] 2024-01-01 10:00:00 Application started
[web-1 [ssh]] 2024-01-01 10:00:01 HTTP request processed
[api [k8s]] 2024-01-01 10:00:02 API call completed
```

## Tâches d'analyse des journaux {#log-analysis-tasks-1}

Créez des tâches d'analyse personnalisées dans votre configuration :

```yaml
tasks:
  analyze-errors:
    description: Analyze error patterns in logs
    steps:
      - name: Count errors
        command: |
          grep -c "ERROR" "$LOG_PATH" || echo "0"
      - name: Find common errors
        command: |
          grep "ERROR" "$LOG_PATH" | sort | uniq -c | sort -nr | head -10
          
  performance-check:
    description: Check for performance issues
    steps:
      - name: Slow queries
        command: |
          grep -i "slow.*query" "$LOG_PATH" | wc -l
      - name: High memory usage
        command: |
          grep -i "memory.*high" "$LOG_PATH" | tail -5
```

## Considérations de performance {#performance-considerations}

### Performance de la diffusion {#streaming-performance}
- Utilisez `--tail` pour limiter le volume initial de journaux
- Appliquez des filtres `--grep` pour réduire la sortie
- Envisagez `--since` pour des requêtes bornées dans le temps

### Opérations multi-cibles {#multi-target-operations}
- `--parallel` améliore les performances pour plusieurs cibles
- La latence réseau affecte les performances des cibles SSH

### Fichiers journaux volumineux {#large-log-files}
- La diffusion continue (`-f`) est plus efficace que de grandes lectures par lots
- Le filtrage temporel (`--since`, `--until`) réduit le traitement
- Le filtrage grep s'effectue à la source lorsque c'est possible

## Gestion des erreurs {#error-handling}

Scénarios d'erreur courants et solutions :

### Cible introuvable {#target-not-found}
```bash
Error: Target 'containers.missing' not found
Solution: Check target configuration in .xec/config.yaml
```

### Fichier journal introuvable {#log-file-not-found}
```bash
Error: No such file: /var/log/missing.log
Solution: Verify log file path exists on target
```

### Permission refusée {#permission-denied}
```bash
Error: Permission denied: /var/log/secure
Solution: Ensure SSH user has read access to log files
```

### Conteneur arrêté {#container-not-running}
```bash
Error: Container 'app' is not running
Solution: Start container or check container name
```

## Considérations de sécurité {#security-considerations}

### Authentification SSH {#ssh-authentication}
- Utilisez l'authentification par clé SSH autant que possible
- Évitez l'authentification par mot de passe dans l'automatisation
- Configurez une vérification appropriée des clés d'hôte SSH

### Contenu des journaux {#log-content}
- Les données sensibles dans les journaux sont affichées telles quelles
- Utilisez `--grep` pour filtrer les informations sensibles si nécessaire
- Prévoyez des politiques de rotation et de rétention des journaux

### Accès aux fichiers {#file-access}
- Les utilisateurs SSH doivent disposer des droits de lecture sur les fichiers journaux
- Les journaux des conteneurs sont accessibles via le démon Docker
- Les journaux Kubernetes nécessitent les permissions RBAC appropriées

## Commandes associées {#related-commands}

- [on](on.md) - Exécuter des commandes sur des hôtes SSH
- [in](in.md) - Exécuter des commandes dans des conteneurs/pods
- [copy](copy.md) - Copier des fichiers entre cibles
- [forward](forward.md) - Redirection de ports

## Configuration {#configuration}

Définissez les valeurs par défaut de la commande dans `.xec/config.yaml` :

```yaml
commands:
  logs:
    tail: 100              # Default number of lines
    timestamps: true       # Always show timestamps
    color: true           # Enable colors by default
    follow: false         # Default to batch mode
    prefix: false         # Disable prefixes by default
    since: null           # No default time filter
    grep: null            # No default pattern filter
```

## Codes de sortie {#exit-codes}

- `0` - Succès
- `1` - Erreur générale (cible introuvable, fichier inaccessible)
- `2` - Arguments ou options invalides
- `3` - Erreur de configuration
- `4` - Erreur réseau/de connexion
- `5` - Erreur de traitement des journaux

## Conseils et bonnes pratiques {#tips-and-best-practices}

### Surveillance efficace des journaux {#efficient-log-monitoring}
```bash
# Monitor critical services
xec logs containers.critical -f --grep "ERROR|FATAL" --timestamps

# Track deployment progress
xec logs pods.app -f --since 5m --grep "deploy|start|ready"

# Debug application issues
xec logs hosts.api /var/log/app.log --grep "exception" --context 5
```

### Flux d'analyse des journaux {#log-analysis-workflows}
```bash
# Error trend analysis
xec logs containers.* --since 1d --grep "ERROR" --json | jq -r '.timestamp' | sort | uniq -c

# Performance monitoring
xec logs pods.database --grep "slow.*query" --context 2 --since 1h

# Security monitoring
xec logs hosts.* /var/log/auth.log --grep "failed.*login" --timestamps
```

### Intégration dans l'automatisation {#automation-integration}
```bash
# CI/CD log monitoring
xec logs pods.deployment -f --grep "DEPLOY" --json > deployment.log

# Health check automation
xec logs containers.healthcheck --tail 1 --grep "healthy" > /dev/null && echo "OK"

# Alert on errors
xec logs pods.critical --since 5m --grep "FATAL" && ./send-alert.sh
```
