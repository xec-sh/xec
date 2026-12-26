---
title: "API do Motor de Execução"
description: "Referência da API do motor de execução principal"
slug: "/pt-br/docs/api/execution-engine"
locale: "pt-br"
canonicalId: "api/execution-engine"
canonicalSha256: "582ba6f24a78bca2"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/core/src/core/process-context.ts
  - packages/core/src/adapters/base-adapter.ts
---

# API do Motor de Execução {#execution-engine-api}

## Referência de Implementação {#implementation-reference}

**Arquivos-fonte:**
- `packages/core/src/core/execution-engine.ts` - Implementação principal do motor
- `packages/core/src/core/process-context.ts` - Construção e estado de `ProcessPromise`
- `packages/core/src/adapters/base-adapter.ts` - Interface do adaptador base (interna — não exportada)

## Classe: ExecutionEngine {#class-executionengine}

O motor de execução executa comandos por meio de adaptadores locais, SSH, Docker e Kubernetes. `$` é um motor invocável. `new ExecutionEngine(config)` fornece `.run` como uma template tag e `.execute()` para objetos de comando. `createCallableEngine()` expõe a mesma instância como uma tag invocável.

### Construtor {#constructor}

```typescript
import { createCallableEngine, ExecutionEngine, type ExecutionEngineConfig } from '@xec-sh/core';

const config = {
  defaultCwd: process.cwd(),
  defaultTimeout: '30s',
  defaultEnv: { NODE_ENV: 'development' },
  captureCallSite: true,
  maxBuffer: 4 * 1024 * 1024,
} satisfies ExecutionEngineConfig;

const engine = createCallableEngine(new ExecutionEngine(config));
try {
  console.log(await engine`node --version`.text());
} finally {
  await engine.dispose();
}
```

O segundo argumento do construtor permite que um motor derivado reutilize um mapa existente de adaptadores (e seus pools de conexões ativos) em vez de criar novos — é assim que `.with()`, `.cd()`, `.env()` e afins permanecem leves e mantêm as conexões SSH ativas ao longo de uma cadeia.

### Atualizações de Configuração {#configuration-updates}

O construtor e `engine.config.set()` aceitam os mesmos aliases: `env` / `defaultEnv`, `cwd` / `defaultCwd`, `shell` / `defaultShell` e `timeout` / `defaultTimeout`. Durações são normalizadas para milissegundos. Quando ambas as grafias são fornecidas, o valor `default*` tem precedência; mapas de ambiente são combinados com `defaultEnv` vencendo em chaves duplicadas.

`config.set()` valida toda a atualização antes de alterar o estado, mescla chaves de ambiente e mantém o objeto do chamador inalterado. `config.get()` retorna um snapshot de dados simples de configuração. Comandos subsequentes recebem seus próprios padrões resolvidos, incluindo `encoding`, `maxBuffer` e política de saída diferente de zero. Um comando em execução mantém seu snapshot original, e motores derivados mantêm seus próprios padrões enquanto compartilham conexões.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ timeout: '30s', env: { APP_ENV: 'development' } });
try {
  engine.config.set({ timeout: '10s', encoding: 'utf8', maxBuffer: 1024 * 1024 });
  const result = await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
  console.log(result.stdout);
} finally {
  await engine.dispose();
}
```

A configuração do adaptador é fixa quando um motor é construído. `config.set({ adapters: ... })` rejeita antes de aplicar qualquer parte da atualização. Crie um motor com as configurações de adaptador necessárias para alterar pools de conexões, identidade do cluster ou política de transporte; `config.set()` não reconfigura silenciosamente conexões compartilhadas. Configurações por comando continuam disponíveis por meio de `.with()` e `execute()`.

### Payloads exatos da API {#exact-api-payloads}

A saída capturada é redigida por padrão. Para dados estruturados de API, use um snapshot por comando com `redactOutput: false`. Isso preserva os valores exatos de `stdout`, `stderr`, `stdall` e do JSON decodificado. Objetos de erro, eventos de diagnóstico e mensagens de progresso mantêm o mascaramento de credenciais. O motor pai mantém seus padrões existentes. Fluxos nativos de processo e destinos graváveis fornecidos pelo chamador carregam seus bytes originais.

```typescript
import { $ } from '@xec-sh/core';

