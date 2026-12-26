---
sidebar_label: "Visão geral"
title: "Motor de execução universal"
description: "Arquitetura e princípios do motor de execução universal de comandos do Xec"
slug: "/pt-br/docs/core/execution-engine/overview"
locale: "pt-br"
canonicalId: "core/execution-engine/overview"
canonicalSha256: "838ffb2270b8891d"
---

# Motor de execução universal {#universal-execution-engine}

O Motor de Execução (`ExecutionEngine`) é o núcleo do sistema Xec, fornecendo execução unificada de comandos em diversos ambientes. Ele oferece uma API universal para trabalhar com processos locais, conexões SSH, contêineres Docker e pods Kubernetes.

## Conceitos principais {#core-concepts}

### Execução universal {#universal-execution}

O motor abstrai os detalhes específicos de cada ambiente, permitindo que o mesmo código funcione em diferentes sistemas de destino:

```typescript
import { $ } from '@xec-sh/core';

// Local execution
await $`ls -la`;

// SSH execution — string shorthand or options object
const remote = $.ssh('user@server.com');           // [user@]host[:port]
// const remote = $.ssh({ host: 'server.com', username: 'user' });
await remote`ls -la`;

// Docker execution
const container = $.docker({ container: 'my-app' });
await container`ls -la`;

// Kubernetes execution — string shorthand or options object
const pod = $.k8s('my-pod');                       // [namespace/]pod[:container]
// const pod = $.k8s({ pod: 'my-pod', namespace: 'default' });
await pod`ls -la`;

// The pod object API: $.k8s().pod(name) returns a K8sPod whose
// commands run via .exec (the pod object itself is not callable)
await $.k8s().pod('my-pod').exec`ls -la`;
```

### Arquitetura do motor {#engine-architecture}

O motor analisa a template literal, constrói e escapa o comando e então o roteia para o adaptador do ambiente de destino:

```mermaid
flowchart TD
    Engine["ExecutionEngine<br/>template literal API · escaping ·<br/>configuration · events"]

    subgraph Adapters["Adapters"]
        Local["Local"]
        SSH["SSH"]
        Docker["Docker"]
        K8s["Kubernetes"]
    end

    Engine --> Local
    Engine --> SSH
    Engine --> Docker
    Engine --> K8s
```

## Ciclo de vida do comando {#command-lifecycle}

### 1. Construção do comando {#1-command-building}

Os comandos são construídos por meio de template literals com escape automático:

```typescript
const file = "file with spaces.txt";
const dangerous = "'; rm -rf /";

// Safe escaping — each value becomes one POSIX-quoted argument
await $`cat ${file}`;        // cat 'file with spaces.txt'
await $`echo ${dangerous}`;  // echo ''\''; rm -rf /'
```

### 2. Configuração de contexto {#2-context-configuration}

Os comandos são enriquecidos com contexto de execução:

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  defaultTimeout: 30_000,
  defaultCwd: '/app',
  defaultEnv: { NODE_ENV: 'production' },
}));
await run`pnpm build`.cwd('/projects/app').env({ DEBUG: 'true' }).timeout(60_000);
```

### 3. Seleção de adaptador {#3-adapter-selection}

O motor seleciona automaticamente o adaptador apropriado:

```typescript
// Explicit selection via method
const ssh = $.ssh({ host: 'server', username: 'deploy' });

// Automatic selection via options — adapterOptions.type must match adapter
await $.execute({
  command: 'ls',
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' }
});
```

### 4. Execução e processamento de resultados {#4-execution-and-result-processing}

```typescript
const result = await $`ls -la`;

// Result contains:
result.stdout;      // Standard output
result.stderr;      // Error output
result.exitCode;    // Exit code
result.ok;          // true when exitCode === 0
result.duration;    // Execution time (ms)
result.startedAt;   // Start time
result.finishedAt;  // Finish time
```

## API ProcessPromise {#processpromise-api}

`ProcessPromise` é uma Promise estendida com métodos adicionais para controle de execução:

### Gerenciamento de streams {#stream-management}

```typescript
// Output redirection
await $`ls -la`
  .stdout(process.stdout)
  .stderr(process.stderr);

