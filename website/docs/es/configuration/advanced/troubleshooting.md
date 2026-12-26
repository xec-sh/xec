---
title: "Solución de problemas de configuración"
description: "Guía de solución de problemas para incidencias comunes de configuración en Xec"
slug: "/es/docs/configuration/advanced/troubleshooting"
locale: "es"
canonicalId: "configuration/advanced/troubleshooting"
canonicalSha256: "5d08b023d11bd4e9"
---

# Solución de problemas de configuración {#configuration-troubleshooting}

Esta guía le ayuda a diagnosticar y resolver problemas comunes de configuración en Xec. Cada sección cubre problemas específicos, sus causas y soluciones.

## Herramientas de diagnóstico {#diagnostic-tools}

### Depuración de la configuración {#configuration-debugging}

```bash
# Enable debug output — prints which config files are checked and loaded
XEC_DEBUG=true xec config view

# Validate the merged configuration
xec config validate

# Test configuration resolution for a single key
xec config get vars.database.host
```

### Diagnósticos integrados {#built-in-diagnostics}

```bash
# Check and fix configuration issues
xec config doctor

# Show all possible configuration options with defaults
xec config doctor --defaults
```

## Problemas comunes {#common-issues}

## Errores de sintaxis YAML {#yaml-syntax-errors}

### Problema: YAML no válido {#problem-invalid-yaml}

```yaml
# Error: Mapping values are not allowed here
tasks:
  deploy: echo "test"
    target: production  # Wrong indentation
```

### Solución {#solution}

```yaml
# Correct indentation
tasks:
  deploy:
    command: echo "test"
    target: production
```

### Consejos de depuración {#debugging-tips}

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

## Problemas de resolución de variables {#variable-resolution-issues}

### Problema: Variable no definida {#problem-undefined-variable}

```yaml
Error: Variable 'database.password' is not defined

tasks:
  connect:
    command: psql -p ${database.password}
```

### Soluciones {#solutions}

#### 1. Definir la variable {#1-define-the-variable}

```yaml
vars:
  database:
    password: ${secrets.db_password}
```

#### 2. Proporcionar un valor predeterminado {#2-provide-default-value}

```yaml
tasks:
  connect:
    command: psql -p ${database.password:default_password}
```

#### 3. Comprobar la ruta de la variable {#3-check-variable-path}

```bash
# List all variables
xec config list --path vars

# Check specific variable
xec config get vars.database
```

### Problema: Referencia circular de variables {#problem-circular-variable-reference}

```yaml
Error: Circular variable reference detected: a -> b -> c -> a

vars:
  a: ${b}
  b: ${c}
  c: ${a}
```

### Solución {#solution-1}

```yaml
# Break the circular dependency
vars:
  a: "initial_value"
  b: ${a}
  c: ${b}
```

## Problemas de conexión con destinos {#target-connection-issues}

### Problema: Error de conexión SSH {#problem-ssh-connection-failed}

```
Error: Failed to connect to hosts.production: Connection refused
```

### Pasos de diagnóstico {#diagnostic-steps}

```bash
# Test connectivity by running a command on the target
xec on hosts.production "echo ok" --verbose

# Check SSH configuration
xec config get targets.hosts.production

# Manual SSH test
ssh -v user@host -p 22
```

### Soluciones comunes {#common-solutions}

#### 1. Comprobar la configuración SSH {#1-check-ssh-configuration}

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      port: 22  # Ensure correct port
      username: deploy  # Verify username
      privateKey: ~/.ssh/id_rsa  # Check key path
```

#### 2. Corregir los permisos de la clave {#2-fix-key-permissions}

```bash
# SSH keys must have correct permissions
chmod 600 ~/.ssh/id_rsa
chmod 644 ~/.ssh/id_rsa.pub
chmod 700 ~/.ssh
```

#### 3. Agregar el host a los hosts conocidos {#3-add-host-to-known-hosts}

```bash
# Add host key
ssh-keyscan -H prod.example.com >> ~/.ssh/known_hosts
```

### Problema: Error de conexión con Docker {#problem-docker-connection-failed}

```
Error: Cannot connect to Docker daemon
```

### Soluciones {#solutions-1}

#### 1. Comprobar el servicio Docker {#1-check-docker-service}

```bash
# Ensure Docker is running
docker info

# Start Docker if needed
sudo systemctl start docker  # Linux
open -a Docker  # macOS
```

#### 2. Configurar el socket de Docker {#2-configure-docker-socket}

```yaml
targets:
  containers:
    app:
      socketPath: /var/run/docker.sock  # Default
      # Or for remote Docker
      dockerHost: tcp://docker-host:2376
