---
title: "Adaptador Docker"
description: "Execução de comandos em contêineres Docker"
slug: "/pt-br/docs/core/execution-engine/adapters/docker-adapter"
locale: "pt-br"
canonicalId: "core/execution-engine/adapters/docker-adapter"
canonicalSha256: "401e33558fd97003"
---

# Adaptador Docker {#docker-adapter}

O adaptador Docker permite a execução de comandos dentro de contêineres Docker com gerenciamento completo de ciclo de vida e recursos avançados.

## Visão Geral {#overview}

O adaptador Docker (`packages/core/src/adapters/docker/index.ts`) oferece execução de comandos em contêineres com:

- **Gerenciamento do ciclo de vida do contêiner** (create, start, stop, remove)
- **Integração com Docker Compose** para aplicações multi-contêiner
- **Gerenciamento de volumes e redes**
- **Obtenção de logs**
- **Construção e gerenciamento de imagens**
- **Health checks**

## Uso Básico {#basic-usage}

```typescript
import { $ } from '@xec-sh/core';

// Execute in an existing container — by name (shorthand) or options object
const container = $.docker('my-app');
// same as: $.docker({ container: 'my-app' })

const files = await container`ls -la /app`.text();
console.log(files);

// Execute in a new, one-off container from an image
const ephemeral = $.docker({
  image: 'node:18-alpine',
});

await ephemeral`npm --version`;
```

`$.docker(container)`/`$.docker(options)` retornam um `ExecutionEngine` comum
direcionado a esse contêiner, com a mesma API de encadeamento de qualquer outro target. Um
contêiner descartável é removido após a saída do comando por padrão;
`autoRemove: false` mantém seu estado parado para inspeção. O objeto de opções
também aceita nomes, portas, volumes, redes, labels e entrypoints.
Use o builder fluente abaixo para serviços de longa duração e limites de recursos.

## Configuração de Contêineres {#container-configuration}

### Trabalhando com Contêineres Existentes {#working-with-existing-containers}

```typescript
// Connect to a running container
const existing = $.docker('web-server');

// Execute commands
await existing`ps aux`;
for await (const line of existing`tail -f /var/log/nginx/access.log`) {
  console.log(line);
}

// With a specific user
const asRoot = $.docker({
  container: 'database',
  user: 'root'
});
```

### Executando em um contêiner que já existe {#running-in-a-container-that-already-exists}

`$.docker({ container })` executa `docker exec`, portanto as montagens, a rede
e o tempo de vida do contêiner são os que ele já possui. Nesse modo, `volumes` é
recusado em vez de ignorado: montagens são fixadas quando um contêiner é criado,
e aceitá-las silenciosamente faria o comando rodar contra um sistema de arquivos que o
chamador acreditava estar em outro lugar. Informe `image` (ou `runMode: 'run'`)
para criar um contêiner com essas montagens.

`Privileged` e `defaultEnv` da engine aplicam-se em ambos os modos. Antes, eles
chegavam a `exec` e não a `run`, então uma mesma configuração de target significava duas
coisas diferentes dependendo de um modo que ninguém escolheu explicitamente.

### Criando Novos Contêineres {#creating-new-containers}

A forma simples `$.docker({ image, ... })` executa um comando anexado (attached). Ela
repassa `image`, `container` (nome), `volumes`, `workdir`, `user`, `env`,
`ports`, `network`, `platform`, `pull`, `labels`, `entrypoint` e
`privileged`. Para um serviço gerenciado de forma independente, use o builder fluente
retornado por `$.docker()` sem argumentos:

```typescript
// Create a named container from an image
const newContainer = $.docker()
  .ephemeral('ubuntu:22.04')
  .name('temp-ubuntu')
  .command(['sleep', '3600']);

await newContainer.start();

// With environment variables
const withEnv = $.docker()
  .ephemeral('postgres:15')
  .name('test-db')
  .env({
    POSTGRES_USER: 'admin',
    POSTGRES_PASSWORD: 'secret',
    POSTGRES_DB: 'testdb'
  });

await withEnv.start();

// With port mapping (host:container)
const webApp = $.docker()
  .ephemeral('nginx:alpine')
  .name('web')
  .port(8080, 80)
  .port(8443, 443);

await webApp.start();
```

