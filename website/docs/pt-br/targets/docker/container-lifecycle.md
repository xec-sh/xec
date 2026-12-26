---
sidebar_position: 2
title: "Ciclo de Vida de Contêineres Docker"
description: "Gerenciando o ciclo de vida de contêineres Docker com o Xec"
slug: "/pt-br/docs/targets/docker/container-lifecycle"
locale: "pt-br"
canonicalId: "targets/docker/container-lifecycle"
canonicalSha256: "7e49876a89e9b021"
---

# Ciclo de Vida de Contêineres Docker {#docker-container-lifecycle}

Dois builders fluentes cobrem o ciclo de vida de contêineres: `$.docker().container(name)` para um contêiner que já existe (ou existirá) e `$.docker().ephemeral(image)` para um criado do zero a partir de uma imagem. Ambos vêm de `$.docker()` sem argumentos e ambos implementam a mesma superfície `start`/`stop`/`restart`/`remove`/`status`/`exec`/`info`/`isRunning`/`logs`/`waitForReady` — mas as opções que cada um realmente honra diferem, conforme detalhado abaixo.

```typescript
import { $ } from '@xec-sh/core';

const app = $.docker().container('my-app');
await app.start();
await app.exec`npm run migrate`;
await app.stop();
```

## Contêineres Persistentes {#persistent-containers}

`.container(name)` tem como alvo um contêiner pelo nome. Os setters que realmente afetam suas chamadas `exec`/`run` são `.workdir()`, `.user()`, `.env()`/`.addEnv()` e `.lifecycle()`:

```typescript
const app = $.docker()
  .container('my-app')
  .workdir('/app')
  .user('node')
  .env({ NODE_ENV: 'production' })
  .lifecycle({
    beforeStart: () => console.log('starting...'),
    afterStart: () => console.log('started'),
    beforeStop: () => console.log('stopping...'),
  });

await app.start();          // docker start (no-ops if already running)
await app.exec`npm test`;   // workdir/user/env above are applied here
await app.restart();
await app.stop();
await app.remove();         // stops first unless already stopped
```

`.labels()`, `.addLabel()`, `.command()` e `.entrypoint()` também estão presentes neste builder (herdados de uma classe base compartilhada com o efêmero), mas não têm efeito em um contêiner persistente — nada em `.exec()`/`.start()`/`.stop()` os lê. Eles só importam para `.ephemeral()`.

## Contêineres Efêmeros {#ephemeral-containers}

`.ephemeral(image)` constrói uma invocação `docker run`. Todos os setters abaixo chegam ao comando real:

```typescript
const worker = $.docker()
  .ephemeral('node:22-alpine')
  .name('build-worker')
  .env({ NODE_ENV: 'test' })
  .volume('./app', '/app')            // single bind mount, host, container, mode?
  .volumes(['npm-cache:/root/.npm'])  // more volumes, appended
  .ports(['3000:3000'])
  .network('app-network')
  .workdir('/app')
  .user('node')
  .memory('512m')
  .cpus('0.5')
  .restartPolicy('unless-stopped')
  .healthcheck(['CMD', 'curl', '-f', 'http://localhost:3000/health'], {
    interval: '30s', timeout: '5s', retries: 3,
  })
  .pull();                            // pull the image before running

await worker.start();
```

`.name()` importa para o comportamento de `.exec()`. Nomeado **e** iniciado, `.exec()`/`.run` executa dentro desse mesmo contêiner em execução, igual ao builder persistente:

```typescript
const cache = $.docker().ephemeral('redis:alpine').name('cache').autoRemove();
await cache.start();
await cache.exec`redis-cli ping`;   // execs into the running `cache` container
await cache.exec`redis-cli ping`;   // same container again
await cache.stop();                 // also removes it (autoRemove)
```

Antes de `.start()` atribuir um nome, o `.exec()` de um builder sem nome executa um `docker run --rm ... sh -c '<command>'` descartável — um novo contêiner por chamada:

```typescript
const run = $.docker().ephemeral('node:22-alpine').volume('./app', '/app').workdir('/app');
await run.exec`npm test`;   // its own container, removed when it exits
await run.exec`npm test`;   // a *different* container, not the same one
```

