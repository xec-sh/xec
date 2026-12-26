---
title: "Visão Geral de Tarefas"
description: "Comandos nomeados e pipelines limitados, com contratos explícitos de execução e falha"
slug: "/pt-br/docs/configuration/tasks/overview"
locale: "pt-br"
canonicalId: "configuration/tasks/overview"
canonicalSha256: "49d6f595813e39bb"
---

# Visão Geral de Tarefas {#tasks-overview}

Use uma tarefa quando uma operação precisar ter um comando de projeto estável: `xec run check`,
`xec run build` ou `xec run report --format json`. Uma tarefa nomeia ferramentas existentes e
coordena sua execução. Ela não substitui o grafo de build, cache, regras de migração de
schema ou ciclo de vida de serviços dessas ferramentas.

Por exemplo, o Xec gerencia este repositório por meio de comandos e tarefas `.xec`;
o Turbo ainda detém o grafo de build/teste de pacotes e o cache. O Omnitron detém as
aplicações que gerencia. Mantenha essa divisão ao escrever sua própria automação.

## Limite de versão {#version-boundary}

A CLI publicada **0.12.0** oferece suporte a tarefas, mas seu executor apresenta defeitos importantes:
valores de comando YAML são inseridos como texto de shell bruto, tarefas de script ignoram dry-run,
`fail-fast` pode pular `alwaysRun`, e padrões de pipeline podem se perder. Não use essa
versão para aceitar parâmetros de tarefa não confiáveis nem para pré-visualizar uma operação com
efeitos colaterais. Um programa TypeScript com arrays explícitos de argumentos do Core é o limite
apropriado para entradas não confiáveis nessa versão.

O contrato abaixo está disponível no **Xec 0.13.0**. Atualize instalações mais antigas
antes de depender dessas garantias de parâmetros, pré-visualização e limpeza.

## Estrutura Básica de Tarefa {#basic-task-structure}

Coloque as tarefas em `.xec/config.yaml`:

```yaml
version: "1.0"
tasks:
  version: node --version
  check:
    description: Check types, then run the package tests
    steps:
      - name: Types
        command: pnpm typecheck
      - name: Tests
        command: pnpm test
```

```bash
pnpm exec xec inspect tasks
pnpm exec xec run version
pnpm exec xec run check
```

Esses comandos pressupõem que a CLI esteja fixada nas dependências do projeto e que o
pacote forneça scripts `typecheck` e `test`. Um nome de tarefa isolado também fica disponível
pelo despachante da CLI; `xec run <name>` não apresenta ambiguidade quando o nome da tarefa puder
colidir com um comando integrado ou de projeto.

## Tipos de Tarefas {#task-types}

Uma tarefa define exatamente uma forma de execução:

| Forma | Significado |
| --- | --- |
| `command: string` | Programa de shell confiável, com valores configurados passados pelo limite de escape do Core |
| `script: path` | Arquivo JavaScript/TypeScript local carregado pelo Xec; o valor é um caminho de arquivo, não código inline |
| `steps: [...]` | Um pipeline ordenado ou paralelo limitado de comandos, tarefas aninhadas e arquivos de script |

Use um script TypeScript para ramificações, processamento de dados tipado, APIs externas ou
uma operação cujo estado precise ser reconciliado após uma interrupção. Use um
[comando de projeto](../../commands/custom/creating-commands.md) dinâmico para uma CLI dedicada com
suas próprias opções e ajuda. Tarefas YAML são intencionalmente menores do que essas APIs.

## Parâmetros e dados {#parameters-and-data}

```yaml
version: "1.0"
tasks:
  greet:
    params:
      - name: name
        type: string
        default: World
    command: printf 'Hello, %s\n' ${params.name}
```

```bash
pnpm exec xec run greet --name Engineer
pnpm exec xec run greet -p name=Engineer
```

No executor reforçado, parâmetros, valores de ambiente, segredos, saída de comando
e saída registrada de etapas permanecem como dados. Um valor contendo `${cmd:...}` não é
executado novamente. Apenas templates de variáveis definidos na configuração podem referenciar
recursivamente outras variáveis declaradas. Isso não torna uma configuração não confiável
segura: seus comandos literais e scripts são código executável.

Sobrescritas de ambiente como `XEC_VARS_NAME` permanecem dados literais mesmo por meio de
referências a variáveis e salvamento/recarga. Elas não podem introduzir definições de tarefa, perfil ou
extensão. Um arquivo YAML de perfil separado está sujeito à mesma verificação de confiança de
substituição de comando que a configuração principal. Essas proteções estão incluídas na versão 0.13.0.

