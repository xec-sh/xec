---
title: "Dépannage de la configuration"
description: "Guide de dépannage pour les problèmes courants de configuration Xec"
slug: "/fr/docs/configuration/advanced/troubleshooting"
locale: "fr"
canonicalId: "configuration/advanced/troubleshooting"
canonicalSha256: "5d08b023d11bd4e9"
---

# Dépannage de la configuration {#configuration-troubleshooting}

Ce guide vous aide à diagnostiquer et à résoudre les problèmes courants de configuration dans Xec. Chaque section couvre des problèmes spécifiques, leurs causes et leurs solutions.

## Outils de diagnostic {#diagnostic-tools}

### Débogage de la configuration {#configuration-debugging}

```bash
# Enable debug output — prints which config files are checked and loaded
XEC_DEBUG=true xec config view

# Validate the merged configuration
xec config validate

# Test configuration resolution for a single key
xec config get vars.database.host
```

### Diagnostics intégrés {#built-in-diagnostics}

```bash
# Check and fix configuration issues
xec config doctor

# Show all possible configuration options with defaults
xec config doctor --defaults
```

## Problèmes courants {#common-issues}

## Erreurs de syntaxe YAML {#yaml-syntax-errors}

### Problème : YAML invalide {#problem-invalid-yaml}

```yaml
# Error: Mapping values are not allowed here
tasks:
  deploy: echo "test"
    target: production  # Wrong indentation
```

### Solution {#solution}

```yaml
# Correct indentation
tasks:
  deploy:
    command: echo "test"
    target: production
```

### Conseils de débogage {#debugging-tips}

```bash
# Validate YAML syntax
yamllint .xec/config.yaml

# Use YAML validator
python -c "import yaml; yaml.safe_load(open('.xec/config.yaml'))"

# Common YAML issues:
# - Tabs instead of spaces
# - Inconsistent indentation
# - Missing colons
# - Unclosed quotes
```

## Problèmes de résolution de variables {#variable-resolution-issues}

### Problème : Variable non définie {#problem-undefined-variable}

```yaml
Error: Variable 'database.password' is not defined

tasks:
  connect:
    command: psql -p ${database.password}
```

### Solutions {#solutions}

#### 1. Définir la variable {#1-define-the-variable}

```yaml
vars:
  database:
    password: ${secrets.db_password}
```

#### 2. Fournir une valeur par défaut {#2-provide-default-value}

```yaml
tasks:
  connect:
    command: psql -p ${database.password:default_password}
```

#### 3. Vérifier le chemin de la variable {#3-check-variable-path}

```bash
# List all variables
xec config list --path vars

# Check specific variable
xec config get vars.database
```

### Problème : Référence circulaire de variable {#problem-circular-variable-reference}

```yaml
Error: Circular variable reference detected: a -> b -> c -> a

vars:
  a: ${b}
  b: ${c}
  c: ${a}
```

### Solution {#solution-1}

```yaml
# Break the circular dependency
vars:
  a: "initial_value"
  b: ${a}
  c: ${b}
```

## Problèmes de connexion aux cibles {#target-connection-issues}

### Problème : Échec de la connexion SSH {#problem-ssh-connection-failed}

```
Error: Failed to connect to hosts.production: Connection refused
```

### Étapes de diagnostic {#diagnostic-steps}

```bash
# Test connectivity by running a command on the target
xec on hosts.production "echo ok" --verbose

# Check SSH configuration
xec config get targets.hosts.production

# Manual SSH test
ssh -v user@host -p 22
```

### Solutions courantes {#common-solutions}

#### 1. Vérifier la configuration SSH {#1-check-ssh-configuration}

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      port: 22  # Ensure correct port
      username: deploy  # Verify username
      privateKey: ~/.ssh/id_rsa  # Check key path
```

#### 2. Corriger les permissions des clés {#2-fix-key-permissions}

```bash
# SSH keys must have correct permissions
chmod 600 ~/.ssh/id_rsa
chmod 644 ~/.ssh/id_rsa.pub
chmod 700 ~/.ssh
```

#### 3. Ajouter l'hôte aux hôtes connus {#3-add-host-to-known-hosts}

```bash
# Add host key
ssh-keyscan -H prod.example.com >> ~/.ssh/known_hosts
```

### Problème : Échec de la connexion Docker {#problem-docker-connection-failed}

```
Error: Cannot connect to Docker daemon
```

### Solutions {#solutions-1}

#### 1. Vérifier le service Docker {#1-check-docker-service}

```bash
# Ensure Docker is running
docker info

# Start Docker if needed
sudo systemctl start docker  # Linux
open -a Docker  # macOS
```

#### 2. Configurer le socket Docker {#2-configure-docker-socket}

```yaml
targets:
  containers:
    app:
      socketPath: /var/run/docker.sock  # Default
      # Or for remote Docker
      dockerHost: tcp://docker-host:2376
