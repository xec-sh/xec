---
sidebar_position: 2
title: "Tratamento de Erros"
description: "Classifique falhas de comando, preserve resultados e verifique a recuperação"
slug: "/pt-br/docs/guides/advanced/error-handling"
locale: "pt-br"
canonicalId: "guides/advanced/error-handling"
canonicalSha256: "fda8736b6c025667"
---

# Tratamento de Erros {#error-handling}

## Problema {#problem}

Um comando pode falhar antes de iniciar, encerrar com um erro, atingir o tempo limite ou perder sua
conexão após alterar o estado remoto. Registre o resultado observado e deixe que a
aplicação decida quais operações podem ser repetidas com segurança.

Os diagnósticos da CLI retêm explicações aninhadas de `Error.cause` e falhas paralelas
de `AggregateError`. A saída em texto os exibe sem exigir o modo verbose;
JSON e YAML incluem um array `causes`. Ambos usam o mesmo mascaramento de credenciais.
Referências cíclicas são deduplicadas; um limite de 32 causas é relatado explicitamente
quando entradas adicionais são omitidas.

## Pré-requisitos {#prerequisites}

- Xec CLI e seus pacotes públicos
- Promises em JavaScript e `async`/`await`
- Uma verificação de integridade e um procedimento de recuperação específicos da aplicação para implantações

## Solução {#solution}

### Passo 1: Tratamento básico de erros {#step-1-basic-error-handling}

O Xec rejeita saídas diferentes de zero por padrão. `CommandError` expõe o resultado do
comando que falhou. `ExecutionError.kind` também classifica falhas de transporte e ciclo
de vida.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) {
    console.error(error.exitCode, error.stderr);
  } else if (error instanceof ExecutionError) {
    console.error(error.kind, error.message);
  }
  throw error;
}
```

Para uma saída diferente de zero esperada, inspecione o resultado explicitamente. `.nothrow()` ainda
permite que falhas de transporte causem rejeição.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) {
  console.log('Working tree contains changes');
} else if (!result.ok) {
  throw new Error(`Git inspection failed with exit ${result.exitCode}`);
}
```

### Passo 2: Contexto e enriquecimento de erros {#step-2-error-context-and-enrichment}

Anexe o erro original como `cause`. Mantenha o contexto estruturado limitado aos campos
de que o operador precisa, como um identificador de operação e de alvo.

```typescript
import { $ } from '@xec-sh/core';

async function buildApplication(projectDirectory: string): Promise<void> {
  try {
    await $.cd(projectDirectory)`npm run build`;
  } catch (cause) {
    throw new Error(`Build failed in ${projectDirectory}`, { cause });
  }
}

await buildApplication(process.cwd());
```

A causa preserva o tipo de erro do Xec e o resultado classificado. Evite serializar uma
configuração ou um ambiente inteiro, pois isso pode incluir credenciais.

### Passo 3: Tratamento de erros na execução remota {#step-3-remote-execution-error-handling}

Use o próprio timeout do comando e o auxiliar compartilhado `parallel`. Os resultados preservam
a ordem de entrada, incluindo erros retornados antes que um comando pudesse ser concluído.

```typescript
import { $, parallel, ExecutionError } from '@xec-sh/core';

const hosts = ['deploy@web-1', 'deploy@web-2'];
const result = await parallel(
  hosts.map(host => $.ssh(host)`systemctl is-active app`.timeout('10s').nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, observation] of result.results.entries()) {
  if (observation instanceof ExecutionError) {
    console.error(hosts[index], observation.kind, observation.message);
  } else if (observation instanceof Error) {
    console.error(hosts[index], observation.message);
  } else {
    console.log(hosts[index], observation.exitCode, observation.stdout.trim());
  }
}
if (result.failed.length > 0) process.exitCode = 1;
```

Uma falha `outcome-unknown` exige a leitura do estado durável da aplicação remota
antes de tentar novamente uma mutação. Um erro de conexão por si só não pode determinar
se a operação remota surtiu efeito.

### Passo 4: Recuperação de erros em estilo transacional {#step-4-transaction-style-error-recovery}

Use o mecanismo de transação do banco de dados para operações que o suportam. Os
arquivos de migração PostgreSQL a seguir devem conter SQL compatível com transações.
`ON_ERROR_STOP` faz um erro SQL falhar o comando e `--single-transaction`
mantém ambos os arquivos em uma única transação.