`.start()` executa `docker run -d` com tudo o que foi configurado até então; em seguida, o
mesmo builder pode usar `.exec()` para executar comandos no contêiner em execução, `.stop()`,
`.restart()` ou `.remove()`. Nada é executado até que você chame um desses métodos —
as chamadas acima apenas montam a configuração.

## Cancelamento e propriedade {#cancellation-and-ownership}

O seguinte contrato de propriedade e reconciliação está disponível no Xec 0.13.0. Ele não é fornecido pelo pacote mais antigo 0.12.0.

O modo run cria o contêiner primeiro, obtém seu ID imutável completo e, em seguida,
inicia-o com stdout/stderr anexados. O handle de processo comum expõe
essa identidade como `handle.resource` (`type: 'docker-container'`, `id`).
`handle.pid` ainda identifica a CLI local do Docker, não um processo do contêiner.

Timeout, `AbortSignal`, `handle.kill()` e o descarte do adaptador aguardam tanto
o transporte local quanto o contêiner próprio terminarem. O Xec verifica o estado do
Docker, solicita uma parada limitada para um contêiner ainda em execução e confirma
sua saída antes de retornar. A parada usa o sinal solicitado (SIGTERM por
padrão), com um segundo antes que o Docker escale; SIGKILL não tem período de carência.
A limpeza compartilha um único orçamento `managementTimeout` (60 segundos por padrão, também
usado quando prazos comuns de gerenciamento estão desabilitados). Uma falha ao observar o estado,
parar ou remover permanece como erro, inclusive com `nothrow`.
Um timeout de comando só se torna código de saída 124 após essa confirmação.

`autoRemove: false` mantém um contêiner parado. Um contêiner não iniciado é
removido quando a admissão foi interrompida, para que um início pendente não escape do
cancelamento. Um `create` não confirmado nunca autoriza um início; seu erro
informa se o recurso próprio não iniciado foi reconciliado e removido,
ou se a limpeza permanece não confirmada. Um nome substituído concorrentemente nunca é alvo de limpeza.

A label reservada `sh.xec.execution` recebe um UUID de operação exclusivo
antes do create e não pode ser fornecida pelas opções do usuário. Se a resposta do create
for perdida, o Xec reconcilia essa label dentro do prazo de gerenciamento,
verifica o ID completo e a label, e remove apenas um contêiner próprio ainda não iniciado.
Observações de inventário vazio não provam que uma solicitação pendente nunca
possa ser concluída. Um daemon indisponível, identidade ambígua, recurso inesperado
em execução ou prazo esgotado retornam incerteza explícita com
a label necessária para inspeção posterior; nenhum recurso vizinho é adotado.

O modo exec atua sobre um contêiner existente cujo tempo de vida não pertence ao Xec.
Parar seu transporte local **não** prova que o comando remoto foi
interrompido, e o Xec nunca para o contêiner inteiro em um cancelamento de exec.
Para um job que exija cancelamento confirmado, use um contêiner próprio em modo run
com o acesso necessário de rede ou volume em vez de um wrapper de shell em um
serviço de longa duração. SSH e Kubernetes mantêm seus próprios contratos de transporte;
eles não adquirem a garantia de propriedade do Docker.

### Propriedade durável {#durable-ownership}

Persista a intenção da operação antes da execução. Defina `operationId` com seu UUID e
`retry: { maxRetries: 0 }`. `onResource(resource, signal)` é aguardado antes do create
com a identidade do daemon e novamente antes do start com o ID completo do contêiner. Persista
cada valor no mesmo journal. A rejeição do callback impede o próximo efeito;
o sinal fornecido a ele impõe o prazo limite do comando.

