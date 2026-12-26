---
title: "Contexto de ejecución de scripts"
description: "Elige dónde se ejecutan los comandos, lee argumentos de script y mantén explícitos los efectos locales y remotos."
slug: "/es/docs/scripting/basics/execution-context"
locale: "es"
canonicalId: "scripting/basics/execution-context"
canonicalSha256: "aa7257aba154e9da"
---

# Contexto de ejecución de scripts {#script-execution-context}

Un script se ejecuta en el proceso local de Xec. Sus comandos pueden ejecutarse localmente o en el host SSH, contenedor Docker o pod de Kubernetes seleccionado por la CLI. Esta distinción importa: leer un archivo local y ejecutar un comando en un servidor son efectos independientes.

## Comprender `$target` y `$` {#understanding-target-and-}

| Motor | Dónde se ejecutan sus comandos |
| --- | --- |
| `$` | La máquina local que ejecuta Xec |
| `$target` | El destino seleccionado por `xec run`, `xec on` o `xec in` |

`xec run inspect.ts`, `xec inspect.ts` y `xec -e` vinculan ambos motores a la máquina local. `xec on hosts.staging inspect.ts` vincula `$target` al host SSH configurado; `$` sigue siendo local. Seleccionar un destino remoto no traslada el propio script.

```typescript
// inspect.ts — Node must be installed on the selected target.
const local = await $`${process.execPath} --version`;
const selected = await $target`node --version`;
console.log({ local: local.stdout.trim(), target: selected.stdout.trim() });
```

Un comando remoto fallido no debe recurrir a `$`: eso cambiaría qué máquina recibe la operación. Maneja el fallo o detén el flujo de trabajo.

## Variables globales de contexto {#global-context-variables}

Xec proporciona estos valores cuando carga un script:

| Global | Significado |
| --- | --- |
| `$` | Motor de ejecución local invocable |
| `$target` | Motor de ejecución invocable vinculado al destino seleccionado |
| `$targetInfo` | Identidad y configuración del destino |
| `args` | Argumentos pasados al script, sin el ejecutable ni la ruta del script |
| `argv` | Intérprete, ruta del script y después argumentos del script |
| `__filename`, `__dirname` | El archivo local y el directorio del script |

Estas variables globales pertenecen al ejecutor de Xec. `node inspect.ts` directamente no las proporciona. Las bibliotecas pensadas para ambos entornos deben aceptar un motor como argumento en lugar de depender de globales ambientales.

### Información del destino {#target-information}

`$targetInfo.type` es `local`, `ssh`, `docker` o `kubernetes`. `name` identifica el destino seleccionado; `host`, `container`, `pod` y `namespace` son metadatos opcionales para el tipo de destino correspondiente.

```typescript
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(`Inspecting ${target.type}: ${target.name}`);
if (target.type === 'ssh') console.log(target.host);
```

Usa la identidad para validar las condiciones previas de un script. No registres el objeto `config` completo: puede contener ajustes de autenticación.

## Funciones de utilidad {#utility-functions}

El ejecutor también proporciona utilidades de `@xec-sh/ops`, entre ellas `fs`, `path`, `os`, `glob`, `which`, `sleep`, `retry`, `within`, `parseArgs`, `yaml` y `csv`. Los ayudantes de terminal incluyen `log`, `echo`, `prism`, `kit` y `spinner`.

```typescript
const files = await glob('src/**/*.ts');
console.log(`${files.length} local source files`);
```

