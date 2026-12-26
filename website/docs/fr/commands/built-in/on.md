---
title: "on"
description: "Exécuter des commandes sur des hôtes SSH"
slug: "/fr/docs/commands/built-in/on"
locale: "fr"
canonicalId: "commands/built-in/on"
canonicalSha256: "aaf4263dad12af43"
---

# on {#on}

Exécutez des commandes sur des hôtes SSH.

## Synopsis {#synopsis}

```bash
xec on [options] <hosts> [command...]
```

## Description {#description}

La commande `on` exécute des commandes, des scripts ou des tâches sur des hôtes SSH distants. Elle fournit une exécution SSH unifiée prenant en charge les opérations parallèles, le filtrage par motif et les connexions SSH directes.

## Arguments {#arguments}

- `<hosts>` - Spécification d'hôte SSH (motifs pris en charge)
- `[command...]` - Commande à exécuter (facultatif pour les modes REPL/interactif)

### Spécification d'hôte {#host-specification}

Les hôtes peuvent être spécifiés sous la forme :
- `hosts.name` - Hôte SSH configuré
- `hosts.*` - Tous les hôtes SSH configurés
- `hosts.web-*` - Filtrage par motif
- `{hosts.web1,hosts.web2}` - Plusieurs hôtes spécifiques
- `user@hostname` - Connexion SSH directe
- `hostname` - Connexion directe (utilise l'utilisateur courant)

## Options {#options}

### Options communes {#common-options}

- `-o, --output <format>` - Format de sortie : `text` (par défaut), `json`, `yaml`, `csv`
- `-c, --config <path>` - Chemin vers le fichier de configuration

### Options générales {#general-options}

- `-p, --profile <profile>` - Profil de configuration à utiliser
- `-i, --interactive` - Mode interactif pour sélectionner les hôtes et les options
- `--task <task>` - Exécuter une tâche configurée sur les hôtes
- `--repl` - Démarrer une session REPL avec $target disponible
- `-t, --timeout <duration>` - Délai d'expiration de la commande (p. ex., 30s, 5m)
- `-e, --env <key=value>` - Variables d'environnement (utilisable plusieurs fois)
- `-d, --cwd <path>` - Répertoire de travail sur l'hôte distant
- `-u, --user <user>` - Utilisateur sous lequel exécuter la commande (remplace la configuration)
- `--parallel` - Exécuter sur plusieurs hôtes en parallèle
- `--max-concurrent <n>` - Nombre maximal d'exécutions simultanées (par défaut : 10)
- `--fail-fast` - Arrêter au premier échec en mode parallèle
- `--max-failures <n>` - Arrêter après `n` échecs ou une proportion du parc (`20%`)
- `-v, --verbose` - Activer la sortie détaillée
- `-q, --quiet` - Supprimer la sortie
- `--dry-run` - Prévisualiser l'exécution sans la lancer

## Exemples {#examples}

### Exécution de commandes simples {#basic-command-execution}

Exécutez des commandes simples sur des hôtes SSH :

```bash
# Single host
xec on hosts.web-1 "uptime"

# Multiple hosts with pattern
xec on hosts.web-* "df -h"

# All SSH hosts
xec on hosts.* "date"

# Direct SSH connection
xec on deploy@server.com "ls -la"
```

### Exécution parallèle {#parallel-execution}

Exécutez des commandes sur plusieurs hôtes simultanément :

```bash
# Check service status on all web servers
xec on hosts.web-* "systemctl status nginx" --parallel

# Deploy to multiple servers
xec on hosts.app-* "./deploy.sh" --parallel --max-concurrent 5

# Stop on first failure
xec on hosts.* "npm test" --parallel --fail-fast

# Or tolerate a few: stop once a fifth of the fleet has failed
xec on hosts.* "./deploy.sh" --parallel --max-failures 20%
```

Les sorties identiques sont regroupées afin que la machine qui diverge soit celle que vous voyez immédiatement plutôt que celle que vous devez chercher :

```console
$ xec on hosts.web-* "cat /etc/os-release | head -1" --parallel
web-1, web-2, web-4, web-5
  PRETTY_NAME="Ubuntu 24.04.1 LTS"
web-3
  PRETTY_NAME="Ubuntu 22.04.5 LTS"
✓ 5/5 in 1.2s
```

Les deux limites empêchent de nouveaux hôtes de *démarrer*. Les hôtes déjà en cours d'exécution peuvent terminer, de sorte que leurs résultats sont signalés plutôt que perdus, et chaque hôte qui n'a jamais démarré est nommé.

### Exécution de scripts {#script-execution}

Exécutez des scripts avec un contexte SSH :

```bash
# Execute TypeScript script
xec on hosts.db-master ./scripts/backup.ts

# Execute JavaScript file
xec on hosts.worker ./migrate.js

# Script with $target context
xec on hosts.app ./deploy-script.js
```

### Exécution de tâches {#task-execution}

Exécutez des tâches configurées sur des hôtes :

```bash
# Run deploy task
xec on hosts.production --task deploy

# Run backup task on all databases
xec on hosts.db-* --task backup --parallel

# Run health check task
xec on hosts.* --task health-check
```

### Mode REPL {#repl-mode}

Démarrez le REPL avec un contexte SSH :

```bash
# Start REPL for single host
xec on hosts.dev --repl

# Access host in REPL
# > await $target`ls -la`
# > const mem = await $target`free -m`
```

### Mode interactif {#interactive-mode}

Utilisez des invites interactives pour la configuration :

```bash
# Interactive host selection and execution
xec on --interactive

# Prompts for:
# - Host selection (single/multiple)
# - Execution type (command/script/task/REPL)
# - Execution options (parallel, timeout, etc.)
```

### Variables d'environnement {#environment-variables}

Définissez des variables d'environnement pour l'exécution distante :

```bash
# Single variable
xec on hosts.app -e NODE_ENV=production "node server.js"

# Multiple variables
xec on hosts.worker -e DB_HOST=localhost -e DB_PORT=5432 "./process.sh"

# Override PATH
xec on hosts.build -e PATH=/custom/bin:$PATH "which node"
```

### Répertoire de travail {#working-directory}

Définissez le répertoire de travail distant :

```bash
# Change to specific directory
xec on hosts.app -d /var/www/html "git pull"

# Run from user home
xec on hosts.backup -d ~ "./backup.sh"

# Temporary directory
xec on hosts.temp -d /tmp "rm -rf old-files-*"
```

### Contrôle du délai d'expiration {#timeout-control}

Définissez des délais d'expiration d'exécution :

```bash
# 30 second timeout
xec on hosts.test -t 30s "npm test"

# 5 minute timeout for longer operations
xec on hosts.build -t 5m "make all"

# 1 hour for backup operations
xec on hosts.backup -t 1h "./full-backup.sh"
```

### Remplacement d'utilisateur {#user-override}

Exécutez sous un autre utilisateur :

```bash
# Run as root
xec on hosts.app -u root "apt-get update"

# Run as deploy user
xec on hosts.production -u deploy "./deploy.sh"

# Override configured user
xec on hosts.db -u postgres "psql -c 'SELECT version()'"
```

## Utilisation avancée {#advanced-usage}

### Filtrage par motif {#pattern-matching}

Utilisez des motifs pour sélectionner plusieurs hôtes :

```bash
# Wildcard matching
xec on hosts.web-* "nginx -t"

# Brace expansion
xec on {hosts.web1,hosts.web2,hosts.db1} "uptime"

# All hosts
xec on hosts.* "uname -a"

# Complex patterns
xec on "hosts.{prod,staging}-web-*" "systemctl status"
```

### Connexions SSH directes {#direct-ssh-connections}

Connectez-vous à des hôtes absents de la configuration :

```bash
# User@host format
xec on admin@192.168.1.100 "ls -la"

# Hostname only (uses current user)
xec on example.com "date"

# Multiple direct connections
xec on user@host1,user@host2 "uptime" --parallel
```

### Contrôle de l'exécution parallèle {#parallel-execution-control}

Affinez l'exécution parallèle :

```bash
# Limited concurrency
xec on hosts.* "heavy-task.sh" --parallel --max-concurrent 3

# Fail fast on error
xec on hosts.prod-* "test.sh" --parallel --fail-fast

# Progress reporting
xec on hosts.* "backup.sh" --parallel -v
```

### Enchaînement de commandes {#command-chaining}

Exécutez plusieurs commandes :

```bash
# Sequential commands
xec on hosts.app "cd /app && git pull && npm install && npm run build"

# Conditional execution
xec on hosts.db "pg_isready && pg_dump mydb > backup.sql"

# Pipe operations
xec on hosts.log "tail -f /var/log/app.log | grep ERROR"
```

### Contexte de script {#script-context}

Les scripts ont accès au contexte SSH :

```javascript
// deploy.js
const hostname = await $target`hostname`.text();
console.log(`Deploying to ${hostname}`);

await $target`cd /app && git pull`;
await $target`npm install`;
await $target`npm run build`;
```

## Configuration {#configuration}

Configurez les hôtes SSH dans `.xec/config.yaml` :

```yaml
targets:
  hosts:
    web-1:
      type: ssh
      host: 192.168.1.10
      username: deploy
      port: 22
      privateKey: ~/.ssh/id_rsa
    
    db-master:
      type: ssh
      host: db.example.com
      username: admin
      password: $SSH_PASSWORD  # From environment
      
    bastion:
      type: ssh
      host: bastion.example.com
      username: jump
      # SSH config for ProxyJump handled

commands:
  on:
    parallel: true
    maxConcurrent: 10
    timeout: "1m"
```

## Fonctionnalités SSH {#ssh-features}

### Options de connexion {#connection-options}

La commande respecte la configuration SSH :

```bash
# Uses SSH config file
xec on hosts.configured "date"

# Direct connection with defaults
xec on new-host.com "uptime"

# Connection pooling for efficiency
xec on hosts.* "quick-check" --parallel
```

### Authentification {#authentication}

Prend en charge plusieurs méthodes d'authentification :
- Clés SSH (méthode privilégiée)
- Agent SSH
- Authentification par mot de passe
- `ProxyJump` de la configuration SSH

### Pool de connexions {#connection-pooling}

Les connexions sont mises en pool pour plus d'efficacité :
- Réutilise les connexions existantes
- Les commandes parallèles partagent les connexions
- Nettoyage automatique à la sortie

## Gestion des erreurs {#error-handling}

La commande gère proprement les erreurs SSH :

- Connexion refusée
- Échec d'authentification
- Hôte injoignable
- Commande introuvable
- Permission refusée
- Délai d'expiration dépassé

Utilisez `-v, --verbose` pour obtenir des informations détaillées sur les erreurs.

## Considérations de performance {#performance-considerations}

- Le pool de connexions réduit la surcharge
- Exécution parallèle sur plusieurs hôtes
- Flux continu pour les sorties volumineuses
- Efficace pour les opérations par lots

## Notes de sécurité {#security-notes}

- Clés SSH privilégiées par rapport aux mots de passe
- Mots de passe lus depuis les variables d'environnement
- Données sensibles non journalisées
- Respecte le fichier SSH `known_hosts`

## Dépannage {#troubleshooting}

### Problèmes de connexion {#connection-issues}

```bash
# Test SSH connection
ssh -v user@host

# Check SSH config
cat ~/.ssh/config

# Verify host key
ssh-keyscan hostname
```

### Problèmes d'authentification {#authentication-problems}

```bash
# Check SSH agent
ssh-add -l

# Test with specific key
xec on hosts.server "date"
# Check config for correct key path
```

### Problèmes de délai d'expiration {#timeout-issues}

```bash
# Increase timeout for slow connections
xec on hosts.remote -t 5m "long-running-task"

# Check network latency
ping hostname
```

## Commandes associées {#related-commands}

- [in](in.md) - Exécuter dans des conteneurs/pods
- [run](run.md) - Exécuter des scripts et des tâches
- [forward](forward.md) - Redirection de port SSH

## Sortie {#output}

stdout transporte la réponse ; stderr transporte tout ce qui concerne sa production. La progression, les avertissements, les échecs par hôte et le décompte final sont tous des diagnostics ; ainsi, `xec on web-1 "cat /etc/hosts" > hosts` écrit le fichier et rien d'autre.

Avec un seul hôte, son stdout est transmis octet pour octet — sans rognage ni préfixe. Avec plusieurs hôtes, la sortie est regroupée comme indiqué ci-dessus, et le rapport regroupé constitue lui-même la réponse ; il est donc envoyé sur stdout.

Le propre stderr d'une commande atteint toujours stderr. Cela ne nécessite pas `--verbose`.

`-o json` remplace le tout par un seul document :

```json
{
  "command": "uptime",
  "ok": false,
  "total": 3,
  "succeeded": 2,
  "failed": 1,
  "durationMs": 812,
  "targets": [
    { "target": "web-1", "ok": true, "exitCode": 0, "stdout": "…", "stderr": "", "durationMs": 210 }
  ],
  "skipped": []
}
```

Chaque champ est toujours présent, y compris ceux qui sont vides.

## Codes de sortie {#exit-codes}

- `0` - Chaque hôte a réussi
- Le code de sortie propre de la commande, lorsqu'un seul hôte a été exécuté et s'est terminé avec un code non nul — ainsi `xec on web-1 "test -f /etc/nginx.conf"` peut être utilisé dans un `if`
- `1` - Tout autre cas : un hôte injoignable, un motif qui n'a correspondu à rien, ou plusieurs hôtes en échec sans code unique à rapporter
