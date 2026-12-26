---
title: "Backup e Restauração"
description: "Implemente estratégias de backup e restauração usando o Xec"
slug: "/pt-br/docs/recipes/maintenance/backup-restore"
locale: "pt-br"
canonicalId: "recipes/maintenance/backup-restore"
canonicalSha256: "2ed55057fecde9e5"
source_files:
  - packages/core/src/core/execution-engine.ts
  - apps/xec/src/commands/run.ts
---

# Backup e Restauração {#backup-and-restore}

## Problema {#problem}

Implementar procedimentos confiáveis de backup e restauração para bancos de dados, arquivos, configurações e estado da aplicação em diferentes ambientes, garantindo integridade dos dados e tempo de inatividade mínimo.

## Solução {#solution}

O Xec orquestra as ferramentas de banco de dados e as verificações de aceitação da aplicação. Esta receita cria um arquivo do PostgreSQL, registra seu digest após a conclusão bem-sucedida e o verifica antes da restauração para um banco de dados vazio separado. Ela não reivindica consistência automática entre bancos de dados nem fornece um agendador de retenção.

## Exemplo Rápido {#quick-example}

```typescript
const source = process.env.PGSERVICE;
if (!source) throw new Error('Select a PostgreSQL connection service with PGSERVICE');
const file = `backup-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`;
await $`pg_dump --dbname ${`service=${source}`} --format=custom --file ${file}`;
await $`pg_restore --list ${file}`;
// Listing confirms archive readability, not application-level restore acceptance.
```

## Receitas Completas de Backup e Restauração {#complete-backup-and-restore-recipes}

### Configuração {#configuration}

```yaml
version: '1.0'
tasks:
  backup:
    description: Create and verify a PostgreSQL archive
    command: xec run scripts/backup.ts
  restore:
    description: Restore a verified archive into a separate empty test database
    params:
      - name: directory
        required: true
    command: xec run scripts/restore.ts ${params.directory}
```

### Script Abrangente de Backup {#comprehensive-backup-script}

```typescript
// scripts/backup.ts — pg_service.conf and credentials are provisioned separately.
import { mkdir, mkdtemp, writeFile, rename } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const source = process.env.PGSERVICE;
if (!source) throw new Error('PGSERVICE is required');
const root = path.resolve('backups');
await mkdir(root, { recursive: true, mode: 0o700 });
const directory = await mkdtemp(path.join(root, 'postgres-'));
const pending = path.join(directory, 'postgres.dump.pending');
await $`pg_dump --dbname ${`service=${source}`} --format=custom --file ${pending}`.timeout(3_600_000);
await $`pg_restore --list ${pending}`.quiet();
const hash = createHash('sha256');
for await (const chunk of createReadStream(pending)) hash.update(chunk);
await rename(pending, path.join(directory, 'postgres.dump'));
const manifest = {
  protocol: 1,
  source,
  file: 'postgres.dump',
  sha256: hash.digest('hex'),
  createdAt: new Date().toISOString()
};
await writeFile(path.join(directory, 'manifest.json'), JSON.stringify(manifest, null, 2), { mode: 0o600, flag: 'wx' });
console.log(`Verified archive: ${directory}`);
// An interrupted backup has no manifest. Retention/deletion is a separate policy.
const destination = process.env.BACKUP_S3_URI;
if (destination) await $`aws s3 cp ${directory} ${destination} --recursive`;
```

### Script de Restauração {#restore-script}

