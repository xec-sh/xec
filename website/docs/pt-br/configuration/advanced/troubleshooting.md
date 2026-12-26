---
title: "Solução de Problemas de Configuração"
description: "Guia de solução de problemas para questões comuns de configuração do Xec"
slug: "/pt-br/docs/configuration/advanced/troubleshooting"
locale: "pt-br"
canonicalId: "configuration/advanced/troubleshooting"
canonicalSha256: "5d08b023d11bd4e9"
---

# Solução de Problemas de Configuração {#configuration-troubleshooting}

Este guia ajuda você a diagnosticar e resolver problemas comuns de configuração no Xec. Cada seção aborda problemas específicos, suas causas e soluções.

## Ferramentas de Diagnóstico {#diagnostic-tools}

### Depuração de Configuração {#configuration-debugging}

```bash
# Enable debug output — prints which config files are checked and loaded
XEC_DEBUG=true xec config view

# Validate the merged configuration
xec config validate

# Test configuration resolution for a single key
xec config get vars.database.host
```

### Diagnósticos Integrados {#built-in-diagnostics}

```bash
# Check and fix configuration issues
xec config doctor

# Show all possible configuration options with defaults
xec config doctor --defaults
```

## Problemas Comuns {#common-issues}

## Erros de Sintaxe YAML {#yaml-syntax-errors}

### Problema: YAML Inválido {#problem-invalid-yaml}

```yaml
# Error: Mapping values are not allowed here
tasks:
  deploy: echo "test"
    target: production  # Wrong indentation
```

### Solução {#solution}

```yaml
# Correct indentation
tasks:
  deploy:
    command: echo "test"
    target: production
```

### Dicas de Depuração {#debugging-tips}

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

## Problemas de Resolução de Variáveis {#variable-resolution-issues}

### Problema: Variável Indefinida {#problem-undefined-variable}

```yaml
Error: Variable 'database.password' is not defined

tasks:
  connect:
    command: psql -p ${database.password}
```

### Soluções {#solutions}

#### 1. Defina a Variável {#1-define-the-variable}

```yaml
vars:
  database:
    password: ${secrets.db_password}
```

#### 2. Forneça um Valor Padrão {#2-provide-default-value}

```yaml
tasks:
  connect:
    command: psql -p ${database.password:default_password}
```

#### 3. Verifique o Caminho da Variável {#3-check-variable-path}

```bash
# List all variables
xec config list --path vars

# Check specific variable
xec config get vars.database
```

### Problema: Referência Circular de Variável {#problem-circular-variable-reference}

```yaml
Error: Circular variable reference detected: a -> b -> c -> a

vars:
  a: ${b}
  b: ${c}
  c: ${a}
```

### Solução {#solution-1}

```yaml
# Break the circular dependency
vars:
  a: "initial_value"
  b: ${a}
  c: ${b}
```

## Problemas de Conexão com Alvos {#target-connection-issues}

### Problema: Falha na Conexão SSH {#problem-ssh-connection-failed}

```
Error: Failed to connect to hosts.production: Connection refused
```

### Etapas de Diagnóstico {#diagnostic-steps}

```bash
# Test connectivity by running a command on the target
xec on hosts.production "echo ok" --verbose

# Check SSH configuration
xec config get targets.hosts.production

# Manual SSH test
ssh -v user@host -p 22
```

### Soluções Comuns {#common-solutions}

#### 1. Verifique a Configuração SSH {#1-check-ssh-configuration}

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      port: 22  # Ensure correct port
      username: deploy  # Verify username
      privateKey: ~/.ssh/id_rsa  # Check key path
```

#### 2. Corrija as Permissões da Chave {#2-fix-key-permissions}

```bash
# SSH keys must have correct permissions
chmod 600 ~/.ssh/id_rsa
chmod 644 ~/.ssh/id_rsa.pub
chmod 700 ~/.ssh
```

#### 3. Adicione o Host aos Hosts Conhecidos {#3-add-host-to-known-hosts}

```bash
# Add host key
ssh-keyscan -H prod.example.com >> ~/.ssh/known_hosts
```

### Problema: Falha na Conexão Docker {#problem-docker-connection-failed}

```
Error: Cannot connect to Docker daemon
```

### Soluções {#solutions-1}

#### 1. Verifique o Serviço Docker {#1-check-docker-service}

```bash
# Ensure Docker is running
docker info

# Start Docker if needed
sudo systemctl start docker  # Linux
open -a Docker  # macOS
```

#### 2. Configure o Socket do Docker {#2-configure-docker-socket}

```yaml
targets:
  containers:
    app:
      socketPath: /var/run/docker.sock  # Default
      # Or for remote Docker
      dockerHost: tcp://docker-host:2376
