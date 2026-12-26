---
sidebar_label: "Plantillas literales"
title: "API de plantillas literales"
description: "Mantén la sintaxis de comandos confiable separada de los datos de argumentos, con contratos explícitos de shell y argv"
slug: "/es/docs/core/execution-engine/template-literals"
locale: "es"
canonicalId: "core/execution-engine/template-literals"
canonicalSha256: "d6e0c2ac207d8c37"
---

# API de plantillas literales {#template-literals-api}

Una plantilla etiquetada separa el comando que escribiste de los valores recibidos en tiempo de ejecución. Las partes literales son sintaxis de programa confiable; los valores sustituidos son argumentos. Mantén ese límite cuando los valores provengan de un usuario, una configuración, un archivo, una API u otro comando.

```typescript
import { $ } from '@xec-sh/core';

const file = 'README.md';
const result = await $`wc -c -- ${file}`;
console.log(result.stdout);
```

Este ejemplo utiliza herramientas POSIX. Elige herramientas disponibles en el destino de ejecución; la interpolación segura no hace que la sintaxis del shell ni los programas sean portables.

## Uso básico {#basic-usage}

Una plantilla es un programa de shell. Los operadores en su texto literal, como `|`, `&&` y `>`, son interpretados por el shell seleccionado. Los operadores dentro de un valor interpolado permanecen como datos.

```typescript
import { $ } from '@xec-sh/core';

const value = 'text; with $(shell syntax)';
const result = await $`printf '%s\n' ${value}`;
console.log(result.stdout);
```

Usa un separador explícito `--` cuando el programa invocado lo admita. El escapado impide que un valor se convierta en código fuente de shell; no puede impedir que un programa trate un argumento como `--delete` como una opción.

## Escapado automático {#automatic-escaping}

El entrecomillado sigue al shell de destino: palabras con comillas simples POSIX, cadenas literales de PowerShell o la codificación admitida de `cmd.exe`. El shell se selecciona mediante la configuración del motor o del destino, no se infiere del propio argumento.

**Límite de versión:** el manejo de comillas envolventes y las reglas de fallo cerrado siguientes son correcciones en **Xec 0.13.0**, no en la versión publicada 0.12.0. En 0.12.0, coloca las sustituciones escalares fuera de las comillas literales; usa arreglos de argumentos explícitos con `shell: false` cuando se requieran datos arbitrarios exactos.

En Xec 0.13.0, también se admiten valores escalares normales entrecomillados en POSIX y PowerShell. No añadas comillas simplemente para escapar un argumento; Xec ya lo hace.

```typescript
import { $ } from '@xec-sh/core';

const name = 'Engineer';
await $`printf '%s\n' ${name}`;
```

Las expansiones complejas de shell, los here-documents, los literales entrecomillados ANSI-C y la interpolación después de un escape o dentro de un comentario se rechazan cuando una plantilla contiene valores. Los arreglos entrecomillados se rechazan porque una palabra entrecomillada no puede representar varios argumentos. Resuelve una operación por separado o usa un script con arreglos de argumentos explícitos; no omitas el rechazo con `.raw` para entradas no confiables.

La expansión con porcentaje de `cmd.exe`, la expansión retardada y los saltos de línea no se pueden neutralizar de forma fiable mediante el escapado con acento circunflejo en todos los modos de invocación. La rama `main` reforzada rechaza esos valores interpolados y la interpolación dentro de comillas literales de cmd. La ejecución directa por argv es la vía adecuada. Los bytes NUL se rechazan porque las cadenas de argumentos del sistema operativo no pueden contenerlos.

## Argumentos directos sin shell {#direct-arguments-without-a-shell}

Usa el objeto de comando público cuando tengas un ejecutable y un arreglo de argumentos:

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

Esto preserva los límites de los argumentos sin un analizador de shell. El programa invocado sigue interpretando sus propias opciones y entradas; valida esa semántica por separado. Un adaptador remoto puede necesitar codificar argv para su transporte, así que consulta el contrato de su destino en lugar de asumir que cada protocolo remoto ofrece argv nativo.

## Tipos de datos y su manejo {#data-types-and-their-handling}