`ExecutionResource` contém apenas `type`, `operationId`, `daemonId` e `id` opcional.
Use `assertExecutionResource` para validar valores persistidos.
`inspectExecution(resource)` é somente leitura. `terminateExecution(resource)` para
e remove apenas o recurso próprio verificado. Ambos verificam o ID nativo do daemon;
um contexto alterado ou daemon inacessível não pode provar ausência. Um create
não confirmado sem ID completo permanece desconhecido mesmo quando um inventário estiver vazio.

`ExecutionOutcomeUnknownError` carrega `code: 'EXECUTION_OUTCOME_UNKNOWN'`,
`kind: 'outcome-unknown'` e evidência tipada do recurso. Mantenha a barreira de ciclo de vida
da operação até a reconciliação. Um retorno comum do modo run confirma
a limpeza; com `autoRemove: true` o ID completo registrado está ausente, sem outra
requisição de inspeção.

Um ID de operação identifica uma única tentativa. Admissão e repetição idempotente pertencem
ao journal durável do chamador, não a um cache em memória. Tentativas automáticas com
um ID de operação explícito são recusadas; outra tentativa requer um novo ID e um
resultado anterior confirmado. O exec dentro de um contêiner existente não pode fornecer
esse contrato de propriedade.

Para um job restrito, use um ID de imagem local imutável, `pull: 'never'` e
`resources: { cpus: 0.5, memoryBytes: 268435456, pidsLimit: 32 }`. Essas configurações
são aplicadas pelo adaptador run comum, sem um comando Docker separado.

## Gerenciamento de Volumes {#volume-management}

### Montando Volumes {#mounting-volumes}

```typescript
// Bind mount
const withBindMount = $.docker()
  .ephemeral('node:18')
  .volume('/local/path', '/container/path')
  .volume('/host/data', '/data', 'ro'); // read-only

// Named volume
const withNamedVolume = $.docker()
  .ephemeral('mysql:8')
  .volumes([
    'mysql-data:/var/lib/mysql',
    'mysql-config:/etc/mysql/conf.d'
  ]);
```

### Operações de Volume {#volume-operations}

```typescript
// Copy files to/from a container, via $.transfer's docker:// URLs
await $.transfer.copy('/local/config.json', 'docker://app:/app/config.json');
await $.transfer.copy('docker://app:/app/logs', '/local/backup/logs', { recursive: true });

// Create a named volume
await $.docker().volume('app-data').create();

// Check it exists / inspect it
const exists = await $.docker().volume('app-data').exists();
const info = await $.docker().volume('app-data').inspect();

// Remove a volume
await $.docker().volume('old-data').remove();
```

## Configuração de Rede {#network-configuration}

### Modos de Rede {#network-modes}

```typescript
// Host network
const hostNetwork = $.docker().ephemeral('nginx').network('host');

// Custom network
const customNetwork = $.docker().ephemeral('api').network('my-app-network');

// No network
const isolated = $.docker().ephemeral('tool').network('none');
```

### Gerenciamento de Rede {#network-management}

```typescript
// Create a network
await $.docker().network('app-network').create({
  driver: 'bridge',
  subnet: '172.20.0.0/16',
  gateway: '172.20.0.1'
});

// Connect a running container to it
await $.docker().network('app-network').connect('web', {
  alias: ['web-service']
});

// Disconnect
await $.docker().network('app-network').disconnect('web');
```

## Integração com Docker Compose {#docker-compose-integration}

### Trabalhando com Projetos Compose {#working-with-compose-projects}

```typescript
// $.docker() with no arguments returns the fluent API; .compose(file?) from there
const compose = $.docker().compose('docker-compose.yml').withProject('myapp');

// Start services
await compose.up(/* detached */ true, /* build */ true);

// Execute a command in a service
await compose.exec('web', 'npm run migrate');

// View logs
const webLogs = await compose.logs('web', /* follow */ false, /* tail */ 100);

// Stop services
await compose.down(/* removeVolumes */ true);
```

