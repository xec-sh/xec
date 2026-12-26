---
title: "Referência da API"
description: "Referência completa da API para os pacotes principais e de CLI do Xec"
slug: "/pt-br/docs/api"
locale: "pt-br"
canonicalId: "api/index"
canonicalSha256: "1abd7afa1e787d4b"
---

# Referência da API {#api-reference}

## Visão geral {#overview}

Referência completa da API para o ecossistema Xec, incluindo o motor de execução principal (`@xec-sh/core`) e os pacotes da CLI (`@xec-sh/cli`).

## Estrutura de pacotes {#package-structure}

### @xec-sh/core {#xec-shcore}
O motor de execução principal que fornece execução universal de comandos entre ambientes.

- [API do motor de execução](./execution-engine.md) - Interface principal de execução
- [API ProcessPromise](./process-promise.md) - Resultados da execução de comandos
- [Referência de tipos](./types.md) - Definições de tipos TypeScript

### @xec-sh/ssh {#xec-shssh}
Protocolo SSH, confiança de chave de host, conexões, canais, SFTP e túneis. O Core usa
este pacote para seu adaptador SSH; importe-o diretamente quando precisar de uma conexão
ou de um canal em vez de orquestração de comandos.

- [Visão geral de SSH](../ssh/overview.md) - propriedade de conexões e exemplos
- [Segurança](../ssh/security.md) - confiança, criptografia e limites
- [Comparação com ssh2](../ssh/comparison.md) - escopo e diferenças de API

### @xec-sh/ops {#xec-shops}
A biblioteca de operações sobre a qual a CLI é uma camada fina — implantações, pipelines,
fluxos de trabalho, verificações de integridade, descoberta de alvos e segredos.

- [Operações](../ops/index.md) - visão geral e pontos de entrada
- [Deploy](../ops/deploy.md), [Pipeline](../ops/pipeline.md), [Workflow](../ops/workflow.md)
- [Integridade](../ops/health.md), [Descoberta](../ops/discovery.md), [Segredos](../ops/secrets.md)

### @xec-sh/cli {#xec-shcli}
A interface de linha de comando para o Xec.

- [Sistema de comandos](../commands/overview.md) - Visão geral do sistema de comandos
- [Referência da CLI](../commands/cli-reference.md) - Referência completa da CLI
- [Configuração](../configuration/overview.md) - Gerenciamento de configuração

### @xec-sh/loader {#xec-shloader}
Carregamento de scripts: a transformação TypeScript, o resolvedor de módulos, o REPL e
o modo watch. Usado através de `xec run`; também pode ser importado diretamente.

- [Primeiro script](../scripting/basics/first-script.md) - executando scripts
- [Configuração do TypeScript](../scripting/basics/typescript-setup.md) - tipos para as variáveis globais

### @xec-sh/kit {#xec-shkit}
Interface de terminal: prompts, spinners, tabelas, progresso e cores. Disponível para
scripts como a variável global `kit`.

- [Kit](../kit/index.md) - componentes e uso

### @xec-sh/testing {#xec-shtesting}
Utilitários de teste — gerenciamento de fixtures Docker, clusters kind e auxiliares SSH. Sem
dependências de tempo de execução; consumido apenas por suítes de testes.

Consulte [Arquitetura](../introduction/architecture.md) para ver como esses pacotes dependem
uns dos outros.

## Exportações principais {#core-exports}

### Função principal (`$`) {#main-function-}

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

`$.ssh()` aceita uma string `[user@]host[:port]` ou um objeto de opções
(`Omit<SSHAdapterOptions, 'type'>`). `$.k8s()` aceita uma string
`[namespace/]pod[:container]` ou um objeto de opções
(`Omit<KubernetesAdapterOptions, 'type'>`). `$.docker()` aceita uma string com o
nome do contêiner, um objeto de opções ou nenhum argumento, o que retorna a
API fluente do Docker em vez de um motor vinculado a um alvo.

### Execução programática {#programmatic-execution}

`$.run` e `$.raw` são template strings marcadas (tagged templates). Chamá-las como funções comuns
(`$.run('echo hello')`) é rejeitado antes da execução. Use `$.exec()` para
texto de comando confiável e um objeto `Command` para argumentos explícitos do executável.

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

### Definições de tipos {#type-definitions}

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

## Referência rápida {#quick-reference}

### Métodos de execução {#execution-methods}

| Método | Descrição | Retorno |
|--------|-------------|---------|
| `` $`command` `` | Execução por template literal | `ProcessPromise` |
| `$.execute(command)` | Executa um objeto `Command` | `Promise<ExecutionResult>` |
| `$.ssh(target)` | Contexto de execução SSH (string abreviada ou opções) | `SSHExecutionContext` |
| `$.docker(container)` | Contexto de execução Docker (string com nome do contêiner ou objeto de opções) | `ExecutionEngine` |
| `$.docker()` | API fluente do Docker | `DockerFluentAPI` |
| `$.k8s(target?)` | Contexto de execução Kubernetes (string abreviada, opções ou vazio) | `K8sExecutionContext` |
| `$.local()` | Contexto de execução local | `ExecutionEngine` |
| `$.with(config)` | Motor derivado com configuração mesclada | `ExecutionEngine` |