| Valor | Representación |
| --- | --- |
| Cadena | Un argumento escapado |
| Número o booleano | Su valor textual |
| Arreglo | Argumentos escapados separados; un arreglo vacío no aporta ninguno |
| Objeto plano | Texto JSON como un único argumento |
| `null` o `undefined` | Un argumento vacío, conservando su posición |
| Promesa/thenable | Se espera (`await`) antes de renderizar |
| Resultado de ejecución | Su salida de texto recortada |

Llama a una función para usar su valor de retorno; interpolar una referencia de función no la invoca. Evita objetos no serializables como entrada de comandos: los objetos circulares pueden recurrir a su representación de cadena, lo que no es un contrato de datos útil.

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
await $`wc -c -- ${files}`;

const flags = process.env['VERBOSE'] === '1' ? ['--verbose'] : [];
await $`git status ${flags}`;
```

No uses `undefined` para omitir una bandera: aporta un argumento vacío. Construye un arreglo con los argumentos que realmente necesites.

## Promesas y valores asíncronos {#promises-and-async-values}

Un resultado de comando devuelto sigue siendo datos en la siguiente operación:

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
await $`printf 'Revision: %s\n' ${revision}`;
```

Los valores de promesa se esperan antes de que comience el comando. Crear una Promise de entrada puede iniciar trabajo por sí mismo, por lo que la evaluación diferida de una plantilla no equivale a una vista previa sin efectos de todo el código usado para construir sus entradas.

## Modo sin formato (Raw) - Sin escapado {#raw-mode---without-escaping}

`$.exec(command)` acepta una cadena de comando completa y confiable. `$.raw` es una plantilla etiquetada que inserta valores literalmente. Ambos otorgan deliberadamente a su entrada autoridad de programa de shell.

```typescript
import { $ } from '@xec-sh/core';

// Static program source owned by this script.
const command = 'git status --short';
const result = await $.exec(command);
console.log(result.stdout);
```

No construyas estas cadenas con parámetros de usuario, respuestas de API, secretos o salida estándar de comandos. Un archivo de configuración local no es confiable automáticamente por el simple hecho de estar en disco. Los comandos de tareas YAML en la rama `main` reforzada usan el mismo límite literal/datos de Core; no convierten cada valor resuelto en código fuente `.raw`.

## Trabajo con el entorno {#working-with-environment}

Pasa un entorno explícito a través de la API de comandos:

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node --version`.env({ NODE_ENV: 'test' });
console.log(result.stdout);
```

Usa el contrato de entorno/stdin del destino para credenciales y registra secretos para la censura en diagnósticos. Escapar no es censurar: poner un secreto en un argumento puede exponerlo a través de los metadatos del proceso aunque el shell no pueda ejecutarlo como código.

## Manejo de errores en plantillas literales {#error-handling-in-template-literals}

Los comandos se rechazan en caso de fallo por defecto. `.nothrow()` te permite inspeccionar un resultado de comando completado; comprueba `ok` o `exitCode`. No convierte la pérdida de transporte ni la cancelación no confirmada en éxito.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) console.log('Working tree has changes');
else if (!result.ok) throw new Error(`git diff failed: ${result.exitCode}`);
```

Espera (`await`) el comando cuya finalización importa. Una confirmación perdida no es evidencia de que una operación remota no hiciera nada, y repetir un comando requiere una decisión específica de la operación.

## Depuración de plantillas literales {#debugging-template-literals}

El modo detallado (`verbose`) y los eventos `command:start` describen la ejecución. No son APIs de simulación (`dry-run`). `ProcessPromise.toString()` no expone un plan de comandos resuelto. Para automatización revisable, separa la validación pura de entradas y planes de la ejecución y mantén los proveedores con efectos secundarios fuera de las rutas de vista previa.

## Véase también {#see-also}

- [Configuración del shell local](../../targets/local/shell-config.md)
- [Scripts portables](../../introduction/portable-scripts.md)
- [Contrato de valores y vista previa de tareas](../../configuration/tasks/overview.md)
- [Errores de ejecución](./features/error-handling.md)
