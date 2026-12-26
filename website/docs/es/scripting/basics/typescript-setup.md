---
title: "Configuración de TypeScript"
description: "Configuración de TypeScript, tipos públicos y validación para scripts de Xec"
slug: "/es/docs/scripting/basics/typescript-setup"
locale: "es"
canonicalId: "scripting/basics/typescript-setup"
canonicalSha256: "a52807b6e2a2a272"
---

# Configuración de TypeScript para scripts de Xec {#typescript-configuration-for-xec-scripts}

Xec carga scripts de TypeScript directamente. La transpilación hace que el script sea ejecutable;
`tsc --noEmit` valida por separado los tipos antes de la ejecución.

## TypeScript sin configuración {#zero-configuration-typescript}

```bash
xec run script.js
xec run script.ts
```

El cargador de scripts admite extensiones `.ts`, `.mts` y JavaScript. Los scripts no son un entorno de renderizado JSX.

## Definiciones de tipos integradas {#built-in-type-definitions}

Usa los tipos públicos del paquete en lugar de reproducir interfaces localmente:

```typescript
import { $, type ProcessPromise, type ExecutionResult } from '@xec-sh/core';

const pending: ProcessPromise = $`node --version`;
const result: ExecutionResult = await pending;
console.log(result.stdout);
```

## Creación de un proyecto de TypeScript {#creating-a-typescript-project}

### Configuración básica {#basic-setup}

Declara los paquetes importados directamente en el proyecto del script. Una CLI instalada globalmente no pone sus declaraciones de TypeScript a disposición de un proyecto no relacionado.

```bash
npm init -y
npm pkg set type=module
npm config set registry=https://registry.omnitron.dev/ --location=project
npm install --save-exact @xec-sh/core@0.13.10 @xec-sh/ops@0.13.10
npm install --save-exact --save-dev @xec-sh/cli@0.13.10 typescript @types/node
```

Usa resolución compatible con ESM en `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["scripts/**/*.ts", "xec-env.d.ts"],
  "exclude": ["node_modules", "dist"]
}
```

Crea `xec-env.d.ts` con la importación de la siguiente sección, luego valida y ejecuta:

```bash
npx tsc --noEmit
npx xec run scripts/inspect.ts
```

## Definiciones de tipos para el contexto global {#type-definitions-for-global-context}

```typescript
import '@xec-sh/cli/globals';
```

Esto carga las mismas declaraciones comprobadas frente a la CLI real en las pruebas de Xec:

- `$`: el motor local invocable de Core.
- `$target`: el motor seleccionado para `xec run`, `xec on` o `xec in`.
- `$targetInfo`: los metadatos `TargetInfo` del Loader; `name` y `type` son obligatorios.
- `args` y `argv`: argumentos del script y contexto de invocación.
- `use` y `x`: utilidades de carga dinámica de módulos.
- Utilidades de Ops incluidas `fs`, `path`, `glob`, `which`, `sleep`, `retry`, `within`, `parseArgs`, `log`, `prism` y `kit`.
- El espacio de nombres de tipos `Xec` y sus tipos públicos de Core y configuración.

`__filename` y `__dirname` se inyectan en tiempo de ejecución y están declarados por los tipos de Node.
`fetch` lo proporciona el entorno de ejecución. `$config`, `chalk`, `_` y `dayjs` no son variables globales de Xec. Importa explícitamente las dependencias de la aplicación. No mantengas una segunda lista `declare global` junto a las declaraciones del paquete.

```typescript
import '@xec-sh/cli/globals';
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(target.type, target.name);
await $target`node --version`;
```

Estas declaraciones describen scripts ejecutados por Xec. Importar un archivo de declaración no inyecta variables globales en una ejecución normal con `node`.

## Patrones avanzados de tipos {#advanced-type-patterns}

### Constructores de comandos personalizados {#custom-command-builders}

Usa el motor configurado existente en lugar de introducir otra clase constructora de comandos. Cada llamada de configuración devuelve un contexto de ejecución:

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

const build: CallableExecutionEngine = $.cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30_000);
await build`npm run build`;
```

### Guardas de tipo para resultados {#result-type-guards}

El resultado real ya lleva su estado. `ok` requiere tanto una salida exitosa como ausencia de señal de terminación:

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function report(result: ExecutionResult): void {
  if (result.ok) console.log(result.stdout);
  else console.error(result.exitCode, result.signal, result.cause, result.stderr);
}
report(await $`npm test`.nothrow());
```

