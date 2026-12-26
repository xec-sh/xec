---
title: "Prompts"
description: "Prompts de texto, seleção, confirmação e data com validação e cancelamento"
slug: "/pt-br/docs/kit/prompts"
locale: "pt-br"
canonicalId: "kit/prompts"
canonicalSha256: "45e4702b9c5b8fdf"
---

# Prompts {#prompts}

Todo prompt retorna uma promise. Ctrl-C, Escape e um `signal` abortado resolvem com `CANCEL_SYMBOL`. Verifique com `isCancel` antes de usar o valor. Erros de renderização, callbacks ou streams rejeitam a promise após a restauração do terminal.

```typescript
import { text, isCancel } from '@xec-sh/kit';

const name = await text({ message: 'What is your name?' });
if (isCancel(name)) process.exit(0);
```

## text {#text}

Entrada de uma linha.

```typescript
import { text } from '@xec-sh/kit';

const name = await text({
  message: 'Project name?',
  placeholder: 'my-app',        // shown dimmed while empty
  initialValue: 'demo',         // pre-filled, editable
  defaultValue: 'fallback',     // used when submitted empty
});
```

Opções: `message` (obrigatório), `placeholder`, `initialValue`, `defaultValue`, `validate`.

## multiline {#multiline}

Entrada de múltiplas linhas. `Enter` insere uma quebra de linha; pressionar `Enter` duas vezes ao final da entrada envia o valor.

```typescript
import { multiline } from '@xec-sh/kit';

const description = await multiline({
  message: 'Describe the change',
  placeholder: 'What, and why',
});
```

Com `showSubmit: true`, um botão `[ submit ]` é renderizado abaixo do editor: `Tab` move o foco para ele, `Enter` no botão envia, e `Enter` dentro do editor sempre insere uma quebra de linha.

Opções: tudo o que `text` aceita, mais `showSubmit` (padrão `false`).

## confirm {#confirm}

Alternância sim/não, setas direcionais ou `y`/`n`.

```typescript
import { confirm } from '@xec-sh/kit';

const ok = await confirm({ message: 'Continue?' });          // boolean
const del = await confirm({
  message: 'Delete everything?',
  active: 'Delete',      // label for true (default "Yes")
  inactive: 'Keep',      // label for false (default "No")
  initialValue: false,
});
```

## password {#password}

Entrada mascarada.

```typescript
import { password } from '@xec-sh/kit';

const secret = await password({ message: 'Enter token:', mask: '*' });
```

## select {#select}

Escolha única a partir de uma lista.

```typescript
import { select } from '@xec-sh/kit';

const color = await select({
  message: 'Pick a color',
  options: [
    { value: 'red', label: 'Red' },
    { value: 'blue', label: 'Blue', hint: 'recommended' },
    { value: 'green', label: 'Green', disabled: true },
  ],
});
```

As opções aceitam arrays `readonly` e preservam tipos literais de valor. Uma string, número ou booleano pode usar seu próprio valor como rótulo. Objetos exigem um `label` explícito. Auxiliares genéricos sempre podem fornecer `{ value, label }`. Escolhas desabilitadas são excluídas do envio e da movimentação do cursor. `maxItems` limita a janela visível. `initialValue` pré-seleciona uma opção habilitada. `showInstructions: false` oculta o rodapé com dicas de teclado.

## multiselect {#multiselect}

Múltipla escolha; `Space` alterna a seleção, `Enter` envia.

```typescript
import { multiselect } from '@xec-sh/kit';

const tools = await multiselect({
  message: 'Select tools',
  options: [{ value: 'git' }, { value: 'docker' }, { value: 'k8s' }],
  required: false,        // allow empty selection
  initialValues: ['git'],
});
```

## groupMultiselect {#groupmultiselect}

Seleção múltipla com opções sob cabeçalhos de grupo; selecionar um cabeçalho seleciona o grupo inteiro.

```typescript
import { groupMultiselect } from '@xec-sh/kit';

const features = await groupMultiselect({
  message: 'Enable features',
  options: {
    Frontend: [{ value: 'react' }, { value: 'vue' }],
    Backend: [{ value: 'express' }, { value: 'fastify' }],
  },
});
```

## autocomplete {#autocomplete}

Seleção com filtragem por digitação sobre uma lista fixa de opções.

```typescript
import { autocomplete } from '@xec-sh/kit';

const pkg = await autocomplete({
  message: 'Search packages',
  options: [{ value: 'react' }, { value: 'vue' }, { value: 'svelte' }],
  filter: (search, option) => option.value.includes(search),  // optional; label/hint/value by default
});
```

`autocompleteMultiselect` oferece a mesma busca com seleção múltipla. `autocomplete({ completeOnTab: true, ... })` copia a escolha em foco para o campo de busca ao pressionar Tab. O prompt público `path` habilita o autocompletar por padrão. Escolhas com zero, falso e string vazia continuam sendo valores de opção válidos.

## path {#path}

```typescript
import { path, isCancel } from '@xec-sh/kit';

const directory = await path({
  message: 'Select a directory',
  root: process.cwd(),
  directory: true,
});
if (!isCancel(directory)) console.log(directory);
```

Digite um caminho para restringir as escolhas, use Tab para completar a entrada em foco e Enter para enviar.

## selectKey {#selectkey}

Responda pressionando uma única tecla — o `value` da opção é a tecla.

