---
sidebar_label: "Template Literals"
title: "API de Template Literals"
description: "Mantenha a sintaxe de comando confiável separada dos dados de argumento, com contratos explícitos de shell e argv"
slug: "/pt-br/docs/core/execution-engine/template-literals"
locale: "pt-br"
canonicalId: "core/execution-engine/template-literals"
canonicalSha256: "d6e0c2ac207d8c37"
---

# API de Template Literals {#template-literals-api}

Um template com tag separa o comando que você escreveu dos valores recebidos em tempo de execução.
As partes literais são sintaxe de programa confiável; os valores substituídos são argumentos.
Mantenha esse limite quando os valores vierem de um usuário, configuração, arquivo, API ou
outro comando.

```typescript
import { $ } from '@xec-sh/core';

const file = 'README.md';
const result = await $`wc -c -- ${file}`;
console.log(result.stdout);
```

Este exemplo usa ferramentas POSIX. Escolha ferramentas disponíveis no alvo de execução;
a interpolação segura não torna a sintaxe de shell nem os programas portáveis.

## Uso básico {#basic-usage}

Um template é um programa de shell. Operadores no seu texto literal, como `|`, `&&`
e `>`, são interpretados pelo shell selecionado. Operadores dentro de um valor interpolado
permanecem como dados.

```typescript
import { $ } from '@xec-sh/core';

const value = 'text; with $(shell syntax)';
const result = await $`printf '%s\n' ${value}`;
console.log(result.stdout);
```

Use um separador `--` explícito sempre que o programa chamado suportar um. O escape
impede que um valor se torne código de shell; ele não pode impedir um programa de tratar
um argumento como `--delete` como uma opção.

## Escape automático {#automatic-escaping}

O uso de aspas segue o shell de destino: palavras entre aspas simples no POSIX, strings literais
do PowerShell ou a codificação suportada do `cmd.exe`. O shell é selecionado por meio da
configuração do motor ou do alvo, e não inferido a partir do próprio argumento.

**Limite de versão:** o tratamento de aspas ao redor e as regras fail-closed abaixo
são correções no **Xec 0.13.0**, e não na versão publicada 0.12.0. Na 0.12.0, coloque substituições
escalares fora de aspas literais; use arrays de argumentos explícitos com `shell: false`
quando dados arbitrários exatos forem necessários.

No Xec 0.13.0, valores escalares normais entre aspas em POSIX e PowerShell também são
suportados. Não adicione aspas apenas para escapar um argumento; o Xec já faz isso.

```typescript
import { $ } from '@xec-sh/core';

const name = 'Engineer';
await $`printf '%s\n' ${name}`;
```

Expansões complexas de shell, here-documents, literais com aspas ANSI-C e interpolação
após um escape ou dentro de um comentário são rejeitados quando um template contém
valores. Arrays entre aspas são rejeitados porque uma palavra entre aspas não pode representar
vários argumentos. Resolva uma operação separadamente ou use um script com arrays de argumentos
explícitos; não contorne a recusa usando `.raw` para entradas não confiáveis.

A expansão de porcentagem do `cmd.exe`, a expansão atrasada e quebras de linha não podem ser
neutralizadas de forma confiável pelo escape com circunflexo em todos os modos de invocação. O `main` endurecido recusa
esses valores interpolados e a interpolação dentro de aspas literais do cmd. A execução direta via
argv é o caminho apropriado. Bytes NUL são rejeitados porque as strings de argumento do sistema
operacional não podem contê-los.

## Argumentos diretos sem shell {#direct-arguments-without-a-shell}

Use o objeto de comando público quando você tiver um executável e um array de argumentos:

```typescript
import { $ } from '@xec-sh/core';

const values = ['a b', '%PATH%', '$(not executed)', 'line1\nline2'];
const result = await $.execute({
  command: process.execPath,
  args: ['-e', 'console.log(JSON.stringify(process.argv.slice(1)))', '--', ...values],
  shell: false,
});
console.log(result.stdout);
```

Isso preserva os limites dos argumentos sem um parser de shell. O programa chamado
ainda interpreta suas próprias opções e entradas; valide essa semântica separadamente.
Um adaptador remoto pode precisar codificar o argv para seu transporte, portanto consulte o contrato
do alvo em vez de presumir que todo protocolo remoto oferece argv nativo.

