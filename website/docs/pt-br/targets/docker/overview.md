---
sidebar_position: 1
title: "Visão Geral do Alvo Docker"
description: "Execução de comandos em contêineres, gerenciamento de ciclo de vida e operações Docker"
slug: "/pt-br/docs/targets/docker/overview"
locale: "pt-br"
canonicalId: "targets/docker/overview"
canonicalSha256: "b63a03b9dc78fd2a"
---

# Visão Geral do Alvo Docker {#docker-target-overview}

Alvos Docker executam comandos dentro de contêineres. O Xec chama diretamente a sua CLI `docker` local (`packages/core/src/adapters/docker/`) — não há um cliente embutido da API do Docker Engine — e adiciona uma API fluente (`$.docker()`) por cima para ciclo de vida de contêineres, Compose, redes, volumes e imagens.

```typescript
import { $ } from '@xec-sh/core';

await $.docker('my-app')`ls -la`;
```

## Configuração do Alvo {#target-configuration}

```yaml
# .xec/config.yaml
targets:
  containers:
    app:
      container: my-app  # Container name or ID

    database:
      container: postgres-db
      user: postgres      # Execute as specific user

    web-app:
      container: web-app
      user: www-data
      workdir: /app
      env:
        NODE_ENV: production
        PORT: "3000"
      tty: true

      # Ephemeral: run in a fresh container from an image instead of
      # execing into an existing one
      # image: node:22-alpine
      # runMode: run
      # volumes:
      #   - ./app:/app
      # autoRemove: true
```

## Execução em Contêiner {#container-execution}

```typescript
// Execute in an existing container — string shorthand
await $.docker('my-app')`ls -la`;

// Same, with options
await $.docker({ container: 'my-app', user: 'node', workdir: '/app' })`npm install`;

// Ephemeral container from an image, removed automatically after the command
await $.docker({
  image: 'node:22-alpine',
  volumes: ['./app:/app'],
  workdir: '/app'
})`npm test`;

// Per-command environment overrides values declared on the target.
await $.docker('my-app').env({ NODE_ENV: 'production', DEBUG: 'app:*' })`npm start`;

// Interactive execution (on the process, not the engine)
await $.docker('my-app')`/bin/bash`.interactive();

// Stream output line by line
for await (const line of $.docker('my-app')`cat /data/large-file.csv`) {
  console.log(line);
}

// Pipe between containers
await $.docker('source')`cat data.sql`
  .pipe($.docker('postgres')`psql -U postgres`);
```

Alvos em formato de objeto encaminham suas opções de criação declaradas para `docker run`, incluindo variáveis de ambiente, portas, rede, plataforma, pull de imagem, entrypoint e labels. `workingDir` e `workdir` selecionam o diretório do contêiner. Opções exclusivas de criação passadas para um contêiner já existente são rejeitadas com uma explicação.

## A API Fluente {#the-fluent-api}

Chamar `$.docker()` sem argumentos retorna a API fluente do Docker — toda a superfície do construtor, não apenas atalhos de exec:

```typescript
const docker = $.docker();

// Ephemeral container builder — every setter here actually reaches `docker run`
await docker
  .ephemeral('node:22-alpine')
  .env({ NODE_ENV: 'test' })
  .volume('./app', '/app')
  .workdir('/app')
  .autoRemove()
  .run`npm test`;

// Persistent container management
const app = docker.container('my-app');
await app.start();
await app.exec`npm run migrate`;
const logs = await app.logs({ tail: 100 });
await app.restart();
await app.stop();

if (await app.isRunning()) {
  console.log('Container state:', await app.info());
}
```

Consulte [Ciclo de Vida do Contêiner](./container-lifecycle.md) para ver toda a superfície do construtor (`.ports()`, `.healthcheck()`, `.memory()`, hooks de ciclo de vida e o que está ativo em um contêiner persistente versus um efêmero — eles não compartilham exatamente as mesmas opções efetivas).

## Docker Compose {#docker-compose}

```typescript
const compose = $.docker().compose('docker-compose.yml');
await compose.up(true, true);       // detached, build first
await compose.exec('web', 'npm test');
await compose.down(true);           // also remove volumes
```

Referência completa: [Integração com Compose](./compose-integration.md).

## Volumes e Redes {#volumes-and-networks}

