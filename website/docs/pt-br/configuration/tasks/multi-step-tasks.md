---
title: "Tarefas Multi-Etapas"
description: "Componha tarefas com ordenação previsível, paralelismo limitado, limpeza explícita e resultados de falha"
slug: "/pt-br/docs/configuration/tasks/multi-step-tasks"
locale: "pt-br"
canonicalId: "configuration/tasks/multi-step-tasks"
canonicalSha256: "deaf81ff55532efd"
---

# Tarefas Multi-Etapas {#multi-step-tasks}

Um pipeline coordena comandos que pertencem a uma única operação. Ele pode interromper trabalho em fila
após uma falha e executar limpeza explícita. Ele não fornece uma transação durável,
rollback automático de serviços nem entrega exatamente uma vez (exactly-once).

O contrato de execução corrigido abaixo está no **Xec 0.13.0**. A versão publicada
0.12.0 perde alguns padrões herdados e pode pular `alwaysRun` após fail-fast;
consulte o [limite de versão](./overview.md#version-boundary).

## Estrutura Básica Multi-Etapas {#basic-multi-step-structure}

```yaml
version: "1.0"
tasks:
  check:
    description: Validate this package
    timeout: 2m
    steps:
      - name: Type-check
        command: pnpm typecheck
      - name: Test
        command: pnpm test
```

As etapas são executadas sequencialmente por padrão. O próximo comando só inicia depois que o comando
anterior terminar. `timeout` se aplica a cada comando, não ao pipeline total.

## Tipos de Etapas {#step-types}

Uma etapa escolhe exatamente um entre `command`, `task` ou `script`:

```yaml
version: "1.0"
tasks:
  types:
    command: pnpm typecheck
  check:
    steps:
      - name: Reuse the type check
        task: types
      - name: Test
        command: pnpm test
      - name: Write the report
        script: .xec/scripts/report.ts
        args: [--format, json]
```

O arquivo de relatório é um script mantido pelo projeto. Tarefas aninhadas herdam parâmetros e, em seguida,
aplicam seus próprios padrões para valores ausentes. Parâmetros obrigatórios ausentes, ciclos
e aninhamento acima de dez tarefas falham explicitamente. Argumentos de script são strings passadas
pelo contexto de script do Xec; uma tarefa aninhada recebe parâmetros, não `args`.

## Escopo de execução {#execution-scope}

O target, o ambiente, o diretório de trabalho e o timeout de comando da tarefa contêiner
fluem para as etapas e tarefas aninhadas. `step.target` seleciona um target diferente para
essa etapa; `step.env` sobrescreve o ambiente da tarefa, e o ambiente do chamador tem
prioridade máxima. Uma etapa não define seu próprio `workdir` ou `timeout`. Opções herdadas
do chamador também têm precedência sobre os padrões de uma tarefa aninhada. Use uma tarefa de nível superior
separada ou um handle de execução explícito em TypeScript quando for necessário um escopo distinto.

`step.targets` oferece suporte a fan-out limitado de comandos. Ele não pode ser combinado com um
único target, uma etapa de script/tarefa aninhada ou handlers de recuperação em formato de objeto. Componha
tarefas separadas por target quando a recuperação depender da máquina que falhou.

## Execução Condicional {#conditional-execution}

```yaml
version: "1.0"
tasks:
  check:
    params:
      - name: tests
        type: boolean
        default: true
    steps:
      - command: pnpm typecheck
      - command: pnpm test
        when: '${params.tests} == true'
```

Uma condição pode ser um booleano, um número ou uma string de expressão; zero numérico é falso.
Uma condição falsa registra uma etapa pulada. Uma expressão malformada ou um valor não resolvido
é um erro, não um skip bem-sucedido. Condições usam o avaliador de expressões de configuração;
elas não executam JavaScript arbitrário nem comandos de shell.

## Saída registrada {#registered-output}

```yaml
version: "1.0"
tasks:
  revision:
    steps:
      - command: git rev-parse --short HEAD
        register: revision
      - command: printf 'Revision: %s\n' ${vars.revision}
```

`register` armazena a stdout sem espaços nas extremidades em `vars` para etapas sequenciais posteriores. Não é um
parser de JSON nem um artefato persistente. Saída vazia pode ser registrada. Etapas com falha ou
puladas não fornecem um novo valor. O texto armazenado permanece como dado, mesmo quando
contém `${cmd:...}`. Etapas paralelas não podem registrar saídas dependentes.

## Falha e limpeza {#failure-and-cleanup}

```yaml
version: "1.0"
tasks:
  check:
    failFast: true
    steps:
      - name: Run checks
        command: pnpm test
      - name: Summarize
        command: pnpm report
      - name: Release the test fixture
        command: pnpm fixture:release
        alwaysRun: true
```

O projeto deve fornecer `report` e `fixture:release`. A limpeza deve atuar apenas sobre
recursos pertencentes a esta operação e ser segura quando a preparação não tiver terminado.

| Configuração | Efeito |
| --- | --- |
| `failFast: true` (padrão) | Para de iniciar etapas comuns após uma falha não tratada |
| `failFast: false` | Continua as etapas comuns mantendo a falha registrada |
| `onFailure: continue` ou `ignore` | Aceita explicitamente esta etapa com falha para continuação do pipeline e sucesso agregado; a etapa continua como falha nos resultados |
| `onFailure: abort` | Para as etapas comuns em fila mesmo quando fail-fast está desabilitado |
| `onSuccess: abort` | Encerra o trabalho comum após esta etapa bem-sucedida |
| `alwaysRun: true` | Executa esta etapa mesmo quando o trabalho comum tiver sido interrompido |

Um erro na avaliação de condição não pode ser aceito como condição bem-sucedida por um
handler de erro. Uma falha na limpeza também faz o pipeline falhar. Os resultados permanecem na ordem
de origem com índices estáveis e motivos de skip, de modo que nomes de exibição duplicados não
alteram a classificação de falha.

## Tentativas e recuperação {#retry-and-recovery}

Um objeto `onFailure` pode especificar `retry` e `delay` para um **único comando em um
target**. Apenas uma saída de comando confirmada com código diferente de zero é repetida. Um timeout, transporte
cancelado ou resultado desconhecido não é repetido cegamente. O autor da tarefa ainda deve
garantir que repetir um comando concluído com falha seja seguro.

Após esgotar as tentativas, `onFailure.command` ou `onFailure.task` pode executar uma
ação de recuperação explícita. Escolha uma. Seu resultado é registrado separadamente como
`recovery`; mesmo uma limpeza bem-sucedida não converte a ação original com falha
em sucesso. Se a recuperação também falhar, ambos os erros permanecem disponíveis.

Para uma implantação, inspecione o estado real da operação antes de decidir tentar novamente.
Use a [API de Pipeline](../../ops/pipeline.md) ou o responsável nativo pela implantação do sistema
quando seu contrato de estado/rollback for necessário; apenas o agendamento em YAML não
fornece esse contrato.

## Execução Paralela {#parallel-execution}

```yaml
version: "1.0"
tasks:
  independent-checks:
    parallel: true
    maxConcurrent: 2
    steps:
      - name: Package A
        command: pnpm --filter package-a test
      - name: Package B
        command: pnpm --filter package-b test
```

Use isso apenas para operações independentes. O limite padrão de paralelismo é 8.
Fail-fast interrompe as etapas em fila, mas aguarda as que já foram iniciadas. Etapas `alwaysRun`
formam uma fase ordenada de limpeza após todo o trabalho comum iniciado se estabilizar, evitando
que a limpeza entre em condição de corrida com um worker ainda em execução.

Scripts em processo não podem ser executados em um pipeline paralelo, inclusive por meio de uma tarefa
aninhada. Seus efeitos globais/de processo não podem ser isolados por uma Promise. Use etapas de comando
para processos de programa isolados ou deixe um programa TypeScript gerenciar explicitamente
sua concorrência.

## Veja Também {#see-also}

- [Contrato de tarefas e limite de versão](./overview.md)
- [Tarefas de comando e script](./simple-tasks.md)
- [Parâmetros e configuração](../variables/overview.md)
- [API de Pipeline](../../ops/pipeline.md)
