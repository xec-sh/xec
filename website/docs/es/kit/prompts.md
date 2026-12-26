---
title: "Prompts interactivos"
description: "Prompts de texto, selección, confirmación y fecha con validación y cancelación"
slug: "/es/docs/kit/prompts"
locale: "es"
canonicalId: "kit/prompts"
canonicalSha256: "45e4702b9c5b8fdf"
---

# Prompts {#prompts}

Cada prompt devuelve una promesa. Ctrl-C, Escape y una `signal` abortada se resuelven con `CANCEL_SYMBOL`. Comprueba con `isCancel` antes de usar el valor. Los errores de renderizado, devoluciones de llamada o flujos rechazan la promesa tras la limpieza del terminal.

```typescript
import { text, isCancel } from '@xec-sh/kit';

const name = await text({ message: 'What is your name?' });
if (isCancel(name)) process.exit(0);
```

## text {#text}

Entrada de una sola línea.

```typescript
import { text } from '@xec-sh/kit';

const name = await text({
  message: 'Project name?',
  placeholder: 'my-app',        // shown dimmed while empty
  initialValue: 'demo',         // pre-filled, editable
  defaultValue: 'fallback',     // used when submitted empty
});
```

Opciones: `message` (obligatoria), `placeholder`, `initialValue`, `defaultValue`, `validate`.

## multiline {#multiline}

Entrada de múltiples líneas. `Enter` inserta un salto de línea; presionar `Enter` dos veces al final de la entrada envía el valor.

```typescript
import { multiline } from '@xec-sh/kit';

const description = await multiline({
  message: 'Describe the change',
  placeholder: 'What, and why',
});
```

Con `showSubmit: true`, se renderiza un botón `[ submit ]` debajo del editor: `Tab` lo enfoca, `Enter` sobre el botón envía, y `Enter` dentro del editor siempre inserta un salto de línea.

Opciones: todo lo que acepta `text`, más `showSubmit` (por defecto `false`).

## confirm {#confirm}

Alternancia sí/no, teclas de flecha o `y`/`n`.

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

Entrada enmascarada.

```typescript
import { password } from '@xec-sh/kit';

const secret = await password({ message: 'Enter token:', mask: '*' });
```

## select {#select}

Elección única de una lista.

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

Las opciones aceptan arreglos de solo lectura y preservan los tipos literales de valor. Una cadena, número o booleano puede usar su valor como etiqueta. Los objetos requieren un `label` explícito. Los helpers genéricos siempre pueden proporcionar `{ value, label }`. Las opciones deshabilitadas quedan excluidas del envío y del movimiento del cursor. `maxItems` limita la ventana visible. `initialValue` preselecciona una opción habilitada. `showInstructions: false` oculta el pie con la guía de teclado.

## multiselect {#multiselect}

Selección múltiple; `Space` alterna, `Enter` envía.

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

Selección múltiple con opciones bajo encabezados de grupo; seleccionar un encabezado selecciona el grupo.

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

Selección con filtrado al escribir sobre una lista fija de opciones.

```typescript
import { autocomplete } from '@xec-sh/kit';

const pkg = await autocomplete({
  message: 'Search packages',
  options: [{ value: 'react' }, { value: 'vue' }, { value: 'svelte' }],
  filter: (search, option) => option.value.includes(search),  // optional; label/hint/value by default
});
```

`autocompleteMultiselect` ofrece la misma búsqueda con selección múltiple. `autocomplete({ completeOnTab: true, ... })` copia la opción enfocada en el campo de búsqueda al pulsar Tab. El prompt público `path` habilita el autocompletado por defecto. Los valores cero, falso y cadena vacía siguen siendo valores de opción válidos.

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

Escribe una ruta para acotar las opciones, usa Tab para completar la entrada enfocada y Enter para enviar.

## selectKey {#selectkey}

Responde con una sola pulsación de tecla: el `value` de la opción es la tecla.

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

Selector de fecha; las teclas de flecha mueven entre día, mes y año.

```typescript
import { date } from '@xec-sh/kit';

const when = await date({
  message: 'Pick a date',
  minDate: new Date(),
});
```

Opciones: `format`, `initialValue`, `defaultValue`, `minDate`, `maxDate`, `validate`. Los nombres de los meses y los mensajes de rango se localizan mediante `updateSettings({ date: { ... } })`.

## group {#group}

Ejecuta varios prompts en secuencia y recopila las respuestas en un objeto. Cada entrada recibe los `results` anteriores.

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

La cancelación detiene el grupo antes de los prompts siguientes. `onCancel` recibe los `results` completados parcialmente y el símbolo exacto de cancelación como `reason`. El grupo espera una devolución de llamada asíncrona y luego devuelve `CANCEL_SYMBOL`. El llamador es responsable de cualquier terminación del proceso.

## Validación {#validation}

`text`, `multiline`, `password` y `date` aceptan una opción `validate`: ya sea una función que devuelve un `string`/`Error` de error (o `undefined` para aceptar), o un validador de [Standard Schema](https://standardschema.dev) como Zod, Valibot o ArkType.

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

La validación se ejecuta al enviar y acepta devoluciones de llamada y esquemas asíncronos. El prompt muestra `settings.messages.validating` mientras espera un resultado. La cancelación sigue disponible y un resultado tardío no puede reabrir un prompt completado.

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

## Cancelación {#cancellation}

Cada prompt se resuelve con el `CANCEL_SYMBOL` exportado cuando el usuario cancela. `isCancel` es la guarda de tipo:

```typescript
import { text, isCancel } from '@xec-sh/kit';

const value = await text({ message: 'Name?' });
if (isCancel(value)) {
  // value has the exact type typeof CANCEL_SYMBOL
  process.exit(0);
}
// value is string here
```

Los prompts aceptan un `AbortSignal` mediante `signal` y flujos `input`/`output` personalizados. El modo del terminal, la visibilidad del cursor y los listeners propios se restauran en cada ruta de finalización. Una señal ya abortada antes de la invocación devuelve cancelación sin tomar propiedad del terminal.

## Salida accesible {#accessible-output}

`accessible: true` renderiza actualizaciones de prompts de solo anexión. Elimina las secuencias de control de terminal y preserva texto ordinario para lectores de terminal y transcripciones. Prompts, indicadores, logs y flujos usan el mismo resolvedor.

```typescript
import { text, isAccessible, updateSettings } from '@xec-sh/kit';

updateSettings({ accessible: true });
const name = await text({ message: 'Name?', accessible: isAccessible() });
```

La opción por llamada tiene prioridad sobre la configuración global, seguida de la variable de entorno `ACCESSIBLE`. Un `false` explícito deshabilita esa preferencia. Los valores de entorno vacíos, `0` y `false` se tratan como deshabilitados. Los prompts interactivos siguen necesitando entrada. Las aplicaciones de línea de comandos deben seleccionar una ruta no interactiva explícita para CI y tuberías.

## Teclado {#keyboard}

Las teclas de flecha navegan; `h`/`j`/`k`/`l` funcionan en todas partes como alias de vim, `Escape` cancela. Los alias adicionales se registran mediante `updateSettings({ aliases: { w: 'up' } })`; consulta [Colores y temas](./theming.md#global-settings).

## Véase también {#see-also}

- [Componentes](./components.md) - Spinners, progreso, notas
- [Tablas](./table.md) - Tablas estáticas e interactivas
- [Colores y temas](./theming.md) - Reestilizar todos los prompts a la vez
