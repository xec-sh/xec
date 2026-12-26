---
sidebar_position: 3
title: "Trabajo entre entornos"
description: "Comparte pasos tipados entre destinos locales, SSH, Docker y Kubernetes"
slug: "/es/docs/guides/infrastructure/multi-environment"
locale: "es"
canonicalId: "guides/infrastructure/multi-environment"
canonicalSha256: "21625d0d71af98a5"
---

# Trabajo entre entornos {#working-across-environments}

Xec utiliza una única interfaz de comandos entre procesos locales, hosts SSH, contenedores
Docker y pods de Kubernetes. Comparte el paso de comando y selecciona su destino
en el punto de llamada. Los ejemplos asumen que los hosts, contenedores y pods nombrados
ya existen y que quien llama tiene acceso a ellos.

## Un paso es una función que recibe un motor {#a-step-is-a-function-that-takes-an-engine}

Un paso compartido solo necesita la interfaz de comando invocable. Los contextos de destino exponen
operaciones adicionales como transferencias SSH o registros de Kubernetes.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

async function diskFree(target: CommandTarget): Promise<string> {
  return target`df -Pk /`.text();
}

await diskFree($);
await diskFree($.ssh('deploy@web-1'));
await diskFree($.docker('api'));
await diskFree($.k8s({ pod: 'api-pod', namespace: 'prod', context: 'production' }));
```

## Ejecución de un paso en múltiples destinos {#running-one-step-against-many-targets}

`parallel` inicia comandos perezosos con el límite de concurrencia declarado y espera
sus resultados. Una sonda de flota de solo lectura puede inspeccionar cada destino en una sola ejecución.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2', 'web-3', 'web-4'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

console.log(`${outcome.succeeded.length} active, ${outcome.failed.length} failed`);
```

El valor predeterminado `stopOnError: false` recopila tanto comandos rechazados como resultados
devueltos distintos de cero. `.nothrow()` preserva el resultado de un comando fallido para su inspección.

### Identificar qué destino falló {#naming-which-target-failed}

`results` conserva el orden de entrada. Un fallo puede contener un resultado de ejecución o
un error lanzado antes de que el comando pudiera completarse.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, result] of outcome.results.entries()) {
  if (result instanceof Error) {
    console.error(hosts[index], result.message);
  } else if (!result.ok) {
    console.error(hosts[index], result.exitCode, result.stderr);
  }
}
```

### Detenerse en el primer destino defectuoso {#stopping-at-the-first-bad-target}

Usa `stopOnError` con concurrencia uno para un despliegue secuencial. Los comandos que
ya han comenzado pueden finalizar. Mantén perezosos los comandos de entrada para que el
límite controle cuándo comienzan.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const rollout = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`).cd('/srv/app')`./deploy.sh`.nothrow()),
  { maxConcurrent: 1, stopOnError: true }
);

if (rollout.failed.length > 0) {
  throw new Error(`Stopped after ${rollout.succeeded.length} successful deployments`);
}
```

## Reintento de un paso inestable {#retrying-a-flaky-step}

`retry` clasifica los resultados de comandos mediante `isRetryable`. Este ejemplo repite una
solicitud de disponibilidad de solo lectura para determinados fallos de curl. Una pérdida de conexión SSH
con resultado remoto desconocido se propaga al invocador para su inspección.

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
try {
  await retry(
    () => web`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`,
    {
      maxRetries: 5,
      initialDelay: 500,
      maxDelay: 4000,
      isRetryable: result => [7, 22, 28].includes(result.exitCode),
    }
  );
} catch (error) {
  if (error instanceof RetryError) {
    console.error(`Readiness failed after ${error.attempts} attempts`);
    console.error(error.lastResult.stderr);
  }
  throw error;
}
```

Para operaciones que modifican estado, determina el resultado del intento anterior y
su contrato de idempotencia antes de decidir si volver a ejecutar.

## Etapas con dependencias entre sí {#stages-that-depend-on-each-other}

Para un script corto, `await` hace explícito el orden. Los métodos públicos de transferencia
de SSH comparten su configuración de destino y manejo de conexiones.

```typescript
import { $ } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
await $`npm ci`;
await $`npm run build`;
await web`mkdir -p /srv/app/candidate`;
await web.uploadDirectory('./dist', '/srv/app/candidate');
await web`test -f /srv/app/candidate/index.html`;
```

Para grafos de compilación reutilizables, usa tareas de Xec con `dependsOn`, concurrencia, matriz
y configuración de caché. Para despliegue de aplicaciones, usa las operaciones de despliegue
compartidas y define los procedimientos de salud y reversión de la aplicación. [Configuración de
tareas](../../configuration/tasks/overview.md), [Operaciones de
despliegue](../../ops/deploy.md)

## Compartir configuración entre destinos {#sharing-configuration-between-targets}

Crea un destino configurado una sola vez y pásalo a los pasos que lo necesiten.

```typescript
import { $ } from '@xec-sh/core';

export const web = (host: string) =>
  $.ssh(`deploy@${host}`).with({
    defaultCwd: '/srv/app',
    defaultEnv: { NODE_ENV: 'production' },
    timeout: '5m',
  });

console.log(await web('web-1')`node --version`.text());
```

`within()` delimita la configuración a una operación asíncrona, incluidas sus
tareas concurrentes.

```typescript
import { $, within } from '@xec-sh/core';

await within({ defaultEnv: { DEPLOY_ID: 'candidate-42' } }, async () => {
  await Promise.all([
    $`node -e 'console.log(process.env.DEPLOY_ID)'`,
    $`node --version`,
  ]);
});
```

## Lo que esto no te ofrece {#what-this-does-not-give-you}

La recuperación específica de la aplicación aún requiere un procedimiento declarado y una comprobación
de estado. Un comando completado demuestra su propio estado de salida. Verifica la versión
desplegada y el estado del servicio antes de registrar un despliegue como aceptado. Los controladores
persistentes pueden basarse en estas APIs de comandos, tareas y despliegue mientras mantienen
su propio registro de aplicaciones y política de recuperación.
