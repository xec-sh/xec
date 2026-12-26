---
title: "inspect"
description: "Inspecione tarefas, alvos, variáveis, scripts, comandos e o ambiente de execução local"
slug: "/pt-br/docs/commands/built-in/inspect"
locale: "pt-br"
canonicalId: "commands/built-in/inspect"
canonicalSha256: "a87b764d2b2a0d3b"
---

# inspect {#inspect}

`xec inspect` lê as definições do projeto através dos gerenciadores normais de configuração e tarefas. Ele exibe os recursos selecionados, valores resolvidos e planos de execução.

```bash
xec inspect [type] [name] [options]
xec i [type] [name] [options]
```

## Tipos de recursos {#resource-types}

| Tipo | Conteúdo | Nome opcional |
| --- | --- | --- |
| `tasks` | Definições de tarefas e metadados | Nome da tarefa |
| `targets` | Hosts, contêineres, pods e alvos locais configurados | Nome qualificado ou simples do alvo |
| `vars` | Variáveis de configuração | Nome da variável |
| `scripts` | Arquivos em `.xec/scripts` | Nome do script |
| `commands` | Comandos integrados e personalizados descobertos | Nome do comando |
| `system` | Observações do ambiente de execução e do sistema local | Categoria do sistema |
| `cache` | Estatísticas do cache de módulos | `stats` ou `clear` |
| `all` | Recursos do projeto e observações do sistema | Filtro por nome do recurso |

Executar `xec inspect` sem argumentos abre um menu do Kit. Isso requer um terminal interativo. O cancelamento encerra a inspeção atual. Para pipes e CI, selecione um tipo de recurso explicitamente.

## Tarefas e planos de execução {#tasks-and-execution-plans}

```bash
xec inspect tasks
xec inspect tasks deploy --explain
xec inspect tasks deploy --explain --output json
xec inspect tasks deploy --resolve
```

`--explain` solicita ao gerenciador de tarefas o plano de execução da tarefa nomeada e o inclui nos metadados do resultado. `--resolve` inclui valores interpolados ou um erro de resolução junto com a definição original.

## Alvos {#targets}

```bash
xec inspect targets
xec inspect targets hosts.staging
xec inspect targets hosts.staging --validate
```

Um identificador qualificado seleciona seu escopo configurado. Um nome simples pode exibir entradas de vários grupos de alvos. Para o alvo nomeado, `--validate` resolve sua definição e relata qualquer erro de resolução. Use um comando de execução ou de verificação de integridade para medir a conectividade remota.

## Variáveis {#variables}

```bash
xec inspect vars
xec inspect vars REGION
xec inspect vars --resolve --output json
```

Os resultados das variáveis incluem o valor armazenado, seu tipo e se ele contém interpolação. `--resolve` adiciona o valor resolvido ou seu erro aos metadados.

## Scripts e comandos {#scripts-and-commands}

```bash
xec inspect scripts
xec inspect commands
xec inspect commands deploy
```

A inspeção de scripts relata caminhos e metadados de `.xec/scripts`. A inspeção de comandos usa a descoberta de comandos da CLI e relata definições integradas e personalizadas, incluindo erros de descoberta.

## Sistema local {#local-system}

```bash
xec inspect system
xec inspect system runtime --output json
xec inspect system hardware --explain
xec inspect system tools
```

As categorias de sistema são `runtime`, `os`, `hardware`, `environment`, `network`, `tools` e `project`. As versões das ferramentas vêm de seus comandos reais de versão locais. Ferramentas ausentes são relatadas como indisponíveis. O mesmo caminho de inspeção é executado sob configurações de ambiente de desenvolvimento, teste e produção.

`--explain` renderiza informações detalhadas do sistema em modo de texto. A saída legível por máquina preserva o resultado estruturado.

## Cache de módulos {#module-cache}

```bash
xec inspect cache
xec inspect cache stats --output json
xec inspect cache clear
```

`stats` relata entradas em memória, entradas no sistema de arquivos, tamanho e o diretório de cache. `clear` remove explicitamente os módulos em cache através do carregador de módulos.

## Filtragem e saída {#filtering-and-output}

```bash
xec inspect targets --filter 'staging|worker'
xec inspect tasks --format tree
xec inspect tasks --output json
xec inspect vars --output yaml
xec inspect targets --output csv
```

`--filter` aplica uma expressão regular JavaScript sem distinção entre maiúsculas e minúsculas ao nome de cada recurso e aos seus dados. `--format` seleciona `table`, `tree`, `json` ou `yaml`. A flag compartilhada `--output` seleciona `text`, `json`, `yaml` ou `csv` para automação. As saídas JSON e YAML contêm os registros completos dos recursos, incluindo metadados.

| Opção | Efeito |
| --- | --- |
| `-c, --config <path>` | Carrega o arquivo de configuração especificado |
| `-p, --profile <name>` | Seleciona um perfil de configuração |
| `-f, --filter <pattern>` | Filtra nomes e dados |
| `-r, --resolve` | Inclui resultados de interpolação |
| `-e, --explain` | Inclui o plano de uma tarefa nomeada ou visão detalhada do sistema |
| `--validate` | Valida definições de alvos nomeados |
| `-v, --verbose` | Inclui diagnósticos de texto adicionais |

## Guias relacionados {#related-guides}

- [Config](./config.md)
- [Configuração de tarefas](../../configuration/tasks/overview.md)
- [Comandos personalizados](../custom/creating-commands.md)
