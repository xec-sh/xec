---
title: "Referencia de la API"
description: "Referencia completa de la API para los paquetes principales y la CLI de Xec"
slug: "/es/docs/api"
locale: "es"
canonicalId: "api/index"
canonicalSha256: "1abd7afa1e787d4b"
---

# Referencia de la API {#api-reference}

## Descripción general {#overview}

Referencia completa de la API para el ecosistema Xec, incluidos los paquetes del motor de ejecución principal (@xec-sh/core) y la CLI (@xec-sh/cli).

## Estructura de paquetes {#package-structure}

### @xec-sh/core {#xec-shcore}
El motor de ejecución principal que proporciona ejecución universal de comandos en todos los entornos.

- [API del motor de ejecución](./execution-engine.md) - Interfaz de ejecución principal
- [API de Process Promise](./process-promise.md) - Resultados de la ejecución de comandos
- [Referencia de tipos](./types.md) - Definiciones de tipos de TypeScript

### @xec-sh/ssh {#xec-shssh}
Protocolo SSH, confianza en claves de host, conexiones, canales, SFTP y túneles. Core utiliza
este paquete para su adaptador SSH; impórtalo directamente cuando necesites una conexión
o un canal en lugar de orquestación de comandos.

- [Descripción general de SSH](../ssh/overview.md) - propiedad de conexiones y ejemplos
- [Seguridad](../ssh/security.md) - confianza, criptografía y límites
- [Comparación con ssh2](../ssh/comparison.md) - alcance y diferencias de API

### @xec-sh/ops {#xec-shops}
La biblioteca de operaciones sobre la que la CLI es una capa delgada: despliegues, pipelines,
flujos de trabajo, comprobaciones de estado, descubrimiento de destinos y secretos.

- [Operaciones](../ops/index.md) - descripción general y puntos de entrada
- [Deploy](../ops/deploy.md), [Pipeline](../ops/pipeline.md), [Workflow](../ops/workflow.md)
- [Health](../ops/health.md), [Discovery](../ops/discovery.md), [Secrets](../ops/secrets.md)

### @xec-sh/cli {#xec-shcli}
La interfaz de línea de comandos de Xec.

- [Sistema de comandos](../commands/overview.md) - Descripción general del sistema de comandos
- [Referencia de la CLI](../commands/cli-reference.md) - Referencia completa de la CLI
- [Configuración](../configuration/overview.md) - Gestión de configuración

### @xec-sh/loader {#xec-shloader}
Carga de scripts: la transformación de TypeScript, el resolvedor de módulos, el REPL y
el modo de observación. Se usa mediante `xec run`; también se puede importar directamente.

- [Primer script](../scripting/basics/first-script.md) - ejecución de scripts
- [Configuración de TypeScript](../scripting/basics/typescript-setup.md) - tipos para las variables globales

### @xec-sh/kit {#xec-shkit}
Interfaz de terminal: avisos interactivos, indicadores de carga, tablas, progreso y color. Disponible en
los scripts como la variable global `kit`.

- [Kit](../kit/index.md) - componentes y uso

### @xec-sh/testing {#xec-shtesting}
Utilidades de prueba: gestión de fixtures de Docker, clústeres kind y auxiliares de SSH. Sin
dependencias en tiempo de ejecución; consumido únicamente por suites de pruebas.

Consulta [Arquitectura](../introduction/architecture.md) para ver cómo dependen unos de otros.

## Exportaciones principales {#core-exports}

### Función principal (`$`) {#main-function-}

```typescript
import { $ } from '@xec-sh/core';

// Template literal syntax
const result = await $`ls -la`;

// With target — string shorthands
const sshResult = await $.ssh('deploy@host:2222')`uptime`;
const k8sResult = await $.k8s('prod/api-pod:sidecar')`ls /app`;
const dockerResult = await $.docker('my-app')`ps aux`;

// With target — full options
const dockerResult2 = await $.docker({ container: 'my-app' })`ps aux`;
```

`$.ssh()` acepta una cadena `[user@]host[:port]` o un objeto de opciones
(`Omit<SSHAdapterOptions, 'type'>`). `$.k8s()` acepta una cadena
`[namespace/]pod[:container]` o un objeto de opciones
(`Omit<KubernetesAdapterOptions, 'type'>`). `$.docker()` acepta una cadena con el nombre
del contenedor, un objeto de opciones o ningún argumento, lo cual devuelve la
API fluida de Docker en lugar de un motor vinculado a un destino.

### Ejecución programática {#programmatic-execution}

`$.run` y `$.raw` son plantillas etiquetadas. Llamarlas como funciones ordinarias
(`$.run('echo hello')`) se rechaza antes de la ejecución. Usa `$.exec()` para
texto de comandos de confianza y un objeto `Command` para argumentos explícitos del ejecutable.