const response = await $.with({ redactOutput: false })`docker inspect my-app`;
const containers = response.json<unknown[]>();
console.log(containers.length);
```

A redação é uma transformação de diagnóstico, não um validador de esquema. Por exemplo, um campo JSON chamado `token` pode ser uma credencial ou um dado da aplicação; o Xec não consegue inferir seu significado. Use o modo de payload exato para decisões de máquina, valide o valor decodificado na fronteira da sua API e registre em log apenas os campos necessários para diagnóstico. Não imprima uma inspeção completa do Docker sem redação: ela pode incluir credenciais de ambiente.

### Métodos {#methods}

#### execute() {#execute}

Executa diretamente um objeto `Command` totalmente especificado — o ponto de entrada de nível mais baixo, e aquele que todo outro método de execução acaba chamando.

`execute(command: Command): Promise<ExecutionResult>`

**Parâmetros:**
- `command` - Um objeto `Command` (consulte [Tipos](./types.md)). No mínimo requer `command: string`.

**Retorna:** `Promise<ExecutionResult>` — uma promise simples, não uma `ProcessPromise`. Não há encadeamento `.nothrow()`/`.pipe()`/`.timeout()` aqui; esses pertencem às formas de template literal marcada e `.exec()` abaixo.

**Exemplo:**
```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
const result = await engine.execute({ command: 'ls -la' });
console.log(result.stdout);
```

Passar uma string simples em vez de um objeto `Command` não funciona — o adaptador lê `command.command`, que é `undefined` para uma string, e a chamada falha. Para um comando que você já possui como string, use `$.exec(command, options)`, que retorna uma `ProcessPromise` completa:

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec('ls -la').nothrow();
```

#### ssh() {#ssh}

Direciona para um host SSH. Retorna um `SSHExecutionContext`, não um `ExecutionEngine` simples — além de toda a superfície do motor abaixo, ele traz membros exclusivos de SSH (`.tunnel()`, `.reverseTunnel()`, `.uploadFile()`, `.downloadFile()`, `.uploadDirectory()`).

`ssh(target: string | Omit<SSHAdapterOptions, 'type'>): SSHExecutionContext`

**Parâmetros:**
- `target` - Abreviação `[user@]host[:port]` ou um objeto de opções (note que o campo é `username`, não `user`)

**Retorna:** `SSHExecutionContext`

**Exemplo:**
```typescript
import { $ as engine } from '@xec-sh/core';

const sshEngine = engine.ssh('deploy@server.example.com');
await sshEngine`uptime`;

// With detailed target
const sshEngine2 = engine.ssh({
  host: 'server.example.com',
  username: 'deploy',
  port: 2222,
  privateKey: '/path/to/key'
});
```

#### docker() {#docker}

Direciona para um contêiner Docker ou constrói um com a API fluente.

`docker(container: string): ExecutionEngine;`

`docker(options: Omit<DockerAdapterOptions, 'type'>): ExecutionEngine;`

`docker(): DockerFluentAPI;`

**Parâmetros:**
- `container` - Nome/ID do contêiner ou um objeto de opções. Omita completamente para usar a API fluente (`.compose()`, `.network()`, `.volume()`, `.swarm()`, `.pull()`, `.ps()`, …).

**Retorna:** `ExecutionEngine` quando um contêiner é especificado; `DockerFluentAPI` quando chamado sem argumentos.

**Exemplo:**
```typescript
import { $ as engine } from '@xec-sh/core';

const dockerEngine = engine.docker('my-app');
await dockerEngine`npm test`;

// With detailed target (field is `workdir`, not `workingDir`)
const dockerEngine2 = engine.docker({
  container: 'my-app',
  user: 'node',
  workdir: '/app'
});
```

