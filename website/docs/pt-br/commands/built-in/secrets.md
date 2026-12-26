---
title: "secrets"
description: "Gerencie segredos com segurança pela CLI"
slug: "/pt-br/docs/commands/built-in/secrets"
locale: "pt-br"
canonicalId: "commands/built-in/secrets"
canonicalSha256: "4e70e4c993dbedab"
---

# secrets {#secrets}

Gerencie segredos e dados de configuração sensíveis com segurança.

## Sinopse {#synopsis}

```bash
xec secrets [subcommand] [args...] [options]
xec secret [subcommand] [args...] [options]  # Alias
xec s [subcommand] [args...] [options]       # Short alias
```

## Descrição {#description}

O comando `secrets` oferece armazenamento seguro e gerenciamento de dados sensíveis como senhas, chaves de API, tokens e certificados. Os segredos são criptografados em repouso e podem ser referenciados em arquivos de configuração e scripts.

## Subcomandos {#subcommands}

### set {#set}

Define o valor de um segredo. Em um terminal, o valor é solicitado com um prompt mascarado; quando a entrada padrão (`stdin`) é redirecionada via pipe, a entrada recebida se torna o valor (menos uma quebra de linha final).

```bash
xec secrets set <key> [options]
```

**Opções:**
- `--value <value>` - Valor do segredo. Visível na lista de processos enquanto o comando é executado — dê preferência ao prompt ou ao stdin.

**Exemplos:**
```bash
# Interactive mode (recommended - secure prompt)
xec secrets set DATABASE_PASSWORD

# Piped stdin (recommended for scripts and CI)
printf '%s' "$DB_PASS" | xec secrets set DATABASE_PASSWORD
xec secrets set JWT_PRIVATE_KEY < private.key

# --value works, but the value is visible in `ps` and shell history
xec secrets set API_KEY --value "sk-1234567890abcdef"
```

### get {#get}

Recupera o valor de um segredo.

```bash
xec secrets get <key>
```

**Exemplos:**
```bash
# Get secret value (outputs to stdout)
xec secrets get DATABASE_PASSWORD

# Use in scripts
DB_PASS=$(xec secrets get DATABASE_PASSWORD)

# Use in other commands
curl -H "Authorization: Bearer $(xec secrets get API_TOKEN)" https://api.example.com
```

### list {#list}

Lista todas as chaves de segredos (os valores nunca são exibidos).

```bash
xec secrets list
xec secrets ls  # Alias
```

`-o json` retorna `{ "secrets": [...], "total": n }`, e funciona tanto no subcomando quanto no grupo — `secrets list -o json` e `secrets -o json list` representam a mesma solicitação. (Todas as flags padrão estavam ausentes aqui até a versão 0.10.2: este comando usava um parser próprio e respondia "unknown option" para `-o`.)

**Exemplos:**
```bash
# List all secrets
xec secrets list

# Output:
# Found 3 secrets:
#   • DATABASE_PASSWORD
#   • API_KEY  
#   • JWT_PRIVATE_KEY
```

### delete {#delete}

Exclui um segredo.

```bash
xec secrets delete <key> [options]
xec secrets rm <key> [options]  # Alias
```

**Opções:**
- `-f, --force` - Pula o prompt de confirmação

**Exemplos:**
```bash
# Delete with confirmation
xec secrets delete OLD_API_KEY

# Force delete without confirmation
xec secrets delete OLD_API_KEY --force
```

### generate {#generate}

Gera um segredo aleatório.

```bash
xec secrets generate <key> [options]
```

**Opções:**
- `-l, --length <length>` - Comprimento do segredo (padrão: 32)
- `-f, --force` - Sobrescreve um segredo existente sem confirmação

**Exemplos:**
```bash
# Generate 32-character secret
xec secrets generate SESSION_SECRET

# Generate custom length
xec secrets generate API_SECRET -l 64

# Force overwrite existing
xec secrets generate TEMP_TOKEN -l 16 --force
```

### export {#export}

Exporta segredos (AVISO: gera saída em texto puro).

```bash
xec secrets export [options]
```

**Opções:**
- `-f, --format <format>` - Formato de saída: json, env (padrão: json)
- `--force` - Pula o aviso de confirmação

