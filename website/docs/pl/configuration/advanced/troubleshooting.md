---
title: "Rozwiązywanie problemów z konfiguracją"
description: "Przewodnik rozwiązywania typowych problemów z konfiguracją Xec"
slug: "/pl/docs/configuration/advanced/troubleshooting"
locale: "pl"
canonicalId: "configuration/advanced/troubleshooting"
canonicalSha256: "5d08b023d11bd4e9"
---

# Rozwiązywanie problemów z konfiguracją {#configuration-troubleshooting}

Ten przewodnik pomaga diagnozować i rozwiązywać typowe problemy z konfiguracją w Xec. Każda sekcja omawia konkretne problemy, ich przyczyny oraz rozwiązania.

## Narzędzia diagnostyczne {#diagnostic-tools}

### Debugowanie konfiguracji {#configuration-debugging}

```bash
# Enable debug output — prints which config files are checked and loaded
XEC_DEBUG=true xec config view

# Validate the merged configuration
xec config validate

# Test configuration resolution for a single key
xec config get vars.database.host
```

### Wbudowana diagnostyka {#built-in-diagnostics}

```bash
# Check and fix configuration issues
xec config doctor

# Show all possible configuration options with defaults
xec config doctor --defaults
```

## Typowe problemy {#common-issues}

## Błędy składni YAML {#yaml-syntax-errors}

### Problem: Nieprawidłowy YAML {#problem-invalid-yaml}

```yaml
# Error: Mapping values are not allowed here
tasks:
  deploy: echo "test"
    target: production  # Wrong indentation
```

### Rozwiązanie {#solution}

```yaml
# Correct indentation
tasks:
  deploy:
    command: echo "test"
    target: production
```

### Wskazówki dotyczące debugowania {#debugging-tips}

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

## Problemy z rozwiązywaniem zmiennych {#variable-resolution-issues}

### Problem: Niezdefiniowana zmienna {#problem-undefined-variable}

```yaml
Error: Variable 'database.password' is not defined

tasks:
  connect:
    command: psql -p ${database.password}
```

### Rozwiązania {#solutions}

#### 1. Zdefiniuj zmienną {#1-define-the-variable}

```yaml
vars:
  database:
    password: ${secrets.db_password}
```

#### 2. Podaj wartość domyślną {#2-provide-default-value}

```yaml
tasks:
  connect:
    command: psql -p ${database.password:default_password}
```

#### 3. Sprawdź ścieżkę zmiennej {#3-check-variable-path}

```bash
# List all variables
xec config list --path vars

# Check specific variable
xec config get vars.database
```

### Problem: Cykliczne odwołanie do zmiennej {#problem-circular-variable-reference}

```yaml
Error: Circular variable reference detected: a -> b -> c -> a

vars:
  a: ${b}
  b: ${c}
  c: ${a}
```

### Rozwiązanie {#solution-1}

```yaml
# Break the circular dependency
vars:
  a: "initial_value"
  b: ${a}
  c: ${b}
```

## Problemy z połączeniem z celami {#target-connection-issues}

### Problem: Błąd połączenia SSH {#problem-ssh-connection-failed}

```
Error: Failed to connect to hosts.production: Connection refused
```

### Kroki diagnostyczne {#diagnostic-steps}

```bash
# Test connectivity by running a command on the target
xec on hosts.production "echo ok" --verbose

# Check SSH configuration
xec config get targets.hosts.production

# Manual SSH test
ssh -v user@host -p 22
```

### Typowe rozwiązania {#common-solutions}

#### 1. Sprawdź konfigurację SSH {#1-check-ssh-configuration}

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      port: 22  # Ensure correct port
      username: deploy  # Verify username
      privateKey: ~/.ssh/id_rsa  # Check key path
```

#### 2. Napraw uprawnienia do kluczy {#2-fix-key-permissions}

```bash
# SSH keys must have correct permissions
chmod 600 ~/.ssh/id_rsa
chmod 644 ~/.ssh/id_rsa.pub
chmod 700 ~/.ssh
```

#### 3. Dodaj hosta do znanych hostów {#3-add-host-to-known-hosts}

```bash
# Add host key
ssh-keyscan -H prod.example.com >> ~/.ssh/known_hosts
```

### Problem: Błąd połączenia z Dockerem {#problem-docker-connection-failed}

```
Error: Cannot connect to Docker daemon
```

### Rozwiązania {#solutions-1}

#### 1. Sprawdź usługę Docker {#1-check-docker-service}

```bash
# Ensure Docker is running
docker info

# Start Docker if needed
sudo systemctl start docker  # Linux
open -a Docker  # macOS
```

#### 2. Skonfiguruj gniazdo Dockera {#2-configure-docker-socket}

```yaml
targets:
  containers:
    app:
      socketPath: /var/run/docker.sock  # Default
      # Or for remote Docker
      dockerHost: tcp://docker-host:2376
