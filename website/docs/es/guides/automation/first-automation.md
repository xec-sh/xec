---
sidebar_position: 1
title: "Tu primera automatización con Xec"
description: "Convierte una regla de precios del catálogo en una comprobación repetible para desarrolladores y CI."
slug: "/es/docs/guides/automation/first-automation"
locale: "es"
canonicalId: "guides/automation/first-automation"
canonicalSha256: "3113e423af4c163b"
source_files:
  - .xec/tests/first-automation.test.js
  - apps/xec/src/commands/run.ts
---

# Tu primera automatización con Xec {#your-first-xec-automation}

Una tienda importa precios en céntimos. Un valor de `12.50` significaría doce céntimos y medio, por lo que el equipo quiere detectarlo antes de publicar el catálogo. Ofrece a los desarrolladores y a la CI un único comando, `xec run check`, que falle ante datos incorrectos.

## Requisitos previos {#prerequisites}

Empieza en un proyecto con Node.js 22.18 o posterior, pnpm y la [CLI instalada localmente](../../introduction/installation.md#project-installation). Ejecuta los ejemplos desde el directorio que contiene `package.json`. Confirma que `pnpm exec xec --version` imprime la versión que fijaste.

Crea dos directorios, `test` y `.xec`. Los tres archivos siguientes forman la comprobación completa. Node ejecuta las aserciones y Xec ofrece al equipo una única tarea con nombre. No hay ninguna compilación ni servicio que iniciar.

## Escribe la prueba del catálogo {#your-first-script}

### 1. Crea un catálogo pequeño {#1-create-a-simple-script}

Guarda esta lista como `catalog.json`. Un artículo gratuito es válido.

```json
[
  { "sku": "mug", "priceCents": 1250 },
  { "sku": "sample", "priceCents": 0 }
]
```

### 2. Haz que los datos inválidos fallen la comprobación {#2-add-error-handling}

Crea `test/catalog.test.mjs`. Coloca la regla de precios en la prueba para que pueda explicar exactamente qué producto falló.

```javascript
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('catalog prices are whole, non-negative cents', async () => {
  const items = JSON.parse(await readFile('catalog.json', 'utf8'));
  assert.ok(Array.isArray(items) && items.length > 0, 'Empty catalog');
  for (const { sku, priceCents } of items) {
    assert.ok(Number.isSafeInteger(priceCents) && priceCents >= 0, `Invalid price for ${sku}`);
  }
});
```

### 3. Decide dónde corresponde la interacción {#3-make-it-interactive}

El mismo archivo debe aprobar o fallar de forma idéntica en un terminal y en CI. Mantén la prueba desatendida. Si un editor necesita ayuda para elegir un catálogo, coloca esa elección en un [indicador de Kit](../../kit/index.md) independiente antes de iniciar la comprobación.

## Uso de archivos de configuración {#using-configuration-files}

### Crea `.xec/config.yaml` {#create-xecconfigyaml}

Asigna a la comprobación un nombre y un plazo límite. Xec ejecuta la prueba directamente.

```yaml
version: '1.0'
tasks:
  check:
    description: Validate catalog prices
    timeout: 30s
    command: node --test test/catalog.test.mjs
```

### Ejecuta la tarea configurada {#use-configuration-in-scripts}

Ejecuta `pnpm exec xec inspect tasks` y busca `check`. Previsualiza la tarea y después ejecútala.

```bash
pnpm exec xec run check --dry-run
pnpm exec xec run check
```

El primer comando muestra el plan. El segundo ejecuta la prueba y termina con éxito para el catálogo de ejemplo. Cambia el `priceCents` de la taza de `1250` a `12.50` y vuelve a ejecutar el segundo comando. Deberías ver una salida distinta de cero. Ejecuta `node --test test/catalog.test.mjs` para ver la aserción directamente. Restaura `1250` y repite la comprobación.

## Automatización multientorno {#multi-environment-automation}

### Ejecución local y remota {#local-and-remote-execution}

Para CI, haz checkout de la misma revisión y ejecuta `pnpm install --frozen-lockfile`. Usa `pnpm exec xec run check` en el paso de verificación de la [receta de GitHub Actions](../../recipes/integration/github-actions.md#complete-cicd-workflow). La receta usa `ci` para una suite más grande, así que sustitúyelo por el nombre de la tarea de este proyecto.

Si el catálogo reside en otro host, decide qué copia validar. Un `readFile` local lee la copia local incluso cuando un script también ejecuta [comandos SSH](../../targets/ssh/overview.md).

### Automatización en contenedores Docker {#docker-container-automation}

Para una prueba en contenedor, proporciona Node, la prueba y el catálogo en la misma estructura de directorio de trabajo. Ejecuta la comprobación dentro de ese entorno. Pasar solo el nombre de un contenedor no copia archivos ni instala herramientas.

## Ejecución en paralelo {#parallel-execution}

Una segunda comprobación de catálogo independiente puede convivir en la misma suite de pruebas. Mantén la publicación después de que cada comprobación obligatoria tenga éxito. Para comandos separados con requisitos previos distintos, usa un [pipeline](../../ops/pipeline.md).

## Buenas prácticas {#best-practices}

### 1. Preserva el fallo {#1-always-handle-errors}

Una aserción no capturada ya hace fallar al ejecutor. Captúrala solo para añadir contexto útil y luego propaga el error.

### 2. Limita el entorno {#2-use-environment-variables-safely}

La prueba lee datos públicos de ejemplo. No necesita ningún token de registro ni de despliegue.

### 3. Proporciona información de progreso {#3-provide-progress-feedback}

Nombra cada prueba según la regla que aplica. Incluye el identificador del producto en los fallos para que un editor pueda corregir la fila correcta.

### 4. Haz que las reejecuciones sean seguras {#4-make-scripts-idempotent}

La comprobación deja la entrada sin cambios. Ejecútala dos veces contra el mismo archivo antes de añadirla a la CI.

## Patrones comunes {#common-patterns}

### Limpieza al salir {#cleanup-on-exit}

Si una prueba posterior crea una copia temporal, registra la limpieza con el ejecutor de pruebas en cuanto exista la copia. Elimina únicamente la copia que pertenece a esa prueba.

### Ejecución condicional {#conditional-execution}

Decide si la ausencia de un catálogo es un error. Aquí es obligatorio, por lo que una lectura fallida detiene la comprobación.

### Plantilla con variables {#template-with-variables}

Mantén fijo el nombre del archivo hasta que exista un segundo catálogo. Cuando añadas un [parámetro de tarea](../../commands/built-in/run.md#task-parameters), valida el catálogo seleccionado frente a un conjunto permitido.

## Solución de problemas {#troubleshooting}

### Comando no encontrado {#command-not-found}

Comprueba `node --version` y `pnpm exec xec --version`. Usa `pnpm exec xec inspect tasks` para confirmar que Xec encontró `check`.

### Permiso denegado {#permission-denied}

El ejecutor necesita acceso de lectura a ambos archivos. Comprueba su propiedad y el directorio de trabajo antes de cambiar permisos.

### Depuración de scripts {#debugging-scripts}

Ejecuta la prueba de Node directamente desde la raíz del proyecto. Si pasa allí, compara la vista previa de la tarea con el comando que acabas de ejecutar.

## Resumen {#summary}

La prueba es dueña de una regla de negocio. La tarea le da un nombre estable y un plazo límite. La CI ejecuta la misma comprobación contra la revisión que pretende publicar.

## Próximos pasos {#next-steps}

- [Añade un comando de proyecto tipado usando una comprobación de Ops existente](./workflow-design.md)
- [Ejecuta varias comprobaciones en orden](./ci-cd-pipelines.md#simple-build-pipeline)
- [Migra un script de npm existente](../../migration/from-npm-scripts.md)
- [Verifica la publicación de un paquete](../../ops/release.md)