### Operações do Compose {#compose-operations}

```typescript
const compose = $.docker().compose('docker-compose.yml');

// Restart a service
await compose.restart('web');

// List running services
const running = await compose.ps();

// Build one or more services
await compose.build('web');
```

Atualmente não há sub-target `.scale(...)` nem `.service(name)` na API fluente do
compose — escale passando `--scale` por um comando bruto se
precisar (`` $.docker().run`compose -f docker-compose.yml up -d --scale worker=3` ``),
e acesse um serviço individual da mesma forma que acessaria qualquer contêiner, com
`$.docker('<compose-project>_web_1')` ou `$.docker().container(name)` assim que
souber o nome do contêiner atribuído pelo Compose.

## Ciclo de Vida do Contêiner {#container-lifecycle}

### Gerenciamento de Ciclo de Vida {#lifecycle-management}

```typescript
const container = $.docker().ephemeral('app:latest').name('my-app');

// Start container
await container.start();

// Check status
const status = await container.status();
console.log(status.running, status.healthy);

// Restart
await container.restart();

// Remove
await container.remove();
```

Não há `.pause()`/`.unpause()` no builder fluente — pause um contêiner
com um comando simples se precisar: `` $.docker().run`pause my-app` ``.

### Desligamento gracioso {#graceful-shutdown}

`DockerAdapter.stopContainer(nameOrId, timeoutSeconds)` e
`DockerContainer.stop(timeoutSeconds)` aceitam um intervalo de carência inteiro opcional
de 0 a 600 segundos. Zero solicita que o Docker pare imediatamente. Omiti-lo preserva
o padrão configurado no Docker. O adaptador soma um intervalo de carência explícito ao seu
`managementTimeout` (milissegundos, padrão 60.000), de modo que seu próprio prazo de requisição
não interrompa o intervalo de desligamento solicitado. Um chamador RPC deve permitir
tempo suficiente para ambos os intervalos e a sobrecarga de transporte.
Um `managementTimeout: 0` configurado explicitamente mantém o prazo da requisição
desabilitado; ele não desabilita o intervalo de carência do próprio Docker.

`removeContainer(nameOrId, false, { graceful: true, stopTimeoutSeconds })` usa o
mesmo contrato de parada antes de remover a identidade imutável observada do contêiner.
Uma falha de transporte permanece um resultado não confirmado: inspecione o estado antes de tentar novamente.
Parar é uma operação nativa de ciclo de vida; ela não altera o estado desejado de um
controlador externo. Um controlador como o Omnitron pode iniciar o contêiner
novamente enquanto sua stack permanecer declarada em execução.

### Health Checks {#health-checks}

```typescript
const healthy = $.docker()
  .ephemeral('app')
  .name('app')
  .healthcheck(['CMD', 'curl', '-f', 'http://localhost/health'], {
    interval: '30s',
    timeout: '3s',
    retries: 3,
    startPeriod: '40s'
  });

await healthy.start();

// Wait for the container to be running and, since a healthcheck is
// configured, for it to report healthy
await healthy.waitForReady(60000);

// Check status directly
const status = await healthy.status();
if (!status.healthy) {
  console.error('Container unhealthy');
}
```

## Gerenciamento de Imagens {#image-management}

### Construindo Imagens {#building-images}

```typescript
// Build from a Dockerfile
await $.docker()
  .build('./app', 'myapp:latest')
  .dockerfile('Dockerfile')
  .buildArg('NODE_VERSION', '18')
  .buildArg('ENV', 'production')
  .execute();

// Multi-stage build, targeting a specific stage
await $.docker()
  .build('.', 'app:prod')
  .dockerfile('Dockerfile.multi')
  .target('production')
  .execute();

// Control Docker's own build-progress output format
await $.docker()
  .build('.', 'app:dev')
  .progress('plain')
  .execute();
```

