---
title: "API ProcessPromise"
description: "Interface de promise encadeável para execução de comandos"
slug: "/pt-br/docs/api/process-promise"
locale: "pt-br"
canonicalId: "api/process-promise"
canonicalSha256: "01d047582c9d279c"
source_files:
  - packages/core/src/core/process-context.ts
  - packages/core/src/core/result.ts
  - packages/core/src/types/process.ts
---

# API ProcessPromise {#processpromise-api}

## Referência de implementação {#implementation-reference}

**Arquivos-fonte:**
- `packages/core/src/core/process-context.ts` - Constrói e anexa todos os métodos de ProcessPromise
- `packages/core/src/core/result.ts` - O `ExecutionResult` para o qual uma ProcessPromise resolve
- `packages/core/src/types/process.ts` - Tipos `ProcessPromise` e `ProcessHandle`

## Classe: ProcessPromise {#class-processpromise}

Uma promise encadeável e preguiçosa (lazy) que representa um comando. Nada é executado até que seja aguardada com `await`, iterada com `for await` ou até que uma das propriedades `.start()` / `.spawned` / `.child` / `.pid` seja lida. Ela implementa a interface `Promise<ExecutionResult>`. Crie comandos com `` $`cmd` `` ou `$.exec()` e aguarde o resultado.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

const command: ProcessPromise = $`node --version`;
const result = await command;
console.log(result.text());
```

### Propriedades {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
```

`stdout` e `stderr` **não** são propriedades de stream em `ProcessPromise` —
esses nomes são usados pelos métodos configuradores abaixo. Para ler a saída conforme
ela chega, use `.child.stdout` / `.child.stderr` (disponíveis assim que `.spawned`
resolve), ou itere a própria promise com `for await`.

## Métodos de encadeamento {#chaining-methods}

### pipe() {#pipe}

Redireciona a saída do comando para outro destino.

`pipe(target: PipeTarget, ...values: unknown[]): ProcessPromise`

**Parâmetros:**
- `target` - Uma string de comando, outra `ProcessPromise`, um objeto `Command`, um stream `Transform`/`Writable`, uma função processadora de linhas `(line: string) => void`, uma função condicional `(result: ExecutionResult) => Command | string | null` ou uma template literal (chamando `.pipe` como uma tag)

**Retorno:** Nova `ProcessPromise` para o comando encadeado

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

// Simple pipe
await $`cat file.txt`.pipe('grep pattern');

// Multiple pipes
await $`printf 'b\na\nb\n'`
  .pipe('sort')
  .pipe('uniq');

// With template literals — .pipe itself is a tag
const pattern = 'error';
await $`journalctl -u app`.pipe`grep ${pattern}`;
```

Valores interpolados são escapados para o shell de destino, exatamente como na
tag principal: `pattern` acima chega ao `grep` como um único argumento, qualquer que seja
seu conteúdo. Use uma string simples quando quiser fornecer sintaxe de shell que
ele deva interpretar.

:::caution Alterado na versão 0.11.0
Antes da 0.11.0, a forma com tag **não** escapava suas interpolações — ela
apenas as concatenava — de modo que um valor contendo `;` ou `|` era lido como sintaxe de
shell. Se você dependia disso para construir um pipeline, passe o comando como uma
string simples.
:::

### nothrow() {#nothrow}

Impede o lançamento de exceção em códigos de saída diferentes de zero.

`nothrow(): ProcessPromise`

**Retorno:** ProcessPromise que não lançará erro

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

// Check if file exists without throwing
const result = await $`test -f file.txt`.nothrow();
if (result.ok) {
  console.log('File exists');
} else {
  console.log('File does not exist');
}
```

### quiet() {#quiet}

Suprime a saída de stdout/stderr no terminal (a saída ainda é capturada no
resultado).

`quiet(): ProcessPromise`

**Retorno:** ProcessPromise com saída suprimida

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

Não existe método de encadeamento `.verbose()`. O equivalente é `$.verbose = true`
— um setter no `$` de nível superior (que imprime cada comando, com segredos mascarados, em
stderr antes da execução) — ou `.config.set({ verbose: true })` em qualquer instância
do motor.

### timeout() {#timeout}

Falha o comando após uma determinada duração.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Parâmetros:**
- `duration` - Milissegundos ou uma string de duração como `'30s'`, `'5m'`
- `timeoutSignal` - Sinal a ser enviado no timeout (padrão: `'SIGTERM'`)