### Envoltorios genéricos de comandos {#generic-command-wrappers}

La utilidad compartida `retry` acepta una función fábrica y conserva su tipo de resultado inferido.
Un `await` repetido sobre un `ProcessPromise` existente no repite la ejecución.

```typescript
import { $ } from '@xec-sh/core';
import { retry } from '@xec-sh/ops';

const result = await retry(
  () => $`curl --fail https://api.example.com/health`,
  { maxAttempts: 3, initialDelay: 1000 },
);
console.log(result.stdout);
```

Reintenta únicamente operaciones cuyos efectos repetidos sean aceptables. Un resultado de finalización desconocido en una mutación remota requiere reconciliación, no una repetición automática.

## Importaciones de módulos y paquetes NPM {#module-imports-and-npm-packages}

### Importaciones dinámicas con tipos {#dynamic-imports-with-types}

Una importación dinámica normal conserva los tipos exportados del paquete:

```typescript
const { join } = await import('node:path');
const output = join(process.cwd(), 'dist');
console.log(output);
```

`use()` puede resolver módulos locales o remotos en tiempo de ejecución. No puede fabricar declaraciones en tiempo de compilación para un paquete remoto no declarado. Instala y fija la versión del paquete cuando el script necesite comprobación estática de tipos; evita interfaces ambientales inventadas que simplemente asuman la API remota.

En la versión publicada 0.13.0, una importación desnuda ausente falla localmente. El cargador no revela un nombre de paquete interno a un CDN ni descarga un paquete público con ese nombre. La resolución remota requiere una URL explícita o un prefijo remoto como `npm:`. Esos módulos los elige la aplicación y no son dependencias propias de ejecución de Xec.

### Integridad de módulos remotos {#remote-module-integrity}

Los módulos descargados se ejecutan con los privilegios del proceso. El cargador verifica los bytes remotos antes de la ejecución y registra sus resúmenes (digests) en su archivo de bloqueo de módulos (`module-lock.json`). Esta comprobación de integridad no aísla en un sandbox el comportamiento del módulo.

| Modo | Comportamiento |
| --- | --- |
| `lockfile` | Registra un resumen en la primera descarga y exige que los bytes posteriores coincidan. |
| `strict` | Exige una URL/resumen registrado previamente. |
| `off` | Desactiva solo las comprobaciones de resumen; la política de protocolo y host sigue aplicándose. Inadecuado para entradas de compilación o despliegue de confianza. |

```typescript
import { ModuleLoader } from '@xec-sh/loader';

