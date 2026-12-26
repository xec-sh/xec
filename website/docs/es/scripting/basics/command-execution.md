---
title: "Ejecución de comandos"
description: "Ejecución de comandos mediante plantillas literales en scripts de Xec"
slug: "/es/docs/scripting/basics/command-execution"
locale: "es"
canonicalId: "scripting/basics/command-execution"
canonicalSha256: "1f18202d28104d00"
---

# Ejecución de comandos con plantillas literales {#command-execution-with-template-literals}

El núcleo de Xec es su sintaxis de plantillas literales para la ejecución de comandos. Esta guía cubre la ejecución de comandos utilizando la plantilla literal `$`.

## Sintaxis básica {#basic-syntax}

La función `$` utiliza plantillas literales de JavaScript para ejecutar comandos de shell:

```javascript
import { $ } from '@xec-sh/core';

// Simple command
await $`echo "Hello, World!"`;

// With variables
const name = 'Alice';
await $`echo "Hello, ${name}!"`;

// Multi-line commands
await $`
  echo "Line 1"
  echo "Line 2"
  echo "Line 3"
`;
```

## API de ProcessPromise {#processpromise-api}

Cada comando devuelve un `ProcessPromise` con amplia funcionalidad:

```javascript
const promise = $`ls -la`;

// ProcessPromise methods (chainable)
promise
  .quiet()        // Suppress stdout/stderr
  .nothrow()      // Don't throw on non-zero exit
  .timeout(5000)  // Set timeout in milliseconds
  .cwd('/tmp')    // Set working directory
  .env({KEY: 'value'}) // Set environment variables
  .pipe(process.stdout)   // Pipe output to stream

// stdin is a property, not a method — write to it directly
promise.stdin.end('input');

// Await for result
const result = await promise;
```

## Trabajo con la salida {#working-with-output}

### Captura de salida {#capturing-output}

```javascript
// Get stdout as a trimmed string
const files = await $`ls`.text();
console.log(files);

// Access all properties
const result = await $`echo "test"`;
console.log(result.stdout);    // 'test\n'
console.log(result.stderr);    // ''
console.log(result.exitCode);  // 0
console.log(result.signal);    // undefined
console.log(result.duration);  // execution time in ms
```

### Salida en streaming {#streaming-output}

```javascript
// Stream to stdout in real-time
await $`npm install`.pipe(process.stdout);

// Stream to file
import { createWriteStream } from 'fs';
const logFile = createWriteStream('output.log');
await $`npm test`.pipe(logFile);

// Stream stderr separately
await $`npm build`
  .pipe(process.stdout)
  .stderr(process.stderr);
```

### Modos silencioso y detallado {#quiet-and-verbose-modes}

```javascript
// Quiet mode - suppress all output
await $`npm install`.quiet();

// Verbose mode - show each command before it runs. Unlike `.quiet()`, this
// is a setting on the engine, not something chained onto one command.
$.verbose = true;
await $`rm -rf node_modules`;
// Output: $ rm -rf node_modules

// Combine with quiet to see the command but not its output
await $`npm test`.quiet();
```

## Manejo de errores {#error-handling}

### Comportamiento predeterminado {#default-behavior}

De forma predeterminada, los comandos lanzan una excepción ante códigos de salida distintos de cero:

```javascript
import { CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error('Command failed:', error.message);
  console.error('Exit code:', error.exitCode);
  console.error('Stderr:', error.stderr);
}
```

### Modo sin excepciones {#non-throwing-mode}

Use `.nothrow()` para manejar errores manualmente:

```javascript
const result = await $`exit 1`.nothrow();

if (result.exitCode !== 0) {
  console.log('Command failed with exit code:', result.exitCode);
} else {
  console.log('Command succeeded');
}

// Or use the ok property (true only when exitCode is 0 and no signal fired)
if (!result.ok) {
  console.error('Failed:', result.cause);
}
```

### Lógica de reintentos {#retry-logic}

