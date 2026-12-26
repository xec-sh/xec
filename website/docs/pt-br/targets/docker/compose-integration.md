---
sidebar_position: 5
title: "Integração com Docker Compose"
description: "Trabalhando com Docker Compose no Xec"
slug: "/pt-br/docs/targets/docker/compose-integration"
locale: "pt-br"
canonicalId: "targets/docker/compose-integration"
canonicalSha256: "0057409f76ec7dc7"
---

# Integração com Docker Compose {#docker-compose-integration}

## Visão Geral {#overview}

O Xec integra-se ao Docker Compose por meio da API fluente do Docker: `$.docker().compose(file?)` retorna um handle de compose vinculado a um arquivo compose opcional (a descoberta própria da CLI `docker compose` se aplica quando nenhum arquivo é informado). Todas as operações executam `docker compose` no shell, portanto tudo o que a CLI suporta está disponível.

## Obtendo um Handle do Compose {#getting-a-compose-handle}

```typescript
import { $ } from '@xec-sh/core';

// Default compose file discovery (docker-compose.yml, compose.yaml, ...)
const compose = $.docker().compose();

// Explicit file
const prod = $.docker().compose('docker-compose.prod.yml');

// Builder options
const staged = $.docker()
  .compose('docker-compose.yml')
  .withProject('myapp-staging')       // -p project name
  .withProfiles('frontend', 'debug')  // --profile ...
  .withEnv({ TAG: 'v1.2.3' });        // environment for the compose process
```

`withEnv` aplica variáveis de ambiente a cada comando do Compose. Handles com valores diferentes podem ser executados concorrentemente, e o ambiente do processo invocador é preservado.

O builder aceita um único arquivo compose. Para sobreposições `-f file1 -f file2`, recorra diretamente ao adaptador, que aceita um array:

```typescript
const compose = $.docker().compose();

const docker = $.getAdapter('docker') as import('@xec-sh/core').DockerAdapter;
await docker.composeUp({ file: ['docker-compose.yml', 'docker-compose.override.yml'] });
```

## Iniciando e Parando Serviços {#starting-and-stopping-services}

```typescript
const compose = $.docker().compose();

// Start all services, detached (default). Second argument builds first.
await compose.up();            // docker compose up -d
await compose.up(true, true);  // docker compose up -d --build

// Start / stop / restart specific services
await compose.start('web', 'api');
await compose.stop('web');
await compose.restart('web', 'worker');

// Build services
await compose.build();          // all
await compose.build('web');     // specific

// Tear down. First argument removes volumes, second removes images.
await compose.down();           // docker compose down
await compose.down(true);       // docker compose down -v
```

## Executando Comandos em Serviços {#executing-commands-in-services}

```typescript
const compose = $.docker().compose();

// Execute in a running service container
const result = await compose.exec('web', 'npm test');
console.log(result.stdout);

await compose.exec('api', 'python manage.py migrate');
```

Para sessões interativas ou mais controle (usuário, workdir, streaming), direcione o comando diretamente para o contêiner subjacente com o adaptador Docker:

```typescript
// Compose containers are named <project>-<service>-<index>
await $.docker({ container: 'myapp-web-1', user: 'node' })`npm run repl`.interactive();
```

## Logs e Status {#logs-and-status}

```typescript
const compose = $.docker().compose();

// All service logs
const logs = await compose.logs();

// One service, last 100 lines
const webLogs = await compose.logs('web', false, 100);

// List service containers
const status = await compose.ps();   // docker compose ps output
console.log(status);
```

Para acompanhamento de logs ao vivo, itere pela saída do comando:

```typescript
for await (const line of $`docker compose logs -f --tail 100 web`) {
  console.log(`[web] ${line}`);
}
```

## Escalonamento {#scaling}

Não há um método dedicado de escala — use a forma da CLI:

```typescript
await $`docker compose up -d --scale worker=5 --no-recreate`;
```

## Configuração via Targets do Xec {#configuration-via-xec-targets}

Contêineres gerenciados pelo Compose são contêineres Docker comuns, portanto podem ser endereçados como targets do Xec assim que estiverem em execução:

```yaml
# .xec/config.yaml
targets:
  containers:
    web:
      container: myapp-web-1
    db:
      container: myapp-db-1
```

```bash
xec in containers.web "npm test"
xec logs containers.web --follow
```

## Exemplo de CI/CD {#cicd-example}

```typescript
import { $ } from '@xec-sh/core';

async function integrationTests() {
  const compose = $.docker().compose('docker-compose.test.yml');

  try {
    await compose.up(true, true);          // build and start
    await compose.exec('web', 'npm run wait-for-db');
    const tests = await compose.exec('web', 'npm test');
    console.log(tests.stdout);
  } finally {
    await compose.down(true);              // clean up incl. volumes
  }
}
```

## Documentação Relacionada {#related-documentation}

- [Visão Geral do Target Docker](./overview.md) - Noções básicas de execução Docker
- [Ciclo de Vida de Contêineres](./container-lifecycle.md) - Gerenciamento de contêineres
- [Gerenciamento de Volumes](./volume-management.md) - Operações de volume
- [Redes](./networking.md) - Redes Docker