#### k8s() {#k8s}

Direciona para um pod Kubernetes ou constrói um com `.pod(name)`. Não há alias `kubernetes()` — `k8s()` é a única grafia.

`k8s(target?: string | Omit<KubernetesAdapterOptions, 'type'>): K8sExecutionContext`

**Parâmetros:**
- `target` - Abreviação `[namespace/]pod[:container]`, um objeto de opções, ou omitido para construir o alvo de forma fluente via `.pod(name)`

**Retorna:** `K8sExecutionContext`

**Exemplo:**
```typescript
import { $ as engine } from '@xec-sh/core';

const k8sEngine = engine.k8s('app-pod');
await k8sEngine`ls /app`;

// With detailed target
const k8sEngine2 = engine.k8s({
  pod: 'app-pod',
  container: 'main',
  namespace: 'production',
  context: 'prod-cluster'
});

// Or reach a pod's extras (portForward, logs, copyTo/copyFrom) explicitly:
const pod = engine.k8s({ pod: 'app-pod', namespace: 'production', context: 'prod-cluster' }).pod('app-pod');
```

#### local() {#local}

Cria um contexto de execução local.

`local(): ExecutionEngine`

**Retorna:** `ExecutionEngine` - Novo motor com contexto local

**Exemplo:**
```typescript
import { $ as engine } from '@xec-sh/core';

const localEngine = engine.local();
await localEngine`npm install`;
```

#### cd() {#cd}

Deriva um motor com um novo diretório de trabalho. Resolve `~` e caminhos relativos em relação ao atual; não muta `engine`.

`cd(path: string): ExecutionEngine`

**Parâmetros:**
- `path` - Caminho do diretório: absoluto, relativo ou com prefixo `~`

**Retorna:** `ExecutionEngine` - Novo motor com o diretório de trabalho resolvido

**Exemplo:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine.cd('/project')`npm run build`;
```

#### env() {#env}

Define variáveis de ambiente.

`env(variables: Record<string, string>): ExecutionEngine`

**Parâmetros:**
- `variables` - Objeto de variáveis de ambiente

**Retorna:** `ExecutionEngine` - Motor com variáveis de ambiente

**Exemplo:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .env({ NODE_ENV: 'production' })`npm start`;
```

#### timeout() {#timeout}

Define o tempo limite de execução.

`timeout(duration: number | string): ExecutionEngine`

**Parâmetros:**
- `duration` - Milissegundos ou uma string de duração como `'30s'`, `'5m'`

**Retorna:** `ExecutionEngine` - Motor com tempo limite

**Exemplo:**
```typescript
import { $ as engine } from '@xec-sh/core';

await engine
  .timeout('60s')`long-running-task`;
```

#### parallel {#parallel}

Executa múltiplos comandos com um limite de concorrência. Esta é uma **propriedade**, não um método invocável — `engine.parallel(...)` lança erro; chame um de seus métodos em vez disso.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine();
type ParallelOptions = Parameters<typeof engine.parallel.settled>[1];
const options = { maxConcurrent: 2 } satisfies ParallelOptions;
const results = await engine.parallel.settled(['npm test', 'npm run lint'], options);
console.log(results.succeeded.length, results.failed.length);
```

| Método | Resultado |
| --- | --- |
| `all(commands, options?)` | Resultados bem-sucedidos, rejeitando se algum comando falhar |
| `settled(commands, options?)` | Resultados agrupados em `succeeded` e `failed` |
| `race(commands)` | Primeiro comando finalizado |
| `map(items, fn, options?)` | Resultados agrupados a partir de comandos mapeados |
| `filter(items, fn, options?)` | Itens cujo comando tem sucesso |
| `some(commands, options?)` | Se pelo menos um comando tem sucesso |
| `every(commands, options?)` | Se todos os comandos têm sucesso |

`ParallelOptions.maxConcurrent` limita quantos executam simultaneamente (se não definido, significa ilimitado). `ParallelResult` separa comandos em `succeeded` e `failed` pelo código de saída — um comando com `.nothrow()` que saiu com código diferente de zero vai para `failed` contendo um `ExecutionResult`, sem ser lançado como exceção.

**Exemplo:**
```typescript
import { $ as engine } from '@xec-sh/core';