```javascript
import { retry } from '@xec-sh/ops';

// A fresh command is created for each attempt. Re-awaiting one ProcessPromise
// returns its existing result and does not execute the command again.
const result = await retry(
  () => $`curl --fail https://api.example.com/health`,
  { maxAttempts: 3, initialDelay: 1000 },
);
```

Reintente únicamente operaciones que sean seguras de repetir. Un resultado remoto desconocido no es prueba de que el comando no haya tenido efecto.

## Entorno y directorio de trabajo {#environment-and-working-directory}

### Configuración de variables de entorno {#setting-environment-variables}

```javascript
// Set single variable
await $`echo $MY_VAR`.env({ MY_VAR: 'test' });

// Merge with existing environment
await $`node script.js`.env({
  ...process.env,
  NODE_ENV: 'production',
  API_KEY: 'secret'
});

// Using environment in template
const apiKey = 'secret123';
await $`curl -H "Authorization: ${apiKey}" https://api.example.com`;
```

### Directorio de trabajo {#working-directory}

```javascript
// Change working directory
await $`npm install`.cwd('/path/to/project');

// Chain multiple operations
await $`pwd`.cwd('/tmp');  // Outputs: /tmp

// Use with relative paths
const projectDir = './my-project';
await $`npm test`.cwd(projectDir);
```

## Redirección de entrada y salida {#inputoutput-redirection}

### Provisión de entrada {#providing-input}

`stdin` es una propiedad — un flujo de escritura (writable stream) — no un método. Se puede escribir
en ella antes de que el comando haya iniciado: las escrituras se almacenan en búfer y se reenvían una vez
que el proceso se genera.

```javascript
// Provide stdin as a string
const cat = $`cat`;
cat.stdin.end('Hello from stdin\n');
await cat;

// Pipe from a file
import { createReadStream } from 'fs';
const sort = $`sort`;
createReadStream('input.txt').pipe(sort.stdin);
await sort;

// Interactive input — inherit the parent's stdio wholesale
await $`npm init`.interactive();
```

### Redirección de salida {#output-redirection}

```javascript
// Redirect to file (shell style)
await $`echo "test" > output.txt`;

// Programmatic redirection
import { createWriteStream } from 'fs';
const outFile = createWriteStream('output.txt');
await $`ls -la`.pipe(outFile);

// Append to file
await $`echo "append" >> output.txt`;
```

## Tuberías y encadenamientos {#pipes-and-chains}

### Tuberías de shell {#shell-pipes}

```javascript
// Using shell pipe operator
await $`cat file.txt | grep "pattern" | wc -l`;

// Multiple pipes
await $`ps aux | grep node | awk '{print $2}'`;
```

### Tuberías programáticas {#programmatic-pipes}

```javascript
// Pipe between commands
await $`ls`.pipe($`grep ".js"`);

// Process output before piping
const processed = await $`cat data.json`.json();
await $`echo ${JSON.stringify(processed)} | jq '.'`;
```

## Manejo de tiempos de espera {#timeout-handling}

```javascript
// Set timeout in milliseconds
try {
  await $`sleep 10`.timeout(5000);
} catch (error) {
  console.error('Command timed out after 5 seconds');
}

// With custom timeout error handling
const result = await $`long-running-command`
  .timeout(30000)
  .nothrow();

if (!result.ok) {
  console.log(`Command did not finish: ${result.cause}`);
}
```

Un proceso terminado por señal nunca es `ok`, y su `exitCode` es 128+n para el número de señal
n. `result.signal` se establece cuando la señal impacta en el proceso hijo directo
(por ejemplo, después de `.kill('SIGTERM')`); cuando un shell envolvente absorbe
la señal en su lugar, `signal` puede estar ausente y solo el código de salida y `cause`
indican lo ocurrido — por ello, ramifique según `.ok`/`.cause`, no según `signal`.

## Características del shell {#shell-features}

### Expansión de variables {#variable-expansion}

```javascript
// Shell variable expansion — $HOME passes through to the shell untouched.
// ${...} inside the template is JavaScript interpolation, not shell syntax,
// so `echo ${HOME}` would be a ReferenceError unless HOME is a JS variable.
await $`echo $HOME`;
await $`echo $HOME/Documents`;

