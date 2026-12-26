---
title: "run"
description: "Execute uma tarefa do projeto, um programa local em JavaScript ou TypeScript ou uma avaliação interativa"
slug: "/pt-br/docs/commands/built-in/run"
locale: "pt-br"
canonicalId: "commands/built-in/run"
canonicalSha256: "de555a7a4f405345"
source_files:
  - apps/xec/src/commands/run.ts
  - apps/xec/src/utils/task-params.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
  - packages/ops/src/adapters/loader-adapter.ts
---

# run {#run}

`xec run` seleciona uma tarefa nomeada ou carrega um arquivo local em JavaScript/TypeScript. Use um
[comando do projeto](../custom/creating-commands.md) quando uma operação precisar de suas próprias opções,
ajuda e interface de CLI reutilizável.

## Sinopse {#synopsis}

```bash
xec run [fileOrTask] [args...] [options]
xec r [fileOrTask] [args...] [options]
xec run -e 'console.log("hello")'
xec run --repl
```

Use `pnpm exec xec` para uma CLI fixada ao projeto atual. `run` executa sob
o runtime que iniciou o Xec; ele não seleciona Node, Bun ou Deno por meio de uma
flag de runtime por comando.

## Escolhendo um arquivo ou tarefa {#choosing-a-file-or-task}

Um nome contendo `.`, `/` ou `\` é tratado como um caminho de arquivo. Caso contrário, o Xec procura
uma tarefa configurada e, em seguida, um arquivo existente sem extensão. Use `./script` para
selecionar um arquivo explicitamente. Arquivos JavaScript e TypeScript passam pelo carregador de
scripts; este não é um executor genérico de shebang ou binários arbitrários.

```bash
pnpm exec xec run .xec/scripts/report.ts
pnpm exec xec run check
```

Um campo `script:` na configuração de tarefa também é um caminho de arquivo, e não código-fonte inline.

## Opções {#options}

| Opção | Comportamento |
| --- | --- |
| `-e, --eval <code>` | Avalia JavaScript local com o contexto de script do Xec |
| `--typescript` | Habilita a transformação TypeScript para avaliação inline/REPL; arquivos `.ts` são tratados pelo carregador |
| `--repl` | Inicia o avaliador interativo |
| `--watch` | Observa um arquivo de script e o executa novamente em um novo processo quando houver alterações |
| `-p, --param <key=value>` | Parâmetro nomeado de tarefa; repita para múltiplos parâmetros |
| `-c, --config <path>` | Seleciona um arquivo explícito de configuração de tarefas em vez da descoberta de arquivos do projeto |
| `--dry-run` | `main` protegido: pré-visualiza sem carregar/avaliar programas ou valores executáveis de configuração |
| `--verbose`, `--quiet` | Controla os diagnósticos do comando |

O modo watch se aplica à execução de arquivos, não a tarefas nomeadas ou `--eval`. Ele executa novamente o
programa; não fornece propriedade de aplicação, verificações de integridade nem rollback.
Use o proprietário de runtime da aplicação quando essas garantias forem importantes.

Flags genéricas de formato de saída não convertem a saída arbitrária de `console.log` de um script
em JSON estruturado. Um programa destinado à automação deve emitir seu próprio
resultado estável e legível por máquina e usar um código de saída diferente de zero ou um erro lançado para sinalizar falha.

## Argumentos de script {#script-arguments}

```bash
pnpm exec xec run .xec/scripts/report.ts -- --format json --limit 20
```

O separador `--` impede que flags específicas do script sejam consumidas pelo Xec. O
script recebe as strings restantes através de `args` e do seu contexto de script;
o Xec não infere um esquema de argumentos da aplicação.

```typescript
// .xec/scripts/report.ts — run through xec, which supplies args.
console.log(JSON.stringify({ arguments: args }));
```

Scripts são executados localmente mesmo quando selecionam um alvo de comando SSH/contêiner/pod.
Apenas comandos invocados através desse alvo são executados lá. Operações arbitrárias de sistema de arquivos e
HTTP permanecem no processo JavaScript local.

## Parâmetros de tarefa {#task-parameters}

```bash
pnpm exec xec run report --format json --limit 20
pnpm exec xec run report -p format=json -p limit=20
pnpm exec xec run report -p 'tags=["api","worker"]'
```

Os valores reconhecem booleanos, números e JSON válido. A citação do shell ainda se aplica;
strings JSON precisam de aspas duplas dentro do argumento delimitado pelo shell. Nomes com pontos permanecem
chaves literais em vez de criar objetos aninhados. Pares `-p` explícitos têm
precedência sobre parâmetros analisados a partir de tokens finais da tarefa. Argumentos de tarefa sem nome
são rejeitados.

A definição de parâmetros da tarefa controla valores obrigatórios, padrões, tipos e
limites. Um parâmetro passado não é permissão para tratar seu conteúdo como código-fonte de shell.
Consulte [parâmetros de tarefas](../../configuration/tasks/simple-tasks.md#parameters).

## Pré-visualização e limite de versão {#preview-and-release-boundary}

A versão publicada **0.12.0** não respeita dry-run para execução de script/eval e possui interpolação
insegura de comandos YAML brutos. Não use o dry-run dessa versão como garantia de ausência de efeitos
nem passe entradas não confiáveis para seus comandos YAML.

No **Xec 0.13.0**, `--dry-run` não carrega scripts, não avalia código inline,
não inicia o REPL, não resolve alvos de tarefas, não executa condições nem inicializa provedores de segredos.
Se a configuração precisar de `${cmd:...}` ou de um valor de provedor de segredos, a pré-visualização falha com
um motivo explícito de valor desconhecido, mesmo quando essa configuração era confiável anteriormente.
As pré-visualizações de tarefas mostram operações definidas com valores não avaliados. Elas não são
recibos de execução, verificações de prontidão de alvos nem um rollback simulado.

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run .xec/scripts/report.ts --dry-run
```

Confirme que a versão que contém essas correções está instalada antes de depender
do novo comportamento.

## Erros e resultados {#errors-and-results}

Uma tarefa com falha faz a CLI falhar. O código de saída diferente de zero de um comando concluído é
preservado. Cancelamento ou perda de confirmação podem deixar um resultado desconhecido;
inspecione a operação subjacente antes de repetir um efeito colateral.

Chamadores de biblioteca usam `TaskManager.run()` e inspecionam `TaskResult.success`. A falha
de uma tarefa pode ser retornada como resultado em vez de rejeitada como Promise. Um script
que captura uma falha e sai normalmente declarou sucesso ao seu chamador.

`run` é implementado por `RunCommand`, `TaskManager`, `TaskExecutor` e pelo adaptador
compartilhado `ScriptLoader`. Configuração e tarefas ficam em `@xec-sh/ops`; não há um
`ScriptRunner` separado nem um motor de configuração duplicado específico da CLI.

## Veja também {#see-also}

- [Tarefas](../../configuration/tasks/overview.md)
- [APIs de CLI, scripts e biblioteca](../../introduction/when-to-use.md)
- [Comandos do projeto](../custom/creating-commands.md)
- [Referência de comandos](../cli-reference.md)
