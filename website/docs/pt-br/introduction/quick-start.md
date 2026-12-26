---
sidebar_position: 2
sidebar_label: "Início Rápido"
title: "Início Rápido"
description: "Execute um script, defina uma tarefa, inspecione a configuração e selecione um alvo"
slug: "/pt-br/docs/introduction/quick-start"
locale: "pt-br"
canonicalId: "introduction/quick-start"
canonicalSha256: "1afbd2f5f3c82993"
---

# Início Rápido {#quick-start}

Use o Node.js 22.18.0 ou posterior. Para um único comando existente, instale o Xec e vá direto para [o exemplo de tarefa](#project-configuration). O script abaixo mostra como ler um argumento e processar a saída de um comando.

## Instale no seu projeto {#installation}

Configure o [registro do projeto](./installation.md#project-installation) para npm ou pnpm 12. Instalações públicas não precisam de token. Execute os comandos npm no diretório que contém o `package.json`.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
```

Faça commit das configurações de registro do projeto, do manifesto e do lockfile. Os exemplos abaixo usam `npx xec` para executar a CLI local. Com pnpm, use `pnpm exec xec`.

## Execute um script {#execute-a-script}

Crie `inspect.ts`:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const label = args[0] ?? 'local';
const version = await $`node --version`.text();
console.log({ label, version });
```

```bash
npx xec run inspect.ts workstation
```

O Xec fornece `$`, `args` e outros globais de script documentados. A referência de tipos ajuda um editor a entendê-los; ela não inicia o Xec. Se você executar código dentro de uma aplicação existente, importe `$` explicitamente de `@xec-sh/core`.

Use TypeScript quando um fluxo de trabalho precisar de análise de dados, entradas tipadas, ramificação ou `try`/`finally`. Um arquivo carregado pelo Xec é executado com os privilégios do processo da CLI; ele não é isolado em sandbox.

## Dê um nome ao trabalho repetido {#project-configuration}

Crie `.xec/config.yaml`:

```yaml
version: "1.0"
name: first-xec-project

tasks:
  check-node:
    description: Report the local Node.js version
    command: node --version

  greet:
    description: Greet a named operator
    params:
      - name: name
        type: string
        default: engineer
    env:
      GREETING: "Hello, ${params.name}"
    command: node -e "console.log(process.env.GREETING)"

  check:
    description: Run the project checks in order
    steps:
      - name: Node version
        task: check-node
      - name: Greeting
        task: greet
```

```bash
npx xec inspect tasks
npx xec inspect tasks check --explain
npx xec run check
npx xec run greet -p name=Ada
```

`check-node`, `greet` e `check` pertencem a este projeto. `xec run` é o comando integrado que os executa. A saudação trafega por uma variável de ambiente em vez de se tornar parte de um comando de shell. O Xec 0.13.10 também passa substituições de comando YAML suportadas pelo escape de argumentos do Core. Mantenha a configuração escrita confiável: seus comandos literais e scripts são código executável.

## Selecione um alvo {#working-with-different-environments}

Para um servidor SSH existente, estenda a mesma configuração com:

```yaml
targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      hostKeyChecking: strict
```

Verifique e registre a chave de host do servidor por meio do seu procedimento de confiança SSH antes de usar o modo estrito. Em seguida, execute:

```bash
npx xec inspect targets
npx xec on hosts.build "node --version"
```

Para um contêiner Docker ou pod Kubernetes existente, os comandos integrados correspondentes são:

```bash
npx xec in containers.app "node --version"
npx xec in pods.api "node --version"
```

Esses dois últimos comandos exigem definições de alvo correspondentes e recursos em execução. O Xec não cria uma aplicação nem instala o Node em um alvo apenas porque seu nome aparece na linha de comando.

## Trate resultados explicitamente {#error-handling}

Em um script Xec:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const result = await $`node -e "process.exit(3)"`.nothrow();
if (!result.ok) {
  console.error(`The check exited with ${result.exitCode}`);
}
```

Comandos normalmente rejeitam em uma saída diferente de zero. `.nothrow()` permite inspecionar um resultado de comando concluído; falhas de transporte e conclusão remota incerta ainda exigem tratamento próprio. Não repita um comando que altera estado apenas porque o chamador perdeu sua resposta.

## Evolua a interface do projeto {#creating-custom-commands}

Escolha [comandos dinâmicos](../commands/custom/creating-commands.md) quando operadores precisarem de opções estruturadas, ajuda contextual ou confirmação. Mantenha a implementação em funções reutilizáveis e use [pipelines do Ops](../ops/pipeline.md) quando as etapas precisarem de um grafo de dependências explícito. Nenhum dos dois requer um executor de shell alternativo.

`--dry-run` é específico do comando selecionado. Na versão 0.13.10, pré-visualizações de script e tarefa não executam o programa. Configurações que exigem valores executáveis são recusadas durante a pré-visualização. Uma pré-visualização não pode comprovar conectividade, saúde do serviço ou o resultado final; consulte o [contrato de run](../commands/built-in/run.md).

## Veja também {#see-also}

- [Sua primeira automação](../guides/automation/first-automation.md) executa um teste de catálogo autônomo.
- [Projete um fluxo de trabalho de projeto](../guides/automation/workflow-design.md) adiciona uma verificação do Ops com uma opção tipada.
- [Conceitos fundamentais](./core-concepts.md): execução, alvos e propriedade.
- [Configuração](../configuration/overview.md): arquivos, perfis e variáveis.
- [Tarefas](../configuration/tasks/overview.md): comportamento suportado de tarefas e limites.
- [Referência de `run`](../commands/built-in/run.md): argumentos e modos de execução.
