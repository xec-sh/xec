---
title: "API de Execução"
description: "A interface principal para execução de comandos"
slug: "/pt-br/docs/core/execution-engine/api/execution-api"
locale: "pt-br"
canonicalId: "core/execution-engine/api/execution-api"
canonicalSha256: "b173ab6b3b32d512"
---

# API de Execução {#execution-api}

A API de execução principal fornece a interface fundamental para executar comandos em todos os ambientes com uma sintaxe consistente e poderosa.

## Visão Geral {#overview}

A API de Execução (`packages/core/src/core/execution-engine.ts`) oferece:

- **Sintaxe de template literal** para execução natural de comandos
- **Encadeamento de métodos** para operações componíveis
- **Troca de ambiente** entre adaptadores
- **Mesclagem de configuração** com valores padrão
- **Emissão de eventos** para monitoramento
- **Tratamento de resultados** com segurança de tipos

## API Principal {#core-api}

### Execução com Template Literal {#template-literal-execution}

```typescript
import { $ } from '@xec-sh/core';

// Basic execution
const listing = await $`ls -la`.text();
console.log(listing);

// With variables
const file = 'document.txt';
await $`cat ${file}`;

// Multi-line commands
await $`
  cd /app
  npm install
  npm run build
`;
```

### Classe ExecutionEngine {#executionengine-class}

```typescript
import { ExecutionEngine } from '@xec-sh/core';

// Create custom instance
const engine = new ExecutionEngine({
  shell: '/bin/zsh',
  cwd: '/home/user',
  env: {
    NODE_ENV: 'production'
  }
});

// A raw ExecutionEngine instance isn't callable as a template tag itself —
// only $ and the contexts it returns (from .local(), .ssh(), ...) are.
// Use .run() directly:
await engine.run`command`;
```

`shell` aqui decide duas coisas ao mesmo tempo: qual shell executa o comando e
para qual dialeto os valores interpolados recebem escaping. Especificar `cmd.exe`
a partir do Linux, ou `bash` a partir do Windows, produz um escaping compatível com
o shell que irá interpretá-lo — os dois nunca podem divergir.

:::caution Alterado na versão 0.11.0
Antes, passar `shell` ao construtor não configurava nada: apenas
`$.defaults({ shell })` e o `.shell(...)` por comando tinham efeito. Se
você definiu isso na construção e contornou o comportamento em outro lugar,
remova a solução alternativa.
:::

### Seleção de Adaptador {#adapter-selection}

```typescript
// Local execution (default)
await $`local-command`;
await $.local()`explicit-local`;

// SSH execution
await $.ssh({ host: 'server', username: 'user' })`remote-command`;

// Docker execution
await $.docker({ container: 'app' })`container-command`;

// Kubernetes execution
await $.k8s({ pod: 'worker', namespace: 'default' })`pod-command`;
```

## Construção de Comandos {#command-building}

### Interpolação de Strings {#string-interpolation}

```typescript
// Safe interpolation
const userInput = "'; rm -rf /";
await $`echo ${userInput}`;  // Automatically escaped

// Array expansion
const files = ['file1.txt', 'file2.txt', 'file3.txt'];
await $`cat ${files}`;  // Expands to: cat file1.txt file2.txt file3.txt
```

Não há conversão de objeto para flags — interpolar um objeto o serializa como
JSON, o que raramente é o que você deseja. Construa a lista de flags manualmente:

```typescript
const options = { verbose: true, recursive: true };
const flags = [
  options.verbose && '--verbose',
  options.recursive && '--recursive',
].filter(Boolean);
await $`rsync ${flags} source/ dest/`;
```

### Opções de Comando {#command-options}

Não há uma única chamada `.options()` — cada opção é seu próprio método
encadeável em `ProcessPromise` ou, para opções que não são expostas como método
(como `maxBuffer`), um campo passado para `.with()` no motor antes de a
template tag ser executada:

```typescript
// Chainable per-command options
const result = await $`command`
  .timeout(5000)
  .shell('/bin/bash')
  .env({ CUSTOM_VAR: 'value' });

// maxBuffer is set on the engine, not on the ProcessPromise
const result2 = await $.with({ maxBuffer: 10 * 1024 * 1024 })`command`;  // 10MB
```

