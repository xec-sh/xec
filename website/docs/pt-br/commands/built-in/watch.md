---
title: "watch"
description: "Monitore diretórios específicos e execute comandos, tarefas ou scripts"
slug: "/pt-br/docs/commands/built-in/watch"
locale: "pt-br"
canonicalId: "commands/built-in/watch"
canonicalSha256: "6b3ef19a55d62c93"
---

# watch {#watch}

Monitore arquivos em um alvo local, SSH, Docker ou Kubernetes e execute uma ação quando alterações forem observadas. Use um diretório de código-fonte pequeno em vez de todo o checkout quando arquivos gerados e dependências não forem relevantes.

## Sinopse {#synopsis}

```bash
xec watch <target> [paths...] [options]
```

## Argumentos {#arguments}

- `<target>`: `local`, `hosts.name`, `containers.name` ou `pods.name`.
- `[paths...]`: diretórios a monitorar; o padrão é o diretório atual.

## Opções {#options}

| Opção | Significado |
| --- | --- |
| `--command <command>` | Executa um comando de shell no alvo selecionado. |
| `--task <task>` | Executa uma tarefa Xec configurada. |
| `--script <script>` | Executa um script JavaScript ou TypeScript pelo Xec. |
| `--pattern <pattern>` | Inclui um padrão de nome base; pode ser repetido. |
| `--exclude <pattern>` | Exclui caminhos; a semântica depende do alvo, conforme abaixo. |
| `-d, --debounce <ms>` | Atrasa a ação após uma rajada de alterações; padrão `300`. |
| `--initial` | Executa uma vez após o observador estar pronto. |
| `--poll` | Usa polling do sistema de arquivos para um alvo **local**. |
| `--interval <ms>` | Intervalo de polling local ou intervalo de fallback remoto; padrão `1000`. |
| `-p, --profile <profile>` | Seleciona um perfil de configuração. |
| `-i, --interactive` | Solicita o alvo, os caminhos e a ação interativamente. |
| `-c, --config <path>` | Seleciona um arquivo de configuração. |
| `--dry-run` | Imprime o alvo, os caminhos e a ação selecionados sem iniciá-los. |
| `--quiet`, `--verbose` | Controla a saída de diagnóstico. |

Informe uma ação: `--command`, `--task` ou `--script`.

## Exemplos {#examples}

```bash
xec watch local src --pattern '*.ts' --command 'pnpm test'
xec watch local src --script ./scripts/build.ts --initial
xec watch local src styles --pattern '*.ts' --pattern '*.css' --task build
xec watch local src --poll --interval 1000 --command 'pnpm build'
xec watch hosts.dev /app/src --command 'systemctl reload myapp'
xec watch containers.app /src --pattern '*.js' --command 'npm run build'
xec watch pods.frontend /app --exclude node_modules --task reload
xec watch local --interactive
```

## Sintaxe de padrões {#pattern-syntax}

`--pattern` corresponde a um **nome base** (basename), não a um caminho relativo completo. Use padrões simples com `*` e `?`, por exemplo `*.ts` ou `config?.json`. Repita a opção para vários tipos de arquivo. Expansão de chaves e globs de caminho recursivos não são um contrato de correspondência suportado.

No código-fonte atual, todos os sinais de pontuação em um padrão de nome de arquivo são interpretados literalmente, exceto `*` e `?`. Por exemplo, o padrão `*.ts` corresponde a `report.ts` e ignora `reports`.

Um caminho posicional local como `src/**/*.ts` seleciona a raiz de monitoramento `src` e corresponde recursivamente ao segmento final do seu nome base. Prefira uma raiz explícita e `--pattern '*.ts'`; isso também deixa claro o escopo verificado.

## Padrões de exclusão {#exclude-patterns}

Para monitoramento local, as exclusões são fragmentos literais de caminho. Use `node_modules`, `.git`, `dist` ou `.test.`; `**/*.test.*` não é um glob de exclusão local.

```bash
xec watch local src --exclude .test. --exclude generated --task build
```

Em alvos remotos, as exclusões são passadas para `inotifywait --exclude`, cujo mecanismo de correspondência é uma expressão regular. O fallback remoto baseado em `stat` não fornece eventos de exclusão por arquivo.

## Tipos de ação {#action-types}

Comandos são executados no alvo selecionado. Scripts usam o carregador de scripts do Xec com o alvo selecionado e o motor de execução em seu contexto. Tarefas usam a definição de tarefa configurada no projeto. Uma ação com falha é relatada e o monitoramento continua.

## Debounce {#debouncing}

Alterações dentro do intervalo de silêncio são combinadas em uma única ação agendada. Um intervalo maior reduz o trabalho ao salvar vários arquivos:

```bash
xec watch local src --task build --debounce 1000
```

O debounce não é um agendador de builds: uma alteração posterior pode iniciar uma ação enquanto a ação anterior ainda está em execução. Workflows que precisam serializar ou coordenar builds devem controlar essa política por meio da [API de workflow do Ops](../../ops/workflow.md).

