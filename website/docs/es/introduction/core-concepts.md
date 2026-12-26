---
title: "Conceptos básicos"
description: "Comprenda comandos, destinos, resultados y límites de orquestación"
slug: "/es/docs/introduction/core-concepts"
locale: "es"
canonicalId: "introduction/core-concepts"
canonicalSha256: "ddb9962158af8204"
---

# Conceptos básicos {#core-concepts}

Cuatro conceptos conectan las capas de Xec: un contexto de ejecución elige un
destino, un comando describe el trabajo, un resultado describe su desenlace
observado y un flujo de trabajo decide qué hacer a continuación.

## Contextos de ejecución y comandos {#execution-engine}

`$` de `@xec-sh/core` es el contexto de ejecución predeterminado. Llamarlo como
plantilla etiquetada (tagged template) devuelve un `ProcessPromise`; esperarlo
con `await` ejecuta el comando y produce un resultado de ejecución.

```typescript
import { $ } from '@xec-sh/core';

const file = 'report with spaces.txt';
const pending = $`git status --short -- ${file}`.timeout(5_000);
const result = await pending;
console.log(result.stdout, result.exitCode);
```

Los valores interpolados se escapan para el shell seleccionado. Mantenga el
comando literal como confiable. El escape no puede autorizar una operación,
validar una ruta ni impedir que un valor se convierta en una opción del
programa de destino; use el delimitador `--` del programa cuando corresponda.

Métodos como `.cd()`, `.env()` y `.timeout()` configuran la ejecución. No
instalan herramientas ni copian archivos a una máquina remota.

## Destinos y adaptadores {#targets}

Un adaptador implementa la ejecución para un entorno:

| Destino | Dónde se ejecuta el comando | Requisitos previos |
| --- | --- | --- |
| Local | El host de la CLI o aplicación | Ejecutable y permisos locales adecuados |
| SSH | Un host remoto | Conexión, credenciales y verificación de clave de host |
| Docker | Dentro de un contenedor existente o efímero solicitado explícitamente | Demonio/CLI de Docker y contenedor o imagen |
| Kubernetes | Dentro de un pod | `kubectl`, contexto del clúster y permisos sobre el pod |

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await server`node --version`.text());
} finally {
  await $.dispose();
}
```

SSH utiliza `username` en la API programática. Las definiciones de host en YAML
usan `user`. Un nombre de contenedor Docker no es un host Docker, y un nombre de
pod de Kubernetes no es un contexto de clúster. Los comandos y las rutas del
sistema de archivos pertenecen al destino seleccionado.

## Configuración del proyecto {#configuration-system}

La configuración otorga a destinos y tareas nombres estables de proyecto:

```yaml
version: "1.0"
name: example

targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      hostKeyChecking: strict

tasks:
  runtime-version:
    description: Inspect Node.js on the build host
    target: hosts.build
    command: node --version

profiles:
  staging:
    targets:
      hosts:
        build:
          host: staging-build.example.com
```

Ejecute `xec run runtime-version`, o seleccione el perfil con
`XEC_PROFILE=staging xec run runtime-version` en un shell POSIX. Los perfiles
combinan configuración; no son ámbitos de permisos separados.

Los valores predeterminados de ejecución pertenecen a `targets.defaults`, no a
una clave de nivel superior `defaults`. Consulte la
[referencia de configuración](../configuration/config-file.md) para ver la
precedencia y la [referencia de tareas](../configuration/tasks/overview.md)
para conocer las limitaciones publicadas del ejecutor.

## Resultados y errores {#error-handling}

Un comando exitoso proporciona `stdout`, `stderr`, `exitCode` y `ok`. Los
comandos normalmente rechazan la promesa cuando fallan. Para inspeccionar una
salida esperada distinta de cero:

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node -e "process.exit(3)"`.nothrow();
console.log({ ok: result.ok, exitCode: result.exitCode });
```

`.text()` devuelve `stdout` sin espacios externos; `.json()` analiza `stdout`
como JSON. Use el resultado completo cuando los espacios en blanco o `stderr`
por separado importen.

Un tiempo de espera local agotado o una conexión de red cerrada no determinan si
un efecto remoto se completó. Trate esa incertidumbre por separado de un fallo
de comando conocido. Reintentar una observación de solo lectura y reintentar una
migración de base de datos obedecen a políticas diferentes.

La API de tareas también informa un valor de éxito explícito:

```typescript
import { tasks } from '@xec-sh/ops';

const result = await tasks.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project check failed');
}
```

Aquí `check` debe estar definido por el proyecto. Esperar únicamente
`tasks.run()` no afirma el éxito: los fallos de ejecución pueden devolverse
dentro del resultado.

## Secuencias, flujos y concurrencia {#parallel-execution}

Expresiones `await` separadas establecen orden:

```typescript
import { $ } from '@xec-sh/core';

await $`npm run build`;
await $`npm test`;
```

Una tubería (`pipe`) conecta la salida con la entrada de otro comando; no es una
arista de dependencia para comandos de compilación no relacionados. Use
concurrencia acotada para trabajo independiente:

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.stdout.trim()));
```

Para transmisión en flujo (streaming), límites de salida y contrapresión
(backpressure), consulte la
[guía del motor de ejecución](../core/execution-engine/overview.md). Transmitir
la salida no implica que todos los límites de almacenamiento en búfer estén
desactivados.

## Propiedad de los recursos {#connection-pooling}

Reutilice un motor configurado durante la operación de la que es propietario.
Cierre sus conexiones y recursos en `finally` cuando la operación termine. No
deseche un motor compartido desde una función auxiliar mientras otros
invocadores sigan utilizándolo.

La cancelación necesita deshacer la limpieza propia de la operación. Conserve un
fallo o resultado desconocido cuando la limpieza no pueda confirmarse; un
cliente cancelado no es prueba de que un comando remoto se haya detenido.

## Elija la capa de flujo de trabajo {#architecture-overview}

- **Core** integra la ejecución de comandos en una aplicación existente.
- **Scripts** expresan flujo de datos, validación y limpieza con TypeScript.
- **Tareas YAML** nombran comandos sencillos de proyecto y pasos ordenados o en paralelo.
- **Comandos dinámicos** exponen una CLI de proyecto con argumentos, opciones y ayuda.
- **Pipelines, flujos de trabajo y releases de Ops** gestionan sus respectivos contratos de orquestación.
- **Kit** proporciona la interfaz de terminal compartida.

Las variables globales inyectadas por la CLI son comodidades para scripts
ejecutados con Xec. No son globales ambientales en un programa que simplemente
importa Core. La interpolación de tareas YAML también es distinta del escape de
argumentos en plantillas etiquetadas.

## Véase también {#see-also}

- [Arquitectura](./architecture.md): implementación y responsabilidades de los paquetes.
- [Cuándo usar Xec](./when-to-use.md): cómo elegir un punto de entrada.
- [Scripts portables](./portable-scripts.md): límites de entorno de ejecución y shell.
- [Tareas](../configuration/tasks/overview.md): comportamiento soportado en 0.13.0.