`.execute()` executa o build e resolve para a tag que foi construída. Não há
callback de progresso por camada — `.progress()` apenas seleciona qual dos
estilos de saída do próprio Docker (`auto`, `plain`, `tty`) será exibido durante o build.

### Operações de Imagem {#image-operations}

```typescript
// Pull an image
await $.docker().pull('node:18-alpine');

// Tag and push, as plain docker commands — there's no dedicated wrapper
await $.docker().run`tag app:latest app:v1.0.0`;
await $.docker().run`push myregistry.com/app:latest`;

// Remove an image
await $.docker().rmi('old-app:v0.9.0');

// List images
const images = await $.docker().images();
```

## Logs {#logging}

```typescript
const container = $.docker().ephemeral('app').name('app');
await container.start();

// One-shot log retrieval
const logs = await container.logs({ tail: 50, timestamps: true });
console.log(logs);
```

`.logs({ follow: true })` no builder fluente ainda aguarda toda a
invocação de `docker logs -f`, que nunca termina por conta própria — ele não é uma
boa opção para acompanhamento contínuo. Para fazer streaming de logs conforme chegam, execute o comando
diretamente e deixe o próprio streaming do Xec cuidar disso:

```typescript
const container_name = 'app';
for await (const line of $`docker logs -f ${container_name}`) {
  console.log('LOG:', line);
}
```

Para estatísticas, também não há uma API dedicada de stats — execute `docker stats`
da mesma forma:

```typescript
const container_name = 'app';
const stats = await $`docker stats --no-stream --format '{{json .}}' ${container_name}`.json();
console.log(stats);
```

## Opções Avançadas de Contêiner {#advanced-container-options}

O builder efêmero cobre a maior parte do que `docker run` expõe: limites de
recursos, política de reinício e um conjunto de flags relevantes para segurança.

```typescript
const configured = $.docker()
  .ephemeral('app')
  .memory('512m')
  .cpus('0.5')
  .restartPolicy('unless-stopped')
  .privileged(false)
  .capAdd(['NET_ADMIN'])
  .capDrop(['ALL'])
  .labels({
    'com.example.app': 'web',
    'com.example.version': '1.0.0'
  });
```

Consulte contêineres por label com um comando simples — não há builder de filtro
do lado do Xec: `` $.docker().run`ps --filter label=com.example.app=web` ``.

## Tratamento de Erros {#error-handling}

Falhas do Docker lançam `DockerError` (um `container`, `operation` e
`originalError`) ou, para um comando simples direcionado a `container`, `CommandError`
— ambos estendem `ExecutionError` e carregam um `kind` para você ramificar a lógica em vez de
analisar a mensagem:

```typescript
import { $, ExecutionError } from '@xec-sh/core';

const container = $.docker('app');

try {
  await container`command`;
} catch (error) {
  if (error instanceof ExecutionError) {
    if (error.kind === 'not-found') {
      console.error('Container does not exist');
    } else if (error.kind === 'connection-refused') {
      console.error('Docker daemon not accessible');
    }
  }
}
```

## Detalhes de Implementação {#implementation-details}

O adaptador Docker é implementado entre:
- `packages/core/src/adapters/docker/index.ts` — implementação principal do adaptador, além de auxiliares de baixo nível para compose/build
- `packages/core/src/adapters/docker/docker-fluent-api/` — a API fluente mostrada nesta página (`ephemeral()`, `container()`, `build()`, `compose()`, `network()`, `volume()`, `swarm()`)
- `packages/core/src/adapters/docker/docker-api.ts` — `DockerContainer`, um wrapper de ciclo de vida de nível mais baixo usado internamente

## Veja Também {#see-also}

- [Adaptador SSH](/pt-br/docs/core/execution-engine/adapters/ssh-adapter)
- [Adaptador Kubernetes](/pt-br/docs/core/execution-engine/adapters/k8s-adapter)
- [Streaming](/pt-br/docs/core/execution-engine/features/streaming)