// Interactive mode
await $`npm init`.interactive();

// Quiet mode (no output)
await $`npm install`.quiet();
```

### Tratamento de erros {#error-handling}

```typescript
// Don't throw on error
const result = await $`may-fail`.nothrow();
if (result.exitCode !== 0) {
  console.log('Command failed:', result.stderr);
}

// Retry on failure (engine-level: $.retry() returns a derived engine)
await $.retry({
  maxRetries: 3,
  initialDelay: 1000
})`flaky-command`;
```

### Controle de execução {#execution-control}

```typescript
// Timeout
await $`long-running`.timeout(5000);

// Cancellation via AbortSignal
const controller = new AbortController();
const promise = $`sleep 100`.signal(controller.signal);
setTimeout(() => controller.abort(), 1000);

// Force termination
const proc = $`server`;
setTimeout(() => proc.kill(), 5000);
```

### Transformação de resultados {#result-transformation}

```typescript
// Get trimmed text
const text = await $`cat file.txt`.text();

// Parse JSON
const data = await $`cat config.json`.json();

// Array of lines
const lines = await $`ls`.lines();

// Buffer
const buffer = await $`cat binary.dat`.buffer();
```

## Encadeamento via pipes {#piping}

O motor suporta pipes no estilo Unix:

```typescript
import { $ } from '@xec-sh/core';

await $`cat file.txt`.pipe($`grep pattern`).pipe($`wc -l`);
await $`ls -la`.pipe((line: string) => {
  if (line.includes('.txt')) console.log(line);
});
```

## Execução paralela {#parallel-execution}

```typescript
import { $ } from '@xec-sh/core';

const commands = ['pnpm test:unit', 'pnpm test:integration', 'pnpm test:e2e'];
const outcomes = await $.batch(commands, {
  concurrency: 2,
  onProgress: (completed, total) => console.log(`${completed}/${total}`),
});
if (outcomes.failed.length) throw new AggregateError(outcomes.failed, 'Test batch failed');
```

## Eventos e monitoramento {#events-and-monitoring}

O motor fornece um sistema de eventos para monitoramento:

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine();

$.on('command:start', ({ command, cwd }) => {
  console.log(`Starting: ${command} in ${cwd}`);
});

$.on('command:complete', ({ command, exitCode, duration }) => {
  console.log(`Completed: ${command} (${exitCode}) in ${duration}ms`);
});

$.on('command:error', ({ command, error }) => {
  console.error(`Failed: ${command}`, error);
});
```

## Cache de resultados {#result-caching}

```typescript
// Cache command results
const data = await $`expensive-operation`.cache({
  ttl: 60000,  // 1 minute
  key: 'operation-result'
});

// Subsequent calls return cached result
const cached = await $`expensive-operation`.cache({
  key: 'operation-result'
});
```

## Execução contextual {#contextual-execution}

```typescript
// Create context with settings
const context = $.with({
  cwd: '/app',
  env: { NODE_ENV: 'production' },
  timeout: 30000
});

// All commands in context inherit settings
await context`npm install`;
await context`npm build`;
await context`npm test`;

// Nested contexts — within() is a standalone import, not a $ method
import { within } from '@xec-sh/core';

await within(async () => {
  // $.defaults() inside a within() scope writes to the scope instead of
  // the process-wide engine, so this cwd change doesn't leak outside the
  // callback. $.cd('/project') would not do this — it returns a new
  // engine rather than mutating $, so a bare $.cd(...) statement with a
  // discarded return value has no effect.
  $.defaults({ cwd: '/project' });
  await $`npm install`;
  await $`npm test`;
});
```

## Templates de comando {#command-templates}

```typescript
// Create a template
const gitClone = $.template('git clone {{repo}} {{dir}}', {
  defaults: { dir: '.' },
  validate: (params) => {
    if (!params.repo?.startsWith('http')) {
      throw new Error('Invalid repo URL');
    }
  }
});

// Use the template
await gitClone.execute($, {
  repo: 'https://github.com/user/repo.git',
  dir: '/projects/repo'
});
```

## Utilitários e auxiliares {#utilities-and-helpers}

