---
title: "Projete um fluxo de trabalho de projeto"
description: "Escolha uma tarefa ou comando, verifique um site gerado com o Ops e reutilize o grafo de build do workspace."
slug: "/pt-br/docs/guides/automation/workflow-design"
locale: "pt-br"
canonicalId: "guides/automation/workflow-design"
canonicalSha256: "3848dddc093ddd44"
source_files:
  - packages/ops/src/site.ts
  - .xec/commands/docs.ts
  - .xec/tests/first-automation.test.js
---

# Projete um fluxo de trabalho de projeto {#design-a-project-workflow}

Comece pelo resultado que o desenvolvedor precisa. Para a [verificação de catálogo](./first-automation.md), um teste e uma tarefa são suficientes. Quando uma loja cresce e se torna um workspace, mantenha `xec run check` como ponto de entrada e deixe as ferramentas do workspace decidirem quais pacotes testar.

## Escolha um ponto de entrada {#choose-an-entry-point}

| O que o projeto precisa | Onde pertence |
| --- | --- |
| Um comando nomeado com prazo limite | Uma tarefa em [`.xec/config.yaml`](../../configuration/overview.md) |
| Um processo filho dentro de uma aplicação ou teste existente | [`@xec-sh/core`](../../core/execution-engine/overview.md) |
| TypeScript que calcula a próxima ação a partir de um resultado | Um script executado com [`xec run`](../../commands/built-in/run.md) |
| Opções e ajuda específicas do projeto | Um [comando personalizado](../../commands/custom/creating-commands.md) em `.xec/commands/` |
| Várias operações com dependências explícitas | Um [pipeline](../../ops/pipeline.md) ou [fluxo de trabalho](../../ops/workflow.md) |
| Entrada no terminal e exibições de progresso | [`@xec-sh/kit`](../../kit/index.md) |
| Publicação e recuperação de pacotes | O [fluxo de trabalho de release](../../ops/release.md) |

Escolha um ponto de entrada para cada trabalho. Se uma tarefa puder chamar a ferramenta diretamente, um script que apenas encaminha os argumentos adiciona mais um lugar para manter.

## Dê a uma operação existente um comando de projeto {#give-an-existing-operation-a-project-command}

Suponha que a loja publique um guia de produtos. Editores visualizam um build local, e a CI verifica um diretório de saída diferente. O projeto fornece seu domínio, arquivos obrigatórios e seções documentadas. O [verificador de sites do Ops](../../ops/index.md#modules) compartilhado já sabe como analisar HTML e seguir links locais.

Com o [registro do projeto](../../introduction/installation.md#project-installation) configurado, adicione `@xec-sh/ops@0.13.10` como uma dependência de desenvolvimento exata. Mantenha `@xec-sh/cli` na mesma versão. Declare `commander` para a importação de tipos se você fizer verificação de tipos nos comandos do projeto. Salve isso como `.xec/commands/check-site.ts`.

```typescript
import type { Command } from 'commander';
import { verifyStaticSite } from '@xec-sh/ops/site';

export function command(program: Command) {
  program
    .command('check-site')
    .description('Verify links and sections in the published guide')
    .requiredOption('--output <directory>', 'Directory containing the generated HTML')
    .allowExcessArguments(false)
    .action(({ output }: { output: string }) => {
      const { routes, anchors, links } = verifyStaticSite({
        output,
        origin: 'https://shop.example',
        baseline: [{ route: '/', anchors: ['prices'] }],
        requiredFiles: ['/guide.css'],
      });
      console.log(JSON.stringify({ pages: routes.length, anchors, links }));
    });
}
```

Para um pequeno ensaio, crie um `preview/guide.css` vazio e salve isto como `preview/index.html`.

```html
<!doctype html>
<link rel="stylesheet" href="/guide.css">
<h1 id="prices">Prices</h1>
<a href="#prices">Price guide</a>
```

```bash
pnpm exec xec check-site --help
pnpm exec xec check-site --output preview
```

Espere `{"pages":1,"anchors":1,"links":2}`. Altere apenas o link para `#missing`. O comando deve falhar e identificar essa referência. Restaure o link e então aponte `--output` para o build real. A linha de base conta as seções preservadas. A verificação de links cobre cada página renderizada, incluindo páginas novas. URLs absolutas em uma origem diferente são ignoradas. Mantenha a origem e as rotas obrigatórias no comando para que a mesma política seja aplicada na CI.

Registrar um comando não deve ter efeitos além de declarar sua interface. Leia entradas e realize verificações dentro da ação. Dessa forma `--help` funciona em um checkout limpo. Se um trabalho precisar de várias verificações fixas, chame o comando a partir de uma [tarefa](./ci-cd-pipelines.md#simple-build-pipeline) com `command: xec check-site --output build` após a etapa de build.

## Separe execução de destino {#separate-execution-from-destination}

A CLI executa um script TypeScript localmente. O alvo seleciona onde um comando Xec é executado. Uma leitura de arquivo local ainda usa o sistema de arquivos do host da CLI.

| Destino | Verifique antes de executar |
| --- | --- |
| Local | Diretório de trabalho, permissões e executáveis disponíveis |
| SSH | Identidade do host, credenciais e o caminho para as entradas remotas |
| Docker | Acesso ao daemon, conteúdo da imagem e arquivos montados |
| Kubernetes | Contexto, namespace, pod, contêiner e permissões |

Por exemplo, um teste em um contêiner precisa de uma cópia ou montagem do mesmo catálogo usado pela verificação local. Compare a revisão de entrada antes de investigar resultados de testes diferentes.

## Mantenha o grafo de build onde ele pertence {#keep-the-build-graph-where-it-belongs}

Suponha que a loja já use o Turbo. Seu `turbo.json` define `build` e `test`, incluindo quais testes precisam de dependências compiladas. Substitua a tarefa de projeto único em `.xec/config.yaml` por esta tarefa de workspace.

```yaml
version: '1.0'
tasks:
  check:
    description: Build and test the workspace
    command: pnpm exec turbo run build test
```

Instale primeiro a partir do lockfile. Desenvolvedores e CI então executam `pnpm exec xec run check`. O Turbo agenda o trabalho dos pacotes e reutiliza saídas com base em suas entradas declaradas. Mantenha scripts de pacote como `test` focados no pacote individual. Chamar a verificação raiz a partir do teste de um pacote iniciaria o grafo novamente.

## Matrizes e caches têm funções diferentes {#matrices-and-caches-have-different-jobs}

Uma matriz nomeia as combinações a testar. Uma linha rotulada `node: 24` precisa de um runner ou imagem que realmente forneça o Node 24. Faça a CI selecionar cada runtime e registrar `node --version` junto ao resultado.

Um cache de build restaura artefatos. Inclua entradas que alteram a saída, como a versão do compilador. Um resultado de processo em cache sozinho não consegue restaurar um diretório `dist/` ausente.

## Projete a falha antes da implantação {#design-failure-before-deployment}

1. Faça um teste falhar e verifique que a implantação nunca inicia.
2. Dê um limite ao trabalho concorrente. Aguarde trabalhos iniciados terminarem ou pararem antes de limpar seu diretório compartilhado.
3. Se um comando remoto atingir o tempo limite, inspecione o destino. A operação pode ter sido concluída após o encerramento da conexão.
4. Associe o artefato implantado à revisão avaliada antes de tentar novamente ou fazer rollback. Se não conseguir determinar qual revisão está ativa, pare e reporte o resultado incerto.