Para comandos repetidos, chame `.start()` uma vez. Um serviço sem nome recebe um nome gerado disponível por meio de `.build().name`. A execução e a limpeza posteriores endereçam esse serviço. Chamar `.start()` em um serviço existente parado inicia sua identidade Docker registrada. Um builder nomeado exige que seu destino exista antes que `.exec()` possa ser executado.

`status()` relata o estado observado do Docker. O builder efêmero deriva `running`, `healthy` e os `endpoints` publicados da mesma inspeção, incluindo verificações de saúde definidas na imagem e portas alocadas dinamicamente. Um callback opcional `lifecycle({ healthCheck })` fornece prontidão da aplicação. Leituras de inventário com falha e respostas malformadas são rejeitadas. A ausência confirmada produz `info() === null` e `isRunning() === false`.

## Executando Comandos {#executing-commands}

Ambos os builders expõem as mesmas duas convenções de chamada:

```typescript
const app = $.docker().container('my-app');

// Tagged template — returns a ProcessPromise (streaming, .pipe(), .nothrow(), ...)
await app.exec`npm run build`;
await app.run`npm run build`;        // .run is an alias for .exec

// String or argv array — returns Promise<ExecutionResult> directly
const result = await app.exec('npm run build');
const result2 = await app.exec(['npm', 'run', 'build']);
```

## Aguardando Prontidão {#waiting-for-readiness}

`.waitForReady(timeout?)` tem padrão de 30000ms. O builder efêmero observa o estado em execução e a verificação de saúde do contêiner, incluindo verificações herdadas de sua imagem. Um callback `healthCheck` de ciclo de vida fornecido informa a prontidão da aplicação. Um contêiner sem verificação de saúde fica pronto assim que estiver em execução. O builder persistente aguarda o estado em execução.

O `DockerAdapter.waitForHealthy(container, timeout?)` de mais baixo nível é mais estrito — ele consulta diretamente `State.Health.Status` de `docker inspect` e só resolve em `"healthy"`. Se o contêiner não tiver `HEALTHCHECK` (definido na imagem ou passado para `runContainer`), o status de saúde nunca é relatado e essa chamada apenas esgota o tempo e lança uma exceção.

```typescript
const worker = $.docker().ephemeral('node:24-alpine').name('build-worker');
await worker.waitForReady(60000);

// Or, against the adapter directly, when you need the stricter check
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.waitForHealthy('my-app', 60000);
```

## O Adaptador Subjacente {#the-adapter-underneath}

Chamadas `.exec()` nomeadas usam `DockerAdapter`, acessível diretamente via `$.getAdapter('docker')`. Comandos de ciclo de vida usam o motor de execução do host configurado e o mesmo analisador de identidade de contêiner que o adaptador. Ele é mais baixo nível — nomes simples de contêiner e objetos de opções, sem encadeamento —, mas tem alguns recursos que os builders não possuem: `getStats()` e criação/inicialização em duas etapas em vez de apenas o `run` combinado.

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;

await docker.createContainer({ name: 'db', image: 'postgres:16-alpine' });
await docker.startContainer('db');
// or in one call:
await docker.runContainer({ name: 'db', image: 'postgres:16-alpine', ports: ['5432:5432'] });

const names = await docker.listContainers(true);      // string[], true = include stopped
const info = await docker.inspectContainer('db');     // raw `docker inspect` JSON
await docker.stopContainer('db');
await docker.removeContainer('db', true);              // true = force
```

`getStats(container)` retorna o JSON analisado de `docker stats --no-stream --format json <container>` — a linha plana por contêiner da CLI (`CPUPerc`, `MemUsage`, `MemPerc`, `NetIO`, `BlockIO`, `PIDs`, além de `Container`/`ID`/`Name`), já formatada como strings legíveis por humanos. Não é o formato aninhado `cpu_stats`/`memory_stats`/`precpu_stats` da API HTTP do Docker Engine — não há cálculos em nível de byte a fazer no resultado, apenas leia os campos.

```typescript
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
const stats = await docker.getStats('db');
console.log(stats.CPUPerc, stats.MemUsage);
```

## Autocriação e Limpeza {#auto-creation-and-cleanup}

Configurado uma vez via `configure({ adapters: { docker: { autoCreate: {...} } } })` (consulte [Configuração do Adaptador](./overview.md#adapter-configuration)): o primeiro exec em um nome de contêiner que ainda não existe cria e inicia um de forma transparente a partir de `autoCreate.image`, e `dispose()` remove todos os contêineres criados dessa forma se `autoCreate.autoRemove` estiver definido.

```typescript
// Dispose the adapter when its work is complete. Engine disposal also releases its adapters.
const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.dispose();
```

## Tratamento de Erros {#error-handling}

Uma parada ou remoção recusada rejeita e mantém sua falha disponível ao chamador. `afterStop` só é executado após uma parada reconhecida ou ausência confirmada. A remoção resolve o ID imutável do contêiner antes da mutação e verifica a ausência depois. Uma substituição com o mesmo nome é relatada explicitamente.

```typescript
import { DockerError } from '@xec-sh/core';