Las utilidades del sistema de archivos operan en la máquina local, incluso cuando `$target` es remoto. `glob` devuelve rutas relativas a su directorio de trabajo con separadores `/` en todas las plataformas; `{ absolute: true }` devuelve rutas absolutas nativas. `*` coincide dentro de un directorio y `**` puede cruzar directorios. Consulta [Configuración de TypeScript](./typescript-setup.md#type-definitions-for-global-context) para ver las declaraciones globales completas y la configuración del editor.

## Trabajar con múltiples destinos {#working-with-multiple-targets}

Ejecuta el mismo script contra un destino declarado:

```bash
xec run inspect.ts
xec on hosts.staging inspect.ts
xec in containers.app inspect.ts
xec in pods.app inspect.ts
```

Dentro del script, usa `$target` para comandos dirigidos a esa selección. Si un script requiere un tipo de destino específico, rechaza una selección incompatible antes de realizar cambios:

```typescript
if ($targetInfo.type !== 'ssh') {
  throw new Error('Select an SSH target with xec on hosts.<name> inspect.ts');
}
const version = await $target`node --version`;
console.log(version.stdout.trim());
```

Para varios destinos configurados de forma independiente en un mismo flujo de trabajo, usa los [adaptadores de Core](../../core/execution-engine/adapters/concept.md) o un [pipeline](../../ops/pipeline.md). Reutiliza sus contratos de conexión y cancelación en lugar de invocar otro proceso CLI para reconstruir un destino.

## Análisis de parámetros {#parameter-parsing}

Un script recibe `args` sin procesar. La función `parseArgs` incluida maneja opciones simples, pares `--key=value` y argumentos posicionales:

```typescript
// xec inspect.ts --label=staging --verbose
const options = parseArgs(args);
console.log(options.label);   // 'staging'
console.log(options.verbose); // true
console.log(options._);       // positional arguments
```

Los valores siguen siendo cadenas o booleanos. Valida los valores requeridos antes de producir efectos. Cuando un flujo de trabajo necesite opciones tipadas, texto de ayuda o autocompletado, define un [comando de proyecto](../../commands/custom/creating-commands.md) con el esquema de comandos de Xec en lugar de construir otro analizador de argumentos.

Las opciones propias de la CLI como `--watch` y `--dry-run` son consumidas por el ejecutor. Colócalas después de `--` para pasarlas al script: `xec run inspect.ts -- --dry-run`. Un script que reciba ese argumento debe implementar su propio comportamiento de ejecución en seco.

## Aislamiento de contexto {#context-isolation}

Una invocación de la CLI tiene su propio proceso. Xec restaura las variables globales que inyectó cuando el script termina. No aísla el script en un sandbox ni rastrea valores arbitrarios asignados a `globalThis`.

El modo de observación (`--watch`) vuelve a ejecutar el código en el mismo proceso. Los ayudantes a nivel de módulo y la limpieza explícita evitan fugas de estado, temporizadores o recursos entre ejecuciones. Ejecuta únicamente scripts e importaciones en los que confíes.

## Contexto REPL {#repl-context}

Inicia el ejecutor interactivo con `xec run --repl`. Proporciona los mismos motores locales y utilidades globales. Los comandos del REPL de Node como `.help` y `.clear` son comandos con punto, no funciones de JavaScript.

```text
> await $`node --version`
> .help
> .clear
```

## Extensión personalizada del contexto {#custom-context-extension}

Prefiere una función normal con un argumento de motor explícito. Se puede importar, probar y usar local o remotamente sin modificar variables globales:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

async function nodeVersion(engine: CallableExecutionEngine): Promise<string> {
  const result = await engine`node --version`;
  return result.stdout.trim();
}

console.log(await nodeVersion($target));
```

## Variables de entorno {#environment-variables}

Los comandos locales heredan el entorno del proceso local. Declara explícitamente el entorno de comandos remotos con `.env()`; no des por hecho que el destino tiene tus variables o herramientas locales.

```typescript
const version = await $target`node --version`.env({ NODE_ENV: 'production' });
console.log(version.stdout.trim());
```

Xec lee `XEC_CONFIG` para seleccionar un archivo de configuración, `XEC_PROFILE` para seleccionar un perfil y `XEC_DEBUG` para la salida de depuración. Las sobrescrituras de configuración están limitadas a rutas de datos compatibles como `XEC_VARS_APP_NAME`; una variable de entorno no puede reemplazar el comando de una tarea. Consulta [variables de entorno](../../configuration/variables/environment.md) para ver el contrato de configuración exacto. Pasa los secretos a través del entorno previsto o del proveedor de secretos, y mantén sus valores fuera de las cadenas de comandos y de los registros.

## Buenas prácticas {#best-practices}

- Valida el destino y los argumentos antes de realizar cambios.
- Mantén la preparación local en `$` y las operaciones del destino seleccionado en `$target`.
- Usa interpolación en plantillas etiquetadas para datos; usa `exec` con `args` y `shell: false` cuando no se necesite shell.
- Preserva los fallos y la cancelación. `.nothrow()` permite inspeccionar el código de salida de un comando completado; no demuestra que una operación remota perdida no tuviera efecto.
- Hazte cargo de los recursos que creas y espera su limpieza con `await` en `finally`.

## Ejemplo completo {#complete-example}

Esta inspección de solo lectura requiere Node en el destino seleccionado. Un fallo del destino finaliza el script; nunca reintenta el comando localmente.

```typescript
// inspect.ts
if (typeof $target === 'undefined' || typeof $targetInfo === 'undefined') {
  throw new Error('Run with xec run, xec on, or xec in');
}
const options = parseArgs(args);
const label = typeof options.label === 'string' ? options.label : $targetInfo.name;
const result = await $target`node --version`;
console.log(`${label}: ${result.stdout.trim()}`);
```

```bash
xec on hosts.staging inspect.ts --label=staging
```

## Guías relacionadas {#related-guides}

- [Scripts portables](../../introduction/portable-scripts.md)
- [Configuración de TypeScript](./typescript-setup.md)
- [Comandos de proyecto](../../commands/custom/creating-commands.md)
- [Manejo de errores](../../core/execution-engine/features/error-handling.md)