```typescript
import { $ } from '@xec-sh/core';

await $`psql --dbname app --set ON_ERROR_STOP=1 --single-transaction \
  --file migrations/schema.sql --file migrations/data.sql`;
```

Operações entre serviços precisam de recuperação explícita. Defina a versão anterior,
seu procedimento de restauração e uma etapa de verificação no contrato de implantação da
aplicação. Preserve as falhas tanto da operação tentada quanto da recuperação.
Este wrapper aceita esses procedimentos do chamador.

```typescript
export async function withRecovery(
  apply: () => Promise<void>,
  restore: () => Promise<void>,
  verifyRestored: () => Promise<void>
): Promise<void> {
  try {
    await apply();
  } catch (failure) {
    try {
      await restore();
      await verifyRestored();
    } catch (recoveryFailure) {
      throw new AggregateError([failure, recoveryFailure], 'Operation and recovery failed');
    }
    throw new Error('Operation failed and the previous state was verified', { cause: failure });
  }
}
```

Use este wrapper apenas quando a aplicação puder determinar o resultado da operação que falhou
e suportar a recuperação declarada. Mantenha o registro durável da implantação
e quaisquer backups exigidos por esse procedimento. Para estratégias em múltiplos alvos, use a
API de implantação compartilhada. [Operações de implantação](../../ops/deploy.md)

### Passo 5: Agregação e relato de erros {#step-5-error-aggregation-and-reporting}

O motor já emite eventos estruturados de comando. Inscreva-se uma vez e encaminhe
apenas os campos exigidos pelo seu backend de logs.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '30s' });
engine.on('command:error', event => {
  console.error(JSON.stringify({
    type: 'command:error',
    at: event.timestamp,
    adapter: event.adapter,
    error: event.error,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    type: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

## Boas práticas {#best-practices}

- Aguarde cada operação e sua limpeza antes de encerrar o script.
- Use códigos de saída, sinais e `FailureKind` ao decidir como recuperar.
- Repita comandos somente leitura ou idempotentes com uma política limitada.
- Verifique o estado restaurado antes de registrar a recuperação como concluída.
- Mantenha segredos fora dos campos de contexto e use o limite compartilhado de redação.

## Armadilhas comuns {#common-pitfalls}

Uma string de comando mantida em uma variável pertence a `$.exec(command)`. Uma interpolação com
tag representa um argumento. Construa comandos dinâmicos a partir de um executável confiável
e argumentos separados sempre que possível.

```typescript
import { $ } from '@xec-sh/core';

const script = 'build';
await $.exec('npm', { args: ['run', script], shell: false });
```

## Solução de problemas {#troubleshooting}

### Problema: Repetir o que o erro já diz {#issue-restating-what-the-error-already-says}

A mensagem de erro inclui a falha do comando e o local da chamada. Inspecione campos
individuais para tomar decisões e imprima a mensagem para diagnósticos.

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.message);
  throw error;
}
```

### Problema: Concorrência manual para fan-out simples {#issue-hand-rolled-concurrency-for-simple-fan-out}

`parallel()` limita a execução e coleta os resultados de sucesso e falha.

```typescript
import { parallel } from '@xec-sh/core';

const result = await parallel(['npm run lint', 'npm test'], { maxConcurrent: 2 });
if (result.failed.length > 0) throw new AggregateError(result.failed, 'Checks failed');
```

### Problema: Erros sem contexto {#issue-errors-without-context}

Capture erros no ponto de entrada aguardado. Uma operação de nível superior rejeitada deve
deixar um status de saída de falha após a limpeza aguardada.

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### Problema: Detalhes de erro perdidos {#issue-lost-error-details}

Use o campo padrão `cause` ao adicionar uma mensagem no nível da operação.

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`npm test`;
} catch (cause) {
  throw new Error('Release qualification failed', { cause });
}
```

### Problema: Tratamento de timeouts {#issue-timeout-handling}

Anexe o prazo ao comando para que o adaptador seja dono do encerramento e de sua
confirmação. Um timeout em uma promise não relacionada deixa o processo em execução.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Problema: Vazamento de recursos {#issue-resource-leaks}

Descarte o motor proprietário em `finally`. Feche recursos obtidos a partir da API do alvo,
como túneis, no escopo em que foram criados.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

## Guias relacionados {#related-guides}

- [Depuração](../development/debugging.md)
- [Testes](../automation/testing.md)
- [Segurança](./security.md)
