---
title: "copy"
description: "Copie arquivos e diretórios entre alvos"
slug: "/pt-br/docs/commands/built-in/copy"
locale: "pt-br"
canonicalId: "commands/built-in/copy"
canonicalSha256: "5b38083cf450e5d7"
---

# copy {#copy}

Copie arquivos e diretórios entre alvos (local, hosts SSH, contêineres Docker, pods Kubernetes).

## Sinopse {#synopsis}

```bash
xec copy [options] <source> <destination>
xec cp [options] <source> <destination>  # Alias
```

## Descrição {#description}

O comando `copy` transfere arquivos e diretórios entre diferentes alvos no seu ambiente Xec. Ele oferece suporte à cópia entre qualquer combinação de sistema de arquivos local, hosts SSH, contêineres Docker e pods Kubernetes.

## Argumentos {#arguments}

- `<source>` - Caminho de origem no formato `[target:]path`
- `<destination>` - Caminho de destino no formato `[target:]path`

### Formato de Caminho {#path-format}

Os caminhos podem ser especificados como:
- `path` - Caminho local (relativo ou absoluto)
- `local:path` - Caminho local explícito
- `hosts.name:path` - Caminho em host SSH
- `containers.name:path` - Caminho em contêiner Docker
- `pods.name:path` - Caminho em pod Kubernetes

## Opções {#options}

### Opções Comuns {#common-options}

- `-o, --output <format>` - Formato de saída: `text` (padrão), `json`, `yaml`, `csv`
- `-c, --config <path>` - Caminho para o arquivo de configuração

### Opções Gerais {#general-options}

- `-p, --profile <profile>` - Perfil de configuração a ser utilizado
- `-i, --interactive` - Modo interativo para seleção de arquivos e opções
- `-r, --recursive` - Copiar diretórios recursivamente
- `--preserve` - Preservar atributos dos arquivos (timestamps, permissões)
- `-f, --force` - Forçar a sobrescrita de arquivos existentes
- `--parallel` - Copiar múltiplos arquivos em paralelo
- `--max-concurrent <n>` - Máximo de operações de cópia simultâneas (padrão: 4)
- `-v, --verbose` - Habilitar saída detalhada
- `-q, --quiet` - Suprimir saída
- `--dry-run` - Pré-visualizar as operações de cópia sem executá-las

## Exemplos {#examples}

### Cópia Básica de Arquivo {#basic-file-copy}

Copie um único arquivo da máquina local para um destino remoto:

```bash
# Copy file to SSH host
xec copy ./config.json hosts.web-server:/etc/app/config.json

# Copy file from Docker container
xec copy containers.app:/app/data.csv ./backup/data.csv

# Copy file from Kubernetes pod
xec copy pods.database:/var/lib/mysql/backup.sql ./backups/
```

### Cópia de Diretório {#directory-copy}

Copie diretórios inteiros com a flag `-r`:

```bash
# Copy directory to Docker container
xec copy -r ./src containers.app:/app/src

# Copy directory from SSH host
xec copy -r hosts.backup:/var/backups/ ./local-backups/

# Copy with attribute preservation
xec copy -r --preserve ./build/ hosts.prod:/var/www/html/
```

### Múltiplos Alvos {#multiple-targets}

Copie de/para múltiplos alvos usando curingas (wildcards):

```bash
# Copy from all containers
xec copy containers.*:/app/config.json ./configs/{name}.json

# Copy to multiple SSH hosts
xec copy ./deploy.sh hosts.web-*:/tmp/deploy.sh

# Copy between multiple targets
xec copy containers.app:/data/* hosts.backup:/backup/app/
```

### Cópia Entre Alvos Diferentes {#cross-target-copy}

Copie diretamente entre diferentes tipos de alvo:

```bash
# From Docker to SSH
xec copy containers.db:/backup.sql hosts.backup:/var/backups/

# From SSH to Kubernetes
xec copy hosts.source:/data/* pods.processor:/input/

# From Kubernetes to Docker
xec copy pods.app:/logs/* containers.logstash:/data/
```

### Uso Avançado {#advanced-usage}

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

## Padrões e Curingas {#patterns-and-wildcards}

O comando `copy` oferece suporte a diversos padrões de correspondência:

- `*` - Corresponde a quaisquer caracteres
- `?` - Corresponde a um único caractere
- `{a,b,c}` - Expansão de chaves
- `**` - Correspondência recursiva (quando usado em caminhos)

```bash
# Copy all log files
xec copy hosts.server:/var/log/*.log ./logs/

# Copy specific file types
xec copy ./src/**/*.js containers.app:/app/src/

# Copy from multiple specific targets
xec copy {hosts.web1,hosts.web2}:/etc/nginx/nginx.conf ./configs/
```

## Resolução de Alvos {#target-resolution}

Os alvos são resolvidos a partir do seu `.xec/config.yaml`:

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

## Considerações de Desempenho {#performance-considerations}

- Use `--parallel` para operações com múltiplos arquivos
- Ajuste `--max-concurrent` de acordo com a capacidade da rede
- Arquivos grandes são transmitidos via streaming, sem serem carregados integralmente em memória
- Indicação de progresso exibida para operações longas

## Tratamento de Erros {#error-handling}

O comando trata erros comuns de forma adequada:

- Arquivo de origem não encontrado
- Permissão negada no destino
- Problemas de conectividade de rede
- Alvo inacessível
- Problemas de espaço em disco

Use `-v, --verbose` para obter informações detalhadas sobre erros.

## Notas de Segurança {#security-notes}

- Autenticação por chave SSH preferível ao uso de senhas
- Permissões de arquivo preservadas com `--preserve`
- Arquivos temporários removidos em caso de falha
- Dados sensíveis não registrados no modo detalhado

## Comandos Relacionados {#related-commands}

- [on](on.md) - Executar comandos em hosts SSH
- [in](in.md) - Executar comandos em contêineres/pods
- [watch](watch.md) - Monitorar alterações em arquivos

## Configuração {#configuration}

Os padrões do comando podem ser definidos em `.xec/config.yaml`:

```yaml
commands:
  copy:
    recursive: true
    preserve: true
    maxConcurrent: 8
```

## Códigos de Saída {#exit-codes}

- `0` - Sucesso
- `1` - Erro geral
- `2` - Argumentos inválidos
- `3` - Origem não encontrada
- `4` - Erro no destino
- `5` - Erro de rede