## Configuração de Ambiente {#environment-configuration}

### Diretório de Trabalho {#working-directory}

```typescript
// Change working directory
await $`pwd`.cwd('/tmp');  // Outputs: /tmp

// Chain with cd()
const project = $.cd('/project');
await project`npm install`;
await project`npm test`;

// Temporary directory change
import { within } from '@xec-sh/core';

await within('/tmp', async () => {
  await $`create-temp-files`;
});  // Returns to original directory
```

`within` é uma função independente, não um método do motor — não existe
`$.within`. Ela também aceita um objeto de configuração completo em vez de uma
string `cwd` simples (`within({ cwd: '/tmp', defaultEnv: {...} }, fn)`), além de
uma contraparte síncrona, `withinSync`, para callbacks não assíncronos.

### Variáveis de Ambiente {#environment-variables}

```typescript
// Set environment variables
await $`node script.js`.env({
  NODE_ENV: 'production',
  API_KEY: 'secret'
});

// Merge with existing
const production = $.env({ NODE_ENV: 'production' });
await production`npm start`;
```

`.env()` apenas faz mesclagem no ambiente herdado — ele recebe um único
argumento `Record<string, string>`, sem segundo argumento de opções e sem
forma de substituí-lo ou limpá-lo completamente.

### Configuração de Shell {#shell-configuration}

```typescript
// Use specific shell
await $`echo $0`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`ls`.shell(false);
```

`.shell()` aceita apenas uma string (um caminho ou nome de shell) ou um booleano —
não há forma de objeto para passar flags extras ao shell. Em vez disso, coloque-as
no próprio comando: `` await $`set -eo pipefail; complex-script` ``.

## Controle de Processos {#process-control}

### Sinais e Encerramento {#signals-and-termination}

```typescript
// Handle signals
const longRunning = $`sleep 100`;

// Send signal
setTimeout(() => longRunning.kill('SIGTERM'), 5000);

// Graceful shutdown
const server = $`node server.js`;
process.on('SIGINT', async () => {
  await server.kill('SIGTERM');
  await new Promise(resolve => setTimeout(resolve, 5000));
  await server.kill('SIGKILL');
});
```

### Abort Controller {#abort-controller}

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 10_000);
try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof Error && controller.signal.aborted) {
    console.log('Task cancelled');
  } else {
    throw error;
  }
} finally {
  clearTimeout(timer);
}
```

## Controle de Entrada/Saída {#inputoutput-control}

### Entrada Padrão {#standard-input}

`stdin` é uma propriedade — um stream gravável ativo — e não um método. Há
duas maneiras de fornecer entrada a um comando, dependendo de você já ter os
dados em mãos ou querer enviá-los via streaming.

Passe-a como parte da configuração do comando, antes que a template tag seja
executada, quando você já tiver os dados:

```typescript
// String input
await $.with({ stdin: 'Hello, World!' })`cat`;

// Buffer input
const data = Buffer.from([0x00, 0x01, 0x02]);
await $.with({ stdin: data })`process-binary`;

// Readable stream input
import { createReadStream } from 'fs';
await $.with({ stdin: createReadStream('input.txt') })`sort`;
```

Ou escreva diretamente em `.stdin` — as gravações são armazenadas em buffer e
encaminhadas assim que o comando inicia, portanto nenhuma etapa separada de
inicialização é necessária:

```typescript
const proc = $`cat`;
proc.stdin.write('Hello, ');
proc.stdin.write('World!');
proc.stdin.end();
await proc;

// Pipe from another command
await $`generate-data`.pipe($`process-data`);
```

### Saída Padrão {#standard-output}

```typescript
// Capture output
const result = await $`echo "test"`;
console.log(result.stdout);  // "test\n"

// Stream to file
import { createWriteStream } from 'fs';
const output = createWriteStream('output.txt');
await $`ls -la`.stdout(output);

// Inherit parent process streams — .interactive() sets stdout, stderr and
// stdin to 'inherit' together; stdin specifically isn't settable through
// .stdout()/.stderr()-style chaining since it's a property, not a method
await $`interactive-command`.interactive();

