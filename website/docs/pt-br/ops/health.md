---
sidebar_position: 5
sidebar_label: "Verificações de Saúde"
title: "Framework de Verificação de Saúde"
description: "Verificações assíncronas HTTP, TCP, de comando e personalizadas com cancelamento explícito"
slug: "/pt-br/docs/ops/health"
locale: "pt-br"
canonicalId: "ops/health"
canonicalSha256: "3c5364b479a33a79"
---

# Framework de Verificação de Saúde {#health-check-framework}

`HealthChecker` avalia as observações declaradas e retorna um resultado para cada verificação. As verificações são executadas de forma concorrente por padrão; `run({ sequential: true })` as executa na ordem de declaração.

## Uso {#usage}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, timeout: 5000 })
  .tcp('db.example.com', 5432, { timeout: 3000 })
  .command({ command: 'docker', args: ['ps', '--format', '{{.Names}}'], shell: false }, { contains: 'api' })
  .run();
console.log(report.healthy, report.checks);
```

## Tipos de Verificação {#check-types}

### HTTP {#http}

`http(url, options)` compara o status da resposta com `status` (padrão 200). O parâmetro opcional `contains` também verifica o corpo da resposta. `method`, `headers` e `body` são passados para o fetch. O timeout cobre os cabeçalhos de resposta e a leitura do corpo; o padrão é de dez segundos.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .http('https://api.example.com/health', { status: 200, contains: '"ok":true', timeout: 5000 })
  .run();
console.log(report.summary);
```

### TCP {#tcp}

`tcp(host, port, { timeout })` informa se uma conexão TCP pode ser estabelecida. Ele não autentica nem valida o protocolo do serviço. O socket é fechado antes de a verificação ser concluída. O timeout padrão é de cinco segundos.

### Comando {#command}

`command(source, options)` aceita código shell confiável ou um `Command` do core com `args` literais. O comando usa o motor de execução assíncrono comum do Xec. Seu prazo padrão é de dez segundos.

Tanto `exitCode` (padrão zero) quanto o opcional `contains` devem corresponder. Um status diferente de zero pode ser esperado, mas nunca ignora o predicado de saída. Um comando cancelado ou encerrado por sinal não é considerado saudável. O predicado lê a saída exata do protocolo; mensagens de diagnóstico permanecem sanitizadas.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .command({ command: 'git', args: ['rev-parse', '--is-inside-work-tree'], shell: false }, {
    exitCode: 0, contains: 'true', timeout: 5000, cwd: process.cwd(),
  }).run();
console.log(report.healthy);
```

As opções de comando também aceitam `env`, `cwd` e `signal`. Prefira vetores de argumentos a strings shell interpoladas quando os valores vierem de configuração ou de usuários.

### Personalizada {#custom}

Uma verificação personalizada retorna um booleano ou uma string que significa um resultado saudável com essa mensagem. Ela recebe o sinal de cancelamento opcional da execução. O trabalho assíncrono personalizado deve cooperar com o cancelamento.

```typescript
import { HealthChecker } from '@xec-sh/ops';

const report = await HealthChecker.create()
  .custom('version', async signal => {
    const response = await fetch('https://api.example.com/version', { signal });
    if (!response.ok) { await response.body?.cancel(); return false; }
    return (await response.text()).startsWith('1.');
  }).run({ signal: AbortSignal.timeout(5000) });
console.log(report.healthy);
```

## Aguardar Até Ficar Saudável {#wait-until-healthy}

```typescript
import { HealthChecker } from '@xec-sh/ops';

const checker = HealthChecker.create().tcp('127.0.0.1', 8080);
const report = await checker.waitUntilHealthy({ timeout: 60_000, interval: 1000 });
console.log(report.summary);
```

O polling usa um único prazo geral, incluindo verificações ativas e intervalos entre retentativas. Ele não executa uma verificação extra ilimitada após o prazo. Um `signal` do chamador cancela o polling e os comandos ativos. O cancelamento rejeita a execução em vez de se disfarçar como uma observação comum de falha de saúde.

## Estrutura do Relatório {#report-structure}

O relatório contém `healthy`, `timestamp`, `duration` total, `checks` ordenados e um resumo das contagens de verificações saudáveis/não saudáveis. Cada verificação tem `name`, `healthy`, `duration` e `message` ou `error` opcionais. Um verificador vazio não possui observações; declare as verificações exigidas pela sua política de prontidão antes de tratar um relatório como evidência de prontidão.