```

### Problema: Error de conexión con Kubernetes {#problem-kubernetes-connection-failed}

```
Error: Unable to connect to kubernetes cluster
```

### Soluciones {#solutions-2}

#### 1. Comprobar Kubeconfig {#1-check-kubeconfig}

```bash
# Verify kubeconfig
kubectl config view
kubectl cluster-info
```

#### 2. Configurar el contexto {#2-configure-context}

```yaml
targets:
  pods:
    app:
      kubeconfig: ~/.kube/config
      context: production-cluster
      namespace: default
```

## Problemas de ejecución de tareas {#task-execution-issues}

### Problema: Tarea no encontrada {#problem-task-not-found}

```
Error: Task 'deploy' not found
```

### Soluciones {#solutions-3}

```bash
# List available tasks
xec config tasks list

# Check task definition
xec config get tasks.deploy
```

### Problema: Faltan parámetros de la tarea {#problem-task-parameters-missing}

```
Error: Required parameter 'version' not provided
```

### Solución {#solution-2}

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

### Problema: Falló un paso de la tarea {#problem-task-step-failed}

```
Error: Step 'build' failed with exit code 1
```

### Pasos de depuración {#debugging-steps}

```bash
# Run task with debug output
XEC_DEBUG=true xec run deploy

# Increase verbosity
xec run deploy --verbose
```

## Problemas con perfiles {#profile-issues}

### Problema: Perfil no encontrado {#problem-profile-not-found}

```
Error: Profile 'production' not found
```

### Soluciones {#solutions-4}

```bash
# List profile definitions
xec config list --path profiles

# Check a specific profile
xec config get profiles.production
```

### Problema: Error de herencia de perfiles {#problem-profile-inheritance-error}

```
Error: Cannot extend profile 'base': not found
```

### Solución {#solution-3}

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

## Problemas con variables de entorno {#environment-variable-issues}

### Problema: Variable de entorno no establecida {#problem-environment-variable-not-set}

```
Error: Environment variable 'API_KEY' is required but not set
```

### Soluciones {#solutions-5}

#### 1. Establecer la variable de entorno {#1-set-environment-variable}

```bash
export API_KEY="your-api-key"
xec run deploy
```

#### 2. Usar un archivo .env {#2-use-env-file}

```bash
# .env
API_KEY=your-api-key

# Load environment
source .env && xec run deploy
```

#### 3. Proporcionar un valor predeterminado {#3-provide-default}

```yaml
# Default values use a plain colon: everything after ':' is the default
vars:
  apiKey: ${env.API_KEY:development-key}
```

## Problemas de permisos {#permission-issues}

### Problema: Permiso denegado {#problem-permission-denied}

```
Error: Permission denied: /var/log/app.log
```

### Soluciones {#solutions-6}

#### 1. Usar Sudo {#1-use-sudo}

```yaml
targets:
  hosts:
    server:
      sudo:
        enabled: true
        password: ${secrets.sudo_password}
```

#### 2. Corregir permisos de archivo {#2-fix-file-permissions}

```bash
# Change ownership
sudo chown $(whoami) /var/log/app.log

# Change permissions
chmod 644 /var/log/app.log
```

#### 3. Ejecutar como un usuario diferente {#3-run-as-different-user}

```yaml
targets:
  containers:
    app:
      user: root  # Or appropriate user
```

## Problemas de gestión de secretos {#secret-management-issues}

### Problema: Secreto no encontrado {#problem-secret-not-found}

```
Error: Secret 'database_password' not found
```

### Soluciones {#solutions-7}

#### 1. Agregar el secreto {#1-add-secret}

```bash
# Add secret to local store
xec secrets set database_password

# Or, with the env provider, set the variable (default prefix SECRET_)
export SECRET_DATABASE_PASSWORD="password"
```

#### 2. Configurar el proveedor de secretos {#2-configure-secret-provider}

Los proveedores admitidos son `local` (almacenamiento en archivo cifrado, el valor predeterminado), `env` (variables de entorno) y `git` (archivo cifrado en el repositorio):

```yaml
secrets:
  provider: env
  config:
    prefix: SECRET_
```

## Problemas de rendimiento {#performance-issues}

### Problema: Carga lenta de la configuración {#problem-slow-configuration-loading}

### Soluciones {#solutions-8}

#### 1. Evitar sustituciones de comandos costosas {#1-avoid-expensive-command-substitutions}

Cada referencia `${cmd:...}` ejecuta un comando de shell en el momento de cargar la configuración. Mantenga esos comandos rápidos o reemplácelos por valores estáticos o variables de entorno:

```yaml
vars:
  # Runs on every load — keep it cheap
  git_sha: ${cmd:git rev-parse --short HEAD}
