---
title: "Tratamento de Erros"
description: "Tipos de erro, explicação de códigos de saída e classificação de falhas"
slug: "/pt-br/docs/core/execution-engine/features/error-handling"
locale: "pt-br"
canonicalId: "core/execution-engine/features/error-handling"
canonicalSha256: "b9c5769ed497b830"
---

# Tratamento de Erros {#error-handling}

Use resultados de comandos concluídos para decisões sobre código de saída e
erros classificados para falhas que impediram um resultado confiável. Tentar
novamente uma operação é uma decisão separada: uma resposta perdida não prova
que seu efeito remoto falhou.

## Visão Geral {#overview}

O tratamento de erros (`packages/core/src/core/error.ts`) fornece:

- **Padrão Result** para tratamento explícito de erros
- **Uma classificação de falhas estável** (`kind`) para ramificação programática, independente da redação da mensagem
- **Lógica de retentativa automática** com backoff exponencial
- **Preservação de contexto de erro** entre adaptadores
- **Estratégias de degradação graciosa**
- **Registro baseado em eventos** e recuperação

## Padrão Result {#result-pattern}

### Uso Básico {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow() to get a Result instead of throwing
const result = await $`command-that-might-fail`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.error('Exit code:', result.exitCode);
  console.error('Stderr:', result.stderr);
}
```

### Definição do Tipo Result {#result-type-definition}

Importe `ExecutionResult` de `@xec-sh/core`. Seus campos `ok`, `exitCode`,
`signal` e `cause` descrevem a conclusão. `stdout`, `stderr`, `stdall` e
`buffer()` expõem a saída capturada. Os metadados incluem `command`, `duration`,
`startedAt`, `finishedAt`, `adapter`, `host` e `container`. `throwIfFailed()`
converte um resultado concluído sem sucesso em um `CommandError`.

No Xec 0.13.0, `.nothrow()` altera apenas o tratamento de um resultado
concluído sem sucesso. Erros de resolução de entrada, autenticação, spawn,
cancelamento e resultado desconhecido continuam sendo rejeições, inclusive por
meio de `.text()` e `.cache()`. Tentativas rejeitadas ou incertas não são
armazenadas em cache como resultados concluídos; resultados concluídos com
código diferente de zero podem ser armazenados em cache quando `.nothrow()` é
explícito. Um adaptador pode relatar o encerramento confirmado após cancelamento
como um resultado com seu sinal ou evidência `aborted`. Ele deve estabelecer
esse estado terminal em vez de derivá-lo de um erro capturado.

A versão publicada 0.12.0 possui um defeito que pode converter essas falhas em
um código de saída sintético 1 sob `.nothrow()`. Não trate esse valor sintético
como evidência de conclusão remota nem como autorização para tentar novamente;
use o caminho com lançamento de exceção até consumir a versão corrigida.

## Classes de Erro {#error-classes}

`CommandError`, `ConnectionError`, `TimeoutError`, `AdapterError`, `DockerError`,
`KubernetesError` e `MaxBufferExceededError` estendem `ExecutionError`. Seu
`code` identifica o tipo de erro, `kind` classifica a falha e `details` contém
contexto específico do adaptador.

`RetryError` estende `Error` e registra os resultados tentados. Use as classes
públicas para verificações com `instanceof`.

### Tratando Erros Específicos {#handling-specific-errors}

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try {
  await $.ssh({ host: 'web-1', username: 'deploy' })`systemctl is-active api`;
} catch (error) {
  if (error instanceof CommandError) console.error('Service check exited', error.exitCode);
  else if (error instanceof ExecutionError) console.error('Transport failure', error.kind);
  throw error;
}
```

### Por Que uma Falha Ocorreu {#why-a-failure-failed}

```typescript
import { $, classifyFailure } from '@xec-sh/core';

try {
  await $.docker('api')`./migrate.sh`;
} catch (error) {
  const kind = classifyFailure(error);
  if (kind === 'outcome-unknown' || kind === 'connection-lost') {
    console.error('Inspect migration state before deciding whether to repeat it');
  }
  throw new Error(`Migration failed (${kind})`, { cause: error });
}
```

