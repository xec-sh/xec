---
sidebar_label: "Conceito"
title: "Conceito de adaptador"
description: "Execução, ciclo de vida e resultados compartilhados entre ambientes do Xec"
slug: "/pt-br/docs/core/execution-engine/adapters/concept"
locale: "pt-br"
canonicalId: "core/execution-engine/adapters/concept"
canonicalSha256: "087d05bf81a3238c"
---

# Conceito de adaptador {#adapter-concept}

Um adaptador conecta o motor de execução a um ambiente. Os comandos mantêm um
contrato comum de resultado, cancelamento e diagnóstico, enquanto cada adaptador é responsável pelo
transporte e pelo ciclo de vida do processo exigidos pelo seu alvo.

## Arquitetura do sistema de adaptadores {#adapter-system-architecture}

```mermaid
flowchart TD
    Engine["ExecutionEngine"] --> Base["Shared adapter contract"]
    Base --> Local["Local processes"]
    Base --> SSH["SSH sessions"]
    Base --> Docker["Docker workloads"]
    Base --> Kubernetes["Kubernetes workloads"]
```

## Classe base de adaptador {#base-adapter-class}

`BaseAdapter` é a implementação interna compartilhada pelos adaptadores concretos.
Ela mescla padrões de comando, cria resultados, mascara diagnósticos e fornece
manipulação de streams. O pacote público exporta o motor e as classes concretas de
adaptadores. Configure o motor para a execução normal de comandos.

### Configuração do adaptador {#adapter-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({
  defaultTimeout: '30s',
  defaultCwd: process.cwd(),
  maxBuffer: 4 * 1024 * 1024,
});
const run = createCallableEngine(engine);
try {
  console.log(await run`node --version`.text());
} finally {
  await engine.dispose();
}
```

## Ciclo de vida de execução {#execution-lifecycle}

### 1. Seleção do adaptador {#1-adapter-selection}

Selecione o ambiente com sua API de alvo ou com as opções tipadas de adaptador do comando.
Um comando `$` comum usa o adaptador local.

```typescript
import { $ } from '@xec-sh/core';

await $.ssh({ host: 'server', username: 'deploy' })`uname -s`;
await $.with({
  adapter: 'docker',
  adapterOptions: { type: 'docker', container: 'app' },
})`uname -s`;
await $`node --version`;
```

### 2. Preparação do comando {#2-command-preparation}

Valores por comando sobrescrevem os padrões. Métodos de configuração retornam um alvo
com as configurações solicitadas e mantêm os recursos compartilhados do adaptador.

```typescript
import { $ } from '@xec-sh/core';

const build = $.cd(process.cwd()).env({ NODE_ENV: 'production' }).timeout('5m');
await build`npm run build`;
```

### 3. Execução {#3-execution}

O motor invoca o adaptador selecionado com o comando, os argumentos e as
opções de execução. Para um executável local, `shell: false` preserva os argumentos
como valores separados.

```typescript
import { $ } from '@xec-sh/core';

const result = await $.exec(process.execPath, {
  args: ['--version'],
  shell: false,
  timeout: '5s',
});
console.log(result.text());
```

### 4. Processamento do resultado {#4-result-processing}

Todo comando concluído retorna `ExecutionResult`. Sua propriedade `ok` considera
tanto o código de saída quanto o sinal de encerramento.

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function summarize(result: ExecutionResult) {
  return { ok: result.ok, exitCode: result.exitCode, signal: result.signal, duration: result.duration };
}
console.log(summarize(await $`node --version`));
```

## Tipos de adaptadores {#adapter-types}

### LocalAdapter {#localadapter}

O adaptador local gerencia o processo do sistema operacional e seus streams padrão.

```typescript
import { $ } from '@xec-sh/core';
await $.local()`node --version`;
```

### SSHAdapter {#sshadapter}