```typescript
await $.docker().volume('app-data').create({ driver: 'local' });
await $.docker().network('app-network').create({ driver: 'bridge' });
await $.docker().network('app-network').connect('my-app', { alias: ['app', 'web'] });
```

A transferência de arquivos para dentro e fora de contêineres ocorre por meio de `docker cp`, não por uma API de volumes:

```typescript
await $`docker cp ./data my-app:/app/data`;
await $`docker cp my-app:/app/logs ./logs`;
```

Detalhes: [Gerenciamento de Volumes](./volume-management.md), [Redes](./networking.md).

## Gerenciamento de Imagens {#image-management}

```typescript
const docker = $.docker();

await docker.pull('node:22-alpine');
await docker.build('.', 'my-app:latest').execute();
console.log(await docker.images());
console.log(await docker.ps(true));   // true = include stopped
await docker.rm('old-container', true);
await docker.rmi('my-app:old');
```

## Configuração do Adaptador {#adapter-configuration}

Os padrões do adaptador Docker são definidos uma única vez, globalmente, por meio de `configure()` — e não instanciando `new DockerAdapter()` por conta própria (essa instância não ficaria conectada ao `$`):

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    docker: {
      managementTimeout: 30_000,     // inspect/ps/start/stop/cp — default 60s
      transferTimeout: 20 * 60_000,  // pull/push/build/compose up — default 10min
      defaultExecOptions: {
        User: '1000:1000',
        WorkingDir: '/workspace',
        Env: ['NODE_ENV=production'],
      },
      autoCreate: {
        enabled: true,
        image: 'alpine:latest',
        autoRemove: true,
      },
    },
  },
});
```

`defaultExecOptions.Env` funciona como fallback: um `.env(...)` encadeado (ou um campo `env` bruto no comando) sempre o sobrescreve para a mesma chave. `autoCreate` cria e inicia de forma transparente um contêiner descartável na primeira vez que você aponta para um nome de contêiner que ainda não existe, e o remove em `dispose()` se `autoRemove` estiver definido.

O adaptador sempre executa um binário `docker` local — ele não lê `socketPath`, `host`, `port` nem `version` dessa configuração, portanto esses campos não têm efeito. Para acessar um daemon remoto, configure-o da mesma maneira que faria para qualquer outra invocação do `docker` (`DOCKER_HOST`, `docker context use`), e não através do xec.

### Eventos {#events}

```typescript
const adapter = $.getAdapter('docker');
adapter?.on('docker:run', (e) => console.log('run:', e.image, e.container));
adapter?.on('docker:exec', (e) => console.log('exec:', e.container, e.command));
adapter?.on('temp:cleanup', (e) => console.log('cleaned up:', e.path));
```

### Disponibilidade {#availability}

```typescript
const available = await $.getAdapter('docker')?.isAvailable();
if (!available) {
  console.error('Docker is not available');
}
```

## Tratamento de Erros {#error-handling}

```typescript
import { DockerError } from '@xec-sh/core';

try {
  await $.docker('my-app')`command`;
} catch (error) {
  if (error instanceof DockerError) {
    console.error(error.container, error.operation, error.message);
  }
}

// Or without exceptions
const result = await $.docker('my-app')`command`.nothrow();
if (!result.ok) {
  console.error(result.stderr);
}
```

## Boas Práticas {#best-practices}

1. **Use tags de imagem específicas** em vez de `latest`
2. **Execute contêineres como usuários não-root**
3. **Defina limites de recursos** para evitar exaustão de recursos (`memory()`/`cpus()` no construtor efêmero)
4. **Use verificações de integridade (health checks)** para contêineres em produção (`healthcheck()` no construtor)
5. **Mantenha contêineres em execução** e use exec para comandos repetidos — executar em um contêiner existente pula completamente a inicialização do contêiner, enquanto um contêiner efêmero paga esse custo a cada chamada

## Documentação Relacionada {#related-documentation}

- [Ciclo de Vida do Contêiner](./container-lifecycle.md) - Gerenciamento detalhado do ciclo de vida
- [Integração com Compose](./compose-integration.md) - Uso do Docker Compose
- [Gerenciamento de Volumes](./volume-management.md) - Operações com volumes
- [Redes](./networking.md) - Redes no Docker
- [API do Adaptador Docker](../../core/execution-engine/adapters/docker-adapter.md) - Referência da API