const options: ConstructorParameters<typeof ModuleLoader>[0] = {
  cacheDir: '.xec/module-cache',
  integrity: {
    mode: 'strict',
    allowedHosts: ['esm.sh'],
    lockfilePath: './module-lock.json',
  },
};
const loader = new ModuleLoader(options);
```

Conserva tanto `module-lock.json` como su directorio hermano `module-lock.json.pins/` junto con las entradas de lanzamiento revisadas. En la versión publicada 0.13.0, el archivo JSON es un descriptor de almacén v2; cada archivo en el directorio fija una URL canónica a bytes UTF-8 exactos, incluido un BOM inicial. Escritores concurrentes pueden añadir distintos pins, pero no pueden reemplazar un resumen existente. La identidad de la URL incluye la cadena de consulta (query); las URL de diagnóstico almacenadas omiten credenciales y valores de consulta.

Tras una discrepancia, revisa la fuente de origen prevista antes de modificar las entradas de confianza. Eliminar un pin para silenciar el error aceptaría código nuevo en el siguiente uso. Los bloqueos antiguos de código transformado y las instantáneas mutables v2 se rechazan sin cambios; revisa sus fuentes antes de crear explícitamente un almacén inmutable.

La recuperación HTTP tiene un único plazo límite que abarca reintentos, redirecciones y cuerpos de respuesta. Cada salto debe cumplir la política de host; las cabeceras personalizadas permanecen en su origen inicial y omiten la caché de respuestas compartida. Cada fuente está limitada a 8 MiB, incluidas las respuestas sin longitud de contenido. La preparación nativa de grafos tiene por defecto 30 segundos, 128 URLs, 32 MiB de código total y cuatro descargas simultáneas. Configura las opciones `graph` del cargador para establecer límites distintos.

### Grafos de módulos nativos {#native-module-graphs}

El cargador de la versión publicada 0.13.0 prepara cada dependencia remota literal antes de evaluar el punto de entrada. ESM nativo conserva ciclos, enlaces vivos (live bindings), exportaciones por defecto y `top-level await`. Una dependencia defectuosa falla antes de que se produzcan efectos secundarios del módulo. El JavaScript plano no se empaqueta ni se reescribe; TypeScript/JSX utiliza el transformador compartido.

Los grafos remotos requieren dependencias ESM sobre HTTP(S) o módulos integrados `node:` explícitos. Los paquetes desnudos, CommonJS, atributos de importación y activos son rechazados. Los prefijos de proveedor eligen URLs; no convierten paquetes arbitrarios en ESM compatible. Usa un endpoint ESM revisado. La resolución de metadatos y mapas de exportación de paquetes JSR no está implementada.

Usa `ModuleLoader.prepare(specifier, { signal })` para verificar un destino remoto sin evaluarlo. Para una importación dinámica calculada, prepara los posibles destinos antes de invocar la función exportada. Un destino no preparado falla con `MODULE_NOT_PREPARED` sin realizar ninguna petición de red. El encapsulado de errores en tiempo de ejecución puede conservar el mensaje sin el código personalizado.

`ModuleGraph` también gestiona grafos de comandos locales. Requiere `module.registerHooks` síncrono nativo (Node 22.15 o posterior con esa capacidad). Las pruebas nativas cubren Node 22/24 y Deno 2.9.8. Node 20 y Bun rechazan la creación del grafo antes de descargar; las APIs de scripts existentes mantienen su soporte declarado de entornos de ejecución.

Mantén vivo el cargador o el grafo hasta que se completen sus callbacks exportados y luego llama a `dispose()`. La eliminación (`dispose()`) rechaza operaciones activas de preparación o evaluación. Un `AbortSignal` cancela la preparación y drena las peticiones; no puede interrumpir código JavaScript o `top-level await` que ya esté en ejecución. Usa aislamiento por procesos cuando la ejecución en sí necesite un límite de tiempo estricto.

Las importaciones repetidas sobre un mismo propietario comparten el mismo espacio de nombres y efectos secundarios. `clearCache()` limpia las respuestas HTTP conservando los pins, los archivos llamantes y las identidades activas de módulos; rechaza operaciones de módulos activas. `cache: false` desactiva la retención de respuestas pero conserva esa identidad nativa. La eliminación (`dispose()`) no descarga el registro ESM del entorno de ejecución; usa un proceso nuevo para recargas ilimitadas.

El `ModuleExecutor` separado utiliza ESM por defecto y requiere una selección explícita de CommonJS/UMD. Los errores de ejecución nunca se reintentan en otro formato. La evaluación en línea necesita un directorio de trabajo con permiso de escritura para que las importaciones conserven su significado relativo al proyecto.

### Tipos de paquetes NPM {#npm-package-types}

Usa el `fetch` de la plataforma y valida los datos externos en tiempo de ejecución. Una aserción de tipo por sí sola no valida un JSON:

```typescript
interface ApiResponse { id: number; name: string }

function isApiResponse(value: unknown): value is ApiResponse {
  if (typeof value !== 'object' || value === null) return false;
  return 'id' in value && typeof value.id === 'number'
    && 'name' in value && typeof value.name === 'string';
}

async function fetchData(): Promise<ApiResponse> {
  const response = await fetch('https://api.example.com/data');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const value: unknown = await response.json();
  if (!isApiResponse(value)) throw new Error('Invalid API response');
  return value;
}
```

## Tipos de configuración {#configuration-types}

### Acceso tipado a la configuración {#typed-configuration-access}

Carga explícitamente la API pública de configuración y usa su tipo real de configuración:

```typescript
import { config, type Configuration } from '@xec-sh/ops';

await config.load();
const targets = config.get<Configuration['targets']>('targets');
const production = targets?.hosts?.production;
if (production) console.log(production.host);
```

Los destinos con nombre se agrupan bajo `hosts`, `containers` y `pods`. No son un mapa plano, y `$targetInfo.config` es únicamente la configuración del destino seleccionado.

## Manejo de errores con tipos {#error-handling-with-types}

### Tipos de error personalizados {#custom-error-types}

Conserva la causa original al añadir contexto de la aplicación:

```typescript
import { $, CommandError } from '@xec-sh/core';