Alvos SSH suportam reutilização de conexões, identidades de host verificadas, transferências e
túneis. Uma aplicação deve vincular credenciais e política de verificação de host ao
seu alvo configurado.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh({ host: 'server.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote`uname -s`;
```

### DockerAdapter {#dockeradapter}

Um alvo de contêiner executa comandos dentro de um contêiner existente. A API fluente de
Docker também expõe operações de ciclo de vida de serviços e construção de imagens.

```typescript
import { $ } from '@xec-sh/core';
await $.docker('app')`node --version`;
console.log(await $.docker().container('app').status());
```

### KubernetesAdapter {#kubernetesadapter}

Fixe o contexto do cluster e o namespace junto ao pod. As operações do pod compartilham esse
alvo entre comandos, logs, cópias de arquivos e encaminhamento de portas.

```typescript
import { $ } from '@xec-sh/core';
const target = $.k8s({ pod: 'app-0', namespace: 'staging', context: 'staging' });
await target`node --version`;
console.log(await target.pod('app-0').logs({ tail: 20 }));
```

### Docker remoto (via composição SSH) {#remote-docker-via-ssh-composition}

Execute comandos Docker no host remoto por meio do seu alvo SSH.

```typescript
import { $ } from '@xec-sh/core';
const remote = $.ssh('deploy@server.example.com');
await remote`docker exec app node --version`;
```

## Capacidades comuns dos adaptadores {#common-adapter-capabilities}

### Processamento de streams {#stream-processing}

Anexe callbacks de saída antes de iniciar o comando. A promise continua
aguardável (awaitable) e preserva o resultado final da execução.

```typescript
import { $ } from '@xec-sh/core';
await $`npm run build`.stdout(chunk => { process.stdout.write(chunk); });
```

### Mascaramento de dados sensíveis {#sensitive-data-masking}

Registre credenciais que possam aparecer em saídas não rotuladas. A fronteira compartilhada
usa valores registrados e padrões de credenciais reconhecidos nos diagnósticos.

```typescript
import { registerSecret } from '@xec-sh/core';
const secret = process.env.SERVICE_TOKEN;
if (!secret || !registerSecret(secret)) throw new Error('A valid SERVICE_TOKEN is required');
```

### Tratamento de timeouts {#timeout-handling}

O adaptador é responsável pelo prazo limite do comando, pelo cancelamento e pelo relato de encerramento.

```typescript
import { $, ExecutionError } from '@xec-sh/core';
try {
  await $`npm test`.timeout('5m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Eventos de adaptador {#adapter-events}

Inscreva-se em eventos tipados no motor.

```typescript
import { $ } from '@xec-sh/core';
$.on('command:complete', event => {
  console.log(event.adapter, event.exitCode, event.duration);
});
$.on('ssh:disconnect', event => {
  console.error(event.host, event.reason);
});
await $`node --version`;
```

## Criando seu próprio adaptador {#creating-your-own-adapter}

O método público `registerAdapter` aceita o contrato de adaptador do motor.
`BaseAdapter` atualmente permanece interno, portanto implementações de terceiros precisam de um
contrato público de extensão antes que possam herdar seu comportamento protegido.
Para um alvo com cliente de linha de comando, use o caminho de execução local ou SSH existente.
Novos adaptadores no pacote devem preservar cancelamento, resultados exatos de comando,
mascaramento de credenciais e limpeza de recursos próprios por meio da implementação comum.

## Gerenciamento de recursos {#resource-management}

### Pools de conexões {#connection-pools}

Um adaptador SSH gerencia seu próprio pool. Comandos direcionados a configurações compatíveis de host, conta e
credencial reutilizam esse pool. Configure seus limites na criação do motor.

```typescript
import { ExecutionEngine } from '@xec-sh/core';
const engine = new ExecutionEngine({
  adapters: { ssh: { connectionPool: {
    enabled: true, maxConnections: 10, idleTimeout: 60_000, keepAlive: true,
  } } },
});
try {
  console.log((await engine.execute({ command: 'node', args: ['--version'], shell: false })).text());
} finally {
  await engine.dispose();
}
```

### Inicialização preguiçosa {#lazy-initialization}

Criar um contexto de alvo descreve o destino de uma operação. Sua conexão
é adquirida quando um comando ou operação de alvo inicia. Aguarde todo o trabalho e então
descarte o motor proprietário para que seus recursos de transporte possam ser fechados.

## Tratamento de erros {#error-handling}

### Tipos de erro {#error-types}

Use as classes de erro exportadas e `ExecutionError.kind` nas decisões de recuperação.
Uma operação remota pode ter um desfecho desconhecido quando uma conexão é perdida após
o início da execução.

```typescript
import { $, CommandError, ExecutionError } from '@xec-sh/core';
try {
  await $`npm run build`;
} catch (error) {
  if (error instanceof CommandError) console.error(error.exitCode, error.stderr);
  else if (error instanceof ExecutionError) console.error(error.kind);
  throw error;
}
```

### Estratégias de tratamento {#handling-strategies}

Comandos de prontidão somente leitura podem usar a API compartilhada de novas tentativas limitadas. Verifique o
desfecho durável de uma operação que altera estado antes de decidir por outra tentativa.

```typescript
import { $, retry } from '@xec-sh/core';
await retry(() => $`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`, {
  maxRetries: 3,
  isRetryable: result => [7, 22, 28].includes(result.exitCode),
});
```

## Desempenho {#performance}

### Métricas de adaptador {#adapter-metrics}

Colete medições de comando a partir dos eventos do motor e medições de pool a partir do
evento de métricas SSH.

```typescript
import { $ } from '@xec-sh/core';
let completed = 0;
let totalDuration = 0;
$.on('command:complete', event => {
  completed++;
  totalDuration += event.duration;
  console.log({ completed, meanDuration: totalDuration / completed });
});
$.on('ssh:pool-metrics', event => { console.log(event.metrics); });
await $`node --version`;
```

### Otimizações {#optimizations}

Reutilize o motor, limite o paralelismo aos recursos disponíveis e mantenha a saída
dentro do limite de buffer declarado. Faça cache apenas de observações cujo reuso seja válido
para os requisitos de estado e atualização da aplicação.

## Conclusão {#conclusion}

O contrato comum de execução permite que aplicações selecionem seu ambiente enquanto
mantêm resultados tipados, propriedade de ciclo de vida e diagnósticos. Componha operações
por meio desse contrato e mantenha a recuperação específica da aplicação na fronteira
da aplicação.