```typescript
// scripts/restore.ts — the operator provisions a separate empty destination.
import { readFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';

const directory = args[0];
const target = process.env.RESTORE_SERVICE;
if (!directory || !target) throw new Error('Pass a backup directory and RESTORE_SERVICE');
const manifest: unknown = JSON.parse(await readFile(path.join(directory, 'manifest.json'), 'utf8'));
if (!manifest || typeof manifest !== 'object' || !('protocol' in manifest) || manifest.protocol !== 1 ||
    !('file' in manifest) || manifest.file !== 'postgres.dump' ||
    !('source' in manifest) || typeof manifest.source !== 'string' ||
    !('sha256' in manifest) || typeof manifest.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(manifest.sha256)) {
  throw new Error('Invalid backup manifest');
}
if (target === manifest.source) throw new Error('Restore acceptance must use a separate destination');
const file = path.join(directory, manifest.file);
const hash = createHash('sha256');
for await (const chunk of createReadStream(file)) hash.update(chunk);
if (hash.digest('hex') !== manifest.sha256) throw new Error('Archive checksum mismatch');
// Verify before touching the destination. No DROP, --clean or blanket extraction.
await $`pg_restore --list ${file}`.quiet();
await $`pg_restore --exit-on-error --single-transaction --no-owner --dbname ${`service=${target}`} ${file}`.timeout(3_600_000);
// This application-owned script verifies rows, invariants and compatibility.
await $`npm run verify:restored-db`.env({ PGSERVICE: target });
console.log('Restore and application verification completed');
```

## Exemplos de Uso {#usage-examples}

```bash
PGSERVICE=source-readonly xec run scripts/backup.ts
RESTORE_SERVICE=isolated-restore xec run scripts/restore.ts backups/postgres-example
```

Configure primeiro os nomes de serviço do PostgreSQL e o comando `verify:restored-db` da aplicação. Agende o comando de backup por meio de um agendador de serviços existente. Armazene um manifesto autenticado de forma independente ou um digest confiável quando detectar a substituição maliciosa de arquivos for importante; apenas um checksum colocalizado não é uma assinatura.

## Preset de serviço PostgreSQL {#postgresql-service-preset}

`PostgreSQLFluentAPI.backup(path)` grava um dump SQL simples dentro de seu contêiner.
`restore(path)` lê esse caminho do contêiner para o banco de dados configurado e existente
usando `psql -X -v ON_ERROR_STOP=1 --single-transaction -f`. Ele ignora `.psqlrc`,
rejeita erros de SQL e desabilita retentativas automáticas herdadas e `nothrow`.
Dumps comuns produzidos por `backup()` fazem commit juntos ou sofrem rollback em erros de SQL.

Restaure apenas dumps confiáveis em um destino que você tenha preparado para restauração;
o preset não interrompe escritores da aplicação nem verifica a propriedade do destino.
Arquivos em formato customizado exigem `pg_restore`, como na receita acima. Scripts com
`CREATE DATABASE` ou `VACUUM` são incompatíveis com essa transação. Scripts que
emitem seu próprio `BEGIN`/`COMMIT`, trocam de conexão ou alteram `ON_ERROR_STOP` não são
suportados e podem anular sua atomicidade ou detecção de erros. Não há fallback
para uma restauração não transacional. Consulte o [contrato de transação do psql](https://www.postgresql.org/docs/current/app-psql.html).

Uma conexão ou resposta perdida não prova que o banco de dados fez rollback: o
commit pode já ter sido concluído. Inspecione o destino antes de repetir uma
restauração. Este método não possui um diário durável de restauração nem retomada automática.

## Boas Práticas {#best-practices}

1. **Teste procedimentos de restauração** regularmente
2. **Use a regra de backup 3-2-1** (3 cópias, 2 mídias diferentes, 1 fora do local)
3. **Criptografe backups sensíveis** antes do armazenamento
4. **Monitore sucesso/falha de backups**
5. **Documente procedimentos de restauração**
6. **Implemente políticas de rotação de backups**
7. **Verifique a integridade dos backups** com checksums

## Tópicos Relacionados {#related-topics}

- [Verificações de Saúde](health-checks.md)
- [Renovação de Certificados](certificate-renewal.md)
- [Agregação de Logs](log-aggregation.md)
- [Verificações de Saúde](health-checks.md)