class DeploymentError extends Error {
  constructor(readonly stage: string, cause: unknown) {
    super(`Deployment failed during ${stage}`, { cause });
    this.name = 'DeploymentError';
  }
}

async function build(): Promise<void> {
  try { await $`npm run build`; }
  catch (error) { throw new DeploymentError('build', error); }
}

try { await build(); }
catch (error) {
  if (error instanceof DeploymentError && error.cause instanceof CommandError) {
    console.error(error.stage, error.cause.exitCode);
  }
  throw error;
}
```

## Integración con IDE {#ide-integration}

### Configuración de VS Code {#vs-code-setup}

Usa el TypeScript instalado en el proyecto y el mismo `tsconfig.json` que CI. Para el paquete estándar de TypeScript, el SDK del espacio de trabajo es `node_modules/typescript/lib`. Si usas un alias de compilador o el compilador nativo, configura el SDK compatible con tu editor en lugar de asumir que esa ruta existe.

Una instalación local de la CLI puede depurarse sin indirección de scripts envoltorio del shell:

```json
{
  "version": "0.2.0",
  "configurations": [{
    "type": "node",
    "request": "launch",
    "name": "Debug Xec Script",
    "program": "${workspaceFolder}/node_modules/@xec-sh/cli/bin/xec",
    "args": ["run", "${file}"],
    "skipFiles": ["<node_internals>/**"],
    "console": "integratedTerminal"
  }]
}
```

## Pruebas de scripts de TypeScript {#testing-typescript-scripts}

### Pruebas unitarias {#unit-testing-with-jest}

Las mismas funciones de la aplicación pueden probarse en el ejecutor elegido. Las utilidades de fixtures publicadas de Xec requieren **Vitest**, por lo que los ejemplos aquí utilizan ese ejecutor:

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it('rejects unsafe fixture names', () => {
  expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
});
```

### Pruebas de integración {#integration-testing}

Prueba la API real de ejecución sin fabricar un `ProcessPromise`:

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('reports a real child exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

Consulta [Pruebas de comandos](../../commands/custom/command-testing.md) para pruebas en el límite de la CLI y pruebas SSH aisladas. Mantén visibles los motivos por los que se omiten pruebas de integración.

## Mejores prácticas {#best-practices}

1. Valida los tipos antes de ejecutar scripts con efectos secundarios.
2. Importa los tipos públicos en lugar de mantener copias o declaraciones amplias con `any`.
3. Valida la entrada del usuario y el JSON externo antes de acotar sus tipos.
4. Espera (`await`) las operaciones y la limpieza de recursos; conserva la cancelación y las causas de los errores.
5. Mantén la lógica de despliegue, publicación y reintentos en las APIs compartidas existentes.

## Ejemplo completo de TypeScript {#complete-typescript-example}

Usa `pnpm exec xec release VERSION --prepare --dry-run` con el [comando de publicación del espacio de trabajo](../../ops/release.md#use-the-library-in-another-workspace) para inspeccionar un lanzamiento. Una extensión de TypeScript útil es una comprobación específica del proyecto sobre el archivo empaquetado real. Supongamos que el paquete del catálogo debe incluir un esquema aunque esté ausente de `exports`.

Guarda esto como `.xec/lib/verify-catalog.ts`. Este ejemplo utiliza la lista validada de archivos relativos al paquete disponible en Xec 0.13.10. Fija `@xec-sh/ops` junto a la CLI como dependencia de desarrollo exacta del espacio de trabajo.

```typescript
import type { PrepareReleaseOptions } from '@xec-sh/ops/release';

export const verifyCatalog: NonNullable<PrepareReleaseOptions['verifyArtifact']> =
  async ({ artifact, files }) => {
    if (artifact.name === '@example/catalog' && !files.has('schema.json')) {
      throw new Error('Missing schema.json in ' + artifact.name);
    }
  };
```

Importa `verifyCatalog` desde `../lib/verify-catalog.ts` en el comando y establece `verifyArtifact: verifyCatalog` en `workspaceRelease`. Xec ya habrá comprobado el manifiesto y listado el contenido del archivo. Las rutas omiten el prefijo `package/`.

Pruébalo excluyendo `schema.json` de la lista `files` del paquete en un espacio de trabajo desechable. La preparación debería rechazar el archivo incluso si el archivo fuente existe.
