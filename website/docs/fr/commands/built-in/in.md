---
title: "in"
description: "Exécuter des commandes dans des conteneurs Docker ou des pods Kubernetes"
slug: "/fr/docs/commands/built-in/in"
locale: "fr"
canonicalId: "commands/built-in/in"
canonicalSha256: "d24a224d44294ded"
---

# in {#in}

Exécuter des commandes à l'intérieur de conteneurs Docker ou de pods Kubernetes.

## Synopsis {#synopsis}

```bash
xec in [options] <target> [command...]
```

## Description {#description}

La commande `in` exécute des commandes, des scripts ou des tâches à l'intérieur de conteneurs Docker et de pods Kubernetes. Elle fournit une interface unifiée pour l'exécution en conteneur sur différents moteurs d'exécution de conteneurs.

## Arguments {#arguments}

- `<target>` - Conteneur ou pod cible (prend en charge les motifs)
- `[command...]` - Commande à exécuter (optionnel, ouvre un shell interactif par défaut)

### Motifs de cibles {#target-patterns}

- `containers.name` - Conteneur Docker spécifique
- `pods.name` - Pod Kubernetes spécifique
- `containers.*` - Tous les conteneurs Docker
- `pods.*` - Tous les pods Kubernetes
- `{containers.web,containers.api}` - Plusieurs cibles spécifiques

## Options {#options}

### Options communes {#common-options}

- `-o, --output <format>` - Format de sortie : `text` (par défaut), `json`, `yaml`, `csv`
- `-c, --config <path>` - Chemin vers le fichier de configuration

### Options générales {#general-options}

- `-p, --profile <profile>` - Profil de configuration à utiliser
- `-i, --interactive` - Mode interactif (attacher au conteneur)
- `--task <task>` - Exécuter une tâche configurée dans la cible
- `--repl` - Démarrer une session REPL avec $target disponible
- `-t, --timeout <duration>` - Délai maximal d'exécution de la commande (ex. `30s`, `5m`)
- `-e, --env <key=value>` - Variables d'environnement (utilisable plusieurs fois)
- `-d, --cwd <path>` - Répertoire de travail dans le conteneur
- `-u, --user <user>` - Utilisateur sous lequel exécuter la commande
- `--parallel` - Exécuter sur plusieurs cibles en parallèle
- `--max-concurrent <n>` - Nombre maximal d'exécutions simultanées (par défaut : 10)
- `--fail-fast` - Arrêter dès le premier échec en mode parallèle
- `--max-failures <n>` - Arrêter après `n` échecs, ou une part de la flotte (`20%`)
- `-v, --verbose` - Activer la sortie détaillée
- `-q, --quiet` - Supprimer la sortie
- `--dry-run` - Prévisualiser l'exécution sans la lancer

## Exemples {#examples}

### Exécution basique de commande {#basic-command-execution}

Exécuter des commandes simples dans des conteneurs :

```bash
# Execute in Docker container
xec in containers.app "ls -la"

# Execute in Kubernetes pod
xec in pods.webapp "date"

# Check running processes
xec in containers.db "ps aux"

# Run package manager commands
xec in containers.node "npm test"
```

### Shell interactif {#interactive-shell}

Démarrer des sessions de shell interactives :

```bash
# Interactive shell in container (default)
xec in containers.app

# Interactive shell with specific user
xec in -u root containers.web

# Interactive shell with custom working directory
xec in -d /app containers.api
```

### Exécution de script {#script-execution}

Exécuter des scripts avec le contexte du conteneur :

```bash
# Execute TypeScript script
xec in containers.app ./scripts/deploy.ts

# Execute JavaScript file
xec in pods.worker ./migrate.js

# Script with $target context available
xec in containers.test ./test-runner.js
```

### Exécution de tâche {#task-execution}

Exécuter des tâches configurées dans des conteneurs :

```bash
# Run test task
xec in containers.app --task test

# Run build task
xec in pods.builder --task build

# Run custom task
xec in containers.* --task migrate --parallel
```

### Mode REPL {#repl-mode}

Démarrer un REPL avec le contexte du conteneur :

```bash
# Start REPL with $target available
xec in containers.app --repl

# REPL for debugging
xec in pods.api --repl

# Access container filesystem in REPL
# > await $target`ls -la`
# > const config = await $target`cat /app/config.json`
```

### Exécution sur cibles multiples {#multiple-target-execution}

Exécuter sur plusieurs cibles :

