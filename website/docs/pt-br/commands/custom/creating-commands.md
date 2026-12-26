---
title: "Criando Comandos Personalizados"
description: "Adicionando comandos específicos do projeto em .xec/commands"
slug: "/pt-br/docs/commands/custom/creating-commands"
locale: "pt-br"
canonicalId: "commands/custom/creating-commands"
canonicalSha256: "714b83351ff4258b"
---

# Criando Comandos Personalizados {#creating-custom-commands}

Use um comando de projeto quando uma operação precisar de seus próprios argumentos, validação e ajuda. Coloque-o em `.xec/commands/` e invoque-o como `xec <name>`. Use uma tarefa para uma sequência configurada ou um script TypeScript para um programa reutilizável; um comando personalizado não exige um segundo executor de CLI.

## Estrutura do Comando {#command-structure}

Um arquivo de comando exporta uma função que recebe o programa [Commander](https://github.com/tj/commander.js) da CLI e se registra nele:

```typescript
// .xec/commands/greet.ts
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('greet [name]')
    .description('Print a greeting')
    .allowUnknownOption(false)
    .allowExcessArguments(false)
    .option('-u, --uppercase', 'Shout it')
    .action(async (name = 'World', options: { uppercase?: boolean }) => {
      const greeting = `Hello, ${name}!`;
      log.success(options.uppercase ? greeting.toUpperCase() : greeting);
    });
}
```

```bash
xec greet Alice --uppercase
# HELLO, ALICE!
```

A exportação pode se chamar `command`, `setup` ou ser a exportação padrão — o carregador aceita todas as três. O nome registrado deve corresponder ao nome do arquivo descoberto (ou ao seu nome aninhado). O TypeScript é transformado sob demanda; importar um comando deve apenas registrar seu esquema. Coloque os efeitos colaterais dentro de sua ação, para que a ajuda e a descoberta permaneçam seguras. Instale `commander` como uma dependência de desenvolvimento para obter o tipo `Command` usado nesses exemplos.

O carregador 0.13.0 preserva o diretório original para importações TypeScript aninhadas, incluindo importações feitas posteriormente por uma ação. Ele requer os hooks de módulo síncronos do Node (Node 22.15 ou posterior com essa API; a CLI requer Node 22.18). Em vez disso, o npm 0.12.0 realoca uma entrada transformada para `.xec/.tmp/`, de modo que importações relativas e `import.meta.url` podem apontar para o local errado. Essa correção está disponível na versão 0.13.0.

## O que um Comando Pode Usar {#what-a-command-can-use}

### Globais de script — sem importações {#script-globals--no-imports}

Todas as variáveis globais disponíveis para scripts `xec run` também estão disponíveis dentro de um comando: `$`, `kit`, `log`, `prism`, `glob`, `fs`, `retry`, `sleep`, `within`, `yaml` e o restante. Consulte o [Contexto de Execução](../../scripting/basics/execution-context.md) para ver a lista completa.

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program.command('source-count')
    .description('Count project TypeScript source files')
    .allowExcessArguments(false)
    .action(async () => {
      const files = await glob(['src/**/*.ts']);
      log.info(`${files.length} TypeScript files`);
    });
}
```

### Importações tipadas — mesmo em um projeto mínimo {#typed-imports--even-in-a-bare-project}

Para IntelliSense e dependências explícitas, importe os pacotes estaticamente. Na CLI do Node suportada, `@xec-sh/core`, `@xec-sh/ops`, `@xec-sh/kit` e `@xec-sh/loader` são dependências incorporadas e são fornecidas ao seu comando quando o projeto não as tiver instalado. Um projeto que *tenha* instalado uma delas — para fixar uma versão — mantém sua própria cópia: a resolução comum sempre prevalece. Instale os pacotes no projeto quando precisar de tipos no editor ou de uma versão de runtime fixada. Outras importações de terceiros devem ser declaradas e instaladas pelo projeto.

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';
import type { ExecutionResult } from '@xec-sh/core';

export function command(program: Command) {
  program
    .command('status')
    .description('Show git status, typed')
    .action(async () => {
      const result: ExecutionResult = await $`git status --short`;
      log.info(`${result.lines().length} changed files`);
    });
}
```

### Alvos {#targets}

O motor controla a execução remota e sua política de transporte. Faça a pré-visualização antes de criar o motor ou executar qualquer comando; uma flag por si só não torna uma ação segura para pré-visualização. Este exemplo somente leitura exige uma impressão digital de chave de host verificada de forma independente e um agente SSH:

```typescript
import type { Command } from 'commander';
import { $ } from '@xec-sh/core';

export function command(program: Command) {
  program.command('check-host <host>')
    .description('Read uptime from a verified SSH host')
    .requiredOption('--host-key <fingerprint>', 'Verified SHA256 host fingerprint')
    .option('--username <name>', 'Remote account', 'deploy')
    .option('--dry-run', 'Print the target without connecting')
    .allowExcessArguments(false)
    .action(async (host: string, options: { hostKey: string; username: string; dryRun?: boolean }) => {
      if (options.dryRun) {
        log.info(`Would read uptime from ${options.username}@${host}`);
        return;
      }
      const remote = $.ssh({ host, username: options.username,
        expectedHostFingerprint: options.hostKey, agent: process.env.SSH_AUTH_SOCK });
      const result = await remote`uptime`.timeout(10_000);
      log.info(result.stdout.trim());
    });
}
```

Uma implantação também precisa do contrato de artefato, propriedade e recuperação da aplicação. Enviar um diretório e reiniciar um processo não constitui uma implantação transacional. Reutilize a API de implantação proprietária em vez de incorporar um protocolo de release separado em uma ação da CLI.