## Tipos de dados e seu tratamento {#data-types-and-their-handling}

| Valor | Representação |
| --- | --- |
| String | Um argumento escapado |
| Número ou booleano | Seu valor textual |
| Array | Argumentos escapados separados; um array vazio não contribui com nenhum |
| Objeto simples | Texto JSON como um argumento |
| `null` ou `undefined` | Um argumento vazio, preservando sua posição |
| Promise/thenable | Aguardado antes da renderização |
| Resultado de execução | Sua saída de texto sem espaços nas extremidades |

Chame uma função para usar seu valor de retorno; interpolar uma referência de função não
a invoca. Evite objetos não serializáveis como entrada de comando: objetos circulares
podem recorrer à sua representação em string, o que não é um contrato de dados útil.

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
await $`wc -c -- ${files}`;

const flags = process.env['VERBOSE'] === '1' ? ['--verbose'] : [];
await $`git status ${flags}`;
```

Não use `undefined` para omitir uma flag: ele contribui com um argumento vazio. Construa um
array apenas com os argumentos realmente necessários.

## Promises e valores assíncronos {#promises-and-async-values}

Um resultado de comando retornado permanece como dado na operação seguinte:

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
await $`printf 'Revision: %s\n' ${revision}`;
```

Valores de Promise são aguardados antes de o comando iniciar. Criar uma Promise de entrada
pode, por si só, iniciar trabalho, portanto a avaliação tardia de um template não é uma prévia sem efeitos
de todo o código usado para construir suas entradas.

## Modo Raw - Sem escape {#raw-mode---without-escaping}

`$.exec(command)` aceita uma string de comando completa e confiável. `$.raw` é um template
com tag que insere valores literalmente. Ambos dão deliberadamente à sua entrada autoridade de programa
de shell.

```typescript
import { $ } from '@xec-sh/core';

// Static program source owned by this script.
const command = 'git status --short';
const result = await $.exec(command);
console.log(result.stdout);
```

Não construa essas strings com parâmetros de usuário, respostas de API, segredos ou stdout
de comandos. Um arquivo de configuração local não é automaticamente confiável apenas por
estar em disco. Comandos de tarefa YAML no `main` endurecido usam o mesmo limite literal/dados do Core;
eles não transformam todo valor resolvido em código `.raw`.

## Trabalhando com ambiente {#working-with-environment}

Passe o ambiente explícito através da API de comando:

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node --version`.env({ NODE_ENV: 'test' });
console.log(result.stdout);
```

Use o contrato de ambiente/stdin do alvo para credenciais e registre segredos
para redação em diagnósticos. Escapar não é redigir: colocar um segredo em um
argumento pode expô-lo através dos metadados do processo, mesmo que o shell não possa executá-lo
como código.

## Tratamento de erros em Template Literals {#error-handling-in-template-literals}

Comandos rejeitam em caso de falha por padrão. `.nothrow()` permite inspecionar o resultado
de um comando concluído; verifique `ok` ou `exitCode`. Isso não transforma perda de transporte ou
cancelamento não confirmado em sucesso.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) console.log('Working tree has changes');
else if (!result.ok) throw new Error(`git diff failed: ${result.exitCode}`);
```

Aguarde o comando cuja conclusão importa. Uma confirmação perdida não é evidência de que
uma operação remota não fez nada, e repetir um comando exige uma decisão específica para
a operação.

## Depurando Template Literals {#debugging-template-literals}

O modo verbose e eventos `command:start` descrevem a execução. Eles não são APIs de
dry-run. `ProcessPromise.toString()` não expõe um plano de comando resolvido. Para
uma automação revisável, separe a validação pura de entrada/plano da execução e
mantenha provedores com efeitos colaterais fora dos caminhos de pré-visualização.

## Veja também {#see-also}

- [Configuração de shell local](../../targets/local/shell-config.md)
- [Scripts portáveis](../../introduction/portable-scripts.md)
- [Contrato de valores e pré-visualização de tarefas](../../configuration/tasks/overview.md)
- [Erros de execução](./features/error-handling.md)