**Exemplos:**
```bash
# Export as JSON (with warning prompt)
xec secrets export

# Export as environment variables
xec secrets export -f env

# Skip confirmation (dangerous!)
xec secrets export --force
```

### import {#import}

Importa segredos de um arquivo ou do stdin.

```bash
xec secrets import [options]
```

**Opções:**
- `-f, --file <file>` - Arquivo de entrada (usa o stdin caso não seja fornecido)
- `--format <format>` - Formato de entrada: json, env (padrão: json)

**Exemplos:**
```bash
# Import from JSON file
xec secrets import -f secrets.json

# Import from environment format
xec secrets import -f .env --format env

# Import from stdin
cat secrets.json | xec secrets import

# Import environment variables from stdin
echo "SECRET_API_KEY=value123" | xec secrets import --format env
```

## Modo Interativo {#interactive-mode}

Quando chamado sem argumentos, o comando secrets entra no modo interativo:

```bash
xec secrets
```

O modo interativo oferece uma interface baseada em menus para todas as operações com segredos, com prompts de segurança e validação aprimorados. Ele requer um terminal; em um pipe ou ambiente de CI, ele encerra com um erro informando os subcomandos a serem usados no lugar.

## Uso Não Interativo {#non-interactive-use}

Quando o stdout não é um terminal (um pipe, CI, `NO_COLOR`), a saída consiste apenas em linhas simples — sem spinners, quadros ou cores — para que a substituição de comando capture valores limpos:

```bash
VAL=$(xec secrets get API_KEY)       # the value, nothing else
xec secrets list | xargs -n1 echo    # bare keys, one per line
TOKEN=$(xec secrets generate token)  # generated value alone on stdout
```

Mensagens de status vão para o stderr. Qualquer operação que solicitaria confirmação — confirmações de `delete` e `export`, ou `generate` sobre uma chave existente — é recusada sem `--force` em vez de ficar travada aguardando entrada.

## Armazenamento de Segredos {#secret-storage}

### Criptografia {#encryption}

Os segredos são criptografados usando criptografia padrão da indústria:

- **Algoritmo**: AES-256-GCM
- **Derivação de chave**: scrypt, que é intensiva em memória e, portanto, resiste a ataques por GPU aos quais o PBKDF2 não resiste
- **Salt**: Único por segredo
- **IV**: Único por segredo

### Local de Armazenamento {#storage-location}

Os segredos pertencem ao projeto a partir do qual são usados. O armazenamento fica ao lado da configuração:

:::filetree{title="<projeto>/.xec/secrets/"}
- `.gitignore` — Gravado no primeiro uso; exclui todo o diretório
- `.index.json` — Quais chaves existem, não seus valores
- `<sha256>.secret` — Um registro criptografado por chave, permissão 0600
:::
O `.gitignore` fica dentro do armazenamento propositalmente. Os segredos residem na árvore de trabalho, a um `git add -A` de serem publicados, e uma credencial no histórico de um repositório não é removida simplesmente apagando o arquivo depois — por isso, o próprio armazenamento se exclui em vez de depender de alguém ter pensado nisso antes do primeiro commit. Se você editar esse arquivo, a sua versão é mantida.

Um armazenamento em `~/.xec/secrets/` de uma versão anterior não é lido nem movido. O `xec secrets` informa isso uma vez, com o comando para copiar o que você desejar:

```bash
cp -R ~/.xec/secrets/. .xec/secrets/
```

### Suporte a Provedores {#provider-support}

Três provedores estão implementados:

- **local** (padrão): arquivos criptografados, conforme descrito acima
- **env**: lê do ambiente do processo; útil em CI, onde a plataforma já guarda os segredos
- **git**: registros criptografados commitados junto com o código, para equipes que os compartilham dessa forma

`vault`, `1password`, `aws-secrets` e `dotenv` são nomes reconhecidos, mas não implementados. Configurar um deles gera um erro em vez de recorrer silenciosamente a `local` — um fallback faria você acreditar que seus valores estão em um lugar onde não estão.

## Usando Segredos {#using-secrets}

### Na linha de comando {#on-the-command-line}