**Retorno:** ProcessPromise com timeout

Um timeout rejeita o comando. Faça o tratamento por `ExecutionError.kind` para lidar com
sua causa classificada entre adaptadores. O adaptador local do Node preserva
`TimeoutError`. A falha em confirmar o encerramento do processo possui seu próprio erro.


```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`slow-command`.timeout('5s');
} catch (error) {
  if (error instanceof ExecutionError && error.kind === 'timeout') {
    console.log('Command timed out');
  }
}
```

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

// Timeout after 5 seconds
await $`slow-command`.timeout('5s');

// Custom signal on timeout
await $`server`.timeout('10s', 'SIGKILL');
```

## Métodos de ambiente {#environment-methods}

### cwd() {#cwd}

Define o diretório de trabalho.

`cwd(path: string): ProcessPromise`

**Parâmetros:**
- `path` - Caminho do diretório de trabalho

**Retorno:** ProcessPromise com diretório de trabalho

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

// Run in specific directory
await $`npm run build`.cwd('/project');

// Chain with other methods
await $`git pull`
  .cwd('/repo')
  .quiet()
  .timeout('30s');
```

### env() {#env}

Define variáveis de ambiente.

`env(variables: Record<string, string>): ProcessPromise`

**Parâmetros:**
- `variables` - Objeto de variáveis de ambiente

**Retorno:** ProcessPromise com ambiente configurado

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

// Set environment variables
await $`npm start`.env({
  NODE_ENV: 'production',
  PORT: '3000'
});

// Add a required value to the inherited process environment
const apiKey = process.env.API_KEY;
if (!apiKey) throw new Error('API_KEY is required');
await $`deploy`.env({ API_KEY: apiKey });
```

### shell() {#shell}

Define o shell para execução.

`shell(shell: string | boolean): ProcessPromise`

**Parâmetros:**
- `shell` - Caminho do shell, ou `false` para executar sem shell

**Retorno:** ProcessPromise com configuração de shell

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

// Use specific shell
await $`echo $SHELL`.shell('/bin/zsh');

// Disable shell (direct execution)
await $`node script.js`.shell(false);
```

## Métodos de entrada/saída {#inputoutput-methods}

### stdin {#stdin}

Não é um método — é uma propriedade de stream gravável, disponível imediatamente. Escritas
são armazenadas em buffer e encaminhadas assim que o processo realmente inicia, portanto não há
necessidade de chamar `.start()` antes.

`readonly stdin: NodeJS.WritableStream`

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// String input
const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
await p;

// Stream input
const sorted = $`sort`;
fs.createReadStream('input.txt').pipe(sorted.stdin);
console.log((await sorted).stdout);
```

Para fornecer toda a entrada antecipadamente, passe-a como parte do
`Command` via `.exec()` / `execute()`, ou escreva e finalize como acima; não existe
um método de encadeamento `.stdin(input)` que receba um valor como argumento.

### kill() {#kill}

Encerra o processo — e tudo o que ele iniciou. Para local, Docker e
Kubernetes, isso envia o sinal para toda a árvore de processos, não apenas para o filho
imediato, de modo que `sh -c 'node server.js'` não deixe o servidor órfão.

`kill(signal?: NodeJS.Signals): void`

**Parâmetros:**
- `signal` - Sinal a ser enviado (padrão: `'SIGTERM'`)

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

const proc = $`node -e 'setInterval(() => {}, 1000)'`.nothrow().start();
await proc.spawned;
proc.kill('SIGTERM');
const result = await proc;
console.log(result.signal, result.exitCode);
```

### start() / spawned / child / pid {#start--spawned--child--pid}

Comandos são preguiçosos (lazy) — nada é executado até que a promise seja aguardada, iterada ou
uma destas propriedades seja acessada.

`start(): ProcessPromise`

`readonly spawned: Promise<ProcessHandle>`

`readonly child?: ProcessHandle`

`readonly pid?: number`

`start()` inicia a execução sem aguardar o resultado. `.spawned` resolve
assim que o comando está realmente em execução (iniciar é assíncrono — um "processo"
SSH precisa de uma conexão primeiro). `.child` e `.pid` são leituras síncronas
que chamam `.start()` implicitamente — portanto, acessar qualquer um dos dois inicia a
execução como efeito colateral.