```bash
# Run on all containers
xec in containers.* "date"

# Parallel execution
xec in containers.* "npm test" --parallel

# Specific containers
xec in {containers.web,containers.api} "health-check"
```

### Variables d'environnement {#environment-variables}

Définir des variables d'environnement pour l'exécution :

```bash
# Single environment variable
xec in containers.app -e NODE_ENV=production "npm start"

# Multiple environment variables
xec in pods.worker -e DB_HOST=localhost -e DB_PORT=5432 "./run.sh"

# Override container defaults
xec in containers.test -e DEBUG=true "pytest"

# Forward a variable from this environment, the way `docker run -e` does
xec in containers.app -e AWS_REGION "aws s3 ls"
```

#### Valeurs issues du magasin de secrets {#values-from-the-secret-store}

`secret://name` lit la valeur depuis le magasin de cette machine et la
transmet via l'environnement du processus distant :

```bash
xec secrets set pgpw            # prompts, or reads stdin when piped
xec in containers.app -e PGPASSWORD=secret://pgpw "psql -c '\\dt'"
```

La valeur n'apparaît jamais sur une ligne de commande — ni dans l'historique du
shell, ni dans un journal qui répète l'invocation, ni dans `ps` sur l'une ou
l'autre machine — et elle est enregistrée auprès du mécanisme de masquage
avant son transfert, afin d'être caviardée dans la sortie, les événements et
les messages d'erreur même si la commande l'affiche.

Une référence à une clé inexistante échoue avant que quoi que ce soit ne
s'exécute où que ce soit, en nommant la clé, plutôt qu'au milieu d'un
déploiement.

### Répertoire de travail {#working-directory}

Définir le répertoire de travail de la commande :

```bash
# Change to specific directory
xec in containers.app -d /app/src "npm test"

# Run from project root
xec in pods.builder -d /workspace "make build"

# Temporary directory
xec in containers.temp -d /tmp "./cleanup.sh"
```

### Contrôle du délai d'expiration {#timeout-control}

Définir des délais d'expiration pour l'exécution :

```bash
# 30 second timeout
xec in containers.app -t 30s "npm test"

# 5 minute timeout
xec in pods.migration -t 5m "./migrate.js"

# 1 hour timeout for long tasks
xec in containers.backup -t 1h "./backup.sh"
```

### Contexte utilisateur {#user-context}

Exécuter des commandes sous un utilisateur spécifique :

```bash
# Run as root
xec in -u root containers.app "apt-get update"

# Run as application user
xec in -u app containers.web "npm install"

# Run as numeric UID
xec in -u 1000 pods.worker "./script.sh"
```

## Types de cibles {#target-types}

### Conteneurs Docker {#docker-containers}

Exécuter dans des conteneurs Docker :

```bash
# Named container
xec in containers.myapp "ls"

# Container by ID
xec in containers.abc123 "date"

# All running containers
xec in containers.* "health-check" --parallel
```

### Pods Kubernetes {#kubernetes-pods}

Exécuter dans des pods Kubernetes :

```bash
# Pod in default namespace
xec in pods.webapp "kubectl version"

# Pod with specific container
xec in pods.multi-container "date"
# (uses container from config)

# All pods matching pattern
xec in pods.worker-* "./process.sh" --parallel
```

## Utilisation avancée {#advanced-usage}

### Exécution parallèle {#parallel-execution}

Exécuter des commandes simultanément sur plusieurs cibles :

```bash
# Test all services
xec in containers.* --task test --parallel

# Deploy to multiple pods
xec in pods.app-* "./deploy.sh" --parallel

# Collect logs from all containers
xec in containers.* "tail -n 100 /var/log/app.log" --parallel
```

### Chaînage de commandes {#command-chaining}

Chaîner plusieurs commandes :

```bash
# Multiple commands
xec in containers.app "cd /app && npm test && npm build"

# Pipe commands
xec in pods.processor "cat data.json | jq '.items[]' | wc -l"

# Conditional execution
xec in containers.db "pg_isready && psql -c 'SELECT 1'"
```

### Contexte de script {#script-context}

Les scripts ont accès au contexte du conteneur :

