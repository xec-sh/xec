---
title: "Contexto de Execução de Scripts"
description: "Escolha onde os comandos executam, leia argumentos de script e mantenha efeitos locais e remotos explícitos."
slug: "/pt-br/docs/scripting/basics/execution-context"
locale: "pt-br"
canonicalId: "scripting/basics/execution-context"
canonicalSha256: "aa7257aba154e9da"
---

# Contexto de Execução de Scripts {#script-execution-context}

Um script é executado no processo local do Xec. Seus comandos podem rodar localmente ou no
host SSH, contêiner Docker ou pod Kubernetes selecionado pela CLI. Essa distinção
importa: ler um arquivo local e executar um comando em um servidor são efeitos separados.

## Entendendo `$target` e `$` {#understanding-target-and-}

| Motor | Onde seus comandos executam |
| --- | --- |
| `$` | A máquina local executando o Xec |
| `$target` | O alvo selecionado por `xec run`, `xec on` ou `xec in` |

`xec run inspect.ts`, `xec inspect.ts` e `xec -e` vinculam ambos os motores à máquina
local. `xec on hosts.staging inspect.ts` vincula `$target` ao host SSH
configurado; `$` permanece local. Selecionar um alvo remoto não move o script em si.

```typescript
// inspect.ts — Node must be installed on the selected target.
const local = await $`${process.execPath} --version`;
const selected = await $target`node --version`;
console.log({ local: local.stdout.trim(), target: selected.stdout.trim() });
```

Um comando remoto que falhou não deve fazer fallback para `$`: isso mudaria qual
máquina recebe a operação. Trate a falha ou interrompa o fluxo de trabalho.

## Variáveis globais de contexto {#global-context-variables}

O Xec fornece estes valores quando carrega um script:

| Global | Significado |
| --- | --- |
| `$` | Motor de execução local chamável |
| `$target` | Motor de execução chamável vinculado ao alvo selecionado |
| `$targetInfo` | Identidade e configuração do alvo |
| `args` | Argumentos passados ao script, sem o executável ou o caminho do script |
| `argv` | Interpretador, caminho do script e depois os argumentos do script |
| `__filename`, `__dirname` | O arquivo e diretório locais do script |

Essas globais pertencem ao executor do Xec. Um `node inspect.ts` comum não as
fornece. Bibliotecas destinadas a ambos os ambientes devem aceitar um motor como
argumento em vez de depender de globais de ambiente.

### Informações do alvo {#target-information}

`$targetInfo.type` é `local`, `ssh`, `docker` ou `kubernetes`. `name` identifica
o alvo selecionado; `host`, `container`, `pod` e `namespace` são metadados
opcionais para o tipo de alvo correspondente.

```typescript
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(`Inspecting ${target.type}: ${target.name}`);
if (target.type === 'ssh') console.log(target.host);
```

Use a identidade para validar as pré-condições de um script. Não registre o objeto
`config` completo em log: ele pode conter configurações de autenticação.

## Funções utilitárias {#utility-functions}

O executor também fornece utilitários de `@xec-sh/ops`, incluindo `fs`, `path`,
`os`, `glob`, `which`, `sleep`, `retry`, `within`, `parseArgs`, `yaml` e `csv`.
Os auxiliares de terminal incluem `log`, `echo`, `prism`, `kit` e `spinner`.

```typescript
const files = await glob('src/**/*.ts');
console.log(`${files.length} local source files`);
```