### Arquivos temporários {#temporary-files}

`$.withTempDir` cria um novo diretório privado (modo `0700` em POSIX)
e o limpa quando o callback termina, inclusive quando lança uma exceção.
Use a opção `dir` para escolher seu diretório pai e `prefix` para nomear o diretório.

```typescript
import { $ } from '@xec-sh/core';

await $.withTempFile(async path => {
  await $.writeFile(path, 'temporary data');
  console.log(await $`wc -c ${path}`.text());
});

const repository = 'https://github.com/xec-sh/xec.git';
await $.withTempDir(async directory => {
  await $`git clone --depth 1 ${repository} ${directory}`;
});
```

### Funções auxiliares {#helper-functions}

Auxiliares independentes exportados pelo pacote:

```typescript
import { echo, glob, sleep, parseDuration } from '@xec-sh/core';

const files = await glob('src/**/*.ts');
echo`Found ${files.length} TypeScript sources`;
await sleep('100ms');
console.log(parseDuration('30s'));
```

### Transferência de arquivos {#file-transfer}

```typescript
// Between environments: ssh://user@host/path, docker://container:/path
await $.transfer.copy(
  '/local/file.txt',
  'ssh://deploy@server/app/file.txt'
);

// With progress
await $.transfer.sync('/source', 'docker://app:/dest', {
  onProgress: (progress) => {
    console.log(`${progress.transferredBytes}/${progress.totalBytes} bytes`);
  }
});
```

### Prompts interativos {#interactive-prompts}

Prompts interativos não fazem parte do `@xec-sh/core` — eles ficam no `@xec-sh/kit`,
o pacote separado de componentes TUI/CLI:

```typescript
import { text, confirm, select, password } from '@xec-sh/kit';

const name = await text({ message: 'Enter name:' });
const proceed = await confirm({ message: 'Continue?' });
const option = await select({
  message: 'Choose:',
  options: [{ value: 'dev' }, { value: 'staging' }, { value: 'prod' }],
});
const secret = await password({ message: 'Password:' });
```

## Tratamento de erros {#error-handling-1}

```typescript
import { $, CommandError } from '@xec-sh/core';

try {
  await $`exit 1`;
} catch (error) {
  if (!(error instanceof CommandError)) throw error;
  console.error({ exitCode: error.exitCode, stderr: error.stderr });
}

const result = await $`test -f config.json`.nothrow();
if (!result.ok) console.log('Configuration check failed', result.exitCode);
```

## Suporte a runtimes {#runtime-support}

`@xec-sh/core` roda em Node.js 20+, Bun e Deno com a mesma API. O adaptador local usa a API compartilhada `node:child_process` dos runtimes, com uma única implementação de cancelamento, streaming e limpeza. Importar o pacote carrega apenas módulos integrados do Node — os adaptadores SSH, Docker e Kubernetes são carregados sob demanda no primeiro uso.

```typescript
import { RuntimeDetector } from '@xec-sh/core';

RuntimeDetector.detect(); // 'node' | 'bun' | 'deno'
```

## Desempenho e otimizações {#performance-and-optimizations}

### Pool de conexões {#connection-pooling}

O SSH e outros adaptadores gerenciam automaticamente pools de conexões:

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'server.example.com', username: 'deploy' });
for (const file of ['/srv/app/config.json', '/srv/app/package.json']) {
  await remote`test -r ${file}`;
}
```

### Inicialização sob demanda {#lazy-initialization}

Os adaptadores são criados apenas no primeiro uso:

```typescript
// Docker adapter created only here
await $.docker({ container: 'app' })`ls`;
```

### Processamento de streams {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

await $`generate-report`.stdout(process.stdout);
```

## Segurança {#security}

### Escape automático {#automatic-escaping}

Todos os valores em template literals são escapados automaticamente — cada valor
interpolado se torna exatamente um argumento de shell:

```typescript
const userInput = "'; DROP TABLE users; --";
const sql = `SELECT * FROM data WHERE name = ${userInput}`; // plain JS string
await $`mysql -e ${sql}`;
// Safe: the whole -e argument is one escaped token
```

