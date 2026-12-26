---
title: "Arquitectura"
description: "Arquitectura técnica y diseño de Xec"
slug: "/es/docs/introduction/architecture"
locale: "es"
canonicalId: "introduction/architecture"
canonicalSha256: "e4c6bee7c15e42bc"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/adapters/base-adapter.ts
  - apps/xec/src/main.ts
---

# Arquitectura {#architecture}

## Descripción general del sistema {#system-overview}

Xec ofrece tres puntos de entrada para el mismo modelo de ejecución: la CLI para
operaciones directas, scripts en TypeScript y llamadas de biblioteca para control
programático, y tareas de proyecto para flujos de trabajo repetibles. Core es
dueño de la ejecución de comandos; Ops es dueño de la composición de
operaciones. La CLI añade análisis de argumentos, configuración e interacción sin
crear un motor de ejecución separado.

Esta página describe la arquitectura del repositorio. Las versiones instaladas
exponen únicamente su API publicada; un cambio de código no publicado no está
disponible solo porque su documentación haya cambiado. [Cuándo usar Xec](./when-to-use.md)
explica la elección entre los puntos de entrada y sus límites.

## Estructura del monorepo {#monorepo-structure}

Los comandos publicados de Xec gestionan el flujo de trabajo del repositorio; Turborepo gestiona el grafo de compilación y la caché del espacio de trabajo:

:::filetree{title="xec/"}
- `apps/`
  - `xec/` — Aplicación CLI (@xec-sh/cli) — envoltorio ligero
- `packages/`
  - `core/` — Motor de ejecución de shell (@xec-sh/core)
  - `ssh/` — Protocolo SSH, confianza y propiedad de conexiones (@xec-sh/ssh)
  - `ops/` — Biblioteca de operaciones DevOps (@xec-sh/ops)
  - `kit/` — Componentes TUI/CLI (@xec-sh/kit)
  - `loader/` — Carga de scripts y módulos (@xec-sh/loader)
  - `testing/` — Utilidades compartidas de pruebas (@xec-sh/testing)
- `.xec/`
  - `commands/` — Comandos nativos del proyecto y sus esquemas de argumentos
  - `lib/` — Implementación compartida de comandos del repositorio
  - `config.yaml` — Flujos de trabajo del proyecto
- `website/` — Sitio de documentación con Lumen + Prism
- `turbo.json` — Grafo de tareas y caché del espacio de trabajo
:::
### Dependencias entre paquetes {#package-dependencies}

Las flechas apuntan desde cada paquete hacia los paquetes que importa en tiempo de ejecución. `@xec-sh/testing` no se muestra — no depende de otros paquetes de Xec y lo consumen las suites de Vitest a través de su dependencia peer requerida del ejecutor.

```mermaid
flowchart TD
    CLI["@xec-sh/cli"] --> OPS["@xec-sh/ops"]
    CLI --> CORE["@xec-sh/core"]
    CLI --> KIT["@xec-sh/kit"]
    CLI --> LOADER["@xec-sh/loader"]
    CORE --> SSH["@xec-sh/ssh"]
    OPS --> CORE
    OPS --> KIT
    OPS --> LOADER
    LOADER --> KIT
```

## Componentes principales {#core-components}

### 1. Motor de ejecución {#1-execution-engine}

El motor de ejecución (`packages/core/src/core/execution-engine.ts`) es el componente central que:

