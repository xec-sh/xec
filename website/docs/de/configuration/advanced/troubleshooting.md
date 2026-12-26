---
title: "Fehlerbehebung bei der Konfiguration"
description: "Leitfaden zur Fehlerbehebung bei häufigen Problemen mit der Xec-Konfiguration"
slug: "/de/docs/configuration/advanced/troubleshooting"
locale: "de"
canonicalId: "configuration/advanced/troubleshooting"
canonicalSha256: "5d08b023d11bd4e9"
---

# Fehlerbehebung bei der Konfiguration {#configuration-troubleshooting}

Dieser Leitfaden hilft Ihnen bei der Diagnose und Behebung häufiger Konfigurationsprobleme in Xec. Jeder Abschnitt behandelt spezifische Probleme, deren Ursachen und Lösungen.

## Diagnosewerkzeuge {#diagnostic-tools}

### Konfigurations-Debugging {#configuration-debugging}

```bash
# Enable debug output — prints which config files are checked and loaded
XEC_DEBUG=true xec config view

# Validate the merged configuration
xec config validate

# Test configuration resolution for a single key
xec config get vars.database.host
```

### Integrierte Diagnosefunktionen {#built-in-diagnostics}

```bash
# Check and fix configuration issues
xec config doctor

# Show all possible configuration options with defaults
xec config doctor --defaults
```

## Häufige Probleme {#common-issues}

## YAML-Syntaxfehler {#yaml-syntax-errors}

### Problem: Ungültiges YAML {#problem-invalid-yaml}

```yaml
# Error: Mapping values are not allowed here
tasks:
  deploy: echo "test"
    target: production  # Wrong indentation
```

### Lösung {#solution}

```yaml
# Correct indentation
tasks:
  deploy:
    command: echo "test"
    target: production
```

### Tipps zum Debugging {#debugging-tips}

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

## Probleme bei der Variablenauflösung {#variable-resolution-issues}

### Problem: Undefinierte Variable {#problem-undefined-variable}

```yaml
Error: Variable 'database.password' is not defined

tasks:
  connect:
    command: psql -p ${database.password}
```

### Lösungen {#solutions}

#### 1. Variable definieren {#1-define-the-variable}

```yaml
vars:
  database:
    password: ${secrets.db_password}
```

#### 2. Standardwert angeben {#2-provide-default-value}

```yaml
tasks:
  connect:
    command: psql -p ${database.password:default_password}
```

#### 3. Variablenpfad überprüfen {#3-check-variable-path}

```bash
# List all variables
xec config list --path vars

# Check specific variable
xec config get vars.database
```

### Problem: Zirkuläre Variablenreferenz {#problem-circular-variable-reference}

```yaml
Error: Circular variable reference detected: a -> b -> c -> a

vars:
  a: ${b}
  b: ${c}
  c: ${a}
```

### Lösung {#solution-1}

```yaml
# Break the circular dependency
vars:
  a: "initial_value"
  b: ${a}
  c: ${b}
```

## Probleme mit Target-Verbindungen {#target-connection-issues}

### Problem: SSH-Verbindung fehlgeschlagen {#problem-ssh-connection-failed}

```
Error: Failed to connect to hosts.production: Connection refused
```

### Diagnoseschritte {#diagnostic-steps}

```bash
# Test connectivity by running a command on the target
xec on hosts.production "echo ok" --verbose

# Check SSH configuration
xec config get targets.hosts.production

# Manual SSH test
ssh -v user@host -p 22
```

### Häufige Lösungen {#common-solutions}

#### 1. SSH-Konfiguration überprüfen {#1-check-ssh-configuration}

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      port: 22  # Ensure correct port
      username: deploy  # Verify username
      privateKey: ~/.ssh/id_rsa  # Check key path
```

#### 2. Schlüsselberechtigungen korrigieren {#2-fix-key-permissions}

```bash
# SSH keys must have correct permissions
chmod 600 ~/.ssh/id_rsa
chmod 644 ~/.ssh/id_rsa.pub
chmod 700 ~/.ssh
```

#### 3. Host zu Known Hosts hinzufügen {#3-add-host-to-known-hosts}

```bash
# Add host key
ssh-keyscan -H prod.example.com >> ~/.ssh/known_hosts
```

### Problem: Docker-Verbindung fehlgeschlagen {#problem-docker-connection-failed}

```
Error: Cannot connect to Docker daemon
```

### Lösungen {#solutions-1}

#### 1. Docker-Dienst überprüfen {#1-check-docker-service}

```bash
# Ensure Docker is running
docker info

# Start Docker if needed
sudo systemctl start docker  # Linux
open -a Docker  # macOS
```

#### 2. Docker-Socket konfigurieren {#2-configure-docker-socket}

```yaml
targets:
  containers:
    app:
      socketPath: /var/run/docker.sock  # Default
      # Or for remote Docker
      dockerHost: tcp://docker-host:2376