Não envolva uma interpolação em suas próprias aspas dentro do template
(`` $`mysql -e "... ${userInput} ..."` ``). O Xec escapa cada valor para uma
posição sem aspas ao redor; inserir esse valor escapado dentro de
aspas que você mesmo escreveu não corresponde mais à posição para a qual foi escapado, e
um valor que contenha `"` pode fechar suas aspas antes da hora e atingir o shell —
em vez disso, construa o argumento inteiro como um único valor interpolado, como acima.

### Mascaramento de dados sensíveis {#sensitive-data-masking}

O mascaramento vem ativado por padrão em todos os adaptadores: senhas, tokens e chaves
que correspondem aos padrões integrados são substituídos por `[REDACTED]` em eventos e
mensagens de erro. Ele é configurado por adaptador:

Cada regra integrada declara o que uma redação deve manter visível, para que a
estrutura ao redor de uma credencial sobreviva — `PGPASSWORD=[REDACTED]` e
`postgres://user:[REDACTED]@host/db` em vez de apenas `[REDACTED]` ou,
como acontecia antes, `postgres://user[REDACTED]host` com o `:` e o `@` removidos.
Padrões fornecidos por você aqui não têm formato declarado, portanto o que eles mantêm é
inferido a partir da correspondência.

Se um nome é tratado como segredo depende das maiúsculas e minúsculas. Um identificador em **maiúsculas**
que contenha `PASSWORD`, `TOKEN`, `KEY`, `SECRET`, `PWD` ou
`APIKEY` em qualquer parte é redigido — `PGPASSWORD`, `APIKEY`, `DB_PASSWORD`,
`GOOGLE_API_KEY` — porque um identificador em maiúsculas é uma variável de
ambiente. Um nome em **minúsculas** precisa ser composto: `db_password` e
`stripe_api_key` são redigidos, `monkey=banana` e `whiskey=irish` não
são, porque uma palavra em minúsculas contendo "key" normalmente é apenas uma palavra comum.

O custo da metade em maiúsculas é `MONKEY=`, que ninguém escreve. O
custo de errar qualquer uma das duas metades é real em ambas as direções: amplo demais
reescreve a saída comum de todo comando que a imprime; restrito demais
deixa passar o nome mais comum que existe para um segredo.

A configuração é lida a cada uso, portanto alterar `sensitiveDataMasking`
via `updateConfig` entra em vigor a partir da próxima string mascarada.

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const $ = new ExecutionEngine({
  adapters: {
    local: {
      sensitiveDataMasking: {
        enabled: true,
        patterns: [/password=\w+/gi],
        replacement: '[REDACTED]'
      }
    }
  }
});
```

#### Valores que você já conhece {#values-you-already-know}

Um padrão reconhece uma credencial pelo formato. Essa é a melhor
estimativa disponível quando nada se sabe sobre o texto e, como qualquer estimativa,
falha em alguns casos: uma senha em uma linha isolada, sem chave ao lado, parece
exatamente uma saída comum.

Quando você tem o valor em si — lido de um cofre de segredos, solicitado via prompt,
descriptografado — `registerSecret` o registra, e todo mascarador no processo
passa a redigi-lo por identidade a partir daquele momento:

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops/secrets/index';

const secrets = new SecretManager();
const password = await secrets.getRequired('pg');
if (!registerSecret(password)) throw new Error('Database credential cannot be safely redacted');
await $`psql -c '\dt'`.env({ PGPASSWORD: password });
```

O registro abrange todo o processo e é apenas de adição (append-only). A garantia é que a
string não apareça em nada que este processo emita — incluindo uma
mensagem lançada profundamente em um adaptador que nunca ouviu falar de cofres de segredos —
e nada é removido, porque uma janela em que um valor deixa de ser
redigido é uma janela em que ele vaza.

Valores com menos de quatro caracteres são recusados, e `registerSecret` retorna
`false` para que você possa sinalizar isso: a redação é substituição literal, e
registrar `"ok"` reescreveria todo `ok` em todo stream. Sem nenhum
segredo registrado, a verificação custa apenas a leitura de uma propriedade.

## Integração com async/await {#integration-with-asyncawait}

