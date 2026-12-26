---
title: "Biblioteca Kit"
description: "Prompts de terminal, spinners, tabelas e cores para aplicações de linha de comando"
slug: "/pt-br/docs/kit"
locale: "pt-br"
canonicalId: "kit/index"
canonicalSha256: "0d6d1eff3673bdf5"
---

# Biblioteca Kit {#kit-library}

`@xec-sh/kit` fornece a UI de terminal para a CLI do Xec e funciona como uma biblioteca independente para prompts, spinners, barras de progresso, tabelas e cores. Ela suporta Node.js 20+ e Bun 1.2+. O Kit 0.13 não possui dependências em tempo de execução. Controles de terminal e cores compartilham o próprio módulo ANSI do Kit.

Configure o [registro do projeto](../introduction/installation.md#project-installation) para o npm.

```bash
npm install --save-exact @xec-sh/kit@0.13.10
```

O núcleo de prompts é adaptado de [Clack](https://github.com/bombshell-dev/clack) (MIT).

## Um Fluxo Completo de Prompt {#a-complete-prompt-flow}

```typescript
import { intro, outro, text, select, confirm, isCancel } from '@xec-sh/kit';

async function configure() {
  intro('create-app');
  const name = await text({ message: 'Project name?' });
  if (isCancel(name)) return;

  const template = await select({
    message: 'Pick a template',
    options: [
      { value: 'ts', label: 'TypeScript' },
      { value: 'js', label: 'JavaScript' },
    ],
  });
  if (isCancel(template)) return;

  const approved = await confirm({ message: 'Use these settings?' });
  if (approved !== true) return;
  outro(`${name} uses ${template}`);
}

await configure();
```

## O Que Está Onde {#what-is-where}

| Área | Exportações | Página |
|------|-------------|--------|
| Prompts de entrada | `text`, `multiline`, `confirm`, `password`, `select`, `multiselect`, `groupMultiselect`, `autocomplete`, `autocompleteMultiselect`, `selectKey`, `date`, `path`, `group`, `isCancel`, `CANCEL_SYMBOL` | [Prompts](./prompts.md) |
| Componentes de saída | `log`, `note`, `box`, `spinner`, `progress`, `tasks`, `taskLog`, `intro`, `outro`, `cancel`, `stream` | [Componentes](./components.md) |
| Tabelas | `table`, `interactiveTable`, `exportToCSV` e outros exportadores | [Tabelas](./table.md) |
| Cores e tema | `prism`, `settings`, `updateSettings`, `DEFAULT_THEME`, `isAccessible` | [Cores e Temas](./theming.md) |

## Regras de Design {#design-rules}

- **Todo prompt é cancelável.** Ctrl-C, Escape e um sinal abortado retornam `CANCEL_SYMBOL`. `isCancel` restringe o tipo do resultado antes do uso. Um grupo cancelado interrompe seus prompts restantes.
- **Um tema, sete papéis.** Os componentes nunca codificam cores fixas — eles usam um tema (`accent`, `activity`, `success`, `warning`, `error`, `info`, `muted`) que uma única chamada a `updateSettings` reestiliza. Veja [Cores e Temas](./theming.md).
- **Unicode com fallback ASCII.** Símbolos, quadros de spinner e bordas degradam automaticamente em terminais sem suporte a Unicode.
- **Saída acessível compartilhada.** Opções por chamada, configurações globais e `ACCESSIBLE` selecionam renderização append-only para prompts e indicadores.
- **Validação conectável.** Prompts aceitam uma função simples ou qualquer validador [Standard Schema](https://standardschema.dev) com resultados síncronos ou assíncronos. Veja [Prompts](./prompts.md#validation).

## Uso em Scripts Xec {#use-in-xec-scripts}

Scripts Xec recebem o kit sem precisar instalá-lo — ele está disponível como a global `kit` e via `prism` para cores:

```typescript
// deploy.ts — run with: xec deploy.ts
const env = await kit.select({
  message: 'Deploy where?',
  options: [{ value: 'staging' }, { value: 'production' }],
});
```

## Execute a galeria de componentes {#run-the-component-gallery}

Todo exemplo do Kit pode ser executado com o Bun a partir da raiz do repositório, sem compilar o pacote:

```bash
bun packages/kit/examples/01-text.ts
bun packages/kit/examples/15-interactive-table.ts
bun packages/kit/examples/20-full-app.ts
ACCESSIBLE=1 NO_COLOR=1 bun packages/kit/examples/17-stream.ts
```

A [galeria com 21 exemplos](https://github.com/xec-sh/xec/tree/main/packages/kit/examples) cobre prompts, validação, autocompletar, tabelas, streaming, temas e cancelamento. Os exemplos do workspace importam a entrada pública do código-fonte; aplicações instaladas importam `@xec-sh/kit`. Os exemplos mantêm o estado em memória e usam valores sintéticos; eles não implantam infraestrutura.

O auxiliar de cores de terminal do Kit chama-se `prism`. Ele é separado do design system React Omnitron Prism usado para renderizar este site de documentação.

## Veja Também {#see-also}

- [Prompts](./prompts.md)
- [Componentes](./components.md)
- [Tabelas](./table.md)
- [Cores e Temas](./theming.md)
