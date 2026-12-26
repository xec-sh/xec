---
title: "Integração com GitHub Actions"
description: "Inicialize um projeto Xec travado em um runner do GitHub e chame a mesma tarefa de verificação usada localmente."
slug: "/pt-br/docs/recipes/integration/github-actions"
locale: "pt-br"
canonicalId: "recipes/integration/github-actions"
canonicalSha256: "e07200996bef6dec"
source_files:
  - .github/actions/setup-pnpm/action.yml
  - .github/actions/setup-pnpm/setup.mjs
  - .github/workflows/test.yml
  - .xec/commands/verify.ts
  - apps/xec/src/commands/run.ts
---

# Integração com GitHub Actions {#github-actions-integration}

## Problema {#problem}

Um teste adicionado ao comando local de um desenvolvedor pode desaparecer da CI se um
workflow mantiver uma segunda lista de verificações. Dê ao job um único ponto
de entrada do projeto e mantenha a configuração do runner no GitHub Actions.

## Solução {#solution}

Use um arquivo `.xec/config.yaml` versionado para as verificações e uma dependência
de desenvolvimento travada em `@xec-sh/cli`. Um pull request pode então exercitar o
mesmo código com acesso somente leitura ao repositório e sem credenciais de publicação.

## Exemplo Rápido {#quick-example}

