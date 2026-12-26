---
title: "Risoluzione dei problemi di configurazione"
description: "Guida alla risoluzione dei problemi più comuni di configurazione in Xec"
slug: "/it/docs/configuration/advanced/troubleshooting"
locale: "it"
canonicalId: "configuration/advanced/troubleshooting"
canonicalSha256: "5d08b023d11bd4e9"
---

# Risoluzione dei problemi di configurazione {#configuration-troubleshooting}

Questa guida ti aiuta a diagnosticare e risolvere i problemi di configurazione più comuni in Xec. Ogni sezione tratta problemi specifici, le relative cause e le soluzioni.

## Strumenti di diagnostica {#diagnostic-tools}

### Debug della configurazione {#configuration-debugging}

```bash
# Enable debug output — prints which config files are checked and loaded
XEC_DEBUG=true xec config view

# Validate the merged configuration
xec config validate

# Test configuration resolution for a single key
xec config get vars.database.host
```

### Diagnostica integrata {#built-in-diagnostics}

```bash
# Check and fix configuration issues
xec config doctor

# Show all possible configuration options with defaults
xec config doctor --defaults
```

## Problemi comuni {#common-issues}

## Errori di sintassi YAML {#yaml-syntax-errors}

### Problema: YAML non valido {#problem-invalid-yaml}

```yaml
# Error: Mapping values are not allowed here
tasks:
  deploy: echo "test"
    target: production  # Wrong indentation
```

### Soluzione {#solution}

```yaml
# Correct indentation
tasks:
  deploy:
    command: echo "test"
    target: production
```

### Suggerimenti per il debug {#debugging-tips}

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

## Problemi di risoluzione delle variabili {#variable-resolution-issues}

### Problema: Variabile non definita {#problem-undefined-variable}

```yaml
Error: Variable 'database.password' is not defined

tasks:
  connect:
    command: psql -p ${database.password}
```

### Soluzioni {#solutions}

#### 1. Definisci la variabile {#1-define-the-variable}

```yaml
vars:
  database:
    password: ${secrets.db_password}
```

#### 2. Fornisci un valore predefinito {#2-provide-default-value}

```yaml
tasks:
  connect:
    command: psql -p ${database.password:default_password}
```

#### 3. Controlla il percorso della variabile {#3-check-variable-path}

```bash
# List all variables
xec config list --path vars

# Check specific variable
xec config get vars.database
```

### Problema: Riferimento circolare tra variabili {#problem-circular-variable-reference}

```yaml
Error: Circular variable reference detected: a -> b -> c -> a

vars:
  a: ${b}
  b: ${c}
  c: ${a}
```

### Soluzione {#solution-1}

```yaml
# Break the circular dependency
vars:
  a: "initial_value"
  b: ${a}
  c: ${b}
```

## Problemi di connessione ai target {#target-connection-issues}

### Problema: Connessione SSH non riuscita {#problem-ssh-connection-failed}

```
Error: Failed to connect to hosts.production: Connection refused
```

### Passaggi di diagnostica {#diagnostic-steps}

```bash
# Test connectivity by running a command on the target
xec on hosts.production "echo ok" --verbose

# Check SSH configuration
xec config get targets.hosts.production

# Manual SSH test
ssh -v user@host -p 22
```

### Soluzioni comuni {#common-solutions}

#### 1. Controlla la configurazione SSH {#1-check-ssh-configuration}

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      port: 22  # Ensure correct port
      username: deploy  # Verify username
      privateKey: ~/.ssh/id_rsa  # Check key path
```

#### 2. Correggi i permessi della chiave {#2-fix-key-permissions}

```bash
# SSH keys must have correct permissions
chmod 600 ~/.ssh/id_rsa
chmod 644 ~/.ssh/id_rsa.pub
chmod 700 ~/.ssh
```

#### 3. Aggiungi l'host ai Known Hosts {#3-add-host-to-known-hosts}

```bash
# Add host key
ssh-keyscan -H prod.example.com >> ~/.ssh/known_hosts
```

### Problema: Connessione Docker non riuscita {#problem-docker-connection-failed}

```
Error: Cannot connect to Docker daemon
```

### Soluzioni {#solutions-1}

#### 1. Controlla il servizio Docker {#1-check-docker-service}

```bash
# Ensure Docker is running
docker info

# Start Docker if needed
sudo systemctl start docker  # Linux
open -a Docker  # macOS
```

#### 2. Configura il socket Docker {#2-configure-docker-socket}

```yaml
targets:
  containers:
    app:
      socketPath: /var/run/docker.sock  # Default
      # Or for remote Docker
      dockerHost: tcp://docker-host:2376