`secret://name` em `--env` lê o valor localmente e o entrega por meio do ambiente do processo remoto:

```bash
xec secrets set pgpw
xec on hosts.db "psql -c '\\dt'" -e PGPASSWORD=secret://pgpw
xec in containers.app "./migrate.sh" -e PGPASSWORD=secret://pgpw
```

Escrito literalmente — `-e PGPASSWORD=hunter2` — o valor fica no histórico do seu shell, em qualquer log que exiba a invocação e no `ps` do outro lado. Uma referência nunca chega a fazer parte da linha de comando: SSH, docker e kubectl transmitem o ambiente fora de banda.

O valor também é registrado no mascarador antes de trafegar, portanto é ocultado em ecos de comando, saída em streaming, eventos e mensagens de erro, mesmo que o comando o imprima:

```console
$ xec in app 'echo "connecting with $PGPASSWORD"' -e PGPASSWORD=secret://pgpw
connecting with [REDACTED]
```

Uma referência a uma chave que não existe falha antes que qualquer coisa seja executada em qualquer lugar, informando o nome da chave.

## Usando Segredos na Configuração {#using-secrets-in-configuration}

### Interpolação de Variáveis {#variable-interpolation}

Referencie segredos em arquivos de configuração:

```yaml
# .xec/config.yaml
vars:
  DATABASE_URL: "postgresql://user:${secret:DATABASE_PASSWORD}@localhost/myapp"
  API_ENDPOINT: "https://api.example.com"
  
targets:
  hosts:
    production:
      host: prod.example.com
      username: deployer
      privateKey: ~/.ssh/id_rsa
      passphrase: "${secret:SSH_PASSPHRASE}"
```

### Parâmetros de Tarefas {#task-parameters}

Use segredos em definições de tarefas:

```yaml
tasks:
  deploy:
    description: Deploy to production
    steps:
      - name: Deploy
        command: |
          docker run --rm \
            -e DATABASE_PASSWORD="${secret:DATABASE_PASSWORD}" \
            -e API_KEY="${secret:API_KEY}" \
            myapp:latest
```

### Acesso em Scripts {#script-access}

Acesse segredos em scripts:

```javascript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const dbPassword = await secrets.get('DATABASE_PASSWORD');
const apiKey = await secrets.get('API_KEY');

// Connection string with secret
const connectionString = `postgresql://user:${encodeURIComponent(dbPassword ?? "")}@localhost/myapp`;

// HTTP request with secret
const response = await fetch('https://api.example.com/data', {
  headers: {
    'Authorization': `Bearer ${apiKey}`
  }
});
```

## Validação de Segredos {#secret-validation}

### Formato da Chave {#key-format}

As chaves de segredos devem seguir regras específicas:

- Começar com uma letra (A-Z, a-z)
- Conter apenas letras, números, hífens, pontos e sublinhados
- Exemplos: `API_KEY`, `database.password`, `jwt-secret`

### Restrições de Valor {#value-constraints}

- Comprimento mínimo: 1 caractere
- Comprimento máximo: 64KB
- Suporte para dados binários (codificados em base64)
- Codificação de texto UTF-8

## Formatos de Exportação {#export-formats}

### Formato JSON {#json-format}

```json
{
  "DATABASE_PASSWORD": "secret123",
  "API_KEY": "sk-1234567890abcdef",
  "JWT_PRIVATE_KEY": "-----BEGIN PRIVATE KEY-----\n..."
}
```

### Formato de Ambiente {#environment-format}

```bash
export SECRET_DATABASE_PASSWORD="secret123"
export SECRET_API_KEY="sk-1234567890abcdef"
export SECRET_JWT_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
..."
```

Observação: O formato de ambiente prefixa as chaves com `SECRET_` e as converte para maiúsculas com sublinhados.

## Formatos de Importação {#import-formats}

### Importação JSON {#json-import}

```bash
# Create secrets.json
{
  "database-password": "secret123",
  "api.key": "sk-1234567890abcdef"
}

# Import
xec secrets import -f secrets.json
```

### Importação de Ambiente {#environment-import}

```bash
# Create .env file
SECRET_DATABASE_PASSWORD=secret123
SECRET_API_KEY=sk-1234567890abcdef