```

### Problème : Échec de la connexion Kubernetes {#problem-kubernetes-connection-failed}

```
Error: Unable to connect to kubernetes cluster
```

### Solutions {#solutions-2}

#### 1. Vérifier le kubeconfig {#1-check-kubeconfig}

```bash
# Verify kubeconfig
kubectl config view
kubectl cluster-info
```

#### 2. Configurer le contexte {#2-configure-context}

```yaml
targets:
  pods:
    app:
      kubeconfig: ~/.kube/config
      context: production-cluster
      namespace: default
```

## Problèmes d'exécution de tâches {#task-execution-issues}

### Problème : Tâche introuvable {#problem-task-not-found}

```
Error: Task 'deploy' not found
```

### Solutions {#solutions-3}

```bash
# List available tasks
xec config tasks list

# Check task definition
xec config get tasks.deploy
```

### Problème : Paramètres de tâche manquants {#problem-task-parameters-missing}

```
Error: Required parameter 'version' not provided
```

### Solution {#solution-2}

```bash
# Provide parameter
xec run deploy --param version=1.2.3
# or, when running the task by name:
xec deploy --version 1.2.3
```

```yaml
# Or set a default in the task definition
tasks:
  deploy:
    params:
      - name: version
        default: "latest"
```

### Problème : Échec d'une étape de tâche {#problem-task-step-failed}

```
Error: Step 'build' failed with exit code 1
```

### Étapes de débogage {#debugging-steps}

```bash
# Run task with debug output
XEC_DEBUG=true xec run deploy

# Increase verbosity
xec run deploy --verbose
```

## Problèmes de profils {#profile-issues}

### Problème : Profil introuvable {#problem-profile-not-found}

```
Error: Profile 'production' not found
```

### Solutions {#solutions-4}

```bash
# List profile definitions
xec config list --path profiles

# Check a specific profile
xec config get profiles.production
```

### Problème : Erreur d'héritage de profil {#problem-profile-inheritance-error}

```
Error: Cannot extend profile 'base': not found
```

### Solution {#solution-3}

```yaml
# Ensure base profile exists
profiles:
  base:
    vars:
      environment: base
  
  production:
    extends: base  # Now valid
    vars:
      environment: production
```

## Problèmes de variables d'environnement {#environment-variable-issues}

### Problème : Variable d'environnement non définie {#problem-environment-variable-not-set}

```
Error: Environment variable 'API_KEY' is required but not set
```

### Solutions {#solutions-5}

#### 1. Définir la variable d'environnement {#1-set-environment-variable}

```bash
export API_KEY="your-api-key"
xec run deploy
```

#### 2. Utiliser un fichier .env {#2-use-env-file}

```bash
# .env
API_KEY=your-api-key

# Load environment
source .env && xec run deploy
```

#### 3. Fournir une valeur par défaut {#3-provide-default}

```yaml
# Default values use a plain colon: everything after ':' is the default
vars:
  apiKey: ${env.API_KEY:development-key}
```

## Problèmes de permissions {#permission-issues}

### Problème : Permission refusée {#problem-permission-denied}

```
Error: Permission denied: /var/log/app.log
```

### Solutions {#solutions-6}

#### 1. Utiliser sudo {#1-use-sudo}

```yaml
targets:
  hosts:
    server:
      sudo:
        enabled: true
        password: ${secrets.sudo_password}
```

#### 2. Corriger les permissions de fichiers {#2-fix-file-permissions}

```bash
# Change ownership
sudo chown $(whoami) /var/log/app.log

# Change permissions
chmod 644 /var/log/app.log
```

#### 3. Exécuter sous un autre utilisateur {#3-run-as-different-user}

```yaml
targets:
  containers:
    app:
      user: root  # Or appropriate user
```

## Problèmes de gestion des secrets {#secret-management-issues}

### Problème : Secret introuvable {#problem-secret-not-found}

```
Error: Secret 'database_password' not found
```

### Solutions {#solutions-7}

#### 1. Ajouter le secret {#1-add-secret}

```bash
# Add secret to local store
xec secrets set database_password

# Or, with the env provider, set the variable (default prefix SECRET_)
export SECRET_DATABASE_PASSWORD="password"
```

#### 2. Configurer le fournisseur de secrets {#2-configure-secret-provider}

Les fournisseurs pris en charge sont `local` (stockage de fichier chiffré, par défaut), `env` (variables d'environnement) et `git` (fichier chiffré dans le dépôt) :

```yaml
secrets:
  provider: env
  config:
    prefix: SECRET_
```

## Problèmes de performance {#performance-issues}

### Problème : Chargement lent de la configuration {#problem-slow-configuration-loading}

### Solutions {#solutions-8}

#### 1. Éviter les substitutions de commandes coûteuses {#1-avoid-expensive-command-substitutions}

Chaque référence `${cmd:...}` exécute une commande shell au chargement de la configuration. Gardez ces commandes rapides ou remplacez-les par des valeurs statiques ou des variables d'environnement :

```yaml
vars:
  # Runs on every load — keep it cheap
  git_sha: ${cmd:git rev-parse --short HEAD}