// JavaScript variable in command
const dir = '/tmp';
await $`cd ${dir} && ls`;
```

### Expansión de patrones (Globbing) {#globbing}

```javascript
// Shell globbing
await $`rm *.tmp`;
await $`ls **/*.js`;

// Escape globbing when needed
const filename = 'file[1].txt';
await $`cat ${filename}`;  // May not work as expected
await $`cat "${filename}"`; // Properly escaped
```

### Sustitución de comandos {#command-substitution}

```javascript
// Using command substitution
await $`echo "Current date: $(date)"`;

// JavaScript alternative
const date = await $`date`.text();
await $`echo "Current date: ${date}"`;
```

## Patrones avanzados {#advanced-patterns}

### Ejecución condicional {#conditional-execution}

```javascript
// Shell conditional operators
await $`test -f file.txt && echo "File exists"`;
await $`test -d dir || mkdir dir`;

// JavaScript conditionals
const fileExists = await $`test -f file.txt`.nothrow();
if (fileExists.exitCode === 0) {
  await $`cat file.txt`;
} else {
  await $`touch file.txt`;
}
```

### Procesos en segundo plano {#background-processes}

```javascript
// Start background process (returns immediately)
const server = $`npm run server`;

// Do other work
await $`npm test`;

// Wait for background process
await server;

// Or kill it
server.kill('SIGTERM');
```

### Grupos de procesos {#process-groups}

```javascript
// Execute multiple commands in sequence, echoing each one first
$.verbose = true;

async function buildProject() {
  const steps = [
    $`npm install`,
    $`npm run lint`,
    $`npm run test`,
    $`npm run build`
  ];
  
  for (const step of steps) {
    await step;
  }
}

// Execute in parallel
async function parallelTasks() {
  const results = await Promise.all([
    $`npm run test:unit`,
    $`npm run test:integration`,
    $`npm run test:e2e`
  ]);
  
  results.forEach((result, i) => {
    console.log(`Task ${i}: Exit code ${result.exitCode}`);
  });
}
```

## Diferencias entre plataformas {#platform-differences}

### Comandos multiplataforma {#cross-platform-commands}

```javascript
import { platform } from 'os';

// Platform-specific commands
if (platform() === 'win32') {
  await $`dir`;
} else {
  await $`ls`;
}

// Use cross-platform alternatives
await $`node -e "console.log(process.cwd())"`;  // Instead of pwd
await $`node -e "console.log(os.homedir())"`; // Instead of echo $HOME
```

### Selección de shell {#shell-selection}

```javascript
// Xec defaults to /bin/sh on Unix and cmd.exe on Windows — the same default
// Node's child_process.spawn({ shell: true }) uses. Setting process.env.SHELL
// has no effect on which shell actually runs the command.

// Force a specific shell (advanced)
await $`echo $BASH_VERSION`.shell('/bin/bash');
```

## Optimización de rendimiento {#performance-optimization}

### Agrupación de comandos por lotes {#command-batching}

```javascript
// Inefficient - multiple shell invocations
await $`mkdir -p dir1`;
await $`mkdir -p dir2`;
await $`mkdir -p dir3`;

// Efficient - single shell invocation
await $`mkdir -p dir1 dir2 dir3`;

// Or use shell features
await $`
  mkdir -p dir1
  mkdir -p dir2
  mkdir -p dir3
`;
```

### Almacenamiento en búfer de salida {#output-buffering}

```javascript
// For large outputs, stream instead of buffering
// Bad for large files
const hugeFile = await $`cat very-large-file.txt`;

// Good - stream processing
await $`cat very-large-file.txt`.pipe(process.stdout);