```

### Problema: Falha na Conexão Kubernetes {#problem-kubernetes-connection-failed}

```
Error: Unable to connect to kubernetes cluster
```

### Soluções {#solutions-2}

#### 1. Verifique o Kubeconfig {#1-check-kubeconfig}

```bash
# Verify kubeconfig
kubectl config view
kubectl cluster-info
```

#### 2. Configure o Contexto {#2-configure-context}

```yaml
targets:
  pods:
    app:
      kubeconfig: ~/.kube/config
      context: production-cluster
      namespace: default
```

## Problemas de Execução de Tarefas {#task-execution-issues}

### Problema: Tarefa Não Encontrada {#problem-task-not-found}

```
Error: Task 'deploy' not found
```

### Soluções {#solutions-3}

```bash
# List available tasks
xec config tasks list

# Check task definition
xec config get tasks.deploy
```

### Problema: Parâmetros de Tarefa Ausentes {#problem-task-parameters-missing}

```
Error: Required parameter 'version' not provided
```

### Solução {#solution-2}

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

### Problema: Falha na Etapa da Tarefa {#problem-task-step-failed}

```
Error: Step 'build' failed with exit code 1
```

### Etapas de Depuração {#debugging-steps}

```bash
# Run task with debug output
XEC_DEBUG=true xec run deploy

# Increase verbosity
xec run deploy --verbose
```

## Problemas de Perfil {#profile-issues}

### Problema: Perfil Não Encontrado {#problem-profile-not-found}

```
Error: Profile 'production' not found
```

### Soluções {#solutions-4}

```bash
# List profile definitions
xec config list --path profiles

# Check a specific profile
xec config get profiles.production
```

### Problema: Erro de Herança de Perfil {#problem-profile-inheritance-error}

```
Error: Cannot extend profile 'base': not found
```

### Solução {#solution-3}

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

## Problemas de Variáveis de Ambiente {#environment-variable-issues}

### Problema: Variável de Ambiente Não Definida {#problem-environment-variable-not-set}

```
Error: Environment variable 'API_KEY' is required but not set
```

### Soluções {#solutions-5}

#### 1. Defina a Variável de Ambiente {#1-set-environment-variable}

```bash
export API_KEY="your-api-key"
xec run deploy
```

#### 2. Use um Arquivo .env {#2-use-env-file}

```bash
# .env
API_KEY=your-api-key

# Load environment
source .env && xec run deploy
```

#### 3. Forneça um Valor Padrão {#3-provide-default}

```yaml
# Default values use a plain colon: everything after ':' is the default
vars:
  apiKey: ${env.API_KEY:development-key}
```

## Problemas de Permissão {#permission-issues}

### Problema: Permissão Negada {#problem-permission-denied}

```
Error: Permission denied: /var/log/app.log
```

### Soluções {#solutions-6}

#### 1. Use Sudo {#1-use-sudo}

```yaml
targets:
  hosts:
    server:
      sudo:
        enabled: true
        password: ${secrets.sudo_password}
```

#### 2. Corrija as Permissões de Arquivo {#2-fix-file-permissions}

```bash
# Change ownership
sudo chown $(whoami) /var/log/app.log

# Change permissions
chmod 644 /var/log/app.log
```

#### 3. Execute como Outro Usuário {#3-run-as-different-user}

```yaml
targets:
  containers:
    app:
      user: root  # Or appropriate user
```

## Problemas de Gerenciamento de Segredos {#secret-management-issues}

### Problema: Segredo Não Encontrado {#problem-secret-not-found}

```
Error: Secret 'database_password' not found
```

### Soluções {#solutions-7}

#### 1. Adicione o Segredo {#1-add-secret}

```bash
# Add secret to local store
xec secrets set database_password

# Or, with the env provider, set the variable (default prefix SECRET_)
export SECRET_DATABASE_PASSWORD="password"
```

#### 2. Configure o Provedor de Segredos {#2-configure-secret-provider}

Os provedores suportados são `local` (armazenamento em arquivo criptografado, o padrão), `env` (variáveis de ambiente) e `git` (arquivo criptografado no repositório):

```yaml
secrets:
  provider: env
  config:
    prefix: SECRET_
```

## Problemas de Desempenho {#performance-issues}

### Problema: Carregamento Lento da Configuração {#problem-slow-configuration-loading}

### Soluções {#solutions-8}

#### 1. Evite Substituições de Comando Custosas {#1-avoid-expensive-command-substitutions}

Toda referência `${cmd:...}` executa um comando de shell no momento do carregamento da configuração. Mantenha esses comandos rápidos ou substitua-os por valores estáticos ou variáveis de ambiente:

```yaml
vars:
  # Runs on every load — keep it cheap
  git_sha: ${cmd:git rev-parse --short HEAD}