- Analiza plantillas de comandos
- Selecciona los adaptadores adecuados
- Gestiona el ciclo de vida de ejecución
- Maneja el streaming y el almacenamiento en búfer
- Proporciona manejo de errores

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
try {
  const result = await engine.execute({ command: 'printf ready' });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

### 2. Sistema de adaptadores {#2-adapter-system}

Los adaptadores (`packages/core/src/adapters/`) proporcionan implementaciones específicas para cada entorno:

#### Interfaz BaseAdapter {#base-adapter-interface}

```typescript
import type { LocalAdapter } from '@xec-sh/core';

// Inspect the real adapter contract rather than copying a second interface.
type ExecuteCommand = Parameters<LocalAdapter['execute']>[0];
type ExecuteResult = Awaited<ReturnType<LocalAdapter['execute']>>;
```

#### Implementaciones de adaptadores {#adapter-implementations}

- **LocalAdapter**: Ejecución nativa de procesos
- **SSHAdapter**: Ejecución remota vía SSH
- **DockerAdapter**: Ejecución en contenedores mediante la API de Docker
- **KubernetesAdapter**: Ejecución en pods mediante kubectl

### 3. Constructor de comandos {#3-command-builder}

El motor analiza plantillas etiquetadas, escapa sus valores interpolados y pasa un `Command` al adaptador elegido. La sintaxis de shell en cadena permanece explícita; los valores no son programas de shell:

```typescript
import { $ } from '@xec-sh/core';

const filename = 'report with spaces.txt';
await $`printf '%s\n' ${filename}`;
```

### 4. Gestión de conexiones {#4-connection-management}

#### Pool de conexiones {#connection-pool}

```typescript
import { $ } from '@xec-sh/core';

const target = $.ssh('deploy@server.example.com');
try {
  await target`uptime`;
  await target`df -h`;
} finally {
  await $.dispose();
}
```

#### Pool de conexiones SSH {#ssh-connection-pool}

En la arquitectura publicada 0.13.0, @xec-sh/ssh es propietario de este pool.
Core es propietario de la política de comandos y el mapeo de resultados, sin un
segundo registro de conexiones. Consulta [conexiones y fallos](../ssh/connections.md).

- Mantiene conexiones SSH persistentes
- Tamaño de pool y tiempo de espera por inactividad configurables
- Las conexiones muertas se descartan; los resultados remotos inciertos no se vuelven a reproducir silenciosamente
- Comprobaciones de estado de conexión

### 5. Capa CLI {#5-cli-layer}

La CLI (`apps/xec/src/`) proporciona:

- Análisis y enrutamiento de comandos
- Carga de configuración
- Ejecución de scripts
- Gestión de tareas
- Funciones interactivas

```bash
xec run scripts/inspect.ts
xec on deploy@server.example.com 'uptime'
xec in app 'node --version'
```

## Flujo de datos {#data-flow}

### Flujo de ejecución de comandos {#command-execution-flow}

Un comando viaja desde la CLI a través del motor hasta el adaptador seleccionado, y el resultado regresa por el mismo camino:

```mermaid
sequenceDiagram
    participant User
    participant CLI
    participant Engine
    participant Adapter
    participant Target
    
    User->>CLI: xec command
    CLI->>Engine: execute(command)
    Engine->>Adapter: select & prepare
    Adapter->>Target: execute
    Target-->>Adapter: output/result
    Adapter-->>Engine: process result
    Engine-->>CLI: return result
    CLI-->>User: display output
```

### Carga de configuración {#configuration-loading}

La configuración se fusiona a partir de tres fuentes antes de iniciar la ejecución:

```mermaid
flowchart LR
    A["CLI args"] --> D["Config resolver"]
    B["Config file"] --> D
    C["Env vars"] --> D
    D --> E["Merged config"]
    E --> F["Execution context"]
```

## Procesamiento de literales de plantilla {#template-literal-processing}

### Fase de análisis {#parse-phase}

```typescript
import { $ } from '@xec-sh/core';

const value = 'one argument; not another command';
await $`printf '%s\n' ${value}`;
```

### Fase de compilación {#compilation-phase}

```typescript
import { ExecutionEngine, type Command } from '@xec-sh/core';

const command: Command = {
  command: process.execPath,
  args: ['-e', 'console.log("ready")'],
  shell: false,
};
const engine = new ExecutionEngine();
try { console.log((await engine.execute(command)).stdout); }
finally { await engine.dispose(); }
```

## Arquitectura de errores {#error-architecture}

### Jerarquía de errores {#error-hierarchy}

Los fallos de ejecución usan las clases de error exportadas en `packages/core/src/core/error.ts`. Los errores de entrada y de aplicación también pueden ser errores ordinarios de JavaScript. Usa las clases reales y los campos estables `code`/`kind`:

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';

try { await $`exit 7`; }
catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode);
  else if (error instanceof ExecutionError) console.error(error.code, error.kind);
  else throw error;
}
```

### Flujo de errores {#error-flow}

Una ejecución fallida aparece como la subclase correspondiente a lo que salió mal:

```mermaid
flowchart TD
    A["Command execution"] --> B{"Succeeded?"}
    B -->|"exit code 0"| C["ExecutionResult"]
    B -->|"non-zero exit"| D["CommandError"]
    B -->|"timeout"| E["TimeoutError"]
    B -->|"connection failure"| F["ConnectionError"]