// Or process line by line as the command runs
for await (const line of $`cat very-large-file.txt`) {
  // Process each line
}
```

## Consideraciones de seguridad {#security-considerations}

### Prevención de inyección de comandos {#command-injection-prevention}

La interpolación de plantillas escapa cada valor que recibe, por lo que es la opción segura
predeterminada — no se necesita ninguna biblioteca de escapado adicional:

```javascript
// SAFE - interpolated values are quoted as a single argument, not parsed
// by the shell. This prints the literal string "; rm -rf /"; it does not
// run it.
const userInput = '; rm -rf /';
await $`echo ${userInput}`;
```

Un arreglo pasado a `` $`...` `` o `$.run(...)` es una forma de suministrar un comando completo
como segmentos preconstruidos, no un mecanismo de escapado — sus elementos se
insertan en la línea de comandos sin escapar. Interpolar entradas no confiables en
uno es exactamente igual de peligroso que construir la cadena manualmente:

```javascript
const userInput = '; printf injected';
// Unsafe: $.exec('echo ' + userInput) would execute injected shell syntax.
// Use tagged interpolation below instead:
await $`echo ${userInput}`;
```

Para un `argv` ensamblado íntegramente a partir de partes no confiables, omita el shell en lugar
de depender del entrecomillado:

```javascript
const userInput = '; printf injected';
// SAFE - no shell is involved, so there is nothing to inject into
await $.execute({ command: 'echo', args: [userInput], shell: false });
```

### Datos confidenciales {#sensitive-data}

```javascript
// quiet controls output, not authorization or visibility in the process table
const password = 'secret123';
await $`mysql -u root -p${password}`.quiet();  // Avoid passing real secrets as CLI arguments

// Use environment variables for secrets
await $`mysql -u root`.env({ MYSQL_PWD: password });
```

## Ejemplo completo {#complete-example}

Aquí tiene un ejemplo completo que muestra varios patrones de ejecución de comandos:

```javascript
// deploy.js - Complete deployment script
import { $ } from '@xec-sh/core';
import { prism } from '@xec-sh/kit';

async function deploy() {
  console.log(prism.blue('Starting deployment...'));
  
  // Check prerequisites
  const gitStatus = await $`git status --porcelain`.text();
  if (gitStatus) {
    throw new Error('Working directory not clean');
  }
  
  // Build the project
  console.log(prism.yellow('Building project...'));
  await $`npm run build`
    .timeout(60000)
    .pipe(process.stdout);
  
  // Run tests
  console.log(prism.yellow('Running tests...'));
  const testResult = await $`npm test`.nothrow();
  if (testResult.exitCode !== 0) {
    console.error(prism.red('Tests failed!'));
    console.error(testResult.stderr);
    throw new Error('Command did not meet deployment acceptance');
  }
  
  // Create deployment directory
  const deployDir = '/var/www/app';
  await $`sudo mkdir -p ${deployDir}`.quiet();
  
  // Copy files
  console.log(prism.yellow('Copying files...'));
  $.verbose = true;
  await $`sudo rsync -av --delete dist/ ${deployDir}/`;
  
  // Restart service
  console.log(prism.yellow('Restarting service...'));
  await $`sudo systemctl restart app.service`;
  
  // Verify deployment
  const healthCheck = await $`curl -f http://localhost:3000/health`
    .timeout(5000)
    .nothrow();
  
  if (healthCheck.exitCode === 0) {
    console.log(prism.green('✅ Deployment successful!'));
  } else {
    console.error(prism.red('❌ Health check failed'));
    await $`sudo systemctl status app.service`;
    throw new Error('Command did not meet deployment acceptance');
  }
}

// Execute with error handling
await deploy().catch(error => {
  console.error(prism.red('Deployment failed:'), error.message);
  process.exitCode = 1;
});
```

Este ejemplo demuestra:
- Comprobación de errores con `.nothrow()`
- Manejo de tiempos de espera
- Streaming de salida
- Ejecución condicional
- Gestión de servicios
- Comprobaciones de estado
- Manejo adecuado de errores y códigos de salida
