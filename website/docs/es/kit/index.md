---
title: "Biblioteca Kit"
description: "Prompts de terminal, indicadores de carga, tablas y colores para aplicaciones de línea de comandos"
slug: "/es/docs/kit"
locale: "es"
canonicalId: "kit/index"
canonicalSha256: "0d6d1eff3673bdf5"
---

# Biblioteca Kit {#kit-library}

`@xec-sh/kit` proporciona la interfaz de terminal para el CLI de Xec y funciona como una biblioteca independiente para prompts, indicadores de carga (spinners), barras de progreso, tablas y colores. Es compatible con Node.js 20+ y Bun 1.2+. Kit 0.13 no tiene dependencias en tiempo de ejecución. Los controles de terminal y los colores comparten el módulo ANSI propio de Kit.

Configure el [registro del proyecto](../introduction/installation.md#project-installation) para npm.

```bash
npm install --save-exact @xec-sh/kit@0.13.10
```

El núcleo de prompts está adaptado de [Clack](https://github.com/bombshell-dev/clack) (MIT).

## Un flujo completo de prompts {#a-complete-prompt-flow}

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

## Qué se encuentra dónde {#what-is-where}

| Área | Exportaciones | Página |
|------|---------|------|
| Prompts de entrada | `text`, `multiline`, `confirm`, `password`, `select`, `multiselect`, `groupMultiselect`, `autocomplete`, `autocompleteMultiselect`, `selectKey`, `date`, `path`, `group`, `isCancel`, `CANCEL_SYMBOL` | [Prompts](./prompts.md) |
| Componentes de salida | `log`, `note`, `box`, `spinner`, `progress`, `tasks`, `taskLog`, `intro`, `outro`, `cancel`, `stream` | [Componentes](./components.md) |
| Tablas | `table`, `interactiveTable`, `exportToCSV` y otros exportadores | [Tablas](./table.md) |
| Colores y tema | `prism`, `settings`, `updateSettings`, `DEFAULT_THEME`, `isAccessible` | [Colores y temas](./theming.md) |

## Reglas de diseño {#design-rules}

- **Cada prompt es cancelable.** Ctrl-C, Escape y una señal abortada devuelven `CANCEL_SYMBOL`. `isCancel` acota el tipo del resultado antes de usarlo. Un grupo cancelado detiene sus prompts restantes.
- **Un tema, siete roles.** Los componentes nunca codifican colores de forma rígida — los obtienen de un tema (`accent`, `activity`, `success`, `warning`, `error`, `info`, `muted`) que una sola llamada a `updateSettings` reestiliza. Consulte [Colores y temas](./theming.md).
- **Unicode con respaldo ASCII.** Los símbolos, fotogramas de spinner y bordes se degradan automáticamente en terminales sin soporte Unicode.
- **La salida accesible es compartida.** Las opciones por llamada, la configuración global y `ACCESSIBLE` seleccionan el renderizado solo de adición (append-only) para prompts e indicadores.
- **La validación es conectable.** Los prompts aceptan una función simple o cualquier validador compatible con [Standard Schema](https://standardschema.dev) con resultados síncronos o asíncronos. Consulte [Prompts](./prompts.md#validation).

## Uso en scripts de Xec {#use-in-xec-scripts}

Los scripts de Xec obtienen el kit sin instalarlo — está disponible como el global `kit` y mediante `prism` para colores:

```typescript
// deploy.ts — run with: xec deploy.ts
const env = await kit.select({
  message: 'Deploy where?',
  options: [{ value: 'staging' }, { value: 'production' }],
});
```

## Ejecutar la galería de componentes {#run-the-component-gallery}

Cada ejemplo de Kit es ejecutable con Bun desde la raíz del repositorio, sin necesidad de compilar el paquete:

```bash
bun packages/kit/examples/01-text.ts
bun packages/kit/examples/15-interactive-table.ts
bun packages/kit/examples/20-full-app.ts
ACCESSIBLE=1 NO_COLOR=1 bun packages/kit/examples/17-stream.ts
```

La [galería de 21 ejemplos](https://github.com/xec-sh/xec/tree/main/packages/kit/examples) abarca prompts, validación, autocompletado, tablas, streaming, temas y cancelación. Los ejemplos del espacio de trabajo importan la entrada de código fuente pública; las aplicaciones instaladas importan `@xec-sh/kit`. Los ejemplos mantienen el estado en memoria y usan valores sintéticos; no despliegan infraestructura.

El asistente de color en terminal de Kit se llama `prism`. Es independiente del sistema de diseño React Omnitron Prism utilizado para renderizar este sitio web de documentación.

## Véase también {#see-also}

- [Prompts](./prompts.md)
- [Componentes](./components.md)
- [Tablas](./table.md)
- [Colores y temas](./theming.md)