```typescript
import { $ } from '@xec-sh/core';

// Full control via a Command object
const result = await $.execute({
  command: 'npm install',
  cwd: '/project',
  timeout: 60000,
});

// Command already assembled in a variable
const cmd = 'echo hello';
await $.exec(cmd);

// Interpolated values represent arguments
const message = 'hello; this remains one argument';
await $`printf '%s\n' ${message}`;
```

### Definiciones de tipos {#type-definitions}

```typescript
import type {
  ProcessPromise,
  ExecutionResult,
  Command,
  AdapterType,
  SSHAdapterOptions,
  DockerAdapterOptions,
  KubernetesAdapterOptions,
  CallableExecutionEngine,
  SSHExecutionContext,
  K8sExecutionContext,
  K8sPod,
  DockerOptions,
  RetryOptions,
  PipeTarget,
} from '@xec-sh/core';
```

## Referencia rápida {#quick-reference}

### Métodos de ejecución {#execution-methods}

| Método | Descripción | Devuelve |
|--------|-------------|----------|
| `` $`command` `` | Ejecución mediante literal de plantilla | `ProcessPromise` |
| `$.execute(command)` | Ejecuta un objeto `Command` | `Promise<ExecutionResult>` |
| `$.ssh(target)` | Contexto de ejecución SSH (abreviatura en cadena u opciones) | `SSHExecutionContext` |
| `$.docker(container)` | Contexto de ejecución Docker (cadena con nombre de contenedor u objeto de opciones) | `ExecutionEngine` |
| `$.docker()` | API fluida de Docker | `DockerFluentAPI` |
| `$.k8s(target?)` | Contexto de ejecución de Kubernetes (abreviatura en cadena, opciones o vacío) | `K8sExecutionContext` |
| `$.local()` | Contexto de ejecución local | `ExecutionEngine` |
| `$.with(config)` | Motor derivado con configuración combinada | `ExecutionEngine` |

### Métodos de ProcessPromise {#processpromise-methods}

| Método | Descripción | Devuelve |
|--------|-------------|----------|
| `.pipe(target)` | Redirige la salida a un comando, flujo o función | `ProcessPromise` |
| `.nothrow()` | No lanza excepción ante un código de salida distinto de cero | `ProcessPromise` |
| `.quiet()` | Suprime la salida | `ProcessPromise` |
| `.timeout(ms, signal?)` | Establece el tiempo de espera | `ProcessPromise` |
| `.signal(abortSignal)` | Adjunta una AbortSignal | `ProcessPromise` |
| `.cwd(path)` | Establece el directorio de trabajo | `ProcessPromise` |
| `.env(vars)` | Establece el entorno | `ProcessPromise` |
| `.shell(shell)` | Selecciona el shell (cadena o booleano) | `ProcessPromise` |
| `.interactive()` | Hereda stdio para comandos interactivos | `ProcessPromise` |
| `.stdout(stream)` / `.stderr(stream)` | Redirige los flujos de salida | `ProcessPromise` |
| `.cache(options?)` | Almacena el resultado en caché | `ProcessPromise` |
| `.kill(signal?)` | Termina el proceso | `void` |
| `.text()` | Obtiene la salida de texto recortada | `Promise<string>` |
| `.json()` | Analiza la salida JSON | `Promise<T>` |
| `.lines()` | Obtiene las líneas de salida | `Promise<string[]>` |
| `.buffer()` | Obtiene la salida como un `Buffer`, recodificada desde texto | `Promise<Buffer>` |

`stdin` es una propiedad (`NodeJS.WritableStream`), no un método. Un
`ProcessPromise` también es iterable de forma asíncrona, transmitiendo las líneas a medida que llegan
en lugar de esperar a que el comando termine: `for await (const line of $`cmd`)`.
`ProcessPromise.buffer()` recodifica la cadena `stdout` ya decodificada, por lo que
no es seguro para salida binaria; llama a `.buffer()` sobre el
`ExecutionResult` esperado (`(await $`cmd`).buffer()`) para obtener los bytes exactos
que escribió el comando.

### Tipos de opciones de adaptador {#adapter-option-types}

```typescript
// SSH (programmatic API uses `username`; YAML target config uses `user`)
interface SSHAdapterOptions {
  type: 'ssh';
  host: string;
  username: string;
  port?: number;
  privateKey?: string | Buffer;
  passphrase?: string;
  password?: string;
  sudo?: {
    enabled: boolean;
    password?: string;
    user?: string;
    passwordMethod?: 'stdin' | 'askpass' | 'echo' | 'secure';
  };
}

// Docker
interface DockerAdapterOptions {
  type: 'docker';
  container: string;
  user?: string;
  workdir?: string;
  tty?: boolean;
  runMode?: 'exec' | 'run';
  image?: string;
  volumes?: string[];
  autoRemove?: boolean;
}

// Kubernetes
interface KubernetesAdapterOptions {
  type: 'kubernetes';
  pod: string;
  container?: string;
  namespace?: string;
  execFlags?: string[];
  tty?: boolean;
  stdin?: boolean;
}
```