```

## Optimizaciones de rendimiento {#performance-optimizations}

### 1. Agrupación de conexiones {#1-connection-pooling}

- **SSH**: Reutiliza conexiones SSH entre comandos
- **Docker**: Mantiene conexiones del cliente de Docker
- **Kubernetes**: Conserva el contexto y kubeconfig seleccionados explícitamente para cada operación

### 2. Carga diferida {#2-lazy-loading}

```typescript
// A project can load a library only when the operation needs it.
const { Pipeline } = await import('@xec-sh/ops/pipeline');
const plan = Pipeline.create('inspect').step('version', { run: 'node --version' });
const result = await plan.run();
if (!result.success) throw new Error('Inspection failed');
```

### 3. Procesamiento de flujos {#3-stream-processing}

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`printf 'one\ntwo\n'`) {
  console.log(line);
}
```

### 4. Ejecución en paralelo {#4-parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.exitCode));
```

## Arquitectura de seguridad {#security-architecture}

### 1. Saneamiento de entradas {#1-input-sanitization}

```typescript
import { $ } from '@xec-sh/core';

const untrustedFilename = 'file; echo not-a-command';
await $`printf '%s\n' ${untrustedFilename}`;
// $.raw deliberately disables interpolation escaping. Use it only with trusted shell text.
```

### 2. Gestión de secretos {#2-secret-management}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const project = new ConfigurationManager();
await project.load();
const secrets = project.getSecretManager();

const apiToken = await secrets.get('API_TOKEN');
if (!apiToken) throw new Error('API_TOKEN is not configured');
// Pass it to the intended authenticated operation; do not print it.
```

### 3. Modelo de permisos {#3-permission-model}

Xec se ejecuta con los privilegios de su proceso local y de la identidad remota
configurada. No es un sandbox del sistema operativo. Usa identidades de
servicio y credenciales de destino restringidas, y habilita únicamente los
adaptadores y operaciones que tu aplicación requiera. El escape de comandos y la
censura en diagnósticos no sustituyen a la autorización.

## Puntos de extensión {#extension-points}

### 1. Adaptadores personalizados {#1-custom-adapters}

Las implementaciones de adaptadores siguen el contrato interno `BaseAdapter` y
el registro del motor. Se trata de una contribución a Core, no de una API pública
de plugins independiente. La [guía de desarrollo de adaptadores](../core/execution-engine/adapters/concept.md)
describe la validación, el streaming, los errores y la liberación de recursos.
No copies una interfaz abreviada de la documentación en un mecanismo de ejecución
separado.

### 2. Hooks de comando {#2-command-hooks}

Usa los hooks declarados y tipos de eventos del motor para la observación.
Mantén la telemetría separada de la entrada ejecutable y preserva la propagación
de errores y la cancelación. La [referencia de execution-engine](../api/execution-engine.md)
documenta la superficie pública.

### 3. Sistema de plugins {#3-plugin-system}

La CLI descubre los comandos de proyecto desde `.xec/commands`; las bibliotecas
se componen mediante importaciones y funciones ordinarias. No existe un contrato
público separado `Plugin.install(xec)`. Consulta [creación de comandos](../commands/custom/creating-commands.md).

## Arquitectura de pruebas {#testing-architecture}

