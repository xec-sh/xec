---
sidebar_position: 3
sidebar_label: "Pipeline"
title: "Motor de Pipeline CI/CD"
description: "Execução sequencial e paralela de etapas com a classe Pipeline"
slug: "/pt-br/docs/ops/pipeline"
locale: "pt-br"
canonicalId: "ops/pipeline"
canonicalSha256: "5a4ca4271de47010"
---

# Motor de Pipeline {#pipeline-engine}

Defina pipelines de CI/CD em múltiplas etapas com DAG de dependências, execuções em matriz, execução condicional e tentativas de reexecução.

## Pipeline Básico {#basic-pipeline}

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('ci')
  .env({ NODE_ENV: 'test' })
  .step('install', { run: 'pnpm install' })
  .step('lint', { run: 'pnpm lint', dependsOn: ['install'] })
  .step('test', { run: 'pnpm test', dependsOn: ['install'] })
  .step('build', { run: 'pnpm build', dependsOn: ['lint', 'test'] })
  .run();

console.log(result.summary); // { total: 4, passed: 4, failed: 0, skipped: 0 }
```

## Recursos {#features}

### Dependências {#dependencies}
As etapas são executadas somente quando suas dependências são concluídas:

```typescript
import { Pipeline } from '@xec-sh/ops';

await Pipeline.create('build')
  .step('a', { run: 'echo a' })
  .step('b', { run: 'echo b', dependsOn: ['a'] })
  .step('c', { run: 'echo c', dependsOn: ['a'] })  // b and c can run in parallel
  .step('d', { run: 'echo d', dependsOn: ['b', 'c'] }) // waits for both
  .run({}, { concurrency: 2 });
```

### Execuções em Matriz {#matrix-builds}
Execute a mesma etapa para cada combinação de parâmetros. Os valores da matriz tornam-se variáveis de ambiente. Selecione explicitamente o runtime ou alvo remoto correspondente no comando quando uma variante precisar de uma versão diferente do Node ou de outro sistema operacional.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('test', {
    run: 'pnpm test',
    matrix: {
      node: ['22', '24'],
      os: ['linux', 'macos'],
    },
  })
  // Creates four parameter combinations on the current executor.
  .run();
```

### Ambiente do comando {#command-environment}

Por padrão, os comandos recebem variáveis declaradas no pipeline, na execução, na variante da matriz, na etapa e no comando, nessa ordem. Use `env` de uma etapa para passar um valor a um alvo SSH. Comandos locais também herdam o ambiente do processo local. Condições e etapas de função são executadas localmente e podem ler variáveis do host através de `ctx.env`.

A **API 0.13.0** adiciona `envMode: 'replace'` a um objeto `Command` local. Apenas o `env` desse comando é passado ao processo filho; omitir `env` significa passar um mapa vazio. Variáveis do pipeline/execução/matriz/etapa, padrões do motor, variáveis de ambiente herdadas e adições ao PATH via `preferLocal` são excluídos. Forneça `PATH` explicitamente ao resolver executáveis por nome. Um shell ou ferramenta iniciada pode criar suas próprias variáveis; isso controla a entrada do processo, não uma sandbox do sistema operacional. Adaptadores remotos rejeitam a substituição em vez de alegar limpar o ambiente de uma sessão SSH, contêiner ou pod. Esta é uma opção de comando de biblioteca, não um campo de tarefa YAML. O comportamento padrão de mesclagem permanece inalterado.

### Execução Condicional {#conditional-execution}
Pule etapas com base em condições em tempo de execução:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('deploy', {
    run: 'pnpm deploy',
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'feature' }); // skipped
```

### Tentativas (Retry) {#retry}
No código-fonte atual, o Xec valida todas as etapas antes de iniciar a execução. Para o número de tentativas, use um inteiro positivo dentro do intervalo de inteiros seguros do JavaScript. Para o tempo limite da etapa, informe um número inteiro positivo de milissegundos. O atraso entre tentativas deve ser maior ou igual a zero. O valor de `run.timeout` do próprio comando prevalece sobre o tempo limite da etapa e aceita durações no formato do Core, como `'1.5s'`. Definir esse valor como zero desativa o limite de tempo do comando. Tanto o tempo limite quanto o atraso têm valor máximo de 2.147.483.647 ms.

Repita apenas etapas cujos efeitos sejam seguros para repetir. Essa política repete uma etapa que falhou; ela não reconcilia um efeito remoto anterior incerto:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('e2e', {
    run: 'pnpm test:e2e',
    retry: { maxAttempts: 3, delay: 5000 },
  })
  .run();
```

### Continuar em Caso de Erro {#continue-on-error}
Use `continueOnError` apenas quando a falha for aceitável. Uma etapa com essa opção pode ser executada após uma dependência que falhou. Se suas próprias tentativas falharem, o pipeline registra `continued: true` junto ao erro e trata a etapa como bem-sucedida para verificações de dependência. O cancelamento ainda interrompe a execução.

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('lint', {
    run: 'pnpm lint',
    continueOnError: true,
  })
  .run();
```

### Etapas de Função {#function-steps}
Use funções TypeScript em vez de comandos shell:

```typescript
import * as fs from 'node:fs/promises';
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('example')
  .step('validate', {
    run: async (ctx) => {
      const config = JSON.parse(await fs.readFile('config.json', { encoding: 'utf8', signal: ctx.signal }));
      if (!config.version) throw new Error('Missing version');
    },
  })
  .run();
```

## Contexto {#context}

O contexto do pipeline fica disponível em condições e etapas de função:

```typescript
import { Pipeline } from '@xec-sh/ops';

