---
sidebar_position: 4
title: "Técnicas de depuración"
description: "Técnicas avanzadas de depuración para scripts y automatizaciones de Xec"
slug: "/es/docs/guides/development/debugging"
locale: "es"
canonicalId: "guides/development/debugging"
canonicalSha256: "91942e624e2ebc0c"
---

# Técnicas de depuración {#debugging-techniques}

## Problema {#problem}

Depurar scripts distribuidos en múltiples entornos (local, SSH, Docker, Kubernetes) resulta complejo. Los depuradores tradicionales no funcionan bien con la ejecución remota, y comprender qué falló requiere visibilidad sobre la ejecución de comandos, el estado del entorno y la propagación de errores.

## Requisitos previos {#prerequisites}

- CLI de Xec instalada con dependencias de desarrollo
- Herramientas de depuración de Node.js (`node --inspect`)
- Comprensión del modelo de ejecución de Xec
- Chrome DevTools o VS Code para depurar

## Solución {#solution}

### Paso 1: Habilitar el modo de depuración {#step-1-enable-debug-mode}

Habilita los diagnósticos detallados de la CLI para el script que estás investigando.

```bash
xec --verbose run scripts/check.ts
```

Para obtener salida a nivel de comando dentro de un script, establece `$.verbose = true`. Para depurar el proceso de Node que ejecuta Xec, usa el inspector de Node sobre el punto de entrada de la CLI instalada.

```bash
node --inspect-brk=127.0.0.1:9229 "$(command -v xec)" run scripts/check.ts
```

Conecta el depurador al punto de conexión del inspector en loopback y coloca puntos de interrupción en el script. Usa un túnel SSH cuando accedas a un inspector remoto.

### Paso 2: Depuración a nivel de comando {#step-2-command-level-debugging}

Depura comandos individuales con salida detallada:

```javascript
#!/usr/bin/env xec

import { $, quoteForShell, dialectFor } from '@xec-sh/core';

// Enable verbose mode for specific commands
$.verbose = true;

// The result already carries the command, timing and output — no separate
// trace call needed
const result = await $`ls -la`;
console.log('Command:', result.command);
console.log('Exit code:', result.exitCode);
console.log('Duration:', result.duration, 'ms');
console.log('Output:', result.stdout);

// stdout and stderr interleaved in the order they actually arrived
console.log('Interleaved:', result.stdall);

// The exact bytes written, for output that isn't text
const raw = result.buffer();

// Debug command construction
const cmd = 'git';
const args = ['status', '--short'];
const dialect = dialectFor(true);
console.log('Executing:', [cmd, ...args].map(part => quoteForShell(part, dialect)).join(' '));
await $.exec(cmd, { args, shell: false });

// Build a command pipeline
const pipeline = $`cat file.txt`
  .pipe('grep pattern')
  .pipe('wc -l');

const lineCount = await pipeline.text();
console.log('Line count:', lineCount);
```

### Paso 3: Depuración remota {#step-3-remote-debugging}

Depura scripts que se ejecutan en destinos remotos:

```javascript
#!/usr/bin/env xec

import { $ } from '@xec-sh/core';

// Debug SSH execution
$.verbose = true; // echo each command as it runs, on this host or any other

const ssh = $.ssh({
  host: 'server.example.com',
  username: 'deploy'
});

// Add debugging commands
await ssh`echo "Current directory: $(pwd)"`;
await ssh`node --version`;
await ssh`echo "User: $(whoami)"`;

// Debug with breakpoints
debugger;  // Breakpoint for Node inspector
const result = await ssh`./deploy.sh`;

// Preserve the original error and report its standard message.
try {
  await ssh`./might-fail.sh`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  throw error;
}

// Debug Docker execution
const docker = $.docker({
  container: 'myapp'
});

// Inspect container state
await docker`ps aux`;
await docker`df -h`;
await docker`cat /proc/meminfo`;
```

### Paso 4: Depuración interactiva {#step-4-interactive-debugging}

En un proyecto con `tsx` instalado como dependencia de desarrollo, VS Code puede iniciar un script independiente que importe los paquetes públicos de Xec. Usa el comando del inspector de la CLI anterior para scripts que también necesiten globales inyectados por la CLI.

```json
// .vscode/launch.json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "node",
      "request": "launch",
      "name": "Debug Xec Script",
      "program": "${workspaceFolder}/.xec/scripts/debug-me.js",
      "runtimeExecutable": "node",
      "runtimeArgs": ["--import", "tsx"],
      "console": "integratedTerminal",
      "skipFiles": ["<node_internals>/**"]
    }
  ]
}
```

Depura el script con puntos de interrupción:

```javascript
#!/usr/bin/env xec
// .xec/scripts/debug-me.js

import { $ } from '@xec-sh/core';

/** @param {string} env */
async function deployStep(env) {
  debugger;  // VS Code will break here
  
  const config = await loadConfig(env);
  console.log('Configuration loaded for', env);
  
  debugger;  // Another breakpoint
  
  await $`npm run build`;
  await $`npm test`;
  
  return config;
}

/** @param {string} env */
async function loadConfig(env) {
  // Set conditional breakpoints
  if (env === 'production') {
    debugger;
  }
  
  return JSON.parse(
    await $.readFile(`.xec/config.${env}.json`)
  );
}

// Main execution
const env = process.argv[2] || 'development';
await deployStep(env);
```

### Paso 5: Registro y trazado {#step-5-logging-and-tracing}

Suscríbete a los eventos estructurados del motor. Esto preserva la API invocable y encadenable y utiliza su redacción de diagnósticos existente.

```typescript
import { $, dispose } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(JSON.stringify({ type: 'start', command: event.command, adapter: event.adapter }));
});
$.on('command:complete', event => {
  console.log(JSON.stringify({ type: 'complete', exitCode: event.exitCode, duration: event.duration }));
});
$.on('command:error', event => {
  console.error(JSON.stringify({ type: 'error', error: event.error, duration: event.duration }));
});

try {
  await $`node --version`;
} finally {
  await dispose();
}
```

### Paso 6: Análisis de errores {#step-6-error-analysis}

Conserva un error clasificado y un pequeño contexto de la operación. El invocador de nivel superior puede reenviar ese registro a su registrador existente y establecer el código de salida.

```typescript
import { $, CommandError, ExecutionError, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(JSON.stringify({
    operation: 'build',
    target: 'local',
    kind: error instanceof ExecutionError ? error.kind : 'application-error',
    exitCode: error instanceof CommandError ? error.exitCode : undefined,
    message: error instanceof Error ? error.message : String(error),
  }));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

## Buenas prácticas {#best-practices}

1. **Usar registro estructurado**
   - Formato JSON para análisis automático
   - Niveles de registro coherentes
   - Información contextual

2. **Depurar de forma incremental**
   - Empieza con salida detallada
   - Añade depuración focalizada
   - Usa el depurador interactivo como último recurso

3. **Conservar la información de depuración**
   - Guarda las salidas de los comandos
   - Captura el estado del entorno
   - Registra información de tiempos

4. **Probar los scripts de depuración**
   - Ten casos de prueba específicos para depuración
   - Verifica el manejo de errores
   - Comprueba el formato de salida de los registros

5. **Documentar las opciones de depuración**
   - Enumera todas las opciones de depuración
   - Proporciona ejemplos
   - Explica el formato de salida

## Errores comunes {#common-pitfalls}

1. **Depurar en producción**
   - ❌ Dejar el modo de depuración habilitado
   - ✅ Usar ajustes de depuración específicos de cada entorno

2. **Datos sensibles en los registros**
   - ❌ Registrar contraseñas o tokens
   - ✅ Sanitizar la información sensible

3. **Impacto en el rendimiento**
   - ❌ Registro excesivo dentro de bucles
   - ✅ Usar registro condicional

4. **Pérdida de salida de depuración**
   - ❌ No capturar `stderr`
   - ✅ Redirigir todos los flujos adecuadamente

## Solución de problemas {#troubleshooting}

### Problema: El depurador no se conecta {#issue-debugger-not-attaching}
```bash
# Check if port is available
lsof -i :9229

# Use different port
node --inspect=127.0.0.1:9230 "$(command -v xec)" run script.js

# For remote debugging
ssh -L 9229:localhost:9229 user@server
```

### Problema: Faltan las trazas de pila {#issue-missing-stack-traces}
```javascript
// Enable long stack traces
Error.stackTraceLimit = Infinity;

// Or use
process.env.NODE_OPTIONS = '--stack-trace-limit=1000';
```

### Problema: No se capturan errores asíncronos {#issue-async-errors-not-caught}
Espera con `await` el punto de entrada del script para que sus fallos lleguen a un único manejador final.

```typescript
import { $, dispose } from '@xec-sh/core';

async function check(): Promise<void> {
  await $`npm test`;
}
try {
  await check();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### Problema: Comandos colgados o descontrolados {#issue-hung-or-runaway-commands}

Establece un plazo límite en el comando e inspecciona el fallo clasificado. Una salida distinta de cero y un tiempo límite agotado son resultados distintos.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('2m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind, error.message);
  throw error;
}
```

### Problema: Error en la conexión de depuración remota {#issue-remote-debug-connection-failed}
```yaml
# Configure SSH for debugging
Host debug-server
  HostName server.example.com
  User deploy
  LocalForward 9229 localhost:9229
  ServerAliveInterval 60
```

## Guías relacionadas {#related-guides}

- [Entornos de desarrollo](./dev-environments.md) - Configuración del desarrollo
- [Manejo de errores](../advanced/error-handling.md) - Manejo robusto de errores
- [Pruebas](../automation/testing.md) - Pruebas de scripts de Xec
