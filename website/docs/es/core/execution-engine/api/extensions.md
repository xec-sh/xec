---
title: "Extensión de Xec"
description: "Composición y extensión del motor sin un sistema de plugins"
slug: "/es/docs/core/execution-engine/api/extensions"
locale: "es"
canonicalId: "core/execution-engine/api/extensions"
canonicalSha256: "c6816b4bd65e1f94"
---

# Extensión de Xec {#extending-xec}

Xec no tiene un sistema de plugins, y esto es deliberado. `$` es una función y `$.with()`
devuelve otro `$`, de modo que las formas en que ya compone funciones y objetos en
TypeScript son las mismas formas en que extiende Xec. No hay nada que registrar, y nada
de lo que construya puede romperse por un cambio en el contrato de un plugin.

Esta página cubre los cuatro puntos de extensión disponibles: motores configurados,
envoltorios, eventos y configuración global del proceso.

## Motores configurados {#configured-engines}

`$.with(config)` devuelve un nuevo motor que incorpora su configuración. El original
permanece intacto, por lo que un ajuste preestablecido es simplemente un valor que puede
exportar y compartir.

```typescript
import { $ } from '@xec-sh/core';

export const production = $.with({
  cwd: '/srv/app',
  env: { NODE_ENV: 'production' },
  timeout: 60_000,
});

await production`pnpm build`;
```

Los ajustes preestablecidos se componen entre sí, porque el resultado de `.with()` también tiene `.with()`:

```typescript
import { $ } from '@xec-sh/core';

const production = $.cd('/srv/app').env({ NODE_ENV: 'production' });
const patient = production.with({ timeout: 300_000 });
await patient`pnpm build`;
```

La misma llamada selecciona un destino, que es la forma en que un ajuste preestablecido se vuelve específico de un entorno:

```typescript
export const web1 = $.ssh('deploy@web-1').with({ defaultCwd: '/srv/app' });
```

## Envoltorios {#wrappers}

Para añadir comportamiento en lugar de configuración, envuelva `$`. Es una función común,
por lo que un envoltorio también es una función común.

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

Para cualquier cosa que no sea por comando —un paso de despliegue, una comprobación de estado,
una publicación—, escriba una función asíncrona simple que reciba un motor. De ese modo funcionará
en cualquier entorno sin necesidad de saber cuál recibió:

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

export async function restart(target: CommandTarget, service: string) {
  await target`systemctl restart ${service}`;
  return target`systemctl is-active ${service}`.text();
}

await restart($.ssh({ host: 'web-1', username: 'deploy' }), 'api');
```

Esa firma —recibir un motor, devolver un resultado— constituye todo el modelo de extensión.
Por eso un paso escrito para un entorno se ejecuta sin cambios en otro.

## Eventos {#events}

El motor emite eventos para comandos, conexiones, transferencias y almacenamiento en caché.
Úselos para registros, métricas y pistas de auditoría.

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

Los valores sensibles se enmascaran antes de emitir un evento, de modo que un receptor que
escribe en un registro no pueda filtrar una contraseña que haya aparecido en un comando.

### Nombres de eventos {#event-names}

| Grupo | Eventos |
|---|---|
| Comandos | `command:start`, `command:complete`, `command:error`, `command:retry` |
| SSH | `ssh:connect`, `ssh:disconnect`, `ssh:execute`, `ssh:reconnect`, `ssh:key-validated`, `ssh:pool-metrics`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed` |
| Docker | `docker:run`, `docker:exec` |
| Archivos | `file:read`, `file:write`, `file:delete`, `transfer:start`, `transfer:complete`, `transfer:error` |
| Conexiones | `connection:open`, `connection:close` |
| Caché | `cache:hit`, `cache:miss`, `cache:set`, `cache:evict` |
| Reintentos | `retry:attempt`, `retry:success`, `retry:failed` |
| Archivos temporales | `temp:create`, `temp:cleanup` |

### Patrones y filtros {#patterns-and-filters}

`onFiltered` acepta un comodín `*` y un predicado opcional que decide si el receptor
se ejecuta.

```typescript
import { $ } from '@xec-sh/core';

$.onFiltered('ssh:*', event => console.log(event.adapter, event.timestamp));
$.onFiltered('command:complete', event => console.log(event.command, event.duration), event => event.duration > 1000);
```

Los receptores están fuertemente tipados por evento, de modo que tanto `event.duration` en un
`command:complete` como `event.host` en un `ssh:connect` se verifican en tiempo de compilación.

## Configuración global del proceso {#process-wide-configuration}

`configure()` establece los valores predeterminados para el `$` predeterminado. Llámelo una sola vez, al inicio.

```typescript
import { configure } from '@xec-sh/core';

configure({
  defaultTimeout: 30_000,
  throwOnNonZeroExit: true,
});
```

Prefiera `$.with()` siempre que pueda. `configure()` modifica una variable global, por lo que es adecuado
para el punto de entrada de un programa e inadecuado para una biblioteca.

Para cambiar la configuración solo en una parte de un programa en lugar de en todo él, use
`within()`, que limita el cambio a su propio ámbito incluso entre tareas concurrentes:

```typescript
import { within, $ } from '@xec-sh/core';

await within(async () => {
  $.defaults({ env: { DEBUG: '1' } });
  await $`npm test`;      // sees DEBUG
});

await $`npm test`;        // does not
```

## Adaptadores personalizados {#custom-adapters}

`$.registerAdapter(name, adapter)` existe, pero `BaseAdapter` no forma parte de la API
pública, por lo que actualmente no es posible escribir un adaptador fuera de este paquete. Si
necesita que Xec acceda a un entorno que no admite, abra una incidencia en lugar de buscar un
atajo: un nuevo entorno supone un cambio en el contrato principal y debe revisarse como tal.

Para ejecutar algo para lo que Xec aún no tiene adaptador, envuelva la propia CLI de la
herramienta en una función que reciba un motor, como se muestra en [Envoltorios](#wrappers). Eso
mantiene uniforme el punto de llamada sin pretender que el entorno sea nativo.
