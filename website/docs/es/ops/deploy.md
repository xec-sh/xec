---
sidebar_position: 2
sidebar_label: "Despliegue"
title: "Motor de despliegue"
description: "Hooks de despliegue explícitos, concurrencia de destinos, verificación y recuperación"
slug: "/es/docs/ops/deploy"
locale: "es"
canonicalId: "ops/deploy"
canonicalSha256: "e05bd0ee7d6358a1"
---

# Motor de despliegue {#deployment-engine}

`Deployer` coordina hooks para una lista de identificadores de destino. Los hooks realizan el despliegue y cualquier conmutación de tráfico. Un nombre de destino por sí solo no selecciona una conexión SSH: `ctx.exec` se ejecuta localmente a menos que su `Command` nombre explícitamente un adaptador.

## Uso básico {#basic-usage}

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com', 'web-2.example.com'],
  strategy: 'rolling', maxConcurrent: 1, abortOnFirstFailure: true,
  timeout: 120_000,
  hooks: {
    deploy: async ctx => {
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.version],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
    rollback: async ctx => {
      if (!ctx.previousVersion) throw new Error('No previous version recorded');
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.previousVersion],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
  },
});

const result = await deployer.deploy('v1.2.3');
console.log(result.success, result.targets);
```

En este ejemplo, `deployctl` es el propio comando de despliegue de la aplicación. Xec gestiona el transporte, la cancelación y los resultados de ejecución; la aplicación define cómo pasa a estar activa una versión.

## Estrategias {#strategies}

| Estrategia | Planificación |
| --- | --- |
| `rolling` | Como máximo `maxConcurrent` destinos; el límite predeterminado es uno. |
| `canary` | Primero un destino una vez, lo verifica y luego despliega en los destinos restantes. |
| `all-at-once` | Inicia todos los destinos de forma concurrente. |
| `blue-green` | Misma planificación concurrente de hooks; el aprovisionamiento y el cambio de tráfico siguen siendo responsabilidades explícitas de los hooks. |

`strategy` es obligatorio. Con `abortOnFirstFailure`, la planificación `rolling` deja de admitir nuevos destinos tras un fallo, pero espera a todos los destinos en curso. Los destinos no intentados se registran con `skipped: true` y `success: false`.

## Comprobaciones de estado {#health-checks}

Una comprobación de estado configurada se ejecuta después del hook de despliegue a menos que un hook `verify` personalizado la reemplace. Si se proporcionan tanto una URL como un comando, ambos deben superarse. `retries` cuenta los intentos; `interval` es el retraso entre intentos fallidos.

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com'], strategy: 'rolling',
  healthCheck: { url: 'https://{{target}}/health', timeout: 5000, retries: 3, interval: 1000 },
  hooks: {
    deploy: async ctx => {
      await ctx.exec`deployment-tool --target ${ctx.target} --version ${ctx.version}`;
    },
  },
});
console.log(await deployer.deploy('v1.2.3'));
```

`healthCheck.command` es código fuente de shell local de confianza. Un marcador de posición `{{target}}` sin comillas se reemplaza por un argumento entrecomillado para shell. No rodees ese marcador con comillas de shell adicionales. Prefiere `verify` y una plantilla ordinaria de `ctx.exec` o un vector literal de argumentos para comprobaciones más complejas.

## Hooks {#hooks}

| Hook | Cuándo |
| --- | --- |
| `beforeDeploy` | Antes del despliegue del destino. |
| `deploy` | Acción de despliegue obligatoria. |
| `verify` | Verificación opcional; devolver `false` hace que el destino falle. |
| `afterDeploy` | Después de una verificación exitosa. |
| `rollback` | Recuperación explícita después de que un destino falle. |
| `onError` | Manejo de errores después de que la recuperación haya concluido. |

El contexto contiene `target`, `version`, `previousVersion`, `attempt`, `signal`, `exec`, `healthCheck()` y `log()`. Las plantillas escapan los datos sustituidos. Los comandos en cadena de texto siguen siendo compatibles como fuente de shell de confianza. Ambas formas devuelven una promesa del `ExecutionResult` de Core y rechazan en salidas inesperadas distintas de cero.

Todos los comandos `ctx.exec` iniciados se esperan conjuntamente antes de que finalice la operación del hook. Usa un `Command` con `throwOnNonZeroExit: false` para un resultado distinto de cero esperado. `env` y `cwd` en la configuración de despliegue se aplican a los comandos de hook locales.

## Reversión {#rollback}

El fallo de un destino invoca su hook `rollback` configurado solo después de que la operación original haya concluido. La recuperación recibe un ámbito de cancelación nuevo y acotado. `rolledBack: true` significa que ese hook se completó con éxito; `rollbackError` y `handlerError` exponen los fallos de recuperación o del manejador de errores.

El método explícito `deployer.rollback()` vuelve a desplegar la última versión buena conocida a través de los hooks de despliegue. Tras un despliegue exitoso, esa es la versión exitosa anterior; tras un despliegue fallido, es la última versión exitosa. El historial de versiones está en memoria, y un primer despliegue fallido no tiene ninguna versión buena conocida que restaurar.

## Resultado {#result}

`success` requiere resultados exitosos en todos los destinos. `targets` conserva el orden configurado e incluye campos de error, duración y recuperación. `summary` contabiliza el total de destinos, los destinos exitosos, los fallos y los hooks de reversión exitosos.

## Cancelación {#cancellation}

`deploy(version, { signal })` y `rollback({ signal })` aceptan un `AbortSignal`. Los comandos de Core heredan la cancelación y un plazo límite por destino (`timeout`, cinco minutos por defecto). Los hooks personalizados deben pasar `ctx.signal` al trabajo asíncrono. La operación espera a la limpieza de los hooks y a la finalización de los comandos nativos; no devuelve éxito mientras sigan ejecutándose.
