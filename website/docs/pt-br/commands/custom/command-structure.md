---
title: "Estrutura de Comandos"
description: "Como os comandos nativos da CLI são estruturados e despachados"
slug: "/pt-br/docs/commands/custom/command-structure"
locale: "pt-br"
canonicalId: "commands/custom/command-structure"
canonicalSha256: "3f78e4d86da98778"
source_files:
  - apps/xec/src/main.ts
  - apps/xec/src/utils/command-base.ts
  - apps/xec/src/utils/command-manifest.ts
  - apps/xec/src/utils/cli-command-manager.ts
---

# Estrutura de Comandos {#command-structure}

Como os comandos nativos da CLI são montados e como uma invocação chega até
eles. Esta é uma documentação interna — nada aqui é necessário para escrever
seus próprios comandos; para isso, consulte
[Criando Comandos](./creating-commands.md).

## Layout do Código-Fonte {#source-layout}

- `apps/xec/src/main.ts` — configuração do programa e roteamento de invocação
- `apps/xec/src/utils/command-manifest.ts` — nomes, descrições e aliases dos
  comandos nativos
- `apps/xec/src/utils/command-base.ts` — `BaseCommand`, `SubcommandBase`,
  estrutura de opções
- `apps/xec/src/commands/*.ts` — um módulo por comando nativo
- `apps/xec/src/utils/cli-command-manager.ts` — descoberta e carregamento de
  comandos dinâmicos a partir de `.xec/commands/`

## O Manifesto de Comandos {#the-command-manifest}

`xec --help` precisa de um nome e uma linha de descrição por comando — não das
implementações. Um manifesto carrega os metadados de que a ajuda precisa sem
importar ansiosamente cada implementação e suas dependências. O módulo de um
comando é importado somente quando esse comando é efetivamente invocado:

```typescript
// apps/xec/src/utils/command-manifest.ts
export interface CommandManifestEntry {
  name: string;         // as typed
  description: string;  // as shown in `xec --help`
  aliases: string[];    // alternative names
  module: string;       // module under ./commands/ that registers it
}

export const COMMAND_MANIFEST: readonly CommandManifestEntry[] = [
  { name: 'config', description: 'Manage Xec configuration', aliases: ['conf', 'cfg'], module: 'config' },
  { name: 'copy',   description: 'Copy files between targets', aliases: ['cp'], module: 'copy' },
  // Other built-in commands are declared by the same manifest.
];
```

Divergências entre o manifesto e os módulos reais são detectadas por
`apps/xec/test/command-manifest.test.ts`, que carrega todos os módulos e falha
caso os dois não concordem.

Na inicialização, `registerBuiltInCommands()` (em `main.ts`) importa o único
módulo ao qual a palavra do comando resolvido se refere (`findCommand()` resolve
nomes e aliases — `xec cfg` carrega o módulo `config`). Todos os outros
comandos são registrados como stubs apenas com o nome, a descrição e os aliases
do manifesto. O parser raiz distingue valores de opções da palavra do comando:
`xec --cwd /x config get` seleciona `config`, e não `/x`. Se um stub descrito
for invocado, sua ação registra o schema nativo real e analisa a invocação.

Comandos dinâmicos recebem o mesmo tratamento: seu nome, sua descrição e suas
strings literais de `.alias()` são lidos diretamente do texto-fonte sem
importar o arquivo, e o módulo é importado apenas na invocação. É por isso que
a descrição e os aliases de um comando dinâmico aparecem em `--help` sem que o
arquivo seja executado.

## BaseCommand {#basecommand}

Todo comando nativo é uma classe que estende `BaseCommand`
(`apps/xec/src/utils/command-base.ts`). O construtor recebe uma configuração
declarativa; `create()` a transforma em um `Command` do commander:

```typescript
import type { Command } from 'commander';

export interface CommandConfig {
  name: string;
  description: string;
  aliases?: string[];
  arguments?: string;              // commander argument spec, e.g. '[fileOrTask]'
  options?: Array<{
    flags: string;
    description: string;
    defaultValue?: any;
  }>;
  examples?: Array<{ command: string; description: string }>;
  validateOptions?: (options: any) => void;
}

export abstract class BaseCommand {
  constructor(protected config: CommandConfig) { /* ... */ }
  abstract create(): Command; // Implemented by the internal CLI base class
  abstract execute(args: any[]): Promise<void>;
}
```

`create()` adiciona três opções a todo comando — `-o, --output <format>`
(`text|json|yaml|csv`), `-c, --config <path>` e `--dry-run` — além dos
argumentos, aliases e opções personalizadas declarados. As formas curtas `-v` e
`-q` pertencem à raiz; as formas longas `--verbose` e `--quiet` também são
registradas no comando. Uma flag declarada não é evidência de que todo comando
suporta todo formato de saída ou pré-visualização: a ação responsável valida
essas combinações antes dos efeitos. Os exemplos declarados são anexados à
saída de `--help`.

### De argv para execute() {#from-argv-to-execute}

O manipulador de ação que `create()` instala desempacota o formato de chamada
`(...positionals, options, command)` do commander, mescla as opções do comando
com `verbose`/`quiet` do programa raiz, preserva a proveniência das opções do
Commander, executa o hook `validateOptions` se declarado, configura o
formatador de saída e, por fim, chama:

`this.execute([...positionalArgs, this.options])`. Esse é um formato de chamada
interno, não um script autônomo.

Assim, dentro de `execute()`, o objeto de opções mesclado é o **último**
elemento e os argumentos posicionais vêm antes dele — o padrão que todo
comando segue:

```typescript
// A standalone illustration of the argument shape, not a public RunCommand class.
function readArguments(args: unknown[]) {
  const fileOrTask = args[0];
  const options = args[args.length - 1];
  return { fileOrTask, options };
}
```

Qualquer exceção lançada de dentro de `execute()` é capturada pelo manipulador
de ação e encaminhada para `handleError()` de `@xec-sh/ops`, que imprime o erro
aprimorado e encerra com o código do seu mapeamento `getExitCode()` — a tabela
está na [referência da CLI](../cli-reference.md#exit-codes).

### Registro {#registration}

Um módulo de comando exporta por padrão uma função que o registra:

A função de registro nativa instancia a classe do comando e passa `cmd.create()`
para `program.addCommand(...)`. Comandos de projeto usam o registro público
`command(program)` mostrado em [Criando Comandos](./creating-commands.md) e não
importam os internos `RunCommand` ou `BaseCommand`.

### Auxiliares cientes de configuração {#configuration-aware-helpers}

`BaseCommand` carrega o maquinário de que um comando precisa para trabalhar com
a configuração do projeto; tudo isso é inicializado sob demanda por
`initializeConfig()`:

- `initializeConfig(options)` — constrói um `ConfigurationManager`
  (respeitando `--config` e o perfil), um `TargetResolver` e um `TaskManager`.
- `getCommandDefaults()` — os padrões próprios do comando vindos da seção
  `commands.<name>` da configuração; `applyDefaults()` mescla somente após
  validar contra o schema nativo real. Valores explícitos prevalecem sobre
  valores configurados, e a configuração sobrescreve os padrões do parser.
  Apenas comandos que declaram suporte a padrões de configuração participam.
- `resolveTarget(spec)` / `findTargets(pattern)` — busca de alvos configurados
  (`hosts.web-1`, `containers.*`).
- `createTargetEngine(target)` — mapeia um alvo resolvido para um motor de
  execução: `local` retorna o `$` global, enquanto `ssh`/`docker`/`kubernetes`
  retornam `$.ssh(...)`, `$.docker(...)`, `$.k8s(...)` construídos a partir da
  configuração do alvo (incluindo política de chave de host SSH e `env` por
  alvo).

### Auxiliares de saída e interação {#output-and-interaction-helpers}

Uma UX uniforme vem da classe base, em vez de cada comando individualmente:
`output()`/`table()` passam pelo `OutputFormatter` e respeitam
`-o text|json|yaml|csv`; `startSpinner()`/`stopSpinner()` e `log()` respeitam o
modo silencioso; ações interativas usam `@xec-sh/kit` e devem tratar o
cancelamento explicitamente; `isDryRun()`/`isVerbose()`/`isQuiet()` leem as
opções mescladas.

### SubcommandBase {#subcommandbase}

Comandos que são grupos de subcomandos (`docker` é um deles) estendem
`SubcommandBase`, implementam `setupSubcommands(command)` e herdam um
`execute()` que exibe a ajuda quando nenhum subcomando é informado.

`ConfigAwareCommand` é um alias de retrocompatibilidade para `BaseCommand` —
alguns módulos ainda o importam por esse nome.

## Roteamento de Invocação {#invocation-routing}

`run()` em `main.ts` roteia o código-fonte atual nesta ordem. O limite
explícito de argv local e o escopo corrigido de opções são mais recentes que o
npm 0.12.0:

1. Um `--version`/`-V` isolado imprime a versão e encerra — sem carregar
   comandos, sem ler configuração.
2. Resolve opções raiz e aplica `--cwd`. Um `-- <executable> [args]` explícito
   executa o argv local sem carregar comandos de projeto, configuração ou alvos.
3. Descobre o comando nativo selecionado. `-e` / `--eval` e `--repl` na raiz
   roteiam pelo comando `run`; as mesmas grafias após a palavra de um comando
   pertencem àquele comando ou script.
4. Uma palavra de comando que seja um caminho de script executa pelo runtime de
   scripts.
5. Um nome de tarefa configurada não pertencente a um comando executa pelo
   `TaskManager`, com a mesma gramática de parâmetros nomeados de
   `xec run <task>`.
6. Outros nomes de executáveis rodam localmente com argv literal. Não há formas
   diretas com prefixo de alvo; `on`, `in` e as definições de tarefa são
   responsáveis pela seleção de alvo. Um provável erro de digitação de um
   comando nativo que não esteja no PATH recebe uma sugestão e encerra com
   `127`.
7. O despacho nativo do Commander trata comandos nativos e de projeto por nome
   ou alias. Sem argumentos exibe a ajuda; opções ou argumentos inválidos são
   erros de análise sintática.

## Tópicos Relacionados {#related-topics}

- [Criando Comandos](./creating-commands.md) — escrevendo comandos dinâmicos em
  `.xec/commands/`
- [Testando Comandos](./command-testing.md) — estratégias de teste
- [Referência da CLI](../cli-reference.md) — flags, variáveis de ambiente,
  códigos de saída