As classificações são `command-failed`, `outcome-unknown`, `timeout`,
`connection-lost`, `connection-refused`, `authentication`, `not-found`,
`permission-denied`, `invalid-usage`, `host-key-mismatch` e `unknown`.
`recoverable` identifica falhas de conexão para as quais um novo transporte pode
ter sucesso. As aplicações devem estabelecer separadamente se repetir uma
operação é seguro.

## Lógica de Retentativa {#retry-logic}

### Retentativas Automáticas {#automatic-retries}

```typescript
import { $, retry } from '@xec-sh/core';

// retry() takes a function returning a command, not a chained call.
// It retries when the command throws a CommandError (the default for a
// command that isn't .nothrow()'d) — other failures propagate immediately.
const result = await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 5,
  initialDelay: 1000,      // ms before the first retry
  maxDelay: 10000,         // cap on the delay between retries
  backoffMultiplier: 2,    // exponential backoff
  onRetry: (attempt, result, nextDelay) => {
    console.log(`Retry ${attempt} after exit code ${result.exitCode}, waiting ${nextDelay}ms`);
  }
});
```

Esgotar todas as tentativas lança `RetryError`, que carrega `attempts`, o
`lastResult` e todos os `results` intermediários:

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

try {
  await retry(() => $`curl --fail --silent https://api.example.com/health`, { maxRetries: 3 });
} catch (error) {
  if (error instanceof RetryError) {
    console.log(`Failed after ${error.attempts} attempts`);
    console.log('Last exit code:', error.lastResult.exitCode);
  }
}
```

As mesmas opções estão disponíveis como um encadeamento, aplicadas a cada
comando executado por meio do motor derivado — útil quando você não quer
envolver cada chamada em `retry(() => ...)` individualmente:

```typescript
await $.retry({ maxRetries: 3 })`unstable-service`;
```

### Retentativas Condicionais {#conditional-retries}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent --show-error https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  jitter: true,
  isRetryable: result => [7, 28, 52, 56].includes(result.exitCode),
});
```

Este exemplo tenta novamente uma sonda de saúde somente leitura para falhas de
conexão selecionadas do curl. Um erro de transporte fora de `CommandError`
propaga-se imediatamente.

### Backoff {#backoff}

```typescript
import { $, retry } from '@xec-sh/core';

await retry(() => $`curl --fail --silent https://api.example.com/health`, {
  maxRetries: 3,
  initialDelay: 500,
  maxDelay: 5000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => [7, 28].includes(result.exitCode),
});
```

`backoffMultiplier: 1` fornece um atraso constante. `maxRetries` exclui a
tentativa inicial. As mesmas opções principais estão disponíveis por meio de
`$.retry(options)`.

## Contexto de Erro {#error-context}

### Lendo Contexto de um Resultado ou Erro {#reading-context-from-a-result-or-error}

```typescript
const remote = $.ssh({ host: 'server.com', username: 'user' });