```typescript
import { selectKey } from '@xec-sh/kit';

const action = await selectKey({
  message: 'Action?',
  options: [
    { value: 'd', label: 'Deploy' },
    { value: 'r', label: 'Rollback' },
  ],
});
```

## date {#date}

Seletor de data; as setas direcionais alternam entre dia, mês e ano.

```typescript
import { date } from '@xec-sh/kit';

const when = await date({
  message: 'Pick a date',
  minDate: new Date(),
});
```

Opções: `format`, `initialValue`, `defaultValue`, `minDate`, `maxDate`, `validate`. Nomes de meses e mensagens de intervalo são localizados por meio de `updateSettings({ date: { ... } })`.

## group {#group}

Execute vários prompts em sequência e colete as respostas em um único objeto. Cada entrada recebe os `results` anteriores.

```typescript
import { group, text, select, cancel, isCancel } from '@xec-sh/kit';

const answers = await group(
  {
    name: () => text({ message: 'Name?' }),
    kind: () => select({ message: 'Kind?', options: [{ value: 'lib' }, { value: 'app' }] }),
    entry: ({ results }) => text({ message: `Entry point for ${results.name}?` }),
  },
  {
    onCancel: ({ results }) => {
      cancel(`Cancelled after ${Object.keys(results).length} answers`);
    },
  }
);
if (!isCancel(answers)) console.log(answers.name, answers.kind, answers.entry);
```

O cancelamento interrompe o grupo antes dos prompts seguintes. `onCancel` recebe os `results` parciais concluídos e o símbolo exato de cancelamento como `reason`. O grupo aguarda um callback assíncrono e então retorna `CANCEL_SYMBOL`. O chamador é responsável por qualquer encerramento do processo.

## Validação {#validation}

`text`, `multiline`, `password` e `date` aceitam a opção `validate`: uma função que retorna uma `string`/`Error` de erro (ou `undefined` para aceitar), ou um validador [Standard Schema](https://standardschema.dev) como Zod, Valibot ou ArkType.

```typescript
import { text } from '@xec-sh/kit';
import { z } from 'zod';

// A function
const age = await text({
  message: 'Enter your age:',
  validate(value) {
    if (!value) return 'Please enter a value';
    if (Number.isNaN(Number.parseInt(value, 10))) return 'Please enter a number';
    return undefined;
  },
});

// A schema — the first issue's message is shown
const name = await text({
  message: 'Enter your name (letters only)',
  validate: z.string().regex(/^[a-z]+$/i, 'Name can only contain letters'),
});
```

A validação é executada no envio e aceita callbacks e schemas assíncronos. O prompt exibe `settings.messages.validating` enquanto aguarda um resultado. O cancelamento permanece disponível, e um resultado tardio não pode reabrir um prompt já concluído.

```typescript
import { text } from '@xec-sh/kit';
import { stat } from 'node:fs/promises';

const file = await text({
  message: 'Existing file',
  async validate(value) {
    if (!value) return 'Enter a file path';
    try {
      return (await stat(value)).isFile() ? undefined : 'Select a file';
    } catch {
      return 'File is unavailable';
    }
  },
});
```

## Cancelamento {#cancellation}

Todo prompt resolve com o `CANCEL_SYMBOL` exportado quando o usuário cancela. `isCancel` é a guarda de tipo (*type guard*):

```typescript
import { text, isCancel } from '@xec-sh/kit';

const value = await text({ message: 'Name?' });
if (isCancel(value)) {
  // value has the exact type typeof CANCEL_SYMBOL
  process.exit(0);
}
// value is string here
```

Os prompts aceitam um `AbortSignal` por meio de `signal` e streams personalizados de `input`/`output`. O modo do terminal, a visibilidade do cursor e os listeners próprios são restaurados em todos os caminhos de conclusão. Um sinal já abortado antes da invocação retorna cancelamento sem assumir a posse do terminal.

## Saída acessível {#accessible-output}

`accessible: true` renderiza atualizações de prompt somente por acréscimo (*append-only*). Ele remove sequências de controle de terminal e preserva texto comum para leitores de terminal e transcrições. O mesmo resolvedor é usado por prompts, indicadores, logs e streams.

```typescript
import { text, isAccessible, updateSettings } from '@xec-sh/kit';

updateSettings({ accessible: true });
const name = await text({ message: 'Name?', accessible: isAccessible() });
```

A opção por chamada tem precedência sobre as configurações globais, seguidas pela variável de ambiente `ACCESSIBLE`. Um `false` explícito desabilita essa preferência. Valores de ambiente vazios, `0` e `false` são tratados como desabilitados. Prompts interativos ainda precisam de entrada. Aplicações de linha de comando devem selecionar um caminho não interativo explícito para CI e pipes.

## Teclado {#keyboard}

As setas direcionais navegam; `h`/`j`/`k`/`l` funcionam em qualquer lugar como atalhos do vim, e `Escape` cancela. Atalhos extras são registrados via `updateSettings({ aliases: { w: 'up' } })` — veja [Cores e Temas](./theming.md#global-settings).

## Veja também {#see-also}

- [Componentes](./components.md) - Spinners, progresso, notas
- [Tabelas](./table.md) - Tabelas estáticas e interativas
- [Cores e Temas](./theming.md) - Reestilizando todos os prompts de uma vez