# Import (strips SECRET_ prefix)
xec secrets import -f .env --format env
```

## Boas Práticas de Segurança {#security-best-practices}

### Criação de Segredos {#secret-creation}

1. **Use o modo interativo** para entrada de segredos (evita o histórico do shell)
2. **Gere segredos aleatórios** sempre que possível
3. **Use nomes significativos** que indiquem a finalidade
4. **Faça rotação dos segredos regularmente**

```bash
# Good: Interactive input
xec secrets set DATABASE_PASSWORD

# Good: Piped stdin in scripts
printf '%s' "$GENERATED" | xec secrets set DATABASE_PASSWORD

# Bad: Visible in shell history and the process list
xec secrets set DATABASE_PASSWORD --value "secret123"
```

### Uso de Segredos {#secret-usage}

1. **Nunca registre valores de segredos em logs**
2. **Use variáveis de ambiente** nos processos
3. **Limite o escopo dos segredos** aos componentes necessários
4. **Audite o acesso aos segredos**

### Segurança do Armazenamento {#storage-security}

1. **Backups regulares** do armazenamento criptografado de segredos
2. **Armazenamento seguro de backups**
3. **Rotação de chaves** para segredos de longa duração
4. **Monitoramento de acesso**

## Backup e Recuperação {#backup-and-recovery}

### Backup Manual {#manual-backup}

```bash
# Backup encrypted secrets
cp -r ~/.xec/secrets/ ~/backups/xec-secrets-$(date +%Y%m%d)

# Export for migration (WARNING: plain text)
xec secrets export > secrets-backup.json
```

### Recuperação {#recovery}

```bash
# Restore from backup
cp -r ~/backups/xec-secrets-20231201/ ~/.xec/secrets/

# Import from export
xec secrets import -f secrets-backup.json
```

## Migração Entre Sistemas {#migration-between-systems}

### Exportar da Origem {#export-from-source}

```bash
# On source system
xec secrets export -f json > secrets.json
```

### Importar no Destino {#import-to-target}

```bash
# On target system
xec secrets import -f secrets.json

# Or via stdin
cat secrets.json | xec secrets import
```

## Solução de Problemas {#troubleshooting}

### Problemas Comuns {#common-issues}

**Erros de "Permission denied":**
```bash
# Fix permissions
chmod 700 ~/.xec/secrets/
chmod 600 ~/.xec/secrets/*
```

**Erros de "Secret not found":**
```bash
# List available secrets
xec secrets list

# Check secret name spelling
xec secrets list | grep -i "partial_name"
```

**Erros de "Decryption failed":**
- Indica armazenamento de segredos corrompido ou chave de criptografia incorreta
- Restaure a partir de um backup, se disponível
- Recrie os segredos, se necessário

### Modo de Depuração {#debug-mode}

```bash
# Enable debug logging
export XEC_DEBUG=secrets
xec secrets list
```

## Considerações de Desempenho {#performance-considerations}

- **Cache**: Por segurança, segredos não são armazenados em cache por padrão
- **Operações em lote**: Use importação/exportação para múltiplos segredos
- **Armazenamento em rede**: Evite sistemas de arquivos em rede para armazenar segredos
- **Derivação de chave**: O primeiro acesso pode ser mais lento devido ao PBKDF2

## Comandos Relacionados {#related-commands}

- [config](config.md) - Gerenciar configurações com referências a segredos
- [run](run.md) - Executar scripts com acesso a segredos
- [inspect](inspect.md) - Inspecionar configurações (os segredos são mascarados)

## Configuração {#configuration}

O comportamento dos segredos pode ser configurado em `.xec/config.yaml`:

```yaml
secrets:
  provider: file  # file, keyring, vault
  
  # File provider settings
  file:
    directory: ~/.xec/secrets
    
  # Keyring provider settings
  keyring:
    service: xec
    
  # Vault provider settings
  vault:
    address: https://vault.example.com
    path: secret/xec
```

## Códigos de Saída {#exit-codes}

- `0` - Sucesso
- `1` - Erro geral
- `2` - Argumentos inválidos
- `3` - Segredo não encontrado
- `4` - Erro de criptografia/descriptografia
- `5` - Erro de permissão
