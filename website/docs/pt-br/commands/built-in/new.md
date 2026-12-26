---
title: "new"
description: "Crie modelos iniciais executáveis de projetos, scripts, comandos, tarefas e perfis"
slug: "/pt-br/docs/commands/built-in/new"
locale: "pt-br"
canonicalId: "commands/built-in/new"
canonicalSha256: "ef1ee28157377344"
---

# new {#new}

`new` gera a estrutura inicial de um pequeno ponto de partida que você possui e revisa. Ele não implanta uma aplicação nem registra um runtime de extensão.

:::note Estruturação no Xec 0.13.0
Os exemplos usam o Xec 0.13.10. A versão 0.12.0 possui modelos antigos de projeto, tarefa e perfil, um gerador de extensões ineficaz e opções que não implementam o comportamento anunciado. O código-fonte atual corrige esses modelos iniciais, rejeita pré-visualizações sem suporte e remove `--from` e a opção ineficaz `new --profile`. Use configuração explícita e revisada na versão 0.12.0.
:::

## Sinopse {#synopsis}

```bash
pnpm exec xec new [type] [name] [options]
pnpm exec xec n [type] [name] [options]
pnpm exec xec init [type] [name] [options]
```

## Argumentos {#arguments}

Os tipos suportados são `project`, `script`, `command`, `task` e `profile`. Em um terminal interativo, escolhas omitidas são solicitadas via prompt. Em um pipe ou CI, forneça o tipo e o nome explicitamente; `new project` pode inicializar o diretório atual.

## Opções {#options}

| Opção | Escopo |
| --- | --- |
| `-d, --desc <text>` | Descrição do artefato |
| `-f, --force` | Substitui explicitamente o artefato existente nomeado |
| `-m, --minimal` | Projeto sem o script de exemplo e documentação |
| `--skip-git` | Não inicializa o Git para um projeto |
| `--advanced` | Script/comando estendido ou tarefa multi-etapa/perfil de alvo local |
| `--js` | Gera JavaScript em vez de TypeScript para um script/comando |
| `-c, --config <path>` | Arquivo explícito editado por `new task` ou `new profile` |

Não há operação de download de modelo ou ativação de perfil. O código-fonte atual recusa `--dry-run` e `--output` não textual antes de gravar qualquer coisa: ele não consegue produzir uma pré-visualização fiel da estrutura geral nem um recibo estruturado. Gere em um diretório isolado para inspecionar um modelo inicial antes da adoção.

## Inicializar um projeto {#project-creation}