```

### Problem: Błąd połączenia z Kubernetesem {#problem-kubernetes-connection-failed}

```
Error: Unable to connect to kubernetes cluster
```

### Rozwiązania {#solutions-2}

#### 1. Sprawdź kubeconfig {#1-check-kubeconfig}

```bash
# Verify kubeconfig
kubectl config view
kubectl cluster-info
```

#### 2. Skonfiguruj kontekst {#2-configure-context}

```yaml
targets:
  pods:
    app:
      kubeconfig: ~/.kube/config
      context: production-cluster
      namespace: default
```

## Problemy z wykonywaniem zadań {#task-execution-issues}

### Problem: Nie znaleziono zadania {#problem-task-not-found}

```
Error: Task 'deploy' not found
```

### Rozwiązania {#solutions-3}

```bash
# List available tasks
xec config tasks list

# Check task definition
xec config get tasks.deploy
```

### Problem: Brakujące parametry zadania {#problem-task-parameters-missing}

```
Error: Required parameter 'version' not provided
```

### Rozwiązanie {#solution-2}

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

### Problem: Krok zadania zakończył się niepowodzeniem {#problem-task-step-failed}

```
Error: Step 'build' failed with exit code 1
```

### Kroki debugowania {#debugging-steps}

```bash
# Run task with debug output
XEC_DEBUG=true xec run deploy

# Increase verbosity
xec run deploy --verbose
```

## Problemy z profilami {#profile-issues}

### Problem: Nie znaleziono profilu {#problem-profile-not-found}

```
Error: Profile 'production' not found
```

### Rozwiązania {#solutions-4}

```bash
# List profile definitions
xec config list --path profiles

# Check a specific profile
xec config get profiles.production
```

### Problem: Błąd dziedziczenia profilu {#problem-profile-inheritance-error}

```
Error: Cannot extend profile 'base': not found
```

### Rozwiązanie {#solution-3}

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

## Problemy ze zmiennymi środowiskowymi {#environment-variable-issues}

### Problem: Zmienna środowiskowa nie jest ustawiona {#problem-environment-variable-not-set}

```
Error: Environment variable 'API_KEY' is required but not set
```

### Rozwiązania {#solutions-5}

#### 1. Ustaw zmienną środowiskową {#1-set-environment-variable}

```bash
export API_KEY="your-api-key"
xec run deploy
```

#### 2. Użyj pliku .env {#2-use-env-file}

```bash
# .env
API_KEY=your-api-key

# Load environment
source .env && xec run deploy
```

#### 3. Podaj wartość domyślną {#3-provide-default}

```yaml
# Default values use a plain colon: everything after ':' is the default
vars:
  apiKey: ${env.API_KEY:development-key}
```

## Problemy z uprawnieniami {#permission-issues}

### Problem: Odmowa dostępu {#problem-permission-denied}

```
Error: Permission denied: /var/log/app.log
```

### Rozwiązania {#solutions-6}

#### 1. Użyj sudo {#1-use-sudo}

```yaml
targets:
  hosts:
    server:
      sudo:
        enabled: true
        password: ${secrets.sudo_password}
```

#### 2. Napraw uprawnienia do plików {#2-fix-file-permissions}

```bash
# Change ownership
sudo chown $(whoami) /var/log/app.log

# Change permissions
chmod 644 /var/log/app.log
```

#### 3. Uruchom jako inny użytkownik {#3-run-as-different-user}

```yaml
targets:
  containers:
    app:
      user: root  # Or appropriate user
```

## Problemy z zarządzaniem sekretami {#secret-management-issues}

### Problem: Nie znaleziono sekretu {#problem-secret-not-found}

```
Error: Secret 'database_password' not found
```

### Rozwiązania {#solutions-7}

#### 1. Dodaj sekret {#1-add-secret}

```bash
# Add secret to local store
xec secrets set database_password

# Or, with the env provider, set the variable (default prefix SECRET_)
export SECRET_DATABASE_PASSWORD="password"
```

#### 2. Skonfiguruj dostawcę sekretów {#2-configure-secret-provider}

Obsługiwani dostawcy to `local` (szyfrowany magazyn plików, ustawienie domyślne), `env` (zmienne środowiskowe) oraz `git` (zaszyfrowany plik w repozytorium):

```yaml
secrets:
  provider: env
  config:
    prefix: SECRET_
```

## Problemy z wydajnością {#performance-issues}

### Problem: Wolne ładowanie konfiguracji {#problem-slow-configuration-loading}

### Rozwiązania {#solutions-8}

#### 1. Unikaj kosztownych podstawień poleceń {#1-avoid-expensive-command-substitutions}

Każde odwołanie `${cmd:...}` wykonuje polecenie powłoki w czasie ładowania konfiguracji. Utrzymuj te polecenia szybkie albo zastąp je wartościami statycznymi lub zmiennymi środowiskowymi:

```yaml
vars:
  # Runs on every load — keep it cheap
  git_sha: ${cmd:git rev-parse --short HEAD}