```

### Problema: Connessione Kubernetes non riuscita {#problem-kubernetes-connection-failed}

```
Error: Unable to connect to kubernetes cluster
```

### Soluzioni {#solutions-2}

#### 1. Controlla Kubeconfig {#1-check-kubeconfig}

```bash
# Verify kubeconfig
kubectl config view
kubectl cluster-info
```

#### 2. Configura il contesto {#2-configure-context}

```yaml
targets:
  pods:
    app:
      kubeconfig: ~/.kube/config
      context: production-cluster
      namespace: default
```

## Problemi di esecuzione dei task {#task-execution-issues}

### Problema: Task non trovato {#problem-task-not-found}

```
Error: Task 'deploy' not found
```

### Soluzioni {#solutions-3}

```bash
# List available tasks
xec config tasks list

# Check task definition
xec config get tasks.deploy
```

### Problema: Parametri del task mancanti {#problem-task-parameters-missing}

```
Error: Required parameter 'version' not provided
```

### Soluzione {#solution-2}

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

### Problema: Passaggio del task non riuscito {#problem-task-step-failed}

```
Error: Step 'build' failed with exit code 1
```

### Passaggi di debug {#debugging-steps}

```bash
# Run task with debug output
XEC_DEBUG=true xec run deploy

# Increase verbosity
xec run deploy --verbose
```

## Problemi con i profili {#profile-issues}

### Problema: Profilo non trovato {#problem-profile-not-found}

```
Error: Profile 'production' not found
```

### Soluzioni {#solutions-4}

```bash
# List profile definitions
xec config list --path profiles

# Check a specific profile
xec config get profiles.production
```

### Problema: Errore di ereditarietà del profilo {#problem-profile-inheritance-error}

```
Error: Cannot extend profile 'base': not found
```

### Soluzione {#solution-3}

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

## Problemi con le variabili d'ambiente {#environment-variable-issues}

### Problema: Variabile d'ambiente non impostata {#problem-environment-variable-not-set}

```
Error: Environment variable 'API_KEY' is required but not set
```

### Soluzioni {#solutions-5}

#### 1. Imposta la variabile d'ambiente {#1-set-environment-variable}

```bash
export API_KEY="your-api-key"
xec run deploy
```

#### 2. Usa il file .env {#2-use-env-file}

```bash
# .env
API_KEY=your-api-key

# Load environment
source .env && xec run deploy
```

#### 3. Fornisci un valore predefinito {#3-provide-default}

```yaml
# Default values use a plain colon: everything after ':' is the default
vars:
  apiKey: ${env.API_KEY:development-key}
```

## Problemi di permessi {#permission-issues}

### Problema: Permesso negato {#problem-permission-denied}

```
Error: Permission denied: /var/log/app.log
```

### Soluzioni {#solutions-6}

#### 1. Usa Sudo {#1-use-sudo}

```yaml
targets:
  hosts:
    server:
      sudo:
        enabled: true
        password: ${secrets.sudo_password}
```

#### 2. Correggi i permessi dei file {#2-fix-file-permissions}

```bash
# Change ownership
sudo chown $(whoami) /var/log/app.log

# Change permissions
chmod 644 /var/log/app.log
```

#### 3. Esegui con un utente diverso {#3-run-as-different-user}

```yaml
targets:
  containers:
    app:
      user: root  # Or appropriate user
```

## Problemi nella gestione dei segreti {#secret-management-issues}

### Problema: Segreto non trovato {#problem-secret-not-found}

```
Error: Secret 'database_password' not found
```

### Soluzioni {#solutions-7}

#### 1. Aggiungi il segreto {#1-add-secret}

```bash
# Add secret to local store
xec secrets set database_password

# Or, with the env provider, set the variable (default prefix SECRET_)
export SECRET_DATABASE_PASSWORD="password"
```

#### 2. Configura il provider di segreti {#2-configure-secret-provider}

I provider supportati sono `local` (archiviazione su file crittografati, predefinito), `env` (variabili d'ambiente) e `git` (file crittografato nel repository):

```yaml
secrets:
  provider: env
  config:
    prefix: SECRET_
```

## Problemi di prestazioni {#performance-issues}

### Problema: Caricamento lento della configurazione {#problem-slow-configuration-loading}

### Soluzioni {#solutions-8}

#### 1. Evita sostituzioni di comandi costose {#1-avoid-expensive-command-substitutions}

Ogni riferimento `${cmd:...}` esegue un comando shell al momento del caricamento della configurazione. Mantieni questi comandi rapidi oppure sostituiscili con valori statici o variabili d'ambiente:

```yaml
vars:
  # Runs on every load — keep it cheap
  git_sha: ${cmd:git rev-parse --short HEAD}
