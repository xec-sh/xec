---
title: "Conceitos Fundamentais"
description: "Entenda comandos, alvos, resultados e limites de orquestração"
slug: "/pt-br/docs/introduction/core-concepts"
locale: "pt-br"
canonicalId: "introduction/core-concepts"
canonicalSha256: "ddb9962158af8204"
---

# Conceitos Fundamentais {#core-concepts}

Quatro conceitos conectam as camadas do Xec: um contexto de execução escolhe um
alvo, um comando descreve o trabalho, um resultado descreve o desfecho observado
e um fluxo de trabalho decide o que fazer em seguida.

## Contextos de execução e comandos {#execution-engine}

`$` de `@xec-sh/core` é o contexto de execução padrão. Chamá-lo como uma
tagged template retorna uma `ProcessPromise`; aguardá-la com `await` executa o
comando e produz um resultado de execução.

```typescript
import { $ } from '@xec-sh/core';

const file = 'report with spaces.txt';
const pending = $`git status --short -- ${file}`.timeout(5_000);
const result = await pending;
console.log(result.stdout, result.exitCode);
```

Valores interpolados são escapados para o shell selecionado. Mantenha o comando
literal confiável. O escape não pode autorizar uma operação, validar um caminho
ou impedir que um valor se torne uma opção do programa de destino; use o
delimitador `--` do programa quando apropriado.

Métodos como `.cd()`, `.env()` e `.timeout()` configuram a execução. Eles não
instalam ferramentas nem copiam arquivos para uma máquina remota.

## Alvos e adaptadores {#targets}

Um adaptador implementa a execução para um ambiente:

| Alvo | Onde o comando executa | Pré-requisitos |
| --- | --- | --- |
| Local | O host da CLI/aplicação | Executável e permissões locais adequadas |
| SSH | Um host remoto | Conexão, credenciais e verificação de chave de host |
| Docker | Dentro de um contêiner existente ou efêmero explicitamente solicitado | Daemon/CLI do Docker e contêiner ou imagem |
| Kubernetes | Dentro de um pod | `kubectl`, contexto do cluster e permissões do pod |

```typescript
import { $ } from '@xec-sh/core';

const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await server`node --version`.text());
} finally {
  await $.dispose();
}
```

O SSH usa `username` na API programática. Definições de host em YAML usam
`user`. Um nome de contêiner Docker não é um host Docker, e um nome de pod
Kubernetes não é um contexto de cluster. Comandos e caminhos do sistema de
arquivos pertencem ao alvo selecionado.

## Configuração do projeto {#configuration-system}

A configuração atribui nomes de projeto estáveis a alvos e tarefas:

```yaml
version: "1.0"
name: example

targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      hostKeyChecking: strict

tasks:
  runtime-version:
    description: Inspect Node.js on the build host
    target: hosts.build
    command: node --version

profiles:
  staging:
    targets:
      hosts:
        build:
          host: staging-build.example.com
```

Execute `xec run runtime-version` ou selecione o perfil com
`XEC_PROFILE=staging xec run runtime-version` em um shell POSIX. Perfis mesclam
a configuração; eles não são escopos de permissão separados.

Padrões de execução pertencem a `targets.defaults`, não a uma chave de nível
superior `defaults`. Consulte a
[referência de configuração](../configuration/config-file.md) para precedência e
a [referência de tarefas](../configuration/tasks/overview.md) para limitações
publicadas do executor.

## Resultados e erros {#error-handling}

Um comando bem-sucedido fornece `stdout`, `stderr`, `exitCode` e `ok`. Comandos
normalmente rejeitam em caso de falha. Para inspecionar uma saída esperada com
código diferente de zero:

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node -e "process.exit(3)"`.nothrow();
console.log({ ok: result.ok, exitCode: result.exitCode });
```

`.text()` retorna `stdout` sem espaços nas extremidades; `.json()` faz o parse
de `stdout` como JSON. Use o resultado completo quando espaços em branco ou
`stderr` separado forem importantes.

Um timeout local ou uma conexão de rede fechada não comprova se um efeito
remoto foi concluído. Trate essa incerteza separadamente de uma falha conhecida
do comando. Repetir uma observação somente leitura e repetir uma migração de
banco de dados são políticas diferentes.

A API de tarefas também informa um valor explícito de sucesso:

```typescript
import { tasks } from '@xec-sh/ops';

const result = await tasks.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project check failed');
}
```

Aqui `check` deve estar definido pelo projeto. Aguardar `tasks.run()` por si só
não afirma sucesso: falhas de execução podem ser retornadas no resultado.

## Sequências, streams e concorrência {#parallel-execution}

Expressões `await` separadas estabelecem ordem:

```typescript
import { $ } from '@xec-sh/core';

await $`npm run build`;
await $`npm test`;
```

Um pipe conecta a saída à entrada de outro comando; ele não é uma aresta de
dependência para comandos de build não relacionados. Use concorrência limitada
para trabalhos independentes:

```typescript
import { $ } from '@xec-sh/core';

const results = await $.parallel.all([
  $`node --version`,
  $`git --version`,
], { maxConcurrency: 2 });
console.log(results.map(result => result.stdout.trim()));
```

Para streaming, limites de saída e contrapressão, consulte o
[guia do motor de execução](../core/execution-engine/overview.md). Fazer streaming
da saída não implica que todo limite de buffer esteja desativado.

## Propriedade de recursos {#connection-pooling}

Reutilize um motor configurado durante a operação da qual ele é dono. Feche
suas conexões e recursos em `finally` quando a operação terminar. Não descarte
um motor compartilhado a partir de um auxiliar enquanto outros chamadores ainda
o estiverem utilizando.

O cancelamento precisa desfazer a limpeza da própria operação. Preserve uma
falha ou desfecho desconhecido quando a limpeza não puder ser confirmada; um
cliente cancelado não é prova de que um comando remoto parou.

## Escolha a camada de fluxo de trabalho {#architecture-overview}

- **Core** incorpora a execução de comandos em uma aplicação existente.
- **Scripts** expressam fluxo de dados, validação e limpeza com TypeScript.
- **Tarefas YAML** nomeiam comandos de projeto simples e etapas ordenadas ou
  paralelas.
- **Comandos dinâmicos** expõem uma CLI do projeto com argumentos, opções e ajuda.
- **Pipelines/fluxos de trabalho/lançamentos do Ops** gerenciam seus respectivos
  contratos de orquestração.
- **Kit** fornece a interface de terminal compartilhada.

Os globais injetados pela CLI são conveniências para scripts executados via Xec.
Eles não são globais ambientes em um programa que apenas importa o Core. A
interpolação de tarefas YAML também é distinta do escape de argumentos em
tagged templates.

## Veja também {#see-also}

- [Arquitetura](./architecture.md): implementação e responsabilidades dos pacotes.
- [Quando usar o Xec](./when-to-use.md): escolhendo um ponto de entrada.
- [Scripts portáteis](./portable-scripts.md): limites de runtime e shell.
- [Tarefas](../configuration/tasks/overview.md): comportamento suportado na 0.13.0.