## Polling vs observadores nativos {#polling-vs-native-watchers}

O monitoramento local nativo usa `fs.watch` do Node e depende de notificações do sistema operacional. Selecione `--poll` para sistemas de arquivos em que essas notificações não sejam confiáveis. O polling verifica as raízes selecionadas a cada intervalo e observa a identidade do arquivo, tamanho e metadados de modificação; ele pode detectar substituições atômicas mesmo quando quem grava preserva o horário de modificação.

O polling consome trabalho do sistema de arquivos proporcional aos arquivos selecionados. Ele não observa alterações que são criadas e removidas inteiramente entre duas varreduras. Nenhum dos modos é um diário durável de eventos.

## Implementação do monitoramento remoto {#remote-watching-implementation}

Alvos SSH, Docker e Kubernetes executam `inotifywait` por meio da execução de comandos de seu respectivo alvo. Quando essa ferramenta está indisponível, o shell remoto recorre à comparação do horário máximo de modificação de arquivo. `--interval` é arredondado para segundos inteiros, com mínimo de um segundo. `stat` GNU e BSD são suportados.

Esse fallback relata alterações no nível de diretório, não uma sequência sem perdas de adições e exclusões de arquivos; uma alteração que deixe o horário máximo de modificação inalterado pode não ser detectada. `--poll` seleciona o backend local `FileWatcher` e não força um transporte remoto diferente. Não há garantia de reconexão automática quando um processo ou conexão de monitoramento remoto falha.

## Tratamento de erros {#error-handling}

O observador local só fica pronto quando todas as raízes são aceitas. Raízes ausentes ou ilegíveis falham antes da mensagem de prontidão ou da ação inicial. Um erro posterior do observador ou fechamento inesperado faz o comando em primeiro plano falhar e libera seus recursos de monitoramento. Falhas de ação são separadas: elas são registradas enquanto o observador continua monitorando.

## Tratamento de sinais {#signal-handling}

O primeiro `SIGINT` ou `SIGTERM` cancela o comando e aguarda a limpeza de suas ações próprias e do observador. O Xec relata o tempo decorrido na limpeza. Um segundo sinal de encerramento força explicitamente a saída; isso pode deixar a limpeza incompleta. Não há manipulador `SIGUSR1` para recarregamento de configuração.

## Códigos de saída {#exit-codes}

O status de saída é `130` após `SIGINT` e `143` após `SIGTERM`. Um dry run bem-sucedido retorna `0`; erros de configuração ou tempo de execução do observador usam os [códigos de saída da CLI](../cli-reference.md#exit-codes) compartilhados, incluindo `10` para caminho ausente e `11` para permissão negada.

## Configuração {#configuration}

Os padrões do comando ficam em `commands.watch` no `.xec/config.yaml`:

```yaml
commands:
  watch:
    debounce: 300
    poll: false
    interval: 1000
    initial: false
```

## Monitoramento programático {#programmatic-watching}

O observador compartilhado está disponível em `@xec-sh/loader/watch`. Seus padrões diferem dos da CLI: debounce de `200` ms, apenas extensões de script e exclusões para `node_modules`, `.git`, `dist`, `coverage` e `.turbo`. Defina `extensions: []` para observar todos os tipos de arquivo. `ignore` contém fragmentos literais de caminho.

No código-fonte atual, tanto os observadores nativos quanto os que usam polling procuram esses fragmentos nos caminhos relativos a cada raiz selecionada. Por exemplo, se você definir explicitamente `dist/src` como raiz de monitoramento, os filtros padrão incluirão `dist/src/index.ts` e continuarão a excluir `dist/src/dist/generated.ts`.

```typescript
import { FileWatcher } from '@xec-sh/loader/watch';

const watcher = new FileWatcher(['src', 'styles'], {
  poll: true, pollInterval: 1000, extensions: [],
});
watcher.on('change', event => console.log(event.type, event.relativePath));
watcher.on('error', error => { console.error(error); process.exitCode = 1; });
watcher.once('ready', () => console.log('All roots are watched'));
watcher.start();
// The owner later calls watcher.close().
```

Anexe ouvintes antes de `start()`. `ready` significa que cada raiz selecionada está sendo monitorada; `error` fecha o observador e `close` relata esse limite do ciclo de vida. Os eventos contêm um `path` absoluto e um `relativePath` relativo à raiz monitorada. `persistent` tem padrão `true`; use `false` apenas para um observador em segundo plano que não deva manter o processo vivo. `close()` é idempotente. Iniciar um observador já iniciado não cria inscrição duplicada; um observador fechado não pode ser reiniciado.

O chamador é responsável por qualquer build inicial. O observador não sintetiza uma alteração inicial de arquivo nem serializa manipuladores de eventos assíncronos.

## Comandos relacionados {#related-commands}

- [run](run.md): executa scripts e tarefas.
- [on](on.md): executa comandos em hosts SSH.
- [in](in.md): executa comandos em contêineres ou pods.
- [logs](logs.md): inspeciona logs de alvos.