```

#### 2. Habilite o Registro de Depuração para Encontrar o Gargalo {#2-enable-debug-logging-to-find-the-bottleneck}

```bash
# Shows which files are checked and loaded
XEC_DEBUG=true xec config view
```

### Problema: Pool de Conexões Esgotado {#problem-connection-pool-exhausted}

```
Error: Connection pool exhausted for hosts.production
```

### Solução {#solution-4}

```yaml
targets:
  hosts:
    production:
      connectionPool:
        min: 2
        max: 20  # Increase max connections
        idleTimeout: 300000
```

## Erros de Validação {#validation-errors}

### Problema: Falha na Validação de Esquema {#problem-schema-validation-failed}

```
Error: Configuration does not match schema: version is required
```

### Solução {#solution-5}

```yaml
# Add required fields
version: "1.0"  # Required
name: myapp     # Optional but recommended
```

### Problema: Incompatibilidade de Tipos {#problem-type-mismatch}

```
Error: Expected number for 'timeout', got string
```

### Solução {#solution-6}

```yaml
# Use correct types
timeout: 30000      # Number (milliseconds)
# Not: timeout: "30000"  # String
```

## Problemas de Importação e Módulos {#import-and-module-issues}

### Problema: Arquivo de Importação Não Encontrado {#problem-import-file-not-found}

```
Error: Cannot import 'profiles/production.yaml': File not found
```

### Soluções {#solutions-9}

```bash
# Check file exists
ls -la .xec/profiles/

# Create missing file
touch .xec/profiles/production.yaml

# Use correct path
$import:
  - ./profiles/production.yaml  # Relative to config file
```

## Estratégias de Depuração {#debugging-strategies}

### 1. Testes Incrementais {#1-incremental-testing}

```bash
# Test configuration step by step
xec config validate            # Basic validation
xec on hosts.production "echo ok"  # Test connectivity
xec run simple-task            # Test simple task
```

### 2. Testes Isolados {#2-isolation-testing}

```bash
# Point Xec at a minimal test configuration
XEC_CONFIG=test-config.yaml xec run test
```

### 3. Saída Detalhada {#3-verbose-output}

```bash
# Maximum verbosity
XEC_DEBUG=true xec run deploy --verbose

# Log to file
XEC_DEBUG=true xec run deploy 2>&1 | tee debug.log
```

### 4. Inspeção de Configuração {#4-configuration-inspection}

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

## Procedimentos de Recuperação {#recovery-procedures}

### Backup de Configuração {#configuration-backup}

```bash
# Backup configuration
cp -r .xec .xec.backup

# Version control
git add .xec/
git commit -m "Configuration backup"
```

### Redefinição de Configuração {#reset-configuration}

```bash
# Restore from backup or version control
cp -r .xec.backup .xec
git checkout -- .xec/

# Regenerate a fresh project configuration
xec new project
```

## Obtendo Ajuda {#getting-help}

### Ajuda Integrada {#built-in-help}

```bash
# General help
xec --help

# Command-specific help
xec config --help
xec run --help
```

### Recursos de Suporte {#support-resources}

1. **Documentação**: [Documentação do Xec](../../introduction/index.md)
2. **GitHub Issues**: https://github.com/xec-sh/xec/issues

### Relatando Problemas {#reporting-issues}

Ao relatar problemas, inclua:

```bash
# Configuration health check
xec config doctor > doctor-output.txt

# Debug log
XEC_DEBUG=true xec [command] --verbose 2>&1 > debug.log

# Error message
# Include full error message and stack trace
```

## Dicas de Prevenção {#prevention-tips}

### 1. Use Controle de Versão {#1-use-version-control}

```bash
git add .xec/
git commit -m "Working configuration"
```

### 2. Teste as Alterações {#2-test-changes}

```bash
# Test before applying
xec config validate
```

### 3. Documente as Alterações {#3-document-changes}

```yaml
# Add comments explaining configuration
vars:
  # Production API endpoint (updated 2024-01-15)
  apiUrl: https://api.example.com
```

### 4. Use Perfis {#4-use-profiles}

```yaml
# Separate environments
profiles:
  development:  # Safe testing
  production:   # Stable configuration
```

### 5. Monitore a Configuração {#5-monitor-configuration}

```bash
# Validate regularly (e.g. in CI or a cron job)
xec config validate

# Detect configuration drift against version control
git diff .xec/
```

## Próximos Passos {#next-steps}

- [Validação](./validation.md) - Validação de configuração
- [Melhores Práticas](./best-practices.md) - Evite problemas comuns

## Veja Também {#see-also}

- [Visão Geral da Configuração](../overview.md) - Fundamentos de configuração
- [Problemas Conhecidos](https://github.com/xec-sh/xec/issues) - Issues no GitHub