const { succeeded, failed } = await engine.parallel.settled(
  ['npm test', 'npm run lint', 'npm run type-check'],
  { maxConcurrent: 2 }
);
```

Para o caso comum de executar um lote de comandos contra o motor `$` padrão, a exportação autônoma `parallel()` é mais curta:

```typescript
import { $, parallel } from '@xec-sh/core';

const results = await parallel(['npm test', 'npm run lint'], { maxConcurrent: 2 });
```

### Busca de executáveis {#executable-lookup}

`await $.which(name)` retorna o primeiro caminho de executável no alvo selecionado, ou `null` quando a busca confirma a ausência. `await $.isCommandAvailable(name)` usa a mesma observação e retorna um booleano. Ambos propagam cancelamento, tempos limite, falhas de autenticação e transportes indisponíveis; um alvo indisponível não é evidência de que o comando esteja ausente. No Windows local usa-se `where.exe`; alvos POSIX confirmam o resultado de `which` por meio de seu shell. O nome é passado como argumento literal em ambos os casos; uma falha de transporte remoto não pode se transformar em um executável ausente.

## API do ProcessPromise {#processpromise-api}

A promise encadeável e preguiçosa (lazy) retornada por `` $`cmd` `` e `.exec()`. Nada é executado até que seja aguardada com `await`, iterada, ou até que `.start()`/`.spawned`/`.child`/`.pid` seja lido.

### Propriedades {#properties}

```typescript
import type { ProcessPromise } from '@xec-sh/core';

type ProcessProperties = Pick<ProcessPromise, 'stdin' | 'pid' | 'spawned' | 'child' | 'exitCode'>;
type ProcessHandle = Awaited<ProcessPromise['spawned']>;
```

`stdout`/`stderr` **não** são propriedades aqui — são métodos configuradores (`.stdout(stream)`, veja abaixo) que definem para onde a saída vai. Para ler os fluxos ao vivo de um comando em execução, use `.child.stdout` / `.child.stderr`, ou aguarde `.spawned` primeiro.

### Payloads exatos da API {#exact-api-payloads-1}

Use a mesma [política de payload por comando](#exact-api-payloads) ao aguardar uma `ProcessPromise`. O resultado resolvido detém os bytes capturados; a promise preguiçosa configura a execução e os destinos de fluxo.

### Métodos {#methods-1}

#### pipe() {#pipe}

Redireciona a saída do comando para outro destino — outro comando, um stream ou uma função.

`pipe(target: PipeTarget, ...args: unknown[]): ProcessPromise`

`PipeTarget` aceita uma template literal, uma string de comando, um objeto `Command`, outra `ProcessPromise`, um stream `Transform` ou `Writable`, uma função processadora de linhas `(line: string) => void` ou uma função condicional `(result: ExecutionResult) => Command | string | null`.

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';
import * as fs from 'node:fs';

await $`cat file.txt`.pipe($`grep pattern`);
await $`cat file.txt`.pipe(fs.createWriteStream('out.txt'));
```

#### nothrow() {#nothrow}

Não lança exceção em código de saída diferente de zero.

`nothrow(): ProcessPromise`

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`test -f file.txt`.nothrow();
if (!result.ok) {
  console.log('File does not exist');
}
```

#### quiet() {#quiet}

Suprime a saída.

`quiet(): ProcessPromise`

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm install`.quiet();
```

#### timeout() {#timeout-1}

Falha o comando após uma duração.

`timeout(duration: number | string, timeoutSignal?: string): ProcessPromise`

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

await $`slow-command`.timeout('5s');
```

#### signal() {#signal}

Anexa um `AbortSignal`. Abortar encerra o processo; a chamada aguardada rejeita com um `CommandError` (saída sinalizada), não um `AbortError` genérico.

