---
title: "Estendendo o Xec"
description: "Compondo e estendendo o motor sem um sistema de plugins"
slug: "/pt-br/docs/core/execution-engine/api/extensions"
locale: "pt-br"
canonicalId: "core/execution-engine/api/extensions"
canonicalSha256: "c6816b4bd65e1f94"
---

# Estendendo o Xec {#extending-xec}

O Xec não tem um sistema de plugins, e isso é proposital. `$` é uma função e
`$.with()` retorna outro `$`, portanto as maneiras como você já compõe funções e
objetos em TypeScript são as maneiras de estender o Xec. Nada precisa ser
registrado, e nada do que você construir pode ser quebrado por uma alteração em um
contrato de plugin.

Esta página aborda os quatro pontos de extensão existentes: motores configurados,
wrappers, eventos e configuração em nível de processo.

## Motores configurados {#configured-engines}

`$.with(config)` retorna um novo motor que carrega suas configurações. O original
permanece intacto, de modo que um preset é apenas um valor que você pode exportar
e compartilhar.

```typescript
import { $ } from '@xec-sh/core';

export const production = $.with({
  cwd: '/srv/app',
  env: { NODE_ENV: 'production' },
  timeout: 60_000,
});

await production`pnpm build`;
```

Presets se compõem, porque o resultado de `.with()` também possui `.with()`:

```typescript
import { $ } from '@xec-sh/core';

const production = $.cd('/srv/app').env({ NODE_ENV: 'production' });
const patient = production.with({ timeout: 300_000 });
await patient`pnpm build`;
```

A mesma chamada seleciona um destino, que é como um preset se torna específico de
um ambiente:

```typescript
export const web1 = $.ssh('deploy@web-1').with({ defaultCwd: '/srv/app' });
```

## Wrappers {#wrappers}

Para adicionar comportamento em vez de configuração, envolva `$`. Ele é uma função
comum, portanto um wrapper é uma função comum.

```typescript
import { $ } from '@xec-sh/core';

/** Run a command, and log how long it took. */
export async function timed(strings: TemplateStringsArray, ...values: unknown[]) {
  const started = performance.now();
  const result = await $(strings, ...values);
  console.log(`${result.command} took ${Math.round(performance.now() - started)}ms`);
  return result;
}

await timed`npm run build`;
```

Para qualquer coisa que não seja por comando — uma etapa de deploy, uma verificação
de integridade, um release — escreva uma função assíncrona simples que receba um
motor. Ela passa a funcionar em qualquer ambiente sem saber qual recebeu:

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

export async function restart(target: CommandTarget, service: string) {
  await target`systemctl restart ${service}`;
  return target`systemctl is-active ${service}`.text();
}

await restart($.ssh({ host: 'web-1', username: 'deploy' }), 'api');
```

Essa assinatura — receber um motor, retornar um resultado — é todo o modelo de
extensão. É por isso que uma etapa escrita para um ambiente é executada sem
alterações em outro.

## Eventos {#events}

O motor emite eventos para comandos, conexões, transferências e cache. Use-os para
logging, métricas e trilhas de auditoria.

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(`→ ${event.command}`);
});

$.on('command:complete', event => {
  console.log(`✓ ${event.command} (${event.duration}ms)`);
});

$.on('command:error', event => {
  console.error(`✗ ${event.command}: ${event.error}`);
});
```

Valores sensíveis são mascarados antes de um evento ser emitido, portanto um
listener que escreve em um log não pode vazar uma senha que apareceu em um comando.

### Nomes de eventos {#event-names}

| Grupo | Eventos |
|---|---|
| Comandos | `command:start`, `command:complete`, `command:error`, `command:retry` |
| SSH | `ssh:connect`, `ssh:disconnect`, `ssh:execute`, `ssh:reconnect`, `ssh:key-validated`, `ssh:pool-metrics`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed` |
| Docker | `docker:run`, `docker:exec` |
| Arquivos | `file:read`, `file:write`, `file:delete`, `transfer:start`, `transfer:complete`, `transfer:error` |
| Conexões | `connection:open`, `connection:close` |
| Cache | `cache:hit`, `cache:miss`, `cache:set`, `cache:evict` |
| Novas tentativas | `retry:attempt`, `retry:success`, `retry:failed` |
| Arquivos temporários | `temp:create`, `temp:cleanup` |

### Padrões e filtros {#patterns-and-filters}

`onFiltered` aceita um curinga `*` e um predicado opcional que decide se o listener
será executado.

```typescript
import { $ } from '@xec-sh/core';

$.onFiltered('ssh:*', event => console.log(event.adapter, event.timestamp));
$.onFiltered('command:complete', event => console.log(event.command, event.duration), event => event.duration > 1000);
```

Os listeners são fortemente tipados por evento, de modo que `event.duration` em um
`command:complete` e `event.host` em um `ssh:connect` são ambos verificados em tempo
de compilação.

## Configuração em nível de processo {#process-wide-configuration}

`configure()` define padrões para o `$` padrão. Chame-o uma única vez, na
inicialização.

```typescript
import { configure } from '@xec-sh/core';

configure({
  defaultTimeout: 30_000,
  throwOnNonZeroExit: true,
});
```

Prefira `$.with()` sempre que puder. `configure()` altera uma configuração global,
portanto é adequado para o ponto de entrada de um programa e inadequado para uma
biblioteca.

Para alterar a configuração em parte de um programa em vez de em todo ele, use
`within()`, que confina a alteração ao seu próprio escopo mesmo entre tarefas
concorrentes:

```typescript
import { within, $ } from '@xec-sh/core';

await within(async () => {
  $.defaults({ env: { DEBUG: '1' } });
  await $`npm test`;      // sees DEBUG
});

await $`npm test`;        // does not
```

## Adaptadores personalizados {#custom-adapters}

`$.registerAdapter(name, adapter)` existe, mas `BaseAdapter` não faz parte da API
pública, portanto atualmente não é possível escrever um adaptador fora deste
pacote. Se você precisar que o Xec alcance um ambiente que ainda não suporta, abra
uma issue em vez de contornar isso — um novo ambiente é uma alteração no contrato
central e deve ser revisado como tal.

Para executar algo para o qual o Xec ainda não possui adaptador hoje, envolva a
própria CLI da ferramenta em uma função que receba um motor, conforme mostrado em
[Wrappers](#wrappers). Isso mantém o ponto de chamada uniforme sem fingir que o
ambiente é nativo.