```

#### 2. Habilitar el registro de depuración para encontrar el cuello de botella {#2-enable-debug-logging-to-find-the-bottleneck}

```bash
# Shows which files are checked and loaded
XEC_DEBUG=true xec config view
```

### Problema: Agotamiento del pool de conexiones {#problem-connection-pool-exhausted}

```
Error: Connection pool exhausted for hosts.production
```

### Solución {#solution-4}

```yaml
targets:
  hosts:
    production:
      connectionPool:
        min: 2
        max: 20  # Increase max connections
        idleTimeout: 300000
```

## Errores de validación {#validation-errors}

### Problema: Error en la validación del esquema {#problem-schema-validation-failed}

```
Error: Configuration does not match schema: version is required
```

### Solución {#solution-5}

```yaml
# Add required fields
version: "1.0"  # Required
name: myapp     # Optional but recommended
```

### Problema: Incompatibilidad de tipos {#problem-type-mismatch}

```
Error: Expected number for 'timeout', got string
```

### Solución {#solution-6}

```yaml
# Use correct types
timeout: 30000      # Number (milliseconds)
# Not: timeout: "30000"  # String
```

## Problemas de importación y módulos {#import-and-module-issues}

### Problema: Archivo de importación no encontrado {#problem-import-file-not-found}

```
Error: Cannot import 'profiles/production.yaml': File not found
```

### Soluciones {#solutions-9}

```bash
# Check file exists
ls -la .xec/profiles/

# Create missing file
touch .xec/profiles/production.yaml

# Use correct path
$import:
  - ./profiles/production.yaml  # Relative to config file
```

## Estrategias de depuración {#debugging-strategies}

### 1. Pruebas incrementales {#1-incremental-testing}

```bash
# Test configuration step by step
xec config validate            # Basic validation
xec on hosts.production "echo ok"  # Test connectivity
xec run simple-task            # Test simple task
```

### 2. Pruebas de aislamiento {#2-isolation-testing}

```bash
# Point Xec at a minimal test configuration
XEC_CONFIG=test-config.yaml xec run test
```

### 3. Salida detallada {#3-verbose-output}

```bash
# Maximum verbosity
XEC_DEBUG=true xec run deploy --verbose

# Log to file
XEC_DEBUG=true xec run deploy 2>&1 | tee debug.log
```

### 4. Inspección de la configuración {#4-configuration-inspection}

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

## Procedimientos de recuperación {#recovery-procedures}

### Copia de seguridad de la configuración {#configuration-backup}

```bash
# Backup configuration
cp -r .xec .xec.backup

# Version control
git add .xec/
git commit -m "Configuration backup"
```

### Restablecer la configuración {#reset-configuration}

```bash
# Restore from backup or version control
cp -r .xec.backup .xec
git checkout -- .xec/

# Regenerate a fresh project configuration
xec new project
```

## Obtener ayuda {#getting-help}

### Ayuda integrada {#built-in-help}

```bash
# General help
xec --help

# Command-specific help
xec config --help
xec run --help
```

### Recursos de soporte {#support-resources}

1. **Documentación**: [Documentación de Xec](../../introduction/index.md)
2. **Incidencias en GitHub**: https://github.com/xec-sh/xec/issues

### Reportar incidencias {#reporting-issues}

Al reportar incidencias, incluya:

```bash
# Configuration health check
xec config doctor > doctor-output.txt

# Debug log
XEC_DEBUG=true xec [command] --verbose 2>&1 > debug.log

# Error message
# Include full error message and stack trace
```

## Consejos de prevención {#prevention-tips}

### 1. Usar control de versiones {#1-use-version-control}

```bash
git add .xec/
git commit -m "Working configuration"
```

### 2. Probar los cambios {#2-test-changes}

```bash
# Test before applying
xec config validate
```

### 3. Documentar los cambios {#3-document-changes}

```yaml
# Add comments explaining configuration
vars:
  # Production API endpoint (updated 2024-01-15)
  apiUrl: https://api.example.com
```

### 4. Usar perfiles {#4-use-profiles}

```yaml
# Separate environments
profiles:
  development:  # Safe testing
  production:   # Stable configuration
```

### 5. Monitorear la configuración {#5-monitor-configuration}

```bash
# Validate regularly (e.g. in CI or a cron job)
xec config validate

# Detect configuration drift against version control
git diff .xec/
```

## Próximos pasos {#next-steps}

- [Validación](./validation.md) - Validación de la configuración
- [Mejores prácticas](./best-practices.md) - Evitar problemas comunes

## Véase también {#see-also}

- [Descripción general de la configuración](../overview.md) - Conceptos básicos de configuración
- [Incidencias conocidas](https://github.com/xec-sh/xec/issues) - Incidencias en GitHub
