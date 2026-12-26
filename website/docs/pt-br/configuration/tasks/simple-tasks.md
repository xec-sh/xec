---
sidebar_label: "Tarefas Simples"
title: "Tarefas de Comando e Script"
description: "Configure um comando ou script com parâmetros explícitos, alvos e padrões de execução"
slug: "/pt-br/docs/configuration/tasks/simple-tasks"
locale: "pt-br"
canonicalId: "configuration/tasks/simple-tasks"
canonicalSha256: "158e017b0ada8b91"
---

# Tarefas Simples {#simple-tasks}

Uma tarefa simples especifica um comando shell ou um arquivo de script. Comece com um comando quando a ferramenta já possuir o comportamento necessário; use um script quando a operação precisar de dados tipados, ramificações condicionais ou recuperação explícita.

As correções de segurança e herança descritas aqui estão presentes no **Xec 0.13.0**. Leia o [limite da versão 0.12.0 publicada](./overview.md#version-boundary) antes de usar parâmetros ou dry-run em uma versão instalada.

## Tarefas de Comando {#command-tasks}

```yaml
version: "1.0"
tasks:
  version: node --version
  types:
    description: Type-check the current project
    command: pnpm typecheck
```

```bash
pnpm exec xec run types
```

`command` é código-fonte shell confiável. Operadores como pipes e redirecionamentos pertencem a esse código-fonte; um parâmetro contendo `|`, `;` ou `$()` não adquire a mesma autoridade no executor protegido. Para argumentos arbitrários de programa, os scripts podem usar a API `shell: false` do Core.

## Propriedades da Tarefa {#task-properties}

| Propriedade | Contrato |
| --- | --- |
| `description` | Texto de ajuda exibido na inspeção da tarefa |
| `command` ou `script` | Exatamente uma forma executável |
| `target` | Uma referência de alvo configurada ou resolvível |
| `targets` | Referências de alvos distintas apenas para uma tarefa de comando |
| `maxConcurrent` | Inteiro positivo que limita o fan-out de comandos; padrão 8 |
| `workdir` | Diretório de trabalho dos comandos em seu alvo de execução |
| `env` | Ambiente explícito encaminhado para esse alvo |
| `timeout` | Milissegundos por comando ou string `ms`/`s`/`m`/`h`; zero desabilita o prazo limite |
| `params` | Definições e validação de parâmetros nomeados |
| `private` | Oculta da listagem normal; não restringe a execução |

O timeout padrão de fallback de comando é de 60 segundos, a menos que o chamador, a tarefa, o alvo ou o padrão do executor forneça outro valor. Uma string numérica sem unidade representa milissegundos na definição de uma tarefa; unidades explícitas facilitam a revisão da configuração.

## Especificação de Alvo {#target-specification}

```yaml
version: "1.0"
targets:
  hosts:
    staging:
      host: staging.example.net
      user: deploy
tasks:
  status:
    target: hosts.staging
    workdir: /srv/project
    timeout: 10s
    command: git status --short
```

A referência seleciona onde o comando é executado. Ela não copia o checkout local para aquela máquina, não instala dependências nem concede acesso. O SSH utiliza sua política declarada de chave de host e autenticação.

Para múltiplas máquinas, `targets` é uma lista de referências explícitas, não uma string com curinga:

```yaml
version: "1.0"
tasks:
  versions:
    targets: [hosts.staging, hosts.test]
    maxConcurrent: 2
    command: node --version
```

Ambos os hosts referenciados devem existir na configuração do projeto. Todos os alvos são resolvidos antes do início da execução. As operações iniciadas são aguardadas mesmo se uma delas falhar; um fan-out parcial é reportado como falha. Use tarefas separadas para recuperação por alvo.

## Variáveis de Ambiente {#environment-variables}

```yaml
version: "1.0"
tasks:
  check:
    command: node --version
    env:
      NODE_ENV: test
    workdir: .
    timeout: 30s
```

A precedência é alvo, tarefa, etapa e, por fim, o ambiente explícito do chamador. O `process.env` local fica disponível para resolução via `${env.NAME}`, mas não é copiado automaticamente para um host SSH, contêiner ou pod. Forneça apenas os valores de que a operação remota necessita. Credenciais não devem aparecer em argumentos de comando ou exemplos.

## Parâmetros {#parameters}

```yaml
version: "1.0"
tasks:
  report:
    params:
      - name: format
        type: enum
        values: [text, json]
        default: text
      - name: limit
        type: number
        min: 1
        max: 100
        default: 20
    command: node tools/report.js --format ${params.format} --limit ${params.limit}
```

`tools/report.js` é o programa de relatório do projeto; o Xec não o fornece.

```bash
pnpm exec xec run report --format json --limit 10
pnpm exec xec run report -p format=json -p limit=10
```

A validação suporta `string`, `number`, `boolean`, `array` e `enum`, com padrões de string, limites numéricos, limites de itens/quantidade em arrays, parâmetros obrigatórios e valores padrão. Parâmetros de tarefa são nomeados. Nomes de CLI com ponto são chaves literais, não um construtor de objetos; passe um valor JSON quando o programa precisar de entrada estruturada.

## Tarefas de Script {#script-tasks}

Um valor de `script` aponta para um arquivo. Ele não contém JavaScript inline:

```yaml
version: "1.0"
tasks:
  report:
    description: Collect a project report
    script: .xec/scripts/report.ts
```

O arquivo é executado no processo local do Xec por meio do carregador de scripts. Em um script de tarefa, `$target` fornece o alvo selecionado e os padrões de comando. O `$` simples continua sendo o motor normal do Core. Chamadas ao sistema de arquivos JavaScript e requisições HTTP ainda são executadas localmente.

`workdir`, `env` e `timeout` configuram comandos por meio de `$target`; não são mutações globais do processo nem um timeout para a própria CPU, temporizadores ou chamadas de rede do script. Coloque um programa que exija um prazo rígido de processo por trás de uma tarefa de comando.

## Tratamento de Erros {#error-handling}

Uma saída diferente de zero do comando faz a tarefa falhar e preserva seu código de saída. `onError.command` no nível da tarefa pode executar um comando explícito de limpeza; `onError.emit` emite um evento local do executor para assinantes da API. Não se trata de um barramento de eventos externo. Os mesmos campos sob `onSuccess` executam após o sucesso na branch `main` protegida.

A falha original permanece visível. Se seu manipulador de erro também falhar, ambas as causas são preservadas. Erros de configuração não executam manipuladores de erro. Não use um comando genérico de limpeza como prova de que uma implantação parcialmente concluída foi revertida.

## Veja Também {#see-also}

- [Contrato de tarefas e limite de release](./overview.md)
- [Tarefas em múltiplas etapas](./multi-step-tasks.md)
- [Interpolação de configuração](../variables/overview.md)
- [Template literals do Core](../../core/execution-engine/template-literals.md)