O motor é totalmente compatível com async/await e APIs de Promise:

```typescript
// Promise chaining
$`npm test`
  .then(result => console.log('Tests passed'))
  .catch(error => console.error('Tests failed'));

// Promise.all
const [test, lint, build] = await Promise.all([
  $`npm test`,
  $`npm run lint`,
  $`npm run build`
]);

// Promise.race
const fastest = await Promise.race([
  $`fetch-from-cache`,
  $`fetch-from-api`
]);
```

## Extensibilidade {#extensibility}

### Registrando adaptadores {#registering-adapters}

`$.registerAdapter(name, adapter)` existe de fato, mas escrever o adaptador em si
atualmente não é possível: todo adaptador estende a classe abstrata `BaseAdapter`,
que não é exportada por `@xec-sh/core` e depende de várias outras
classes internas (`StreamHandler`, `ProgressReporter`, o filtro de stream
de mascaramento). Hoje não há uma maneira suportada de implementar um adaptador customizado
fora do pacote — `registerAdapter` existe para os quatro adaptadores integrados
se registrarem, não como um ponto de extensão público.

### Ouvintes de eventos {#event-listeners}

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => console.log({ command: event.command }));
$.on('command:complete', event => console.log({ duration: event.duration, exitCode: event.exitCode }));
await $`node --version`;
```

## Exemplos de uso {#usage-examples}

### Pipeline de CI/CD {#cicd-pipeline}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function build(projectDirectory: string) {
  const run = createCallableEngine(new ExecutionEngine({ defaultCwd: projectDirectory }));
  try {
    await run`pnpm install --frozen-lockfile`;
    await run`pnpm build`;
    await run`pnpm test`;
  } finally {
    await run.dispose();
  }
}
```

### Processamento de dados {#data-processing}

```typescript
async function processLogs() {
  // Get logs from different sources
  const [app1, app2, db] = await $.parallel.all([
    $.docker({ container: 'app1' })`tail -n 1000 /logs/app.log`,
    $.docker({ container: 'app2' })`tail -n 1000 /logs/app.log`,
    $.ssh({ host: 'db-server', username: 'deploy' })`tail -n 1000 /var/log/mysql/error.log`
  ]);
  
  // Process and aggregate
  const errors = [app1.stdout, app2.stdout, db.stdout]
    .flatMap(output => output.split('\n'))
    .filter(line => line.includes('ERROR'));
  
  // Save results
  await $`echo ${errors.join('\n')} > errors-report.txt`;
}
```

### Monitoramento de sistema {#system-monitoring}

`$.parallel.map()` constrói um comando por item e os executa com um
limite de concorrência — seu callback deve retornar uma `string`, `Command` ou
`ProcessPromise`, não um valor computado arbitrário, e o método em si
resolve para um `ParallelResult` em vez de um array com os valores de retorno do seu callback.
Coletar várias métricas distintas por servidor e combiná-las
em um objeto por servidor é, em vez disso, um problema simples de map concorrente:

```typescript
async function monitorSystem() {
  const servers = ['web1', 'web2', 'db1'];

  while (true) {
    const metrics = await Promise.all(
      servers.map(async (server) => {
        const ssh = $.ssh({ host: `${server}.local`, username: 'monitor' });

        const cpu = await ssh`top -bn1 | grep "Cpu(s)"`.text();
        const memory = await ssh`free -m | grep "Mem:"`.text();
        const disk = await ssh`df -h | grep "/dev/sda1"`.text();

        return { server, cpu, memory, disk };
      })
    );

    console.table(metrics);
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
}
```

## Conclusão {#conclusion}

O `ExecutionEngine` fornece uma API poderosa e flexível para execução de comandos em diversos ambientes. Suas principais vantagens:

- **Universalidade**: API única para todos os ambientes
- **Segurança**: Escape automático e mascaramento de dados
- **Desempenho**: Pool de conexões e cache
- **Conveniência**: API intuitiva com suporte moderno a JavaScript
- **Extensibilidade**: Sistemas de adaptadores e eventos

O motor serve como base para construir sistemas de automação complexos, pipelines de CI/CD e ferramentas de gerenciamento de infraestrutura.