```

#### 2. Activer la journalisation de débogage pour identifier le goulot d'étranglement {#2-enable-debug-logging-to-find-the-bottleneck}

```bash
# Shows which files are checked and loaded
XEC_DEBUG=true xec config view
```

### Problème : Pool de connexions épuisé {#problem-connection-pool-exhausted}

```
Error: Connection pool exhausted for hosts.production
```

### Solution {#solution-4}

```yaml
targets:
  hosts:
    production:
      connectionPool:
        min: 2
        max: 20  # Increase max connections
        idleTimeout: 300000
```

## Erreurs de validation {#validation-errors}

### Problème : Échec de la validation du schéma {#problem-schema-validation-failed}

```
Error: Configuration does not match schema: version is required
```

### Solution {#solution-5}

```yaml
# Add required fields
version: "1.0"  # Required
name: myapp     # Optional but recommended
```

### Problème : Incompatibilité de type {#problem-type-mismatch}

```
Error: Expected number for 'timeout', got string
```

### Solution {#solution-6}

```yaml
# Use correct types
timeout: 30000      # Number (milliseconds)
# Not: timeout: "30000"  # String
```

## Problèmes d'import et de modules {#import-and-module-issues}

### Problème : Fichier importé introuvable {#problem-import-file-not-found}

```
Error: Cannot import 'profiles/production.yaml': File not found
```

### Solutions {#solutions-9}

```bash
# Check file exists
ls -la .xec/profiles/

# Create missing file
touch .xec/profiles/production.yaml

# Use correct path
$import:
  - ./profiles/production.yaml  # Relative to config file
```

## Stratégies de débogage {#debugging-strategies}

### 1. Tests incrémentaux {#1-incremental-testing}

```bash
# Test configuration step by step
xec config validate            # Basic validation
xec on hosts.production "echo ok"  # Test connectivity
xec run simple-task            # Test simple task
```

### 2. Tests en isolation {#2-isolation-testing}

```bash
# Point Xec at a minimal test configuration
XEC_CONFIG=test-config.yaml xec run test
```

### 3. Sortie détaillée {#3-verbose-output}

```bash
# Maximum verbosity
XEC_DEBUG=true xec run deploy --verbose

# Log to file
XEC_DEBUG=true xec run deploy 2>&1 | tee debug.log
```

### 4. Inspection de la configuration {#4-configuration-inspection}

```bash
# Show resolved configuration
xec config view

# Show specific sections
xec config targets list
xec config tasks list
xec config vars list

# Export configuration as JSON
xec config list --json > config-snapshot.json
```

## Procédures de reprise {#recovery-procedures}

### Sauvegarde de la configuration {#configuration-backup}

```bash
# Backup configuration
cp -r .xec .xec.backup

# Version control
git add .xec/
git commit -m "Configuration backup"
```

### Réinitialisation de la configuration {#reset-configuration}

```bash
# Restore from backup or version control
cp -r .xec.backup .xec
git checkout -- .xec/

# Regenerate a fresh project configuration
xec new project
```

## Obtenir de l'aide {#getting-help}

### Aide intégrée {#built-in-help}

```bash
# General help
xec --help

# Command-specific help
xec config --help
xec run --help
```

### Ressources d'assistance {#support-resources}

1. **Documentation** : [Documentation de Xec](../../introduction/index.md)
2. **Tickets GitHub** : https://github.com/xec-sh/xec/issues

### Signaler un problème {#reporting-issues}

Lors du signalement d'un problème, incluez :

```bash
# Configuration health check
xec config doctor > doctor-output.txt

# Debug log
XEC_DEBUG=true xec [command] --verbose 2>&1 > debug.log

# Error message
# Include full error message and stack trace
```

## Conseils de prévention {#prevention-tips}

### 1. Utiliser le contrôle de version {#1-use-version-control}

```bash
git add .xec/
git commit -m "Working configuration"
```

### 2. Tester les modifications {#2-test-changes}

```bash
# Test before applying
xec config validate
```

### 3. Documenter les modifications {#3-document-changes}

```yaml
# Add comments explaining configuration
vars:
  # Production API endpoint (updated 2024-01-15)
  apiUrl: https://api.example.com
```

### 4. Utiliser des profils {#4-use-profiles}

```yaml
# Separate environments
profiles:
  development:  # Safe testing
  production:   # Stable configuration
```

### 5. Surveiller la configuration {#5-monitor-configuration}

```bash
# Validate regularly (e.g. in CI or a cron job)
xec config validate

# Detect configuration drift against version control
git diff .xec/
```

## Étapes suivantes {#next-steps}

- [Validation](./validation.md) - Validation de la configuration
- [Bonnes pratiques](./best-practices.md) - Éviter les problèmes courants

## Voir aussi {#see-also}

- [Présentation de la configuration](../overview.md) - Bases de la configuration
- [Problèmes connus](https://github.com/xec-sh/xec/issues) - Tickets GitHub
