---
title: "Padrões de Tratamento de Erros"
description: "Padrões de tratamento de erros para scripts de produção"
slug: "/pt-br/docs/scripting/patterns/error-handling"
locale: "pt-br"
canonicalId: "scripting/patterns/error-handling"
canonicalSha256: "65b366f49e274c7a"
---

# Padrões de Tratamento de Erros {#error-handling-patterns}

O tratamento robusto de erros é crucial para scripts de produção. Este guia aborda padrões abrangentes de tratamento de erros para scripts Xec, desde try-catch básico até estratégias avançadas de recuperação.

## Tratamento básico de erros {#basic-error-handling}

### Padrão Try-Catch {#try-catch-pattern}

```typescript
import { $, CommandError, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`.timeout('2m');
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(diagnostic.message);
  if (error instanceof CommandError) console.error('Exit code', error.exitCode);
  process.exitCode = 1;
}
```

### Comandos sem lançamento de exceção {#non-throwing-commands}

Use `.nothrow()` para evitar exceções e tratar erros manualmente:

```javascript
const result = await $`test -f /nonexistent`.nothrow();

if (result.exitCode !== 0) {
  console.log('File does not exist');
} else {
  console.log('File exists');
}

// Using the ok property
if (!result.ok) {
  console.error('Command failed:', result.cause);
}
```

`result.ok` é `true` somente quando o comando saiu com zero e não foi encerrado por
um sinal; quando é `false`, `result.cause` fornece o motivo curto
(`exitCode: 1` ou `signal: SIGTERM`).

## Padrões de recuperação de erros {#error-recovery-patterns}

### Novas tentativas com backoff exponencial {#retry-with-exponential-backoff}

Crie um novo comando dentro de cada tentativa. Repita apenas operações cujos efeitos possam ser repetidos com segurança.

```typescript
import { $ } from '@xec-sh/core';
import { RetryPolicy } from '@xec-sh/ops';

const signal = AbortSignal.timeout(30_000);
const policy = RetryPolicy.create()
  .maxAttempts(3)
  .backoff('exponential', { initial: 250, max: 2_000 })
  .signal(signal)
  .build();
await policy.execute(() => $`pg_isready -h localhost -p 5432`.signal(signal).timeout('5s'));
```

Uma falha de transporte após uma mutação pode deixar um desfecho desconhecido. Verifique o estado resultante antes de repetir essa mutação.

### Padrão Circuit Breaker {#circuit-breaker-pattern}

Um chamador de longa duração pode parar de admitir trabalho após falhas repetidas e testar a recuperação após um tempo de espera. Mantenha esse estado no serviço proprietário e registre o alvo afetado. O Xec fornece execução e cancelamento para os comandos admitidos. Um script de curta duração pode parar no primeiro pré-requisito que falhar.

### Estratégia de fallback {#fallback-strategy}

O endpoint alternativo deve satisfazer o mesmo contrato de leitura. Preserve ambas as causas se nenhuma fonte tiver sucesso.

```typescript
import { $ } from '@xec-sh/core';

async function readData() {
  try {
    return await $`curl --fail https://primary-api.example.com/data`.timeout('5s').text();
  } catch (primaryError) {
    try {
      return await $`curl --fail https://backup-api.example.com/data`.timeout('5s').text();
    } catch (fallbackError) {
      throw new AggregateError([primaryError, fallbackError], 'Both data sources failed');
    }
  }
}
const data = await readData();
console.log(data);
```

## Tipos de erro estruturados {#structured-error-types}

### Classes de erro personalizadas {#custom-error-classes}

Adicione contexto de domínio preservando a causa original.

```typescript
class VerificationError extends Error {
  constructor(readonly target: string, cause: unknown) {
    super(`Verification failed for ${target}`, { cause });
    this.name = 'VerificationError';
  }
}
```

## Contexto de erro e logging {#error-context-and-logging}

### Envolvimento contextual de erros {#contextual-error-wrapping}

```typescript
import { $ } from '@xec-sh/core';

async function checkHost(host: string) {
  try {
    return await $.ssh(`deploy@${host}`)`uptime`.timeout('30s');
  } catch (cause) {
    throw new Error(`Health check failed for ${host}`, { cause });
  }
}
```

### Logging estruturado {#structured-logging}

Use o sanitizador compartilhado ao escrever erros nos diagnósticos.

```typescript
import { $, sanitizeErrorForDiagnostics } from '@xec-sh/core';

try {
  await $`pnpm test`;
} catch (error) {
  const diagnostic = sanitizeErrorForDiagnostics(error instanceof Error ? error : new Error(String(error)));
  console.error(JSON.stringify({ event: 'test-failed', message: diagnostic.message }));
  process.exitCode = 1;
}
```

## Degradação graciosa {#graceful-degradation}

### Feature flags {#feature-flags}

Verifique pré-requisitos opcionais antes do despacho. Registre capacidades intencionalmente ignoradas no resultado. Um pré-requisito obrigatório deve falhar a operação.

### Tratamento de sucesso parcial {#partial-success-handling}

```typescript
import { $ } from '@xec-sh/core';

const result = await $.parallel.settled(['pnpm typecheck', 'pnpm lint'], { maxConcurrent: 2 });
console.log({ succeeded: result.succeeded.length, failed: result.failed.length });
if (result.failed.length) throw new AggregateError(result.failed, 'Verification incomplete');
```

## Limpeza e gerenciamento de recursos {#cleanup-and-resource-management}

### Blocos Finally {#finally-blocks}

```typescript
import { $ } from '@xec-sh/core';

const tunnel = await $.ssh('deploy@bastion.example.com').tunnel({
  localPort: 0, remoteHost: '127.0.0.1', remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
}
```

### Pool de recursos com recuperação de erro {#resource-pool-with-error-recovery}

O adaptador SSH gerencia seu próprio pool de conexões. Reutilize um motor e opções estáveis de alvo, depois aguarde o descarte quando a aplicação proprietária terminar. Um resultado de comando é dado de execução e não carrega método de liberação de recursos.

## Agregação de erros {#error-aggregation}

### Coletando múltiplos erros {#collecting-multiple-errors}

```typescript
import { $ } from '@xec-sh/core';

const results = await Promise.allSettled([$`pnpm lint`, $`pnpm typecheck`]);
const failures: unknown[] = [];
for (const result of results) {
  if (result.status === 'rejected') failures.push(result.reason);
}
if (failures.length) throw new AggregateError(failures, 'Project checks failed');
```

## Exemplo completo de tratamento de erros {#complete-error-handling-example}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('verify-and-build')
  .step('types', { run: 'pnpm typecheck', timeout: 120_000 })
  .step('tests', { run: 'pnpm test', timeout: 300_000 })
  .step('build', { run: 'pnpm build', dependsOn: ['types', 'tests'], timeout: 180_000 })
  .run({}, { concurrency: 2 });
for (const step of result.steps) console.log(step.name, step.success, step.skipped, step.error);
if (!result.success) process.exitCode = 1;
```