Antes de `pnpm add`, configure o [registro do pnpm 12](../../introduction/installation.md#project-installation) no projeto gerado.

```bash
pnpm exec xec new project automation --skip-git --desc 'Project operations'
cd automation
pnpm add -D -E @xec-sh/cli@0.13.10
pnpm exec xec run check
```

Em um projeto Node existente, o comando usa o diretório atual do projeto e seus metadados. Revise o diretório detectado; passar um nome não força um projeto aninhado quando `package.json` já está presente. `--force` autoriza a substituição da configuração Xec daquele projeto.

A estrutura padrão inclui uma tarefa executável `hello` e uma sequência `check` que inspeciona o Node e chama `hello`. O modo mínimo mantém apenas a configuração reduzida. O comando não instala dependências para você.

:::filetree{title="Projeto padrão"}
- `.xec/`
  - `config.yaml` — Definições de tarefas executáveis
  - `.gitignore` — Exclusões geradas para artefatos locais
  - `scripts/`
    - `example.ts` — Exemplo de script local
  - `commands/` — Comandos nativos do projeto
- `package.json` — Metadados do novo projeto e tipos de comando
- `README.md` — Uso; conteúdo existente do README é preservado
:::

### Inicialização do Git {#git-integration}

Em um terminal interativo, a inicialização do Git é oferecida a menos que `--skip-git` seja fornecido. A estruturação não interativa não inicializa o Git. O código-fonte atual apenas executa `git init` após confirmação; ele não adiciona arquivos ao stage nem cria um commit. Revise o conteúdo gerado e faça o commit você mesmo.

## Scripts {#script-creation}

```bash
pnpm exec xec new script inspect-runtime --desc 'Inspect the local runtime'
pnpm exec xec run .xec/scripts/inspect-runtime.ts
pnpm exec xec new script inspect-target --advanced --js
pnpm exec xec run .xec/scripts/inspect-target.js -- --dry-run
```

### Arquivos de script {#file-permissions}

Scripts são gravados em `.xec/scripts/` e marcados como executáveis. O modelo básico realiza observações locais. O modelo avançado analisa seus próprios argumentos `--env`, `--dry-run` e `--verbose`. O ambiente de desenvolvimento seleciona o alvo local; staging/produção exigem o alvo SSH configurado correspondente e nunca recorrem à execução local. A nova tentativa (retry) cobre apenas a verificação idempotente de runtime.

No código-fonte atual, sua pré-visualização proíbe a avaliação de comandos na configuração e não executa a verificação de runtime. Ele ainda é um programa comum que você deve revisar antes de adicionar efeitos colaterais ou mais comportamentos de repetição.

## Comandos nativos {#command-creation}

```bash
pnpm exec xec new command inspect-app
pnpm exec xec inspect-app --help
pnpm exec xec new command inventory --advanced --js
pnpm exec xec inventory list
```

Comandos são gravados em `.xec/commands/` e registrados por meio do Commander. O exemplo avançado demonstra subcomandos e confirmação explícita. Suas ações de exemplo de criação/exclusão são demonstrações; elas não persistem um inventário. Substitua-as pela operação real proprietária antes de apresentar o comando como uma API da aplicação.

Nenhum manifesto de extensão, classe base privada de CLI ou segundo analisador de encaminhamento é necessário. Consulte [desenvolvimento de comandos nativos](../custom/creating-commands.md).

## Tarefas e perfis {#task-creation}

```bash
pnpm exec xec new task inspect --advanced --desc 'Check runtime and print a message'
pnpm exec xec run inspect --message 'Reviewed input'
pnpm exec xec new profile staging --advanced
XEC_PROFILE=staging pnpm exec xec run inspect
```

Tarefas e perfis são adicionados ao arquivo do projeto ou ao arquivo explicitamente selecionado por `--config`. Entradas nomeadas existentes exigem `--force` para substituição. A configuração gerada é validada antes de ser salva, e as descrições permanecem dados YAML literais mesmo quando contêm pontuação ou quebras de linha.

A tarefa avançada possui um parâmetro string declarado, um mapeamento de ambiente da tarefa e duas etapas de comando local. Ela não inventa agendamento, hooks de evento, implantação automática ou rollback.

### Perfis {#profile-creation}

O perfil avançado adiciona `NODE_ENV` para o alvo local; ele não referencia um perfil base inexistente nem um servidor remoto. O último exemplo usa a sintaxe de atribuição de ambiente POSIX.

## Extensões não suportadas {#extension-creation}

`new extension` agora falha antes de criar arquivos, pois o Xec não possui carregador de extensões. Uma antiga chave de configuração `extensions` também é rejeitada antes da inicialização do provedor ou substituição de comando. Use comandos nativos, tarefas explícitas ou pacotes importados normalmente em seu lugar.

## Validação e falhas {#validation}

Os nomes não podem conter separadores de caminho. Nomes de projeto usam letras, dígitos, hifens e sublinhados; nomes de script permitem adicionalmente pontos; nomes de comando/tarefa/perfil permitem adicionalmente dois-pontos. O diretório atual é um caso explícito de inicialização de projeto, não um escape arbitrário de caminho.

### Falhas {#error-handling}

Nenhum prompt é assumido como aceito em um processo não interativo. Entrada inválida, recursos não suportados e sobrescritas recusadas produzem um status de falha. Consulte o [contrato compartilhado de códigos de saída](../cli-reference.md#exit-codes); códigos numéricos específicos de artefato não são prometidos.

## Veja Também {#see-also}

- [Run](./run.md)
- [Edição de configuração](./config.md)
- [Desenvolvimento de comandos nativos](../custom/creating-commands.md)
- [Instalação](../../introduction/installation.md)
