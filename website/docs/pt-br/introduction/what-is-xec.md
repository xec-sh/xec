---
sidebar_position: 2
sidebar_label: "O que é o Xec?"
title: "O que é o Xec?"
description: "Um kit de ferramentas em TypeScript para execução de comandos, CLIs de projeto e fluxos de trabalho operacionais"
slug: "/pt-br/docs/introduction/what-is-xec"
locale: "pt-br"
canonicalId: "introduction/what-is-xec"
canonicalSha256: "a8a1ccc1dfe7f6da"
---

# O que é o Xec? {#what-is-xec}

O Xec é um kit de ferramentas em TypeScript para o trabalho ao redor de uma aplicação: scripts,
comandos de projeto, interfaces de terminal, orquestração e releases. Sua biblioteca Core
executa comandos localmente, via SSH, em contêineres Docker e em pods Kubernetes
por meio de uma única API.

## O problema que ele resolve {#the-problem-xec-solves}

Um fluxo de trabalho operacional muitas vezes começa como alguns comandos. Com o tempo ele ganha
parâmetros, múltiplos destinos, análise de saída, verificações e recuperação. Manter
fragmentos de shell separados, clientes SSH e implementações de CI torna o comportamento
difícil de revisar e reutilizar.

O Xec permite que esse fluxo viva em código comum e oferece a ele uma interface pública
de projeto. A mesma função pode servir a uma ação de linha de comando e a um chamador
automatizado, com um destino e resultado explícitos em vez de um procedimento exclusivo para agentes.

## Use o quanto o projeto precisar {#the-xec-solution}

| Camada | Responsabilidade |
| --- | --- |
| Biblioteca Core | Construir e executar comandos; expor saída e falhas. |
| Scripts da CLI | Executar automação em TypeScript sem uma etapa separada de compilação de scripts. |
| Configuração/tarefas | Nomear ambientes e ações repetíveis do projeto. |
| Comandos dinâmicos | Apresentar argumentos, ajuda e decisões para operadores. |
| Ops | Compor pipelines, fluxos de trabalho, implantação e operações de release. |
| Kit | Fornecer uma interface de terminal consistente. |

Um repositório exclusivamente local pode se beneficiar da interface de tarefas e dos scripts em
TypeScript do Xec. Múltiplos destinos remotos não são um pré-requisito. Por outro lado, uma
aplicação pode usar o Core sem adotar a configuração ou a CLI do Xec.

## O que a API compartilhada garante — e o que não garante {#core-concepts}

Templates de comando marcados (*tagged templates*) escapam os valores interpolados para o shell selecionado.
Os resultados de execução expõem o status de saída e a saída capturada. Os adaptadores de destino mantêm
a execução local, SSH, Docker e Kubernetes atrás de uma interface comum.

O destino ainda determina as ferramentas disponíveis, a sintaxe de shell, os caminhos e os direitos de
acesso. Os tipos não autorizam alterações de infraestrutura. Um código de saída por si só não
estabelece prontidão ou capacidade de recuperação da aplicação. Strings de shell carregadas
de YAML são texto executável confiável, e não a API de *tagged template*.

## Onde outras ferramentas se encaixam {#when-should-you-use-xec}

Use o Xec para orquestrar as ferramentas que já detêm o estado: uma ferramenta de build de pacotes
para o grafo de compilação, um sistema de provisionamento para a infraestrutura desejada e um
gerenciador de serviços como o Omnitron para processos de longa duração. O executor de tarefas do Xec
não é um agendador distribuído durável nem um supervisor de aplicações.

O [guia de casos de uso](./when-to-use.md) explica qual camada se encaixa em cada cenário.
O [início rápido](./quick-start.md) começa com um script local e uma configuração completa de
tarefas, sem pressupor infraestrutura de produção.

## Veja também {#see-also}

- [Início rápido](./quick-start.md).
- [Conceitos principais](./core-concepts.md).
- [Ecossistema de pacotes](./ecosystem.md).
- [Projetar um fluxo de trabalho de projeto](../guides/automation/workflow-design.md).