Arrays se expandem para argumentos separados e devem aparecer fora de aspas literais.
Valores escalares com aspas normais POSIX/PowerShell são suportados. Expansões complexas de shell,
here-documents e posições de interpolação escapadas falham explicitamente;
mova essa lógica para um script e use um array explícito de argumentos.

## Escopo de execução {#execution-scope}

Um pipeline propaga seu `target`, `workdir`, `env` e `timeout` de comando para suas
etapas e tarefas aninhadas. Um alvo explícito de etapa sobrescreve o alvo herdado;
opções do chamador sobrescrevem padrões da tarefa. O encaminhamento de ambiente inclui apenas
configuração explícita de alvo/tarefa/etapa/chamador. Comandos locais ainda herdam o
ambiente do processo local no adaptador local.

Uma tarefa de comando pode fornecer `targets` distintos para fan-out. Todo alvo é resolvido
antes do início dos comandos; o limite padrão de concorrência é 8. Defina `maxConcurrent`
quando um fan-out limitado menor ou maior for adequado. `target` e `targets`
são mutuamente exclusivos. Múltiplos alvos em definições de script ou pipeline são
rejeitados; chame tarefas explícitas por alvo em vez disso.

Um script é executado localmente. Os padrões de comando herdados configuram seu manipulador `$target`;
eles não alteram `process.cwd()`, não mutam `process.env`, não movem JavaScript para o
host remoto nem impõem um prazo a JavaScript arbitrário. Etapas de script em processo,
incluindo tarefas de script aninhadas, não podem ser executadas em um pipeline paralelo.

## Conclusão e falha {#completion-and-failure}

A CLI encerra com código diferente de zero em uma tarefa com falha. A API `TaskManager` retorna um
`TaskResult`; os chamadores devem inspecionar `success` em vez de presumir que uma promise
resolvida prova sucesso.

```typescript
import { ConfigurationManager, TaskManager } from '@xec-sh/ops';

const manager = new TaskManager({ configManager: new ConfigurationManager() });
const result = await manager.run('check');
if (!result.success) {
  throw result.error ?? new Error('Project checks failed');
}
```

Os resultados do pipeline preservam a ordem e os índices originais, mesmo quando nomes se repetem ou etapas
terminam concorrentemente. Etapas puladas incluem um motivo. `alwaysRun` executa limpeza
após uma falha; em um pipeline paralelo, ele aguarda toda etapa já iniciada.
Uma limpeza bem-sucedida não transforma a operação com falha em sucesso.

`failFast` interrompe o trabalho na fila; ele não cancela trabalho que já está em execução. A nova
tentativa automática é restrita a um único comando com saída diferente de zero confirmada. Um timeout
ou perda de resposta não é prova de que um efeito não ocorreu. A recuperação para operações críticas
exige um contrato de estado/propriedade específico da operação; um pipeline genérico de tarefas
não fornece transações duráveis nem rollback automático.

## Pré-visualização {#preview}

No Xec 0.13.0, `xec run <task> --dry-run` valida a estrutura da tarefa e exibe
as operações declaradas sem carregar scripts, resolver alvos, avaliar
condições ou executar provedores de valores executáveis. Valores que exigem avaliação
de comando ou provedor de segredos durante o carregamento da configuração causam uma recusa explícita.
Eles são desconhecidos, não substituídos por valores inventados.

O sucesso da pré-visualização significa que uma pré-visualização foi concluída. Não é um recibo de execução nem
prova de que um alvo está acessível. Use a versão 0.13.0 ou posterior para este contrato de pré-visualização.

## Limites deliberados {#deliberate-limits}

O executor de tarefas não implementa `hooks`, `emits`, assinaturas de eventos via
`on`, `cache`, `schedule`, `template` ou `dependsOn`. O Xec 0.13.0 rejeita essas
chaves em vez de ignorá-las silenciosamente, e o tipo público `TaskDefinition` não
as anuncia (`@xec-sh/ops/config/types`). `TaskStep.parallel` também é rejeitado; a concorrência pertence à
tarefa contêiner. Os manipuladores implementados `register`, `onSuccess` de etapa e
`onSuccess`/`onError` de tarefa continuam disponíveis. Use etapas explícitas, a API da operação
proprietária, um agendador externo e o cache da ferramenta de build quando aplicável.

`private` oculta uma tarefa da listagem comum. Não é autorização: um chamador
que conheça o nome ainda pode executá-la.

## Veja Também {#see-also}

- [Tarefas de comando e script](./simple-tasks.md)
- [Execução e recuperação de pipeline](./multi-step-tasks.md)
- [Comando `run`](../../commands/built-in/run.md)
- [Escolhendo CLI, scripts, tarefas ou APIs de biblioteca](../../introduction/when-to-use.md)