### Pruebas unitarias {#unit-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains the command exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
});
```

### Pruebas de integración {#integration-testing}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH output', () => {
  it('preserves output from the fixture', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    expect(await target`printf ready`.text()).toBe('ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### Utilidades de prueba {#test-utilities}

`@xec-sh/testing` proporciona fixtures nombrados de SSH/Docker, un gestor de
clústeres Kind, descubrimiento de binarios y validación de nombres de shell.
Requiere el ejecutor Vitest declarado; los omitidos de fixtures deben permanecer
visibles en los resultados de las pruebas.

## Sistema de compilación {#build-system}

### Pipeline de Turborepo {#turborepo-pipeline}

El repositorio usa la CLI publicada y fijada de Xec para ejecutar tareas del
proyecto desde `.xec/config.yaml`. Xec es dueño de la política de flujo de
trabajo y lanzamientos; Turbo es dueño del grafo de dependencias del espacio de
trabajo, del orden de compilación y de la caché de tareas. `pnpm build` invoca
`xec run build`, que ejecuta `turbo run build --filter=@xec-sh/cli`. Esto
selecciona la CLI y sus compilaciones previas requeridas. `pnpm build:full`
compila todos los espacios de trabajo.

Las compilaciones dependen de las compilaciones de sus dependencias del espacio
de trabajo. Las comprobaciones de tipos esperan esas declaraciones públicas
compiladas y luego reutilizan la caché de tareas de Turbo. La configuración
compartida de TypeScript y los lanzadores del compilador son entradas globales
explícitas de caché: cambiar cómo se compila un paquete invalida los resultados
en caché afectados. Los comandos del repositorio tienen una comprobación de tipos
propia en `.xec/tsconfig.json` y se analizan con el linter junto con los fuentes
de los paquetes.

Cada script de paquete llama al controlador publicado desde la raíz del
repositorio: `pnpm --dir ../.. run package:build packages/core`, por ejemplo. El
script raíz usa Node para ejecutar la CLI fijada de Xec directamente, incluso en
una instantánea de lanzamiento aislada con dependencias recién instaladas. El
pipeline común de Ops valida la configuración del compilador, emite a un
directorio hermano privado de `dist`, empaqueta opcionalmente Kit con Bun y
verifica la salida antes de reemplazar `dist`. Conserva las rutas de source-map
y excluye del artefacto los archivos de caché del compilador. `xec package clean`
elimina únicamente el `dist` generado de ese paquete. Ambas operaciones adquieren
el mismo bloqueo por paquete que la preparación de lanzamientos.

Los fallos de compilación dejan intacto el artefacto anterior. Una instalación
fallida lo restaura cuando el sistema de archivos confirma esa recuperación; una
recuperación fallida conserva los directorios antiguo y nuevo y el bloqueo de
propiedad para su inspección. Esta publicación en dos renombramientos no es una
transacción atómica ante fallos del sistema de archivos: la muerte del proceso
entre renombramientos requiere conciliar esas rutas exactas. Los errores de
limpieza preservan el fallo original en lugar de enmascararlo.

Un acierto de caché de Turbo es un resultado de tarea reutilizable, no la
aceptación de un lanzamiento. La API de lanzamientos comprueba por separado la
identidad de las fuentes, los bytes del archivo y los contratos de consumidor
antes de la publicación. Las comprobaciones de integración nativas siguen
requiriendo su entorno de ejecución real y fixtures externos. No pueden
sustituirse por un resultado unitario previamente almacenado en caché.

### Configuración de TypeScript {#typescript-configuration}

Las compilaciones y comprobaciones de tipos usan **TypeScript 7** mediante el
alias `@typescript/native` declarado. Su ejecutable `tsc` es seleccionado por
los scripts de paquete y el lanzador compartido del compilador. La importación
`typescript` se vincula por separado a la API del compilador de JavaScript de
TypeScript 6 para herramientas que inspeccionan los AST de las fuentes; no
selecciona el compilador de compilación.

El `tsconfig.json` raíz proporciona comprobación estricta y semántica de módulos
NodeNext. Las configuraciones de paquete declaran sus propios límites de
fuente/salida. La emisión de JavaScript y la generación de declaraciones forman
parte de la compilación del paquete; `typecheck` usa `--noEmit`. Las versiones
exactas instaladas provienen del lockfile congelado.

Cambiar de orquestador no hace que el compilador sea más rápido. Evalúa la
velocidad de compilación de extremo a extremo con el mismo código fuente,
compilador, máquina y estado de caché, incluidos los casos de compilación sin
cambios y cambio en un solo paquete. Mantén explícito al propietario del
grafo/caché en lugar de añadir un segundo planificador de compilaciones dentro
de un comando de proyecto.

## Arquitectura de despliegue {#deployment-architecture}

### Publicación de paquetes {#package-publishing}

El repositorio registra `workspaceRelease` desde `@xec-sh/cli/release`. Su
política especifica el alcance de paquetes, repositorio de GitHub, registro, CI
requerida y comprobaciones de archivos para Core, SSH y ayudantes de Linux.

```mermaid
flowchart LR
    A["--prepare"] --> B["Checked archives, SHA-512 inventory and local tag"]
    B --> C["--push"]
    C --> D["main and tag on origin"]
    D --> E["Required push CI passes on that commit"]
    E --> F["--ship --managed-registry"]
    F --> G["Registry archives verified"]
    G --> H["GitHub release verified"]