```

#### 2. Włącz logowanie debugowania, aby znaleźć wąskie gardło {#2-enable-debug-logging-to-find-the-bottleneck}

```bash
# Shows which files are checked and loaded
XEC_DEBUG=true xec config view
```

### Problem: Wyczerpana pula połączeń {#problem-connection-pool-exhausted}

```
Error: Connection pool exhausted for hosts.production
```

### Rozwiązanie {#solution-4}

```yaml
targets:
  hosts:
    production:
      connectionPool:
        min: 2
        max: 20  # Increase max connections
        idleTimeout: 300000
```

## Błędy walidacji {#validation-errors}

### Problem: Walidacja schematu nie powiodła się {#problem-schema-validation-failed}

```
Error: Configuration does not match schema: version is required
```

### Rozwiązanie {#solution-5}

```yaml
# Add required fields
version: "1.0"  # Required
name: myapp     # Optional but recommended
```

### Problem: Niezgodność typów {#problem-type-mismatch}

```
Error: Expected number for 'timeout', got string
```

### Rozwiązanie {#solution-6}

```yaml
# Use correct types
timeout: 30000      # Number (milliseconds)
# Not: timeout: "30000"  # String
```

## Problemy z importem i modułami {#import-and-module-issues}

### Problem: Nie znaleziono importowanego pliku {#problem-import-file-not-found}

```
Error: Cannot import 'profiles/production.yaml': File not found
```

### Rozwiązania {#solutions-9}

```bash
# Check file exists
ls -la .xec/profiles/

# Create missing file
touch .xec/profiles/production.yaml

# Use correct path
$import:
  - ./profiles/production.yaml  # Relative to config file
```

## Strategie debugowania {#debugging-strategies}

### 1. Testowanie przyrostowe {#1-incremental-testing}

```bash
# Test configuration step by step
xec config validate            # Basic validation
xec on hosts.production "echo ok"  # Test connectivity
xec run simple-task            # Test simple task
```

### 2. Testowanie w izolacji {#2-isolation-testing}

```bash
# Point Xec at a minimal test configuration
XEC_CONFIG=test-config.yaml xec run test
```

### 3. Szczegółowe wyjście {#3-verbose-output}

```bash
# Maximum verbosity
XEC_DEBUG=true xec run deploy --verbose

# Log to file
XEC_DEBUG=true xec run deploy 2>&1 | tee debug.log
```

### 4. Inspekcja konfiguracji {#4-configuration-inspection}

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

## Procedury odzyskiwania {#recovery-procedures}

### Kopia zapasowa konfiguracji {#configuration-backup}

```bash
# Backup configuration
cp -r .xec .xec.backup

# Version control
git add .xec/
git commit -m "Configuration backup"
```

### Resetowanie konfiguracji {#reset-configuration}

```bash
# Restore from backup or version control
cp -r .xec.backup .xec
git checkout -- .xec/

# Regenerate a fresh project configuration
xec new project
```

## Uzyskiwanie pomocy {#getting-help}

### Wbudowana pomoc {#built-in-help}

```bash
# General help
xec --help

# Command-specific help
xec config --help
xec run --help
```

### Zasoby wsparcia {#support-resources}

1. **Dokumentacja**: [Dokumentacja Xec](../../introduction/index.md)
2. **Zgłoszenia na GitHubie**: https://github.com/xec-sh/xec/issues

### Zgłaszanie problemów {#reporting-issues}

Podczas zgłaszania problemów dołącz:

```bash
# Configuration health check
xec config doctor > doctor-output.txt

# Debug log
XEC_DEBUG=true xec [command] --verbose 2>&1 > debug.log

# Error message
# Include full error message and stack trace
```

## Wskazówki zapobiegawcze {#prevention-tips}

### 1. Używaj kontroli wersji {#1-use-version-control}

```bash
git add .xec/
git commit -m "Working configuration"
```

### 2. Testuj zmiany {#2-test-changes}

```bash
# Test before applying
xec config validate
```

### 3. Dokumentuj zmiany {#3-document-changes}

```yaml
# Add comments explaining configuration
vars:
  # Production API endpoint (updated 2024-01-15)
  apiUrl: https://api.example.com
```

### 4. Używaj profili {#4-use-profiles}

```yaml
# Separate environments
profiles:
  development:  # Safe testing
  production:   # Stable configuration
```

### 5. Monitoruj konfigurację {#5-monitor-configuration}

```bash
# Validate regularly (e.g. in CI or a cron job)
xec config validate

# Detect configuration drift against version control
git diff .xec/
```

## Następne kroki {#next-steps}

- [Walidacja](./validation.md) - Walidacja konfiguracji
- [Najlepsze praktyki](./best-practices.md) - Unikanie typowych problemów

## Zobacz także {#see-also}

- [Przegląd konfiguracji](../overview.md) - Podstawy konfiguracji
- [Znane problemy](https://github.com/xec-sh/xec/issues) - Zgłoszenia na GitHubie