Comece com a [tarefa `ci`](../../guides/automation/ci-cd-pipelines.md#simple-build-pipeline).
Após o checkout e uma instalação congelada, invoque-a em uma única etapa.

```yaml
- name: Verify the checkout
  run: pnpm exec xec run ci
```

`ci` é o nome da tarefa do projeto. Em um repositório com um comando de
verificação tipado, use sua interface declarada. Por exemplo, o repositório do
Xec usa `pnpm exec xec verify --ci` para suas verificações de automação.

## Receitas Completas de GitHub Actions {#complete-github-actions-recipes}

### Configuração da Action do Xec {#xec-action-setup}

A [action setup-pnpm](https://github.com/xec-sh/xec/tree/main/.github/actions/setup-pnpm)
executa com módulos integrados do Node antes que o Xec seja instalado. Ela lê a versão
exata de `packageManager` do `package.json` do projeto obtido no checkout e
exige uma entrada correspondente no primeiro documento de `pnpm-lock.yaml`. A
plataforma e a arquitetura do runner selecionam o arquivo `@pnpm/exe.*`. A
action faz o download anonimamente de `https://registry.omnitron.dev/`,
verifica o SHA-512 antes da extração e confere a versão do executável.

Execute `actions/setup-node` primeiro. Omita credenciais de registro e execute a
instalação congelada na etapa **seguinte** para que ela enxergue o novo `PATH` e a
configuração isolada do npm. Para dependências nativas no Linux, defina `node-gyp: 'true'`
em `with` para usar o shim e os cabeçalhos fornecidos com o runtime Node
selecionado. Outras plataformas ignoram essa opção.

O exemplo usa a action de um commit revisado do Xec. Você pode reutilizá-la
sem copiar nenhum script para o seu repositório. No próprio Xec os workflows
usam `./.github/actions/setup-pnpm` para testar a revisão obtida no checkout.
Configure o [acesso ao registro](../../introduction/installation.md#project-installation)
e faça commit do arquivo de lock antes de habilitar o workflow.

### Workflow Completo de CI/CD {#complete-cicd-workflow}

Salve como `.github/workflows/ci.yml` no projeto que contém a tarefa `ci`.
Este job cobre a validação. Mantenha a implantação em um job protegido que consuma
um artefato aceito do commit revisado.

```yaml
name: Verify project
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  verify:
    runs-on: ubuntu-24.04
    timeout-minutes: 20
    strategy:
      fail-fast: false
      matrix:
        node: ['22.23.4', '24.13.0']
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with:
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce
        with:
          node-version: ${{ matrix.node }}
          package-manager-cache: false
      - uses: xec-sh/xec/.github/actions/setup-pnpm@e35983cf7c5ac9a5758e99f61207b5c2121bbdf6
      - name: Install dependencies
        run: pnpm install --frozen-lockfile
      - name: Verify the checkout
        run: pnpm exec xec run ci
```

O exemplo fixa as revisões das actions. Revise essas referências fixadas e a matriz
do Node juntamente com alterações nos runtimes suportados pelo projeto.

### Scripts Xec para CI/CD {#xec-scripts-for-cicd}

Quando uma tarefa precisar de opções tipadas ou saída estruturada, registre um comando em
`.xec/commands/`. Deixe o comando gerenciar a validação de argumentos, a ordem das etapas,
os prazos limite e a propagação de falhas. Inspecione a ajuda gerada antes de usá-lo em um job.
Um comando de automação pode relatar um plano sem executá-lo se o projeto
implementar essa opção.

### Testes em Matriz {#matrix-testing}

Cada job da matriz instala o grafo travado em seu próprio runtime. Com
`fail-fast: false`, uma falha em uma versão mais antiga do Node ainda permite que o job da versão mais nova termine.
Inclua o runtime e a plataforma nos nomes dos artefatos. Mantenha um produtor
designado para o lote de release para que execuções separadas não possam publicar bytes concorrentes.

### Workflows Reutilizáveis {#reusable-workflows}

Compartilhe a configuração do runner por meio de `workflow_call` quando vários projetos usarem
o mesmo contrato. Mantenha o comando fixo e passe entradas restritas, como
as versões de runtime suportadas. Evite aceitar texto arbitrário de shell ou
encaminhar todos os segredos do chamador.

## Exemplos de Uso {#usage-examples}

Com o pnpm fixado já disponível, reproduza o job com falha da matriz
a partir de um checkout limpo na mesma versão do Node.

```bash
pnpm install --frozen-lockfile
pnpm exec xec run ci --dry-run
pnpm exec xec run ci
```

A pré-visualização ajuda a inspecionar a sequência. Apenas a invocação final executa as
verificações. Para este exemplo, `pnpm exec xec run ci:unit` isola os testes.

## Melhores Práticas {#best-practices}

Mantenha a publicação privilegiada separada dos pull requests. Se a publicação
exigir um `push` bem-sucedido em `main`, verifique o workflow, o evento, a branch,
o commit e a conclusão antes do primeiro upload. A [API de release](../../ops/release.md)
do Ops fornece um caminho compartilhado de publicação para comandos do projeto. Um
teste bem-sucedido em uma ref de merge de PR cobre uma identidade de origem diferente.

## Solução de Problemas {#troubleshooting}

### Depuração de Workflow {#workflow-debugging}

| Sintoma | O que inspecionar |
| --- | --- |
| Incompatibilidade no lock do gerenciador de pacotes | O campo `packageManager` exato e o primeiro documento YAML no arquivo de lock. |
| `pnpm` ausente | A etapa de inicialização, seu código de saída e se a instalação inicia em uma etapa posterior. |
| `Task 'ci' not found` | Diretório de checkout, `.xec/config.yaml` e o nome da tarefa. |
| Job relata sucesso após um teste com falha | Tratamento de erros da etapa, condições ignoradas e se o comando propaga o resultado com falha. |

### Problemas de Permissão {#permission-issues}

Uma falha de leitura durante a instalação de dependências exige a verificação das URLs
de registro, da configuração de escopo e da versão solicitada. Pacotes públicos do Xec
estão disponíveis sem token de publicador. Para um erro de permissão de artefato ou
implantação, inspecione o job afetado e o ambiente protegido separadamente.

## Tópicos Relacionados {#related-topics}

- [Pipelines de CI/CD](../../guides/automation/ci-cd-pipelines.md)
- [Comandos de projeto](../../commands/custom/creating-commands.md)
- [Automação de implantação](../../guides/automation/deployment.md)