try {
  await $.docker('missing-container')`echo hi`;
} catch (error) {
  if (error instanceof DockerError) {
    console.error(error.container, error.operation, error.message);
  }
}
```

No modo exec sem `autoCreate`, um contêiner ausente rejeita antes da execução do
comando. `.nothrow()` altera apenas o tratamento de um comando concluído com código diferente de zero; ele
não converte falhas de resolução de destino ou de transporte em um resultado sintético.

## Remoção confirmada {#confirmed-removal}

`DockerAdapter.removeContainer(nameOrId, force)` resolve a referência em relação a um
inventário Docker bem-sucedido, remove esse ID imutável e confirma a ausência antes
de resolver. Um contêiner já ausente é um sucesso idempotente. Um daemon indisponível
ou um erro de permissão não pode ser interpretado como ausência. Se um contêiner diferente
substituir o nome original durante a remoção, a operação rejeita e
deixa a substituição intacta. Os chamadores devem atualizar seu inventário antes de
tentar novamente uma operação conflitante.

Na branch `main`, as verificações de identidade leem apenas nomes de contêineres e IDs completos. O Docker pode
resolver o destino enquanto a camada gravável de outro contêiner está sendo removida.

Para um desligamento ordenado antes da remoção, use
`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds: 30 })`.
Ambas as etapas têm como alvo o mesmo ID imutável. Uma parada com falha impede a remoção. O
timeout configurado para comandos de gerenciamento ainda se aplica; o período de carência não
permite um comando ilimitado. O padrão continua sendo a remoção direta, com remoção
forçada apenas quando o segundo argumento for `true`.

## Propriedade durável durante o cancelamento {#durable-ownership-during-cancellation}

Para execução Docker pontual, forneça um UUID de operação estável e persista cada
callback `onResource(resource, signal)` antes de retornar. O Xec registra o daemon
Docker e a identidade da operação antes da criação e, em seguida, o ID imutável do contêiner
antes da execução. A recuperação usa essa mesma identidade por meio de `inspectExecution`
e `terminateExecution`; ela não repete o comando original.

**Alteração de código não lançada:** quando o Docker cria um contêiner, mas sua resposta é
perdida, o Xec também aguarda o registro do ID recuperado antes de remover o
contêiner não iniciado. Gravações de identidade após a criação usam um sinal de
recuperação separado e limitado, de modo que o cancelamento do comando não apague a evidência
necessária para verificar a limpeza. Respeite o sinal do callback em vez de substituí-lo
pelo sinal abortado do comando.

Se a gravação de identidade falhar ou exceder seu prazo, a execução permanece com um
resultado desconhecido e o contêiner não iniciado é retido para reconciliação.
Ele não é iniciado nem removido silenciosamente. Um inventário vazio sem um ID
previamente registrado ainda não pode provar que uma solicitação de criação atrasada
nunca será concluída. Essas alterações evitam novos recibos com identidade perdida; elas não podem
reconstruir provas ausentes de um recibo criado por uma versão anterior.

## Tópicos Relacionados {#related-topics}

- [Visão Geral do Docker](./overview.md) - Conceitos básicos de targets Docker
- [Integração com Compose](./compose-integration.md) - Suporte ao Docker Compose
- [Gerenciamento de Volumes](./volume-management.md) - Gerenciamento de volumes
- [Redes](./networking.md) - Redes de contêineres