```javascript
// deploy.js
const output = await $target`npm run build`.text();
console.log(output);

await $target`cp -r dist/* /var/www/`;
```

### Tests interactifs {#interactive-testing}

Utiliser le mode interactif pour le débogage :

```bash
# Debug container issues
xec in -i containers.broken

# Inspect pod filesystem
xec in -i pods.debug

# Test connectivity
xec in -i containers.network
```

## Configuration {#configuration}

Configurer les valeurs par défaut dans `.xec/config.yaml` :

```yaml
targets:
  containers:
    app:
      type: docker
      container: my-app
      workdir: /app
      user: node
      shell: /bin/bash
    
  pods:
    worker:
      type: k8s
      namespace: production
      pod: worker-deployment-abc123
      container: worker  # For multi-container pods

commands:
  in:
    timeout: "1m"
    parallel: false
    env:
      - NODE_ENV=production
```

## Fonctionnalités propres à Docker {#docker-specific-features}

### Options de Docker Exec {#docker-exec-options}

La commande correspond à `docker exec` avec les options :

```bash
# Basic execution
xec in containers.app "ls"
# → docker exec app ls

# With user and workdir
xec in -u root -d /tmp containers.app "pwd"
# → docker exec -u root -w /tmp app pwd

# Interactive
xec in -i containers.app
# → docker exec -it app /bin/sh
```

### États des conteneurs {#container-states}

- Le conteneur doit être en cours d'exécution
- Utiliser le nom ou l'identifiant du conteneur
- Prend en charge la correspondance de motifs sur les noms

## Fonctionnalités propres à Kubernetes {#kubernetes-specific-features}

### Options de Kubectl Exec {#kubectl-exec-options}

La commande correspond à `kubectl exec` avec les options :

```bash
# Basic execution
xec in pods.webapp "ls"
# → kubectl exec webapp -- ls

# With namespace (from config)
xec in pods.webapp "date"
# → kubectl exec -n production webapp -- date

# Specific container in pod
xec in pods.multi "ps"
# → kubectl exec multi -c app -- ps
```

### Sélection de pod {#pod-selection}

- Le pod doit être à l'état `Running`
- Espace de noms issu de la configuration
- Sélection du conteneur pour les pods multiconteneurs

## Gestion des erreurs {#error-handling}

La commande gère les erreurs courantes :

- Conteneur/pod introuvable
- Conteneur non démarré
- Commande introuvable dans le conteneur
- Permission refusée
- Délai d'expiration dépassé

Utilisez `-v, --verbose` pour obtenir des informations d'erreur détaillées.

## Considérations de performance {#performance-considerations}

- Les commandes s'exécutent directement dans les conteneurs (sans surcoût SSH)
- Exécution parallèle pour plusieurs cibles
- Traitement en flux continu pour les sorties volumineuses
- Efficace pour les opérations par lots

## Notes de sécurité {#security-notes}

- Respecte les permissions utilisateur du conteneur
- Variables d'environnement non journalisées
- Les commandes sensibles doivent utiliser `--quiet`
- Mode interactif pour la saisie sécurisée

## Dépannage {#troubleshooting}

### Conteneur introuvable {#container-not-found}

```bash
# List available containers
docker ps

# Check configuration
xec inspect containers
```

### Pod non prêt {#pod-not-ready}

```bash
# Check pod status
kubectl get pods

# Wait for pod ready
kubectl wait --for=condition=ready pod/webapp
```

### Permission refusée {#permission-denied}

```bash
# Run as root
xec in -u root containers.app "chmod +x script.sh"

# Check container user
xec in containers.app "whoami"
```

## Commandes associées {#related-commands}

- [on](on.md) - Exécuter des commandes sur des hôtes SSH
- [run](run.md) - Exécuter des scripts et des tâches
- [logs](logs.md) - Consulter les journaux d'un conteneur ou d'un pod

## Sortie {#output}

stdout transporte la réponse ; stderr transporte tout ce qui concerne sa
production. Avec une seule cible, sa sortie stdout est transmise octet par
octet, si bien que `xec in app "cat /etc/hosts" > hosts` écrit le fichier et
rien d'autre. Avec plusieurs cibles, les sorties identiques sont regroupées
afin que celle qui diverge soit visible. Le flux stderr propre à une commande
atteint toujours stderr, sans nécessiter `--verbose`.

`-o json` remplace le tout par un document unique — de même structure que
celui produit par [on](on.md), afin qu'un script qui lit l'un puisse lire
l'autre.

## Codes de sortie {#exit-codes}

- `0` - Toutes les cibles ont réussi
- Le code de sortie propre de la commande, lorsqu'une seule cible a été
  exécutée et s'est terminée avec un code non nul — permettant d'utiliser
  `xec in app "test -f /etc/passwd"` dans un `if`
- `1` - Tout autre cas : une cible injoignable, un motif qui n'a rien
  sélectionné, ou plusieurs cibles en échec sans code unique à rapporter