```

#### 2. Abilita il logging di debug per individuare il collo di bottiglia {#2-enable-debug-logging-to-find-the-bottleneck}

```bash
# Shows which files are checked and loaded
XEC_DEBUG=true xec config view
```

### Problema: Pool di connessioni esaurito {#problem-connection-pool-exhausted}

```
Error: Connection pool exhausted for hosts.production
```

### Soluzione {#solution-4}

```yaml
targets:
  hosts:
    production:
      connectionPool:
        min: 2
        max: 20  # Increase max connections
        idleTimeout: 300000
```

## Errori di validazione {#validation-errors}

### Problema: Validazione dello schema non riuscita {#problem-schema-validation-failed}

```
Error: Configuration does not match schema: version is required
```

### Soluzione {#solution-5}

```yaml
# Add required fields
version: "1.0"  # Required
name: myapp     # Optional but recommended
```

### Problema: Mancata corrispondenza dei tipi {#problem-type-mismatch}

```
Error: Expected number for 'timeout', got string
```

### Soluzione {#solution-6}

```yaml
# Use correct types
timeout: 30000      # Number (milliseconds)
# Not: timeout: "30000"  # String
```

## Problemi con importazioni e moduli {#import-and-module-issues}

### Problema: File importato non trovato {#problem-import-file-not-found}

```
Error: Cannot import 'profiles/production.yaml': File not found
```

### Soluzioni {#solutions-9}

```bash
# Check file exists
ls -la .xec/profiles/

# Create missing file
touch .xec/profiles/production.yaml

# Use correct path
$import:
  - ./profiles/production.yaml  # Relative to config file
```

## Strategie di debug {#debugging-strategies}

### 1. Test incrementali {#1-incremental-testing}

```bash
# Test configuration step by step
xec config validate            # Basic validation
xec on hosts.production "echo ok"  # Test connectivity
xec run simple-task            # Test simple task
```

### 2. Test in isolamento {#2-isolation-testing}

```bash
# Point Xec at a minimal test configuration
XEC_CONFIG=test-config.yaml xec run test
```

### 3. Output dettagliato {#3-verbose-output}

```bash
# Maximum verbosity
XEC_DEBUG=true xec run deploy --verbose

# Log to file
XEC_DEBUG=true xec run deploy 2>&1 | tee debug.log
```

### 4. Ispezione della configurazione {#4-configuration-inspection}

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

## Procedure di ripristino {#recovery-procedures}

### Backup della configurazione {#configuration-backup}

```bash
# Backup configuration
cp -r .xec .xec.backup

# Version control
git add .xec/
git commit -m "Configuration backup"
```

### Ripristino della configurazione {#reset-configuration}

```bash
# Restore from backup or version control
cp -r .xec.backup .xec
git checkout -- .xec/

# Regenerate a fresh project configuration
xec new project
```

## Ottenere supporto {#getting-help}

### Guida integrata {#built-in-help}

```bash
# General help
xec --help

# Command-specific help
xec config --help
xec run --help
```

### Risorse di supporto {#support-resources}

1. **Documentazione**: [Documentazione Xec](../../introduction/index.md)
2. **GitHub Issues**: https://github.com/xec-sh/xec/issues

### Segnalazione di problemi {#reporting-issues}

Quando segnali un problema, includi:

```bash
# Configuration health check
xec config doctor > doctor-output.txt

# Debug log
XEC_DEBUG=true xec [command] --verbose 2>&1 > debug.log

# Error message
# Include full error message and stack trace
```

## Consigli di prevenzione {#prevention-tips}

### 1. Usa il controllo di versione {#1-use-version-control}

```bash
git add .xec/
git commit -m "Working configuration"
```

### 2. Testa le modifiche {#2-test-changes}

```bash
# Test before applying
xec config validate
```

### 3. Documenta le modifiche {#3-document-changes}

```yaml
# Add comments explaining configuration
vars:
  # Production API endpoint (updated 2024-01-15)
  apiUrl: https://api.example.com
```

### 4. Usa i profili {#4-use-profiles}

```yaml
# Separate environments
profiles:
  development:  # Safe testing
  production:   # Stable configuration
```

### 5. Monitora la configurazione {#5-monitor-configuration}

```bash
# Validate regularly (e.g. in CI or a cron job)
xec config validate

# Detect configuration drift against version control
git diff .xec/
```

## Passi successivi {#next-steps}

- [Validazione](./validation.md) - Validazione della configurazione
- [Best practice](./best-practices.md) - Evita i problemi comuni

## Vedi anche {#see-also}

- [Panoramica della configurazione](../overview.md) - Basi della configurazione
- [Problemi noti](https://github.com/xec-sh/xec/issues) - Segnalazioni su GitHub
