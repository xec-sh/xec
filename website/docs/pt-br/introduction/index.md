---
sidebar_position: 1
title: "Introdução"
description: "Escolha a CLI do Xec, a API de execução em TypeScript, tarefas ou orquestração para o seu fluxo de trabalho"
slug: "/pt-br/docs/introduction"
locale: "pt-br"
canonicalId: "introduction/index"
canonicalSha256: "64b1c64f01a4ff86"
---

# Xec {#universal-command-execution-for-the-modern-stack}

O Xec transforma comandos operacionais em fluxos de trabalho reutilizáveis em TypeScript. Execute uma verificação local, inspecione vários hosts SSH, execute comandos dentro de um contêiner ou dê a um projeto a sua própria CLI. A mesma API de execução transporta saída, código de saída e erros entre esses alvos; o shell, as permissões e as ferramentas instaladas no alvo continuam sendo determinantes.

## Escolha um ponto de entrada {#choose-an-entry-point}

| Sua tarefa | Use | Por quê |
| --- | --- | --- |
| Executar um comando em um host, contêiner ou pod | [Comandos nativos da CLI](../commands/overview.md) | Selecione um alvo sem escrever um programa. |
| Combinar comandos com parsing, condições ou limpeza | [Scripts TypeScript](./quick-start.md) | Use fluxo de controle normal e resultados de execução tipados. |
| Executar comandos dentro de uma aplicação existente | [`@xec-sh/core`](../core/execution-engine/overview.md) | Importe a biblioteca sem adotar a CLI. |
| Dar a um repositório ações nomeadas e repetíveis | [Tarefas YAML](../configuration/tasks/overview.md) | Mantenha os comandos e seus parâmetros na configuração do projeto. |
| Oferecer opções, ajuda e uma interface intencional para operadores | [Comandos dinâmicos de projeto](../commands/custom/creating-commands.md) | Registre comandos em `.xec/commands/`. |
| Coordenar um grafo de dependências, matriz ou release | [Ops](./ecosystem.md) | Componha o motor de execução por meio da API de orquestração responsável. |
| Construir uma aplicação de terminal | [Kit](../kit/index.md) | Reutilize prompts, barras de progresso, formatação e interação por teclado. |

Essas são camadas componíveis. Um comando de projeto pode chamar um pipeline do Ops, cujas etapas usam o Core. Uma tarefa pode invocar uma ferramenta de build existente do pacote. Você não precisa de uma implementação separada para o terminal, a CI e um agente de IA.

## Comece com uma operação observável {#your-first-script}

Em um projeto com `@xec-sh/core` instalado, este script ESM reporta a revisão Git atual e as alterações não confirmadas:

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
const changes = await $`git status --short`.text();
console.log({ revision, changes });
```

Execute um arquivo TypeScript com `xec run inspect.ts`, ou importe o Core em uma aplicação TypeScript existente. O [guia de início rápido](./quick-start.md) apresenta a sequência completa de instalação, arquivos e comandos.

## Selecione onde um comando executa {#execution-engine}

```typescript
import { $ } from '@xec-sh/core';

const localVersion = await $`node --version`.text();
console.log(localVersion);

// Requires an existing SSH host with a configured credential and trusted key.
const host = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await host`node --version`.text());
} finally {
  await $.dispose();
}
```

A execução via Docker ocorre dentro de um contêiner; a execução via Kubernetes ocorre dentro de um pod. Comandos como `kubectl rollout` normalmente são executados na máquina do operador com suas credenciais do cluster, e não dentro de um pod da aplicação. Consulte [alvos](../configuration/targets/overview.md) para entender esses limites.

## O que o Xec controla {#-architecture}

O Xec controla a construção de comandos, os adaptadores de alvo e os mecanismos de fluxo de trabalho que você escolher usar. Ele não infere a política de implantação de uma aplicação a partir de comandos shell. Um comando bem-sucedido, por si só, não comprova que um serviço está pronto, que um backup é restaurável ou que um rollout pode ser revertido.

Mantenha a responsabilidade no componente correto:

- O Turbo ou outra ferramenta de build pode controlar o grafo de dependências de pacotes e o cache de build.
- O Omnitron ou um gerenciador de serviços pode controlar o ciclo de vida de aplicações de longa duração.
- Um sistema de provisionamento pode controlar o estado desejado da infraestrutura.
- O Xec pode orquestrar essas ferramentas e tornar seus resultados visíveis por meio de uma única interface de projeto.

Para uma alteração crítica, defina seu alvo, o estado prévio esperado, a verificação de aceitação e o comportamento de recuperação no fluxo de trabalho. Reconcilie um resultado remoto incerto antes de repetir o efeito. Tipos TypeScript e argumentos escapados ajudam, mas não substituem autorização nem verificação de estado.

## Leia a documentação por objetivo {#-next-steps}

- [Instalação](./installation.md) e [início rápido](./quick-start.md): execute um primeiro projeto.
- [Conceitos principais](./core-concepts.md): entenda execução, alvos e resultados.
- [Quando usar o Xec](./when-to-use.md): selecione a camada e os limites apropriados.
- [Projetar um fluxo de trabalho de projeto](../guides/automation/workflow-design.md): evolua de um script para uma interface de projeto.
- [Ecossistema de pacotes](./ecosystem.md): escolha as APIs de que sua aplicação precisa.