`signal(signal: AbortSignal): ProcessPromise`

**Exemplo:**
```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

#### cwd() {#cwd}

Define o diretório de trabalho para esta execução.

`cwd(path: string): ProcessPromise`

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm build`.cwd('/project');
```

#### env() {#env-1}

Define variáveis de ambiente para esta execução.

`env(variables: Record<string, string>): ProcessPromise`

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

await $`npm start`.env({ PORT: '3000' });
```

#### start() {#start}

Inicia a execução sem aguardar. Útil quando você precisa de `.child`/`.spawned`/`.pid` antes de o comando terminar.

`start(): ProcessPromise`

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`long-server-process`.start();
const handle = await p.spawned;
console.log('pid:', handle.pid);
```

#### cache() {#cache}

Armazena em cache o resultado deste único comando. Indexado por comando + cwd + env + alvo, portanto o mesmo comando em hosts ou contêineres diferentes nunca colide.

`cache(options?: { key?: string; ttl?: number; invalidateOn?: string[] }): ProcessPromise`

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

const result = await $`curl https://api.example.com/data`.cache({ ttl: 5000 });
```

#### kill() {#kill}

Encerra o processo e tudo o que ele iniciou (toda a árvore de processos, não apenas o filho imediato).

`kill(signal?: NodeJS.Signals): void`

#### stdin {#stdin}

Não é um método — é uma propriedade de stream gravável. As gravações são armazenadas em buffer e encaminhadas assim que o processo é iniciado, portanto não há necessidade de chamar `.start()` antes.

`readonly stdin: NodeJS.WritableStream`

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

const p = $`cat`;
p.stdin.write('Hello, World!\n');
p.stdin.end();
const result = await p;
```

#### lines() {#lines}

Obtém a saída como um array de linhas.

`lines(): Promise<string[]>`

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

const lines = await $`ls -la`.lines();
lines.forEach(line => console.log(line));
```

#### json() {#json}

Analisa a saída aparada (trimmed) como JSON.

`json<T = any>(): Promise<T>`

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

const data = await $`cat package.json`.json();
console.log(data.name, data.version);
```

#### text() {#text}

Obtém a saída aparada (trimmed) como uma string.

`text(): Promise<string>`

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

const content = await $`cat README.md`.text();
```

#### buffer() {#buffer}

Obtém a saída como um `Buffer`. Chamado desta forma — diretamente na `ProcessPromise` ainda não aguardada — ele recodifica a string `stdout` já decodificada, portanto **não** é seguro para saída binária. Para obter os bytes exatos que um comando gravou, chame `.buffer()` no `ExecutionResult` já aguardado:

`buffer(): Promise<Buffer>`

**Exemplo:**
```typescript
import { $ } from '@xec-sh/core';

const lossyBuffer = await $`cat image.png`.buffer();       // not binary-safe
const exactBuffer = (await $`cat image.png`).buffer();     // binary-safe
```

### Iteração assíncrona {#async-iteration}

A iteração aplica contrapressão (backpressure) enquanto o consumidor processa uma linha. A saída capturada do comando continua sujeita a `maxBuffer`. Uma saída normal diferente de zero é reportada após todas as linhas de saída terem sido entregues, a menos que `.nothrow()` tenha sido solicitado. Interromper o loop encerra esse comando e aguarda sua conclusão; a falha em confirmar a limpeza ainda rejeita em vez de reportar uma parada bem-sucedida. O cancelamento local é registrado como `aborted: true` no resultado e em `CommandError` após a confirmação de saída do processo e limpeza da saída. Isso permanece distinto de uma falha comum no Windows, onde encerrar uma árvore de processos pode produzir código de saída 1 sem um sinal POSIX. Códigos de saída e sinais nativos permanecem inalterados; `ok` é falso para um comando abortado, mesmo que seu manipulador de encerramento saia com zero.

Uma `ProcessPromise` é assincronamente iterável, transmitindo linhas conforme chegam em vez de esperar o comando terminar — a ferramenta certa para um comando no estilo `follow`:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Line:', line);
}
```