const result = await remote`failing-command`.nothrow();
if (!result.ok) {
  console.log('Context:', {
    adapter: result.adapter,
    host: result.host,
    command: result.command,
    duration: result.duration,
  });
}
```

Tudo o que um `ExecutionError` sabe sobre a falha está em `.details` — sua
estrutura depende da classe. `CommandError.details` mantém `exitCode`, `signal`,
`stdout`, `stderr`, `duration` e `callSite`; `ConnectionError.details` mantém
`host` e `originalError`.

```typescript
import { $, CommandError } from '@xec-sh/core';
const remote = $.ssh({ host: 'web-1', username: 'deploy' });
try {
  await remote`failing-command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Failed at:', error.callSite);
    console.log('Stderr:', error.stderr);
  }
}
```

### Adicionando Contexto Personalizado {#adding-custom-context}

Não há uma forma nativa de anexar contexto arbitrário personalizado (um nome de
implantação, uma versão de serviço) a um erro lançado. Use a cadeia padrão
`cause` em vez disso:

```typescript
try {
  await $`command`;
} catch (error) {
  throw new Error('deployment failed for web-api@1.2.3', { cause: error });
}
```

## Recuperação de Erros {#error-recovery}

### Cadeias de Fallback {#fallback-chains}

Defina destinos alternativos apenas para leituras cuja consistência de dados
permita substituição. Uma implantação ou migração com falha requer inspeção do
destino original. Preserve o erro original ao relatar a operação indisponível.
O Xec expõe a classificação de falha para que a aplicação possa tomar essa decisão.

### Padrão Circuit Breaker {#circuit-breaker-pattern}

Um circuit breaker pertence à política de serviço do chamador. Defina
explicitamente o limite de falhas, o cooldown, a sonda de recuperação somente
leitura e o estado compartilhado quando um fluxo de trabalho precisar de um. O
Xec expõe falhas classificadas e eventos de execução para essa política. Seu
pool de conexões SSH gerencia a reutilização de transporte de forma independente.

## Tratamento de Timeouts {#timeout-handling}

### Timeouts de Comando {#command-timeouts}

```typescript
import { ExecutionError } from '@xec-sh/core';

// Simple timeout
try {
  await $`long-running-command`.timeout(5000);  // 5 seconds
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out:', error.message);
  }
}

// Timeout with a custom signal
await $`server-process`.timeout(10000, 'SIGTERM');

// A duration string reads better than a bare number of milliseconds
await $`graceful-shutdown`.timeout('10s', 'SIGTERM');
```

`.timeout()` recebe uma duração e um sinal opcional — não há uma opção separada
de período de tolerância (grace period) para forçar o encerramento após esse
sinal falhar em parar o processo.

Um timeout local confirmado pode produzir `TimeoutError`. Após o despacho
remoto, um prazo limite pode, em vez disso, produzir `ExecutionOutcomeUnknownError`,
pois nenhuma conclusão foi confirmada. Trate tanto `timeout` quanto
`outcome-unknown` de acordo com suas evidências; inspecionar apenas `timeout`
deixa passar operações remotas incertas. Um timeout ou fechamento de canal por
si só não prova o encerramento remoto.

### Timeouts em Cascata {#cascading-timeouts}

```typescript
// Different timeouts for different stages
async function deployWithTimeouts() {
  const remote = $.ssh({ host: 'server.com', username: 'deploy' });
  
  // Quick commands with short timeout
  await remote`git pull`.timeout(10000);
  
  // Build with longer timeout
  await remote`npm run build`.timeout(60000);
  
  // Deployment with very long timeout
  await remote`npm run deploy`.timeout(300000);
}
```

## Validação e Asserções {#validation-and-assertions}

### Validação de Entrada {#input-validation}

```typescript
import { $ } from '@xec-sh/core';

async function checkService(service: string) {
  const allowed = new Set(['api', 'worker']);
  if (!allowed.has(service)) throw new Error('Unknown managed service');
  return $`systemctl is-active ${service}`;
}

console.log(await checkService('api'));
```

Valide a operação e seus argumentos antes da execução. A interpolação de
template escapa os valores dos argumentos. Verificar uma string de comando em
busca de algumas substrings proibidas não garante que todo o programa de shell
seja seguro.

### Asserções de Saída {#output-assertions}

Não há um `.assert()` nativo em `ProcessPromise` — verifique o resultado
diretamente:

```typescript
const result = await $`echo "test"`;
if (result.exitCode !== 0 || !/test/.test(result.stdout)) {
  throw new Error(`Unexpected output: ${result.stdout}`);
}

// Or against a health check's parsed output
const status = await $`health-check`.json();
if (status.status !== 'healthy') {
  throw new Error('Health check failed');
}
```

## Agregação de Erros {#error-aggregation}

### Tratamento de Erros em Paralelo {#parallel-error-handling}

```typescript
import { $, parallel } from '@xec-sh/core';

// parallel() sorts commands into succeeded/failed by exit code, so a
// .nothrow()'d failure lands in `failed` as an ExecutionResult rather than
// rejecting the whole batch
async function deployToAllServers(servers: string[]) {
  const { failed } = await parallel(
    servers.map(server => $.ssh(server)`deploy.sh`.nothrow())
  );
  
  if (failed.length > 0) {
    console.error('Deployment failures:', failed);
    throw new Error(`${failed.length} of ${servers.length} servers failed`);
  }
}
```

### Resumos de Erros {#error-summaries}

```typescript
import { ExecutionError } from '@xec-sh/core';
// Summarize multiple errors
class ErrorSummary {
  private errors: ExecutionError[] = [];
  
  add(error: ExecutionError) {
    this.errors.push(error);
  }
  
  getSummary() {
    const byCode = this.errors.reduce((acc, err) => {
      acc[err.code] = (acc[err.code] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    return {
      total: this.errors.length,
      byCode,
      mostCommon: Object.entries(byCode)
        .sort(([,a], [,b]) => b - a)[0],
      samples: this.errors.slice(0, 3)
    };
  }
}
```

## Registro e Depuração {#logging-and-debugging}

### Registro de Erros {#error-logging}

`command:complete` relata os resultados retornados pelo adaptador. Uma saída
concluída com código diferente de zero usando `.nothrow()` chega, portanto, a
esse evento. Com a política padrão de lançamento de exceção, a mesma saída se
torna um `CommandError` e chega a `command:error`, junto com erros de transporte
e execução. Mantenha os observadores de resultado e rejeição consistentes com a
política usada pelo comando:

```typescript
$.on('command:complete', ({ command, exitCode, duration }) => {
  if (exitCode !== 0) {
    console.error({ level: 'ERROR', command, exitCode, duration });
  }
});

$.on('command:error', ({ command, error, duration, timestamp }) => {
  console.error({
    timestamp: timestamp.toISOString(),
    level: 'ERROR',
    command,
    error,      // the error message, as a string
    duration,
  });
});

// $.verbose echoes every command (with secrets masked) to stderr before it
// runs — the closest built-in equivalent to a debug mode. It only exists on
// the top-level global $; a derived engine needs .config.set({ verbose: true }).
$.verbose = true;
await $`failing-command`;
```

### Telemetria de Erros {#error-telemetry}

```typescript
// Event listeners do not turn background I/O into awaited execution work.
// Handle delivery failure locally; do not let telemetry hide command failure.
$.on('command:error', ({ command, error, duration }) => {
  void fetch('https://telemetry.example.com/errors', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(5_000),
    body: JSON.stringify({
      service: 'xec-automation',
      command,
      error,
      duration,
      timestamp: Date.now()
    })
  }).then(response => {
    if (!response.ok) console.error('Error telemetry was rejected', response.status);
  }).catch(() => console.error('Error telemetry could not be delivered'));
});
```

## Boas Práticas {#best-practices}

### O que fazer ✅ {#dos-}

Classifique a falha real, preserve a causa, limite retentativas e prazos e
verifique o estado após um resultado remoto desconhecido. Mantenha erros de
autenticação, falhas de autorização e saídas concluídas diferentes de zero
distinguíveis nos diagnósticos.

### O que evitar ❌ {#donts-}

Evite tentar novamente efeitos colaterais apenas porque uma conexão é
recuperável, engolir resultados com falha ou trocar de destino após uma mutação
incerta. Relate a operação e o destino junto com o erro original.

## Detalhes de Implementação {#implementation-details}

O tratamento de erros é implementado em:
- `packages/core/src/types/result.ts` - Definição do tipo `ExecutionResult`
- `packages/core/src/core/result.ts` - Implementação de `ExecutionResult`
- `packages/core/src/core/error.ts` - Classes de erro e `explainExitCode`
- `packages/core/src/core/failure-kind.ts` - Classificação `FailureKind`
- `packages/core/src/utils/retry-adapter.ts` - Implementação da lógica de retentativa

## Veja Também {#see-also}

- [API de Execução](/pt-br/docs/core/execution-engine/api/execution-api)
- [Pool de Conexões](/pt-br/docs/core/execution-engine/features/connection-pooling)
- [Otimização de Performance](/pt-br/docs/core/execution-engine/performance/optimization)
- [Guia de Depuração](/pt-br/docs/guides/development/debugging)