```

Un reintento usa los bytes sellados y el rango de notas original. Si solo queda
la recuperación de GitHub, `--github-only` verifica el inventario completo del
registro antes de escribir el lanzamiento. Consulta [Lanzamientos de paquetes verificados](../ops/release.md)
para ver requisitos previos, autenticación y recuperación.

### Canales de distribución {#distribution-channels}

El registro de Omnitron sirve los paquetes públicos de npm, incluido el cliente
SSH. GitHub Releases registra la etiqueta verificada, las notas de lanzamiento y
el inventario de paquetes. La receta del espacio de trabajo no publica binarios
independientes, imágenes Docker ni fórmulas de Homebrew.

## Arquitectura de documentación {#future-architecture}

### Lumen y Prism {#planned-enhancements}

El sitio web se construye con los paquetes publicados Lumen y Prism fijados en `website/package.json`. Lumen es propietario de la compilación de Markdown, el resaltado de código, la comprobación de enlaces del corpus, la indexación de búsqueda y la hidratación selectiva en React. Prism proporciona el tema compartido, los controles y las primitivas de interacción accesibles.

Xec ejecuta la compilación del sitio y verifica el contrato público de
rutas/anclas. Los ejemplos de la página de inicio provienen de un único inventario
de fuentes, compartido por el renderizado en servidor, las pestañas
interactivas, las acciones de copia y la comprobación del compilador de
documentación. El comando nativo `xec docs check` compila los ejemplos frente a
las exportaciones públicas compiladas del espacio de trabajo; no los ejecuta ni
sustituye stubs de API. Las pruebas de navegador verifican las páginas generadas.
[Contribuir](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md) describe
las comprobaciones acotadas y la distinción entre el controlador publicado y las
declaraciones candidatas del espacio de trabajo.

Las dependencias de tareas, pipelines y orquestación de flujos de trabajo son capacidades existentes de [Ops](../ops/index.md); el sitio web no implementa un motor de tareas separado.

## Responsabilidades arquitectónicas {#summary}

Mantén cada garantía con su propietario. Core preserva la semántica de
identidad de ejecución, resultado, flujo y ciclo de vida. Ops compone esas
capacidades en operaciones con una política explícita de fallos y recuperación.
La CLI expone esas operaciones a personas y agentes con validación nativa de
argumentos. La documentación y las pruebas deben ejercitar el mismo camino
público; un éxito reportado debe describir un resultado observado, no una
operación omitida o no implementada.


## Véase también {#related-documentation}

- [Conceptos centrales](./core-concepts.md).
- [Motor de ejecución](../core/execution-engine/overview.md).
- [Desarrollo de adaptadores](../core/execution-engine/adapters/concept.md).
- [Rendimiento y optimización](../core/execution-engine/performance/optimization.md).