const result = await Pipeline.create('release')
  .env({ CI: 'true' })
  .step('deploy', {
    run: async (ctx) => {
      console.log(ctx.env['CI']);        // 'true'
      console.log(ctx.branch);        // from run() options
      console.log(ctx.outputs);       // step outputs
    },
    condition: (ctx) => ctx.branch === 'main',
  })
  .run({ branch: 'main', commit: 'abc123' });
```

## Execução observável e cancelável {#observable-cancellable-execution}

Os comandos utilizam o motor assíncrono do Xec. Defina `concurrency` explicitamente para executar grupos independentes de etapas em paralelo; seu padrão é um. Variantes de matriz compartilham o slot do seu grupo e são executadas sequencialmente. Todo o grafo é validado antes da execução: nomes duplicados, dependências desconhecidas e ciclos são erros.

```typescript
import { Pipeline } from '@xec-sh/ops';

const controller = new AbortController();
const result = await Pipeline.create('verify')
  .step('types', { run: 'pnpm typecheck' })
  .step('tests', { run: 'pnpm test' })
  .run({}, {
    concurrency: 2,
    signal: controller.signal,
    outputLimit: 64 * 1024,
    onEvent: async (event) => {
      // step-start, step-output and step-complete, with timestamps and attempts.
      // Await your journal here: observer failures cancel and reject the run.
      console.log(event);
    },
  });
console.log(result.status); // success | failed | cancelled
```

Cada etapa retém uma cauda UTF-8 limitada de saída por stream; `outputTruncated` indica se conteúdo foi omitido. Observadores de stream recebem todos os chunks com contrapressão. Um comando verboso não falha apenas porque seu log retido atingiu o limite. Persista ou faça a redação da saída no host de acordo com sua própria política.

**No código-fonte atual**, uma etapa que falhou propaga o salto de execução pelos dependentes declarados antes dela. A cauda retida contém apenas caracteres completos e pode ficar vazia quando o caractere final exceder o limite de bytes. Os dois streams de saída podem notificar observadores simultaneamente. A conclusão da etapa aguarda ambos os streams e seus callbacks pendentes, mesmo que um stream feche prematuramente. O primeiro erro em um observador rejeita a execução.

O observador de conclusão recebe uma cópia do estado da etapa naquele momento. Alterar essa cópia não afeta a saída registrada nem as verificações de dependências. Se o cancelamento for solicitado pelo contexto ou pelas opções de execução enquanto o Xec aguarda o término do processamento do observador de `step-start`, a tentativa em questão não será iniciada.

Comandos em string usam um shell. Um objeto `Command` usa execução direta por padrão, portanto use `{ command: process.execPath, args: ['script.mjs', userInput] }` quando os valores precisarem permanecer como dados. `execute` pode fornecer o motor Xec existente do host.

Quando o host retorna um resultado completo do Core, o código-fonte atual verifica `ok`, `signal` e `aborted` além do código de saída. A etapa mantém o registro do sinal de encerramento mesmo que um stream de saída seja fechado antes da hora. Se um comando informar um cancelamento, o pipeline não repetirá a etapa nem prosseguirá como se ela tivesse sido bem-sucedida. O campo `signal` do próprio objeto `Command` vale antes do início da execução, durante a execução e durante toda a espera entre tentativas. Uma solicitação de interrupção por esse sinal cancela a etapa e permite que as etapas independentes sejam executadas.

O cancelamento interrompe a admissão de novas etapas e aguarda os executores ativos. Etapas de função devem cooperar com `ctx.signal`; uma função JavaScript não pode ser encerrada à força com segurança dentro do seu host. Para scripts escritos por usuários, use a API de processo separado abaixo. O cancelamento remoto sinaliza o canal SSH; isso não garante que um trabalho remoto que se tornou daemon ou ignorou sinais tenha parado. Verifique seu estado antes de repetir efeitos. Tentativas de reexecução exigem etapas idempotentes. `cache` permanece um campo reservado e não armazena execução em cache.

## Scripts TypeScript em um processo separado {#typescript-scripts-in-a-separate-process}

```typescript
import { Pipeline, prepareScript } from '@xec-sh/ops';

const script = await prepareScript(
  'const result = await $target`uname -s`; console.log(result.stdout);',
  { cwd: process.cwd(), params: { environment: 'staging' } },
);
try {
  const result = await Pipeline.create('inspect')
    .step('script', { run: script.command, timeout: 30_000 })
    .run();
  if (!result.success) throw new Error(result.steps[0]?.stderr);
} finally {
  await script.dispose();
}
```

`prepareScript` compila o TypeScript por meio do carregador existente e fornece um comando para o Xec, sem avaliar o código-fonte dentro do chamador. Os scripts recebem `$`, `$target`, `params`, `args`, `argv`, `__filename` e `__dirname`. `$` endereça o host local. Com `target: { type: 'ssh', host, username, hostKeyChecking: 'strict' }`, `$target` endereça esse host SSH, enquanto a orquestração do script e as operações de sistema de arquivos em JavaScript permanecem locais.

O código-fonte é mantido em um diretório temporário privado sob `cwd`, permitindo a resolução normal de módulos do projeto. As dependências já devem estar instaladas. Sempre chame `dispose()` após a conclusão do comando, inclusive em caso de cancelamento; uma falha abrupta do host pode deixar seu diretório temporário para limpeza administrativa. Parâmetros e credenciais SSH trafegam via stdin, não em argumentos de comando. Nenhum arquivo de credenciais é criado. Trata-se de isolamento de processo, **não de uma sandbox de segurança**: o script possui a autoridade do usuário do sistema operacional que o invocou. Código escrito por agentes ou não confiável exige uma sandbox externa e um limite de execução autorizado separadamente.