Utilitários de sistema de arquivos operam na máquina local, mesmo quando `$target` é remoto.
`glob` retorna caminhos relativos ao seu diretório de trabalho com separadores `/` em todas as
plataformas; `{ absolute: true }` retorna caminhos absolutos nativos. `*` corresponde dentro de um
diretório e `**` pode cruzar diretórios. Veja [Configuração do TypeScript](./typescript-setup.md#type-definitions-for-global-context)
para as declarações globais completas e configuração do editor.

## Trabalhando com múltiplos alvos {#working-with-multiple-targets}

Execute o mesmo script contra um alvo declarado:

```bash
xec run inspect.ts
xec on hosts.staging inspect.ts
xec in containers.app inspect.ts
xec in pods.app inspect.ts
```

Dentro do script, use `$target` para comandos destinados a essa seleção. Se um
script exige um tipo de alvo específico, rejeite uma seleção incompatível antes de fazer
alterações:

```typescript
if ($targetInfo.type !== 'ssh') {
  throw new Error('Select an SSH target with xec on hosts.<name> inspect.ts');
}
const version = await $target`node --version`;
console.log(version.stdout.trim());
```

Para vários alvos configurados independentemente em um fluxo de trabalho, use os
[adaptadores Core](../../core/execution-engine/adapters/concept.md) ou um
[pipeline](../../ops/pipeline.md). Reutilize seus contratos de conexão e cancelamento
em vez de invocar outro processo CLI para reconstruir um alvo.

## Análise de parâmetros {#parameter-parsing}

Um script recebe `args` brutos. O `parseArgs` fornecido lida com flags simples,
pares `--key=value` e argumentos posicionais:

```typescript
// xec inspect.ts --label=staging --verbose
const options = parseArgs(args);
console.log(options.label);   // 'staging'
console.log(options.verbose); // true
console.log(options._);       // positional arguments
```

Os valores permanecem strings ou booleanos. Valide valores obrigatórios antes dos efeitos.
Quando um fluxo de trabalho precisar de opções tipadas, texto de ajuda ou autocompletar, defina um
[comando de projeto](../../commands/custom/creating-commands.md) com o esquema de comando do Xec
em vez de construir outro analisador de argumentos.

Flags pertencentes à CLI, como `--watch` e `--dry-run`, são consumidas pelo executor.
Coloque-as após `--` para passá-las ao script: `xec run inspect.ts -- --dry-run`.
Um script que recebe esse argumento deve implementar seu próprio comportamento de dry-run.

## Isolamento de contexto {#context-isolation}

Uma invocação da CLI tem seu próprio processo. O Xec restaura as globais que injetou quando
o script termina. Ele não faz sandbox do script nem rastreia valores arbitrários
atribuídos a `globalThis`.

O modo watch executa o código novamente no mesmo processo. Auxiliares com escopo de módulo e limpeza
explícita evitam vazamento de estado, timers ou recursos entre execuções. Só execute
scripts e importações em que você confia.

## Contexto REPL {#repl-context}

Inicie o executor interativo com `xec run --repl`. Ele fornece os mesmos motores locais
e globais utilitárias. Comandos do REPL do Node, como `.help` e `.clear`, são
comandos com ponto (dot-commands), não funções JavaScript.

```text
> await $`node --version`
> .help
> .clear
```

## Extensão personalizada de contexto {#custom-context-extension}

Prefira uma função normal com um argumento de motor explícito. Ela pode ser importada,
testada e usada local ou remotamente sem alterar globais:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

async function nodeVersion(engine: CallableExecutionEngine): Promise<string> {
  const result = await engine`node --version`;
  return result.stdout.trim();
}

console.log(await nodeVersion($target));
```

## Variáveis de ambiente {#environment-variables}

Comandos locais herdam o ambiente do processo local. Declare o ambiente de comandos
remotos explicitamente com `.env()`; não presuma que o alvo possui suas variáveis ou
ferramentas locais.

```typescript
const version = await $target`node --version`.env({ NODE_ENV: 'production' });
console.log(version.stdout.trim());
```

O Xec lê `XEC_CONFIG` para selecionar um arquivo de configuração, `XEC_PROFILE` para selecionar um
perfil e `XEC_DEBUG` para saída de depuração. Sobrescritas de configuração são limitadas a
caminhos de dados suportados, como `XEC_VARS_APP_NAME`; uma variável de ambiente não pode
substituir o comando de uma tarefa. Veja [variáveis de ambiente](../../configuration/variables/environment.md)
para o contrato exato de configuração. Passe segredos por meio do ambiente pretendido
ou do provedor de segredos e mantenha seus valores fora de strings de comando e logs.

## Boas práticas {#best-practices}

- Valide o alvo e os argumentos antes de fazer alterações.
- Mantenha a preparação local em `$` e as operações no alvo selecionado em `$target`.
- Use interpolação em template literal com tag para dados; use `exec` com `args` e
  `shell: false` quando nenhum shell for necessário.
- Preserve falhas e cancelamento. `.nothrow()` permite inspecionar o código de saída de um
  comando concluído; isso não prova que uma operação remota perdida não teve efeito.
- Assuma a propriedade dos recursos que você criar e aguarde sua limpeza no bloco `finally`.

## Exemplo completo {#complete-example}

Esta inspeção somente leitura exige Node no alvo selecionado. Uma falha no alvo
encerra o script; ela nunca repete o comando localmente.

```typescript
// inspect.ts
if (typeof $target === 'undefined' || typeof $targetInfo === 'undefined') {
  throw new Error('Run with xec run, xec on, or xec in');
}
const options = parseArgs(args);
const label = typeof options.label === 'string' ? options.label : $targetInfo.name;
const result = await $target`node --version`;
console.log(`${label}: ${result.stdout.trim()}`);
```

```bash
xec on hosts.staging inspect.ts --label=staging
```

## Guias relacionados {#related-guides}

- [Scripts portáveis](../../introduction/portable-scripts.md)
- [Configuração do TypeScript](./typescript-setup.md)
- [Comandos de projeto](../../commands/custom/creating-commands.md)
- [Tratamento de erros](../../core/execution-engine/features/error-handling.md)