```

### Problem: Kubernetes-Verbindung fehlgeschlagen {#problem-kubernetes-connection-failed}

```
Error: Unable to connect to kubernetes cluster
```

### Lösungen {#solutions-2}

#### 1. Kubeconfig überprüfen {#1-check-kubeconfig}

```bash
# Verify kubeconfig
kubectl config view
kubectl cluster-info
```

#### 2. Kontext konfigurieren {#2-configure-context}

```yaml
targets:
  pods:
    app:
      kubeconfig: ~/.kube/config
      context: production-cluster
      namespace: default
```

## Probleme bei der Task-Ausführung {#task-execution-issues}

### Problem: Task nicht gefunden {#problem-task-not-found}

```
Error: Task 'deploy' not found
```

### Lösungen {#solutions-3}

```bash
# List available tasks
xec config tasks list

# Check task definition
xec config get tasks.deploy
```

### Problem: Task-Parameter fehlen {#problem-task-parameters-missing}

```
Error: Required parameter 'version' not provided
```

### Lösung {#solution-2}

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

### Problem: Task-Schritt fehlgeschlagen {#problem-task-step-failed}

```
Error: Step 'build' failed with exit code 1
```

### Schritte zum Debugging {#debugging-steps}

```bash
# Run task with debug output
XEC_DEBUG=true xec run deploy

# Increase verbosity
xec run deploy --verbose
```

## Profilprobleme {#profile-issues}

### Problem: Profil nicht gefunden {#problem-profile-not-found}

```
Error: Profile 'production' not found
```

### Lösungen {#solutions-4}

```bash
# List profile definitions
xec config list --path profiles

# Check a specific profile
xec config get profiles.production
```

### Problem: Fehler bei der Profilvererbung {#problem-profile-inheritance-error}

```
Error: Cannot extend profile 'base': not found
```

### Lösung {#solution-3}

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

## Probleme mit Umgebungsvariablen {#environment-variable-issues}

### Problem: Umgebungsvariable nicht gesetzt {#problem-environment-variable-not-set}

```
Error: Environment variable 'API_KEY' is required but not set
```

### Lösungen {#solutions-5}

#### 1. Umgebungsvariable setzen {#1-set-environment-variable}

```bash
export API_KEY="your-api-key"
xec run deploy
```

#### 2. .env-Datei verwenden {#2-use-env-file}

```bash
# .env
API_KEY=your-api-key

# Load environment
source .env && xec run deploy
```

#### 3. Standardwert angeben {#3-provide-default}

```yaml
# Default values use a plain colon: everything after ':' is the default
vars:
  apiKey: ${env.API_KEY:development-key}
```

## Berechtigungsprobleme {#permission-issues}

### Problem: Zugriff verweigert {#problem-permission-denied}

```
Error: Permission denied: /var/log/app.log
```

### Lösungen {#solutions-6}

#### 1. Sudo verwenden {#1-use-sudo}

```yaml
targets:
  hosts:
    server:
      sudo:
        enabled: true
        password: ${secrets.sudo_password}
```

#### 2. Dateiberechtigungen korrigieren {#2-fix-file-permissions}

```bash
# Change ownership
sudo chown $(whoami) /var/log/app.log

# Change permissions
chmod 644 /var/log/app.log
```

#### 3. Als anderer Benutzer ausführen {#3-run-as-different-user}

```yaml
targets:
  containers:
    app:
      user: root  # Or appropriate user
```

## Probleme bei der Verwaltung von Secrets {#secret-management-issues}

### Problem: Secret nicht gefunden {#problem-secret-not-found}

```
Error: Secret 'database_password' not found
```

### Lösungen {#solutions-7}

#### 1. Secret hinzufügen {#1-add-secret}

```bash
# Add secret to local store
xec secrets set database_password

# Or, with the env provider, set the variable (default prefix SECRET_)
export SECRET_DATABASE_PASSWORD="password"
```

#### 2. Secret-Provider konfigurieren {#2-configure-secret-provider}

Die unterstützten Provider sind `local` (verschlüsselte Dateispeicherung, der Standard), `env` (Umgebungsvariablen) und `git` (verschlüsselte Datei im Repository):

```yaml
secrets:
  provider: env
  config:
    prefix: SECRET_
```

## Leistungsprobleme {#performance-issues}

### Problem: Langsames Laden der Konfiguration {#problem-slow-configuration-loading}

### Lösungen {#solutions-8}

#### 1. Aufwendige Befehlsersetzungen vermeiden {#1-avoid-expensive-command-substitutions}

Jede `${cmd:...}`-Referenz führt beim Laden der Konfiguration einen Shell-Befehl aus. Halten Sie diese Befehle schnell oder ersetzen Sie sie durch statische Werte oder Umgebungsvariablen:

```yaml
vars:
  # Runs on every load — keep it cheap
  git_sha: ${cmd:git rev-parse --short HEAD}
