---
sidebar_position: 2
title: "Configuración del shell"
description: "Selección de shell, entrecomillado y escapado de comandos multiplataforma para ejecución local"
slug: "/es/docs/targets/local/shell-config"
locale: "es"
canonicalId: "targets/local/shell-config"
canonicalSha256: "f9b2c8ac4aa1b460"
---

# Configuración del shell {#shell-configuration}

La opción `shell` controla si un comando se ejecuta a través de un shell y cuál se utiliza. Cada valor interpolado en una plantilla `` $`...` `` se entrecomilla automáticamente para ese shell.

## La opción `shell` {#the-shell-option}

`shell` es `boolean | string`:

- **`true` (predeterminado)** — delega en el manejo de shell integrado de Node: `/bin/sh -c "command"` en POSIX, `cmd.exe` en Windows. Esto es lo que se ejecuta cuando `shell` no se especifica.
- **una cadena** — la ruta o el nombre simple de un único ejecutable, invocado como `<shell> -c "command"`. Debe ser únicamente el ejecutable: `'/bin/bash -i'` no es una ruta válida y lanzarlo falla con `ENOENT` — no hay un campo separado para banderas adicionales.
- **`false`** — sin shell. `command` se ejecuta como `argv[0]` con `args` como sus argumentos; las tuberías, redirecciones y expansión `$VAR` no están disponibles.

```typescript
await $`ls -la`; // shell: true (default)

await $.shell('/bin/bash')`echo $BASH_VERSION`;
await $.shell('/bin/zsh')`echo $ZSH_VERSION`;

// Skip the shell. This needs args as a separate array, which the template
// literal form can't produce — it always collapses to one command string.
await $.exec('node', { args: ['--version'], shell: false });
```

`.shell(...)` existe tanto en `$` (persiste en el motor devuelto) como en un único comando pendiente — `` $`cmd`.shell('/bin/zsh') ``, aplicado antes de que comience.

Un shell especificado como cadena siempre se invoca con `-c`, razón por la cual funciona para shells que aceptan esa bandera para una cadena de comando — `bash`, `zsh`, `sh`, `dash` y `fish` lo hacen. En Windows, deja `cmd.exe` como predeterminado (`shell: true`): un `shell: 'cmd.exe'` explícito seguiría invocándose con `-c`, lo cual `cmd.exe` no entiende — necesita `/c`, así que no puede seleccionarse como shell de cadena de esta manera.

## Configuración del shell de un destino {#configuring-a-targets-shell}

```yaml
# .xec/config.yaml
targets:
  local:
    type: local
    shell: /bin/bash
```

No existe un campo `shellArgs` — `shell` es todo lo que hay, y acepta exactamente una ruta de ejecutable.

## Archivos de inicio {#startup-files}

Un shell especificado como cadena se ejecuta de forma no interactiva mediante `-c`, por lo que los archivos de inicio interactivos o de inicio de sesión no se cargan automáticamente:

| Shell | Cargado por `-c` |
|-------|------------------|
| bash  | `$BASH_ENV`, si está definido — no `.bashrc` ni `.bash_profile` |
| zsh   | `$ZDOTDIR/.zshenv` — no `.zshrc` |
| sh    | nada |

Carga explícitamente lo que necesites:

```typescript
await $.shell('/bin/bash')`source ~/.bashrc && my-alias`;
```

## Entrecomillado y escapado {#quoting-and-escaping}

Los valores interpolados en una plantilla `` $`...` `` se entrecomillan para el shell que los ejecutará. El dialecto (`'posix'`, `'cmd'` o `'powershell'`) se resuelve a partir de lo que `.shell(...)` tenga configurado en ese momento — no a partir del sistema operativo anfitrión:

```typescript
const userInput = "'; rm -rf /";
await $`echo ${userInput}`; // one literal argument, not executed

await $.shell('pwsh')`echo ${userInput}`; // quoted for PowerShell, even on Linux
```

El entrecomillado solo previene la inyección de *valores*. No puede impedir la inyección de *opciones* — un valor como `-rf` es un argumento bien formado en cualquier dialecto. Usa un separador explícito `--` en el sitio de llamada si un valor pudiera estar controlado por un atacante y leerse como una bandera.

Para entrecomillar un valor que estás ensamblando tú mismo en una cadena de comando — para `$.exec()`, un script generado o una línea de registro — en lugar de hacerlo mediante la plantilla con autoescapado:

```typescript
import { quoteForShell } from '@xec-sh/core';

const userInput = process.argv[2] ?? 'hello world';
const safe = quoteForShell(userInput, 'posix');
await $.exec('echo ' + safe);
```

## Portabilidad {#portability}

`sh` es exclusivo de POSIX — sin arreglos, sin `[[ ]]`, sin expansión de llaves:

```typescript
// Fails under /bin/sh
await $.shell('/bin/sh')`[[ -f file ]] && echo exists`;

// Works under any POSIX shell
await $`[ -f file ] && echo exists`;
await $.shell('/bin/bash')`[[ -f file ]] && echo exists`;
```

Nada de eso llega a Windows, cuyo shell predeterminado es `cmd.exe` — tiene `[`. Consulta [Windows y scripts multiplataforma](./cross-platform.md) para ver qué funciona igual entre sistemas operativos y qué no.

## Documentación relacionada {#related-documentation}

- [Descripción general local](./overview.md) - fundamentos del destino local
- [Windows y scripts multiplataforma](./cross-platform.md) - qué se comporta de forma idéntica en cada SO
- [Solución de problemas](./troubleshooting.md) - problemas comunes del shell