// The same as an engine: $.interactive() returns a configured engine, so a
// command that owns the terminal — npm login, vim, an ssh session — runs
// attached to it. Output goes to the user, not into result.stdout, and a
// human flow deserves no deadline:
await $.interactive()`npm login`.timeout(0);

// Ignore output
await $`noisy-command`
  .stdout('ignore')
  .stderr('ignore');
```

### Erro Padrão {#standard-error}

```typescript
// Capture stderr
const result = await $`command 2>&1`;
console.log('Errors:', result.stderr);

// Redirect stderr to stdout
await $`command 2>&1`.stdout(process.stdout);
```

`.stdout()`/`.stderr()` aceitam `'pipe' | 'ignore' | 'inherit'` ou um
`Writable` — não uma função de callback por linha. Para tratar stdout e stderr
separadamente conforme as linhas chegam, leia os streams ativos diretamente do
handle do processo em execução:

```typescript
const proc = $`test-command`;
const handle = await proc.spawned;
handle.stdout?.on('data', (chunk) => console.log('OUT:', chunk.toString()));
handle.stderr?.on('data', (chunk) => console.error('ERR:', chunk.toString()));
await proc;
```

Para apenas stdout, a opção mais simples é o iterador assíncrono:
`for await (const line of $\`test-command\`)` — ele faz streaming das linhas conforme
elas chegam, embora cubra apenas stdout.

## Tratamento de Resultados {#result-handling}

### Objeto de Resultado {#result-object}

```typescript
// Result structure
interface ExecutionResult {
  stdout: string;
  stderr: string;
  stdall: string;       // stdout and stderr merged in arrival order
  exitCode: number;
  signal?: string;
  ok: boolean;          // exitCode === 0 && !signal
  cause?: string;        // set when !ok: 'signal: SIGTERM' or 'exitCode: 1'
  command: string;
  duration: number;
  startedAt: Date;
  finishedAt: Date;
  adapter: string;
  host?: string;         // set for SSH
  container?: string;    // set for Docker/Kubernetes
  text(): string;
  json<T = any>(): T;
  lines(): string[];
  buffer(): Buffer;      // exact bytes, binary-safe
  toMetadata(): object;
  throwIfFailed(): void;
}

const result = await $`echo "test"`;
console.log({
  output: result.stdout,
  errors: result.stderr,
  success: result.ok,
  time: result.duration
});
```

Não há campo `killed` — um processo encerrado por sinal é distinguível por meio de
`signal` e `ok` (`ok` é `false` sempre que um sinal é disparado, mesmo que
`exitCode` acabe sendo `0`).

### Tratamento de Erros {#error-handling}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error('Command failed:', error.exitCode);
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.error('Configuration file is unavailable');

const checked = await $`test -s config.json`.nothrow();
switch (checked.exitCode) {
  case 0: console.log('Configuration contains data'); break;
  case 1: console.log('Configuration is missing or empty'); break;
  default: throw new Error(`Unexpected check status ${checked.exitCode}`);
}
```

## Sistema de Eventos {#event-system}

### Eventos de Comando {#command-events}

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

// Listen for execution events
$.on('command:start', ({ command, adapter }) => {
  console.log(`Starting: ${command} (${adapter})`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed in ${duration}ms with code ${exitCode}`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

Não há evento `command:output`, e `command:start` não carrega `id` —
apenas `command`, `args`, `cwd`, `shell`, `envKeys` (apenas os *nomes* das variáveis
de ambiente, nunca os valores) junto com `timestamp`/`adapter`, presentes em
todos os eventos.

### Eventos Personalizados {#custom-events}

```typescript
import { EventEmitter } from 'node:events';
import { $ } from '@xec-sh/core';

const workflow = new EventEmitter<{ progress: [event: { phase: string }] }>();
const report = (event: { phase: string }) => console.log(event.phase);
workflow.on('progress', report);
try {
  workflow.emit('progress', { phase: 'build' });
  await $`pnpm build`;
  workflow.emit('progress', { phase: 'complete' });
} finally {
  workflow.off('progress', report);
}
```

## Métodos Utilitários {#utility-methods}

### Processamento de Texto {#text-processing}

```typescript
// Get output as text (trimmed)
const text = await $`echo "  text  "`.text();
console.log(text);  // "text" (no whitespace)

// Get output lines
const lines = await $`ls -1`.lines();
lines.forEach(line => console.log(`File: ${line}`));

// Get as JSON
const json = await $`echo '{"key": "value"}'`.json();
console.log(json.key);  // "value"
```

### Verificações Booleanas {#boolean-checks}

Não há `.succeeds()`/`.fails()` — use `.nothrow()` e verifique `.ok`:

```typescript
// Check if command succeeds
if ((await $`test -f file.txt`.nothrow()).ok) {
  console.log('File exists');
}

// Check if command fails
if (!(await $`test -f missing.txt`.nothrow()).ok) {
  console.log('File does not exist');
}

// Silent check (no output)
const exists = (await $`which node`.quiet().nothrow()).ok;
```

## Opções de Desempenho {#performance-options}

### Gerenciamento de Timeout {#timeout-management}

```typescript
// Simple timeout
await $`slow-command`.timeout(5000);  // 5 seconds

// Duration strings work too
await $`slow-command`.timeout('5s');

// Timeout with custom signal
await $`server`.timeout(10000, 'SIGTERM');
```

`.timeout()` recebe uma duração (em milissegundos ou uma string como `'30s'`) e um
sinal opcional — não há forma de objeto. As mesmas strings de duração funcionam como
uma opção `timeout` comum em qualquer lugar que aceite configuração de `Command`, não apenas
por meio de `.timeout()`: `` $.with({ timeout: '30s' })`server` ``.

### Limites de Buffer {#buffer-limits}

`maxBuffer` é um campo de configuração de `Command`, não um método de `ProcessPromise` —
defina-o por meio de `.with()` antes de executar a template tag. Excedê-lo lança
`MaxBufferExceededError` em vez de truncar silenciosamente a saída.

```typescript
// Set max buffer size
await $.with({ maxBuffer: 100 * 1024 * 1024 })`generate-output`;  // 100MB

// Streaming avoids buffering altogether
await $`infinite-output`.stdout(process.stdout);
```

### Execução Paralela {#parallel-execution}

```typescript
// Execute commands in parallel
const results = await Promise.all([
  $`command1`,
  $`command2`,
  $`command3`
]);

// With a concurrency limit — parallel() is exported by @xec-sh/core, no
// extra dependency needed
import { parallel } from '@xec-sh/core';

const commands = ['cmd1', 'cmd2', 'cmd3', 'cmd4'];
const { succeeded, failed } = await parallel(commands, { maxConcurrent: 2 });
```

## Boas Práticas {#best-practices}

### O que fazer ✅ {#dos-}

```typescript
// ✅ Use template literals for safety
const userInput = "dangerous';rm -rf /";
await $`echo ${userInput}`;  // Safe

// ✅ Handle errors appropriately
const result = await $`risky-command`.nothrow();
if (!result.ok) {
  // Handle failure
}

// ✅ Set timeouts for network operations
await $`curl https://api.example.com`.timeout(10000);

// ✅ Use events for monitoring
$.on('command:error', (e) => console.error(e));
```

### O que não fazer ❌ {#donts-}

Interpole valores por meio da template tag, retenha as promises de comando até a conclusão e limite a saída em buffer com `maxBuffer`. Feche recursos em `finally` e preserve a causa ao relatar uma operação que falhou.

## Detalhes de Implementação {#implementation-details}

A API de Execução é implementada em:
- `packages/core/src/core/execution-engine.ts` - Motor principal, seleção de adaptador e métodos de encadeamento
- `packages/core/src/core/process-context.ts` - Construção de `ProcessPromise` e seus métodos encadeáveis
- `packages/core/src/core/result.ts` - `ExecutionResult`
- `packages/core/src/utils/shell-escape.ts` - Interpolação e escaping de template literals

## Veja Também {#see-also}

- [Literais de Template](/pt-br/docs/core/execution-engine/template-literals)
- [Encadeamento](/pt-br/docs/core/execution-engine/api/chaining)
- [Composição](/pt-br/docs/core/execution-engine/api/composition)
- [Tratamento de Erros](/pt-br/docs/core/execution-engine/features/error-handling)