### Métodos de ProcessPromise {#processpromise-methods}

| Método | Descrição | Retorno |
|--------|-------------|---------|
| `.pipe(target)` | Redireciona a saída para comando, stream ou função | `ProcessPromise` |
| `.nothrow()` | Não lança exceção em código de saída diferente de zero | `ProcessPromise` |
| `.quiet()` | Suprime a saída | `ProcessPromise` |
| `.timeout(ms, signal?)` | Define um tempo limite | `ProcessPromise` |
| `.signal(abortSignal)` | Anexa um AbortSignal | `ProcessPromise` |
| `.cwd(path)` | Define o diretório de trabalho | `ProcessPromise` |
| `.env(vars)` | Define variáveis de ambiente | `ProcessPromise` |
| `.shell(shell)` | Seleciona o shell (string ou booleano) | `ProcessPromise` |
| `.interactive()` | Herda stdio para comandos interativos | `ProcessPromise` |
| `.stdout(stream)` / `.stderr(stream)` | Redireciona os streams de saída | `ProcessPromise` |
| `.cache(options?)` | Armazena o resultado em cache | `ProcessPromise` |
| `.kill(signal?)` | Encerra o processo | `void` |
| `.text()` | Obtém a saída de texto sem espaços nas extremidades | `Promise<string>` |
| `.json()` | Faz o parse da saída JSON | `Promise<T>` |
| `.lines()` | Obtém as linhas da saída | `Promise<string[]>` |
| `.buffer()` | Obtém a saída como `Buffer`, recodificada a partir do texto | `Promise<Buffer>` |

`stdin` é uma propriedade (`NodeJS.WritableStream`), não um método. Uma
`ProcessPromise` também é assincronamente iterável, transmitindo linhas conforme chegam
em vez de aguardar o término do comando: `for await (const line of $`cmd`)`.
`ProcessPromise.buffer()` recodifica a string `stdout` já decodificada, portanto
não é seguro para saída binária; em vez disso, chame `.buffer()` no
`ExecutionResult` aguardado (`(await $`cmd`).buffer()`) para obter os bytes exatos
que o comando gravou.

### Tipos de opções de adaptadores {#adapter-option-types}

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

`$.execute()` recebe um `Command`:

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

## Tratamento de erros {#error-handling}

### Tipos de erro {#error-types}

As classes de erro exportadas por `@xec-sh/core`:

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

### Por que uma falha ocorreu {#why-a-failure-failed}

Cada `ExecutionError` carrega um `kind` — uma classificação estável e legível por
máquina — e uma flag `recoverable`. Tome decisões com base nesses campos em vez do
texto da mensagem, que muda entre versões e ferramentas.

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

`kind` é um dos valores `command-failed`, `outcome-unknown`, `timeout`, `connection-lost`,
`connection-refused`, `authentication`, `not-found`, `permission-denied`,
`invalid-usage`, `host-key-mismatch` ou `unknown`. Apenas `connection-lost` e
`connection-refused` são reportados como `recoverable` — tentar novamente credenciais
rejeitadas ou um contêiner ausente apenas multiplica o erro, e uma chave de host
que não corresponde mais à registrada nunca deve ser tentada novamente de forma automática,
pois o par remoto pode ser um impostor.

`classifyFailure(error)` aplica as mesmas regras a qualquer valor lançado, incluindo
uma string stderr bruta de uma ferramenta que você executou via shell por conta própria.

### Padrão de resultado {#result-pattern}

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

## Uso avançado {#advanced-usage}

### Reutilização de conexão SSH {#ssh-connection-reuse}

O adaptador SSH mantém um pool de conexões automaticamente — comandos repetidos contra
o mesmo host reutilizam uma única conexão. Não há um objeto de pool separado para
gerenciar:

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh('deploy@server.example.com');

// All of these share a pooled connection
await server`uptime`;
await server`df -h`;
await server`systemctl status app`;
```

### Processamento de streams {#stream-processing}

```typescript
import { $ } from '@xec-sh/core';

// Stream output line by line
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('Log:', line);
}
```

### Execução paralela {#parallel-execution}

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

`Promise.all` executa todos os comandos de uma só vez. `parallel()` adiciona um limite de
concorrência e separa os comandos em `succeeded` e `failed` pelo código de saída, de modo que uma
falha com `.nothrow()` vai para `failed` como um `ExecutionResult` em vez de
rejeitar o lote inteiro:

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = ['host1', 'host2', 'host3'];
const { succeeded, failed } = await parallel(
  targets.map(host => $.ssh(host)`uptime`.nothrow()),
  { maxConcurrent: 5 }
);
```

## Documentação relacionada {#related-documentation}

- [Motor de execução](./execution-engine.md) - API detalhada do motor
- [Process Promise](./process-promise.md) - API de encadeamento de promises
- [Tipos](./types.md) - Definições TypeScript
- [Configuração](../configuration/overview.md) - Sistema de configuração
- [Comandos](../commands/overview.md) - Referência de comandos
- [Exemplos](../scripting/basics/first-script.md) - Exemplos de uso
