---
title: "Visão Geral do Sistema de Comandos"
description: "Escolha comandos integrados, scripts, tarefas ou comandos nativos de projeto"
slug: "/pt-br/docs/commands/overview"
locale: "pt-br"
canonicalId: "commands/overview"
canonicalSha256: "84c795c58d2bbd4b"
---

# Visão Geral do Sistema de Comandos {#command-system-overview}

O Xec oferece ao projeto uma interface única de operação para execução local e remota.
Comece com um comando integrado para uma única operação. Mantenha a orquestração
reutilizável em TypeScript ou na configuração e exponha um comando nativo quando ele
precisar de argumentos, opções e ajuda próprios.

## Escolha uma interface {#command-types}

| Necessidade | Interface | Exemplo |
| --- | --- | --- |
| Inspecionar um host SSH configurado | Comando integrado | `xec on hosts.staging node --version` |
| Reutilizar uma sequência nomeada | Tarefa de configuração | `xec run check` |
| Ramificar com base em resultados tipados ou implementar recuperação | Script TypeScript | `xec run .xec/scripts/check.ts` |
| Oferecer uma operação de projeto validada | Comando nativo de projeto | `xec deploy --help`, após defini-lo |
| Incorporar a execução em outra aplicação | Biblioteca Core/Ops | Importar a API nessa aplicação |

Os projetos definem `deploy`, `build`, `test` e `release`. Reutilize
[`workspaceRelease`](../ops/release.md#use-the-library-in-another-workspace)
para um release com pnpm com opções nativas e recuperação. Ferramentas de build
existentes podem manter seu grafo de pacotes e cache.

## Comandos integrados {#1-built-in-commands}

| Comando | Finalidade |
| --- | --- |
| [run](built-in/run.md) | Executar um script, tarefa, programa inline ou REPL |
| [on](built-in/on.md) | Executar em hosts SSH |
| [in](built-in/in.md) | Executar em um contêiner ou pod do Kubernetes |
| [copy](built-in/copy.md) | Transferir entre caminhos de origem e destino |
| [forward](built-in/forward.md) | Encaminhar uma porta |
| [logs](built-in/logs.md) | Ler ou acompanhar logs de destino |
| [watch](built-in/watch.md) | Executar uma ação declarada após alterações de arquivos |
| `docker` | Operar recursos Docker por meio da API compartilhada do Docker |
| [config](built-in/config.md) | Inspecionar e editar configurações |
| [inspect](built-in/inspect.md) | Inspecionar destinos, tarefas e metadados do projeto |
| [secrets](built-in/secrets.md) | Gerenciar valores por meio de um provedor de segredos |
| [new](built-in/new.md) | Criar estrutura inicial de um projeto, script, comando, tarefa ou perfil |
| [doctor](built-in/doctor.md) | Inspecionar o ambiente de execução local |
| [completion](built-in/completion.md) | Gerar autocompletar de shell |

Use a instalação fixada, por exemplo `pnpm exec xec`, para que o terminal local,
o CI e os agentes de IA usem a mesma versão. O `--help` do comando instalado é a
referência de opções para aquela versão.

## Estrutura de comandos {#command-structure}

```bash
pnpm exec xec [global-options] <command> [command-options] [arguments]
pnpm exec xec --cwd ./project config validate
pnpm exec xec run .xec/scripts/check.ts -- --format json
```

Flags raiz vêm antes do comando. `--config`, `--profile` e `--dry-run` são
específicos de cada comando, não controles raiz universais. `--` separa os
argumentos próprios de um script das opções do Xec.

### Resolução de comandos {#command-resolution}

Uma tarefa também pode ser invocada pelo nome (`xec check`) quando nenhum comando
registrado possui esse nome. `xec run check` torna explícita a intenção de executar
uma tarefa. Comandos integrados e dinâmicos têm precedência sobre a abreviação de
tarefa. Para executar um executável local sem ambiguidade, use
`xec -- <executable> [arguments]`. O código-fonte atual preserva o argv literal e
ignora a descoberta de projeto para essa forma; a execução remota exige um destino
explícito via `on`, `in` ou tarefa.

## Comandos nativos de projeto {#command-development}

Coloque arquivos JavaScript ou TypeScript em `.xec/commands/`. Exporte
`command(program)`, `setup(program)` ou uma função de registro padrão. Registre
argumentos, opções, subcomandos e ações com o programa Commander fornecido.
Esse esquema fornece o parsing e a ajuda gerada; não adicione um comando de
encaminhamento com um segundo parser por trás dele.

O código do projeto pode usar as variáveis globais de script do Xec e as APIs públicas
de Core/Ops. Não importe as classes base privadas da CLI do Xec. Consulte
[comandos personalizados](custom/creating-commands.md) para registro e descoberta.

## Destinos e concorrência {#target-selection}

```bash
pnpm exec xec on "hosts.*" node --version
pnpm exec xec on "hosts.*" node --version --parallel --max-concurrent 4
pnpm exec xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### Execução paralela {#parallel-execution}

`on` é sequencial por padrão; solicite paralelismo limitado para operações
independentes. Coloque padrões de destino entre aspas para que o shell invocador
não os expanda. Nomes qualificados como `hosts.staging`, `containers.worker` e
`pods.api` evitam ambiguidade. Um comando de cópia recebe dois endpoints, não uma
origem, um destino e um caminho de destino como três argumentos separados.

## Planos, saída e falhas {#error-handling}

### Pré-visualização {#dry-run-mode}

Use o `--dry-run` suportado de um comando antes de um efeito quando for útil. Ele
é um contrato de pré-visualização mantido por aquele comando, não uma sandbox para
código arbitrário. O código-fonte atual recusa a avaliação de comandos em tempo de
carregamento durante dry runs suportados; a versão publicada 0.12.0 não contém todas
essas proteções.

### Saída e código de saída {#exit-codes}

A saída legível por máquina também é específica de cada comando. Por exemplo,
`xec config --output json validate` retorna um único documento de validação. Uma
flag genérica de saída não pode transformar a stdout arbitrária de um script em um
recibo estruturado.

Uma resposta SSH perdida ou um timeout local não prova que um efeito remoto nunca
ocorreu. Inspecione a mesma operação e o estado do destino antes de tentar
novamente. Para falhas tratadas e cancelamento, consulte [códigos de saída](cli-reference.md#exit-codes).

## Veja Também {#see-also}

- [Referência da CLI](./cli-reference.md)
- [Configuração](../configuration/overview.md)
- [Criando comandos personalizados](./custom/creating-commands.md)
- [Scripts portáveis](../introduction/portable-scripts.md)