## Resultado de Execução {#execution-result}

O objeto de resultado para o qual uma `ProcessPromise` aguardada (ou `execute()`) resolve.

```typescript
import type { ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return {
    succeeded: result.ok,
    exitCode: result.exitCode,
    signal: result.signal,
    output: result.stdall,
    durationMs: result.duration,
    metadata: result.toMetadata(),
  };
}
```

## Tratamento de Erros {#error-handling}

### ExecutionError e CommandError {#executionerror-and-commanderror}

`ExecutionError` é a classe base para falhas de execução e de adaptador. Ela traz uma propriedade estável `kind: FailureKind` e um getter `recoverable`, para ramificar com base no *motivo* da falha em vez do texto da mensagem.

```typescript
import type { ExecutionError } from '@xec-sh/core';

type FailureDetails = Pick<ExecutionError, 'kind' | 'code' | 'details' | 'recoverable'>;
```

`CommandError` é a classe realmente lançada quando um comando sai com código diferente de zero — ela estende `ExecutionError` e adiciona os campos que a maioria dos chamadores utiliza:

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
    console.log('Stderr:', error.stderr);
  }
}
```

Consulte [Tipos](./types.md) para ver a lista completa de `FailureKind` e as outras classes de erro (`TimeoutError`, `MaxBufferExceededError`, `RetryError`, `AdapterError`, `ConnectionError`, `DockerError`, `KubernetesError`).

## Recursos Avançados {#advanced-features}

### Pool de Conexões {#connection-pooling}

Conexões SSH são agrupadas em pool por adaptador e reutilizadas automaticamente. Para ajustar o pool, configure o adaptador SSH diretamente:

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300000,     // 5 minutes
        keepAlive: true,
        autoReconnect: true
      }
    }
  }
});

// Connections are reused automatically
for (let i = 0; i < 100; i++) {
  await engine.ssh('server')`echo test`;
}
```

### Processamento de Streams {#stream-processing}

Processe a saída conforme ela chega por meio do iterador assíncrono — não com `.lines()`, que espera o comando terminar e retorna um array:

```typescript
import { $ } from '@xec-sh/core';

for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

Para acesso de nível mais baixo aos streams ao vivo, use `.child` depois que o comando tiver iniciado:

```typescript
import { $ } from '@xec-sh/core';

const p = $`tail -f /var/log/app.log`.start();
const handle = await p.spawned;
handle.stdout?.on('data', chunk => console.log('Log:', chunk.toString()));
```

### Abort Signal {#abort-signal}

Cancele operações de longa duração. O comando é encerrado pelo sinal resultante, portanto a rejeição é um `CommandError`, não um `AbortError` simples:

```typescript
import { $, CommandError } from '@xec-sh/core';

const controller = new AbortController();

// Cancel after 5 seconds
setTimeout(() => controller.abort(), 5000);

try {
  await $`long-task`.signal(controller.signal);
} catch (error) {
  if (error instanceof CommandError && error.signal) {
    console.log('Operation cancelled:', error.signal);
  }
}
```

## Características de Desempenho {#performance-characteristics}

A construção de comandos é preguiçosa. Motores derivados compartilham instâncias de adaptadores e pools de conexões SSH. `maxBuffer` limita a saída capturada e `parallel` fornece um limite de concorrência. Meça a sobrecarga de execução com o pacote compilado, o shell de destino e o transporte usados pela sua aplicação. A latência de conexão e a memória do processo filho dependem desse ambiente.

## Documentação Relacionada {#related-documentation}

- [Process Promise](./process-promise.md) - API detalhada de `ProcessPromise`
- [Tipos](./types.md) - Definições de tipos TypeScript
- [Configuração](../configuration/overview.md) - Sistema de configuração
- [Comandos](../commands/overview.md) - Referência de comandos
- [Exemplos](../scripting/basics/command-execution.md) - Exemplos de uso