### Objeto Command {#command-object}

`$.execute()` recibe un `Command`:

```typescript
import { $, type Command } from '@xec-sh/core';

const command = {
  command: process.execPath,
  args: ['--version'],
  shell: false,
  cwd: process.cwd(),
  timeout: '10s',
  maxBuffer: 1024 * 1024,
} satisfies Command;
console.log((await $.execute(command)).stdout);
```

## Manejo de errores {#error-handling}

### Tipos de error {#error-types}

Las clases de error exportadas por `@xec-sh/core`:

```typescript
import { $ } from '@xec-sh/core';

import {
  ExecutionError,
  CommandError,
  ConnectionError,
  TimeoutError,
  AdapterError,
  DockerError,
  KubernetesError,
  RetryError,
} from '@xec-sh/core';

try {
  await $`command`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Stderr:', error.stderr);
  }
}
```

### Por qué ocurrió un fallo {#why-a-failure-failed}

Cada `ExecutionError` incluye un campo `kind` — una clasificación estable y legible por máquina —
y una bandera `recoverable`. Ramifica sobre estos campos en lugar de hacerlo sobre el
texto del mensaje, que cambia entre versiones y herramientas.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

import { classifyFailure, isRecoverable, type FailureKind } from '@xec-sh/core';

try {
  await $.docker({ container: 'api' })`./migrate.sh`;
} catch (error) {
  if (error instanceof ExecutionError && error.recoverable) {
    // The daemon went away mid-flight; a fresh connection may succeed.
    console.error('Transport recovery is available:', error.kind);
    // Reconcile the migration outcome before deciding whether to run it again.
  }
}
```

`kind` es uno de `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`,
`connection-refused`, `authentication`, `not-found`, `permission-denied`,
`invalid-usage`, `host-key-mismatch` o `unknown`. Solo `connection-lost` y
`connection-refused` se notifican como `recoverable`: reintentar credenciales rechazadas
o un contenedor inexistente solo multiplica el error, y una clave de host
que ya no coincide con la registrada nunca debe reintentarse automáticamente,
ya que el interlocutor podría ser un impostor.

`classifyFailure(error)` aplica las mismas reglas a cualquier valor lanzado, incluida
una cadena stderr sin procesar de una herramienta que hayas invocado por tu cuenta.

### Patrón de resultado {#result-pattern}

```typescript
import { $ } from '@xec-sh/core';

// Using nothrow for Result pattern
const result = await $`command`.nothrow();

if (result.ok) {
  console.log('Success:', result.stdout);
} else {
  console.log('Failed:', result.stderr);
}
```

## Uso avanzado {#advanced-usage}

### Reutilización de conexiones SSH {#ssh-connection-reuse}

El adaptador SSH agrupa las conexiones automáticamente: los comandos repetidos contra
el mismo host reutilizan una única conexión. No hay un objeto de grupo independiente que
administrar:

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh('deploy@server.example.com');

// All of these share a pooled connection
await server`uptime`;
await server`df -h`;
await server`systemctl status app`;
```

### Procesamiento de flujos {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

// Stream output line by line
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

### Ejecución en paralelo {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];

const results = await Promise.all(
  targets.map(host =>
    $.ssh(host)`uptime`.nothrow()
  )
);

results.forEach((result, i) => {
  console.log(`${targets[i]}: ${result.stdout}`);
});
```

`Promise.all` ejecuta todos los comandos a la vez. `parallel()` añade un límite de
concurrencia y clasifica los comandos en `succeeded` y `failed` según el código de salida, de modo que un
fallo con `.nothrow()` termina en `failed` como un `ExecutionResult` en lugar de
rechazar todo el lote:

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];
const { succeeded, failed } = await parallel(
  targets.map(host => $.ssh(host)`uptime`.nothrow()),
  { maxConcurrent: 5 }
);
```

## Documentación relacionada {#related-documentation}

- [Motor de ejecución](./execution-engine.md) - API detallada del motor
- [Process Promise](./process-promise.md) - API de encadenamiento de promesas
- [Tipos](./types.md) - Definiciones de TypeScript
- [Configuración](../configuration/overview.md) - Sistema de configuración
- [Comandos](../commands/overview.md) - Referencia de comandos
- [Ejemplos](../scripting/basics/first-script.md) - Ejemplos de uso