`ProcessHandle` (o tipo de `.child` e o valor resolvido por `.spawned`) é
uniforme entre ambientes:

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessHandle = Awaited<ProcessPromise['spawned']>;

function reportHandle(handle: ProcessHandle) {
  console.log(handle.pid);
  handle.stdout?.on('data', chunk => console.log(chunk.toString()));
}
```

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
handle.stdout?.on('data', chunk => console.log(chunk.toString()));
```

## Métodos de saída {#output-methods}

### lines() {#lines}

Obtém a saída como um array de linhas, assim que o comando termina. Esta é uma promise
comum, não um iterável assíncrono — `for await` não funciona diretamente no seu
valor de retorno.

`lines(): Promise<string[]>`

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

Uma linha termina com `\n` ou `\r\n`, e o terminador nunca faz parte da
linha: um comando executado no Windows, ou uma ferramenta Windows invocada de qualquer lugar,
responde com o mesmo array que seu equivalente POSIX. Um `\r` isolado é mantido —
é o que uma barra de progresso escreve para retornar ao início da linha, não uma
quebra de linha.

Para processar linhas conforme chegam em vez de esperar o comando terminar,
itere a própria `ProcessPromise` — veja [Iteração assíncrona](#async-iteration) abaixo.

### json() {#json}

Faz o parse da saída sem espaços extras (trimmed) como JSON.

`json<T = any>(): Promise<T>`

**Parâmetros de tipo:**
- `T` - Tipo JSON esperado

**Retorno:** Promise que resolve para o JSON parseado

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

// Parse JSON output
const data = await $`cat package.json`.json();
console.log(data.name, data.version);

// With type
interface Config {
  host: string;
  port: number;
}
const config = await $`cat config.json`.json<Config>();
```

### text() {#text}

Obtém a saída sem espaços extras (trimmed) como uma string.

`text(): Promise<string>`

**Retorno:** Promise que resolve para o texto de saída

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
console.log(content);
```

### buffer() {#buffer}

Obtém a saída como um `Buffer`. Chamado desta forma — diretamente na `ProcessPromise`,
antes de aguardar — ele recodifica a string `stdout` já decodificada, portanto **não** é
seguro para dados binários.

`buffer(): Promise<Buffer>`

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

const lossy = await $`cat image.png`.buffer();          // corrupts binary output
const exact = (await $`cat image.png`).buffer();        // the awaited result's buffer() — binary-safe
fs.writeFileSync('copy.png', exact);
```

### cache() {#cache}

Faz cache do resultado deste comando específico. A chave é composta por comando + diretório de trabalho +
ambiente + alvo (host/container/pod), portanto comandos idênticos contra
máquinas diferentes nunca colidem.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Parâmetros:**
- `options.key` - Sobrescreve a chave de cache calculada
- `options.ttl` - Tempo de vida em milissegundos (padrão: 60000)
- `options.invalidateOn` - Padrões no estilo glob correspondidos contra outras chaves de cache, removidos em caso de execução bem-sucedida

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

## Métodos avançados {#advanced-methods}

### retry {#retry}

Não existe método `.retry()` em `ProcessPromise`. Em vez disso, existem duas alternativas
reais, ambas aceitando o mesmo `RetryOptions`:

```typescript
import type { RetryOptions } from '@xec-sh/core';

const options = {
  maxRetries: 3,
  initialDelay: 100,
  maxDelay: 30_000,
  backoffMultiplier: 2,
  jitter: true,
  isRetryable: result => result.exitCode === 75,
  onRetry: (attempt, result, nextDelay) => console.log(attempt, result.exitCode, nextDelay),
} satisfies RetryOptions;
```

A função exportada independente `retry()` envolve uma única chamada e a repete enquanto ela
lançar um `CommandError` (um lançamento que não seja `CommandError` é tratado como bug e
propaga imediatamente). O esgotamento de tentativas lança `RetryError`, carregando o resultado de cada
tentativa:

```typescript
import { $ } from '@xec-sh/core';

import { retry } from '@xec-sh/core';

const result = await retry(() => $`flaky-command`, { maxRetries: 5, initialDelay: 1000 });
```

`$.retry(options)` é um método de encadeamento do **motor** — ele retorna um novo
motor que aplica novas tentativas a todo comando executado por meio dele, não é um método de
`ProcessPromise`:

```typescript
import { $ } from '@xec-sh/core';

await $.retry({ maxRetries: 5 })`network-request`;
```

### signal() {#signal}

Fornece um sinal de aborto.

`signal(signal: AbortSignal): ProcessPromise`

**Parâmetros:**
- `signal` - AbortSignal para cancelamento

**Exemplo:**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after timeout
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  // Aborting kills the process, so this is a CommandError carrying the
  // signal it died from — not a generic AbortError.
  if (error instanceof CommandError && error.signal) {
    console.log('Cancelled:', error.signal);
  }
}
```

## Iteração assíncrona {#async-iteration}

Uma `ProcessPromise` é, por si só, iterável assincronamente, transmitindo linhas conforme chegam
em vez de esperar o comando terminar — é isso que a faz funcionar
para comandos no estilo follow:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f log.txt`) {
  console.log('Log:', line);
}
```

`.stdout(customWritable)` direciona a saída para esse stream gravável. Use um
callback ao consumir pedaços de texto, ou `.pipe(writable)` ao conectar
o processo a um destino gravável. Defina o comportamento do stream antes de
iniciar o comando. O resultado do comando reflete a política de captura daquele
destino.

## Propriedades do resultado {#result-properties}

### ExecutionResult {#executionresult}

O objeto para o qual uma `ProcessPromise` aguardada resolve:

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

const result: ExecutionResult = await $`node --version`;
console.log(result.text(), result.duration, result.startedAt, result.finishedAt);
const bytes: Buffer = result.buffer();
```

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`echo hello`.nothrow();

console.log(result.stdout);    // "hello\n"
console.log(result.stderr);    // ""
console.log(result.exitCode);  // 0
console.log(result.ok);        // true
console.log(result.duration);  // e.g. 15
```

`ExecutionResult` é o contrato público de saída concluída. Seu método `.buffer()`
expõe os bytes originais capturados, enquanto `.text()`, `.json()` e
`.lines()` fornecem visões decodificadas.

## Tratamento de erros {#error-handling}

### CommandError {#commanderror}

Lançado quando um comando sai com código diferente de zero (a menos que use `nothrow()`). Não
existe classe `ProcessError` — o nome real é `CommandError`, e ela estende
a classe base `ExecutionError`:

```typescript
import type { CommandError } from '@xec-sh/core';

type CommandFailure = Pick<CommandError,
  'command' | 'exitCode' | 'signal' | 'stdout' | 'stderr' | 'duration' | 'callSite'>;
```

**Exemplo:**
```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (error instanceof CommandError) {
    console.log('Exit code:', error.exitCode);
    console.log('Error output:', error.stderr);
    console.log('Duration:', error.duration, 'ms');
  }
}
```

## Características de desempenho {#performance-characteristics}

A construção preguiçosa permite que um comando seja configurado antes da execução.
Meça a vazão e a memória com os adaptadores e a política de captura usados
pela sua carga de trabalho. O limite padrão `maxBuffer` não é definido no nível de `Command` (sem truncamento),
a menos que seja configurado; quando definido, excedê-lo lança `MaxBufferExceededError`
em vez de truncar silenciosamente.

## Padrões de uso {#usage-patterns}

### Execução sequencial {#sequential-execution}

```typescript
import { $ } from '@xec-sh/core';

// Chain commands sequentially
await $`npm install`;
await $`npm test`;
await $`npm run build`;
```

### Execução paralela {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

// Install before starting independent checks
await $`npm install`.quiet();
const [build, lint, test] = await Promise.all([
  $`npm run build`.quiet(),
  $`npm run lint`.nothrow(),
  $`npm test`.timeout('60s')
]);
```

### Recuperação de erros {#error-recovery}

```typescript
import { $ } from '@xec-sh/core';

// Try primary, fallback to secondary
const result = await $`primary-command`.nothrow();
if (!result.ok) {
  await $`fallback-command`;
}
```

### Processamento de streams {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

// Process a live stream of filenames as they're found
for await (const file of $`find . -name "*.log"`) {
  const { size } = await fs.promises.stat(file);
  console.log(`${file}: ${size} bytes`);
}
```

## Documentação relacionada {#related-documentation}

- [Motor de execução](./execution-engine.md) - Motor que cria ProcessPromise
- [Tipos](./types.md) - Definições de tipo TypeScript
- [Tratamento de erros](../guides/advanced/error-handling.md) - Padrões de tratamento de erros
- [Processamento de streams](../scripting/patterns/streaming.md) - Padrões de streams