### Configuração do projeto {#project-configuration}

A configuração que o restante da CLI utiliza está a apenas uma importação de distância:

```typescript
import type { Command } from 'commander';
import { ConfigurationManager } from '@xec-sh/ops';

export function command(program: Command) {
  program
    .command('hosts')
    .description('List configured SSH targets')
    .action(async () => {
      const config = await new ConfigurationManager().load();
      const hosts = config.targets?.hosts ?? {};
      for (const name of Object.keys(hosts)) {
        log.info(name);
      }
    });
}
```

## Descoberta {#discovery}

O Xec procura arquivos de comando em:

1. `.xec/commands/` e `.xec/cli/` no diretório atual
2. `.xec/commands/` em diretórios pai, até três níveis acima
3. Diretórios em `XEC_COMMANDS_PATH`, separados pelo delimitador de caminho da plataforma (`:` no Unix, `;` no Windows no código-fonte atual; o npm 0.12.0 divide por `:`)

Arquivos com extensões `.js`, `.mjs`, `.ts` e `.tsx` são registrados; `.test.*`, `.spec.*` e arquivos ocultos iniciados por ponto são ignorados. Um comando dinâmico com o mesmo nome de um comando nativo o substitui.

### Comandos aninhados {#nested-commands}

Subdiretórios tornam-se nomes separados por dois-pontos:

:::filetree{title=".xec/commands/"}
- `db/`
  - `migrate.ts` — xec db:migrate
  - `backup.ts` — xec db:backup
- `cache/`
  - `clear.ts` — xec cache:clear
:::
## Descrições e Aliases Sem Execução {#descriptions-and-aliases-without-execution}

`xec --help` deve imprimir uma linha por comando sem executar todos os arquivos de comando — carregar todos eles executaria uma transformação TypeScript e tudo o que cada arquivo importa apenas para imprimir uma frase. Portanto, a descoberta *lê* o arquivo e extrai:

1. O primeiro argumento literal `.description('...')`, ou uma propriedade literal `description: '...'`
2. Caso contrário, a primeira linha de um comentário `/** ... */` que inicia o arquivo
3. Caso contrário, um comentário de linha `// Description: ...`

Aliases funcionam da mesma maneira: strings literais `.alias('...')` e `.aliases([...])` são respeitadas antes mesmo de o arquivo ser carregado, de modo que `xec dep` encontra seu comando `deploy`. Uma descrição ou alias *computado* em tempo de execução fica invisível até que o comando seja realmente invocado — mantenha-os literais.

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('deploy')
    .alias('dep')                       // found without executing the file
    .description('Deploy the app')      // ditto
    .action(async () => { /* ... */ });
}
```

O comando efetivamente invocado é sempre carregado por completo, portanto suas próprias opções e `--help` são reais.

## Erros e Códigos de Saída {#errors-and-exit-codes}

Lançar uma exceção em uma ação é reportado e encerra o processo com código diferente de zero — em CI, esse é o resultado observável. Um comando que falhou pode já ter aplicado alterações; preserve sua causa e inspecione o destino antes de tentar novamente:

```typescript
import type { Command } from 'commander';

export function command(program: Command) {
  program
    .command('migrate')
    .description('Run database migrations')
    .action(async () => {
      // The normal execution error retains status, bounded output and cause.
      // Do not retry a migration until its effects have been inspected.
      await $`./bin/migrate`;
    });
}
```

## Testando Comandos {#testing-commands}

Um arquivo de comando é um módulo; teste-o como tal:

Importe a função `command` exportada do seu arquivo de comando real em uma suíte Vitest e registre-a em uma nova instância de `Command` do Commander. Valide o nome registrado, as opções e a descrição, e invoque a CLI real para verificar seu comportamento observável de execução. O [guia de testes de comandos](./command-testing.md#output-capture) contém um teste completo contra a CLI instalada.

De ponta a ponta, a própria CLI funciona como ambiente de teste:

```bash
xec greet Alice --uppercase
xec --help | grep greet
```

## Solução de Problemas {#troubleshooting}

```bash
# See discovery: which directories were scanned, what was found, load errors
XEC_DEBUG=1 xec --help

# A command that fails to load reports its real error here too —
# a syntax error is a syntax error, not "command not found"
XEC_DEBUG=1 xec your-command
```

No carregador 0.13.0, nenhum código-fonte TypeScript realocado é gravado em disco. `import.meta.url` mantém a URL do arquivo original com uma consulta privada de grafo; use `fileURLToPath(import.meta.url)` para obter o caminho ou `new URL('./asset', import.meta.url)` para dados relativos. Cada carregamento recebe estado ESM local independente; pacotes simples e CommonJS mantêm o cache normal do Node. A CLI retém o grafo durante a ação e a limpeza e, em seguida, cancela o registro de seus hooks. Trata-se de código local confiável, não de uma sandbox.

Mantenedores de bibliotecas podem usar `ModuleGraph` de `@xec-sh/loader` na versão 0.13.0. Mantenha-o ativo durante callbacks diferidos e descarte-o após a conclusão deles. O descarte não desfaz efeitos colaterais nem remove entradas do registro ESM do Node; use um processo novo para ciclos ilimitados de observação e recarregamento. O npm 0.12.0 ainda grava a entrada temporária e a retém quando `XEC_DEBUG` está habilitado.

## Compartilhando Comandos {#sharing-commands}

- `XEC_COMMANDS_PATH=/path/to/shared/commands` adiciona um diretório à descoberta
- O `.xec/commands/` de um diretório pai atende a todos os projetos abaixo dele — a raiz de um monorepo é o local natural para comandos compartilhados