```

#### 2. Debug-Logging aktivieren, um den Engpass zu finden {#2-enable-debug-logging-to-find-the-bottleneck}

```bash
# Shows which files are checked and loaded
XEC_DEBUG=true xec config view
```

### Problem: Verbindungspool erschöpft {#problem-connection-pool-exhausted}

```
Error: Connection pool exhausted for hosts.production
```

### Lösung {#solution-4}

```yaml
targets:
  hosts:
    production:
      connectionPool:
        min: 2
        max: 20  # Increase max connections
        idleTimeout: 300000
```

## Validierungsfehler {#validation-errors}

### Problem: Schemavalidierung fehlgeschlagen {#problem-schema-validation-failed}

```
Error: Configuration does not match schema: version is required
```

### Lösung {#solution-5}

```yaml
# Add required fields
version: "1.0"  # Required
name: myapp     # Optional but recommended
```

### Problem: Typkonflikt {#problem-type-mismatch}

```
Error: Expected number for 'timeout', got string
```

### Lösung {#solution-6}

```yaml
# Use correct types
timeout: 30000      # Number (milliseconds)
# Not: timeout: "30000"  # String
```

## Import- und Modulprobleme {#import-and-module-issues}

### Problem: Import-Datei nicht gefunden {#problem-import-file-not-found}

```
Error: Cannot import 'profiles/production.yaml': File not found
```

### Lösungen {#solutions-9}

```bash
# Check file exists
ls -la .xec/profiles/

# Create missing file
touch .xec/profiles/production.yaml

# Use correct path
$import:
  - ./profiles/production.yaml  # Relative to config file
```

## Debugging-Strategien {#debugging-strategies}

### 1. Inkrementelles Testen {#1-incremental-testing}

```bash
# Test configuration step by step
xec config validate            # Basic validation
xec on hosts.production "echo ok"  # Test connectivity
xec run simple-task            # Test simple task
```

### 2. Isoliertes Testen {#2-isolation-testing}

```bash
# Point Xec at a minimal test configuration
XEC_CONFIG=test-config.yaml xec run test
```

### 3. Ausführliche Ausgabe {#3-verbose-output}

```bash
# Maximum verbosity
XEC_DEBUG=true xec run deploy --verbose

# Log to file
XEC_DEBUG=true xec run deploy 2>&1 | tee debug.log
```

### 4. Konfigurationsinspektion {#4-configuration-inspection}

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

## Wiederherstellungsverfahren {#recovery-procedures}

### Konfigurationssicherung {#configuration-backup}

```bash
# Backup configuration
cp -r .xec .xec.backup

# Version control
git add .xec/
git commit -m "Configuration backup"
```

### Konfiguration zurücksetzen {#reset-configuration}

```bash
# Restore from backup or version control
cp -r .xec.backup .xec
git checkout -- .xec/

# Regenerate a fresh project configuration
xec new project
```

## Hilfe erhalten {#getting-help}

### Integrierte Hilfe {#built-in-help}

```bash
# General help
xec --help

# Command-specific help
xec config --help
xec run --help
```

### Support-Ressourcen {#support-resources}

1. **Dokumentation**: [Xec-Dokumentation](../../introduction/index.md)
2. **GitHub Issues**: https://github.com/xec-sh/xec/issues

### Probleme melden {#reporting-issues}

Geben Sie beim Melden von Problemen Folgendes an:

```bash
# Configuration health check
xec config doctor > doctor-output.txt

# Debug log
XEC_DEBUG=true xec [command] --verbose 2>&1 > debug.log

# Error message
# Include full error message and stack trace
```

## Tipps zur Vorbeugung {#prevention-tips}

### 1. Versionskontrolle verwenden {#1-use-version-control}

```bash
git add .xec/
git commit -m "Working configuration"
```

### 2. Änderungen testen {#2-test-changes}

```bash
# Test before applying
xec config validate
```

### 3. Änderungen dokumentieren {#3-document-changes}

```yaml
# Add comments explaining configuration
vars:
  # Production API endpoint (updated 2024-01-15)
  apiUrl: https://api.example.com
```

### 4. Profile verwenden {#4-use-profiles}

```yaml
# Separate environments
profiles:
  development:  # Safe testing
  production:   # Stable configuration
```

### 5. Konfiguration überwachen {#5-monitor-configuration}

```bash
# Validate regularly (e.g. in CI or a cron job)
xec config validate

# Detect configuration drift against version control
git diff .xec/
```

## Nächste Schritte {#next-steps}

- [Validierung](./validation.md) - Konfigurationsvalidierung
- [Best Practices](./best-practices.md) - Häufige Probleme vermeiden

## Siehe auch {#see-also}

- [Konfigurationsübersicht](../overview.md) - Grundlagen der Konfiguration
- [Bekannte Probleme](https://github.com/xec-sh/xec/issues) - GitHub-Issues
