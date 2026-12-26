---
title: "Migración desde scripts de npm"
description: "Traslade una comprobación de npm a Xec conservando el orden de los comandos, los fallos y los invocadores existentes."
slug: "/es/docs/migration/from-npm-scripts"
locale: "es"
canonicalId: "migration/from-npm-scripts"
canonicalSha256: "47547b11547d092e"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/config/task-manager.ts
  - packages/ops/src/config/task-executor.ts
---

# Migración desde scripts de npm a Xec {#migrating-from-npm-scripts-to-xec}

## Descripción general {#overview}

Una tienda comprueba los precios del catálogo antes de probar el proceso de pago
(checkout). Un precio incorrecto debe detener la ejecución. Traslade esta
decisión a una tarea de Xec y mantenga ambas reglas de negocio en las pruebas
existentes.

## ¿Por qué migrar? {#why-migrate-to-xec}

### Dónde resultan difíciles de mantener los scripts de npm {#limitations-of-npm-scripts}

Suponga que `package.json` contiene este script y ambos archivos existen.

```json
{
  "scripts": {
    "check": "node --test test/catalog.test.mjs && node --test test/checkout.test.mjs"
  }
}
```

La cadena funciona. Los problemas empiezan cuando CI la repite con distintas
marcas o cuando otro desarrollador añade un comando de limpieza que oculta el
código de salida.

### Qué aporta Xec {#xec-advantages}

Una tarea da a cada paso un nombre, un orden y una política de fallos. Tanto CI
como los desarrolladores pueden inspeccionar y ejecutar esa tarea desde la misma
raíz del proyecto.

## Elija una estrategia de migración {#migration-strategies}

### Mantener los invocadores existentes {#strategy-1-gradual-migration}

[Instale la CLI localmente](../introduction/installation.md#project-installation)
y confirme el archivo de bloqueo en el repositorio. Compare los comandos antiguo
y nuevo tanto con entradas válidas como fallidas. Luego reemplace la
implementación antigua por el [alias de compatibilidad](#compatibility-bridge).

### Cambiar todos los invocadores a la vez {#strategy-2-full-migration}

Si el proyecto controla todos los invocadores, actualice juntos CI, las
instrucciones para desarrolladores y las tareas del editor. Elimine el script
antiguo en el mismo cambio.

## Migrar patrones comunes {#common-patterns-migration}

### Un comando {#1-simple-commands}

Un único ejecutable encaja en el campo `command` de la tarea.
[Su primera automatización](../guides/automation/first-automation.md) incluye
una prueba completa de catálogo que puede ejecutar desde un proyecto vacío.

### Comandos en orden {#2-sequential-commands}

Para la tienda, guarde ambos pasos en `.xec/config.yaml`. El comportamiento
predeterminado es la ejecución secuencial, donde un fallo detiene los pasos
ordinarios restantes.

```yaml
version: '1.0'
tasks:
  check:
    description: Check catalog and checkout
    steps:
      - name: Catalog prices
        command: node --test test/catalog.test.mjs
      - name: Checkout rules
        command: node --test test/checkout.test.mjs
```

Use la CLI instalada localmente. Previsualice el orden de los pasos y luego
ejecute las pruebas.

```bash
npm exec -- xec run check --dry-run
npm exec -- xec run check
```

Haga que un precio del catálogo sea inválido. El segundo comando debe fallar
antes de que empiece el checkout. Restaure el precio y confirme que ambas
pruebas pasan.

### Comandos independientes {#3-parallel-commands}

Para pasos independientes, establezca `parallel: true` y `maxConcurrent` en la
tarea. Mantenga secuenciales las comprobaciones de la tienda porque el checkout
depende de precios válidos.

### Variables de entorno {#4-environment-variables}

Mueva los ajustes compartidos a `env` de la tarea. Use `env` del paso para un
solo comando, por ejemplo `env: { NODE_ENV: test }`. Suministre los secretos a
través del ejecutor.

### Hooks de ciclo de vida {#5-prepost-hooks}

Compruebe si existen `precheck` y `postcheck` antes de cambiar los invocadores.
Una invocación directa de Xec omite los hooks de ciclo de vida de npm. Mueva la
configuración necesaria a un paso anterior. Use `alwaysRun: true` para la
limpieza que también deba ejecutarse tras un fallo. Debe tolerar una
configuración incompleta.

### Comandos multiplataforma {#6-cross-platform-commands}

Use el mismo ejecutable y los mismos argumentos en cada ejecutor soportado.
Compruebe por separado comandos específicos de shell como `cp` o `export`.

## Flujos de trabajo complejos {#complex-workflows}

### Compilación y despliegue {#build-and-deploy-pipeline}

Use un [pipeline](../ops/pipeline.md) cuando varias comprobaciones dependan de
una sola compilación. Verifique el artefacto resultante antes del despliegue.
Para paquetes, siga el [flujo de trabajo de release](../ops/release.md) para
reanudar la publicación de los archivos exactos que pasaron la verificación.

## Trabajo con monorepos {#working-with-monorepos}

Ejecute la tarea desde la raíz del espacio de trabajo. Si Turbo ya determina qué
paquetes deben compilarse primero, invoque su grafo una vez. Mantenga ese orden
de dependencias en `turbo.json`.

## Lista de verificación de la migración {#migration-checklist}

### 1. Registrar la línea base {#phase-1-setup}

Registre el directorio de trabajo, las herramientas, las entradas, las salidas y
los códigos de salida.

### 2. Comprobar un comando {#phase-2-migrate-simple-scripts}

Compare un fallo conocido y un éxito con el script de npm original.

### 3. Comprobar el orden {#phase-3-migrate-complex-workflows}

Haga fallar un paso inicial. Verifique que el trabajo dependiente se detiene y
que la limpieza se ejecuta.

### 4. Comprobar cada entorno {#phase-4-migrate-environment-specific-scripts}

Pruebe desde una copia limpia con `npm ci` y la misma versión de Node que CI.

### 5. Cambiar los invocadores {#phase-5-complete-migration}

Busque las llamadas restantes a `npm run check`. Conserve un alias solo mientras
algún invocador aún lo necesite.

## Puente de compatibilidad {#compatibility-bridge}

Si otros proyectos invocan `npm run check`, reemplace el script original por
este alias después de migrar cualquier hook.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

Mantenga los comandos de prueba en Xec. Llamar a `npm run check` dentro de la
tarea de Xec provocaría recursión.

## A dónde ir después {#advanced-features-after-migration}

### Varios destinos {#1-multi-target-deployment}

Defina [destinos](../configuration/overview.md) con nombre. Verifique dónde
residen los archivos de entrada antes de mover un comando a otro host.

### Ejecución condicional {#2-conditional-execution}

Use `when` en un paso para trabajo opcional. Mantenga incondicionales las
comprobaciones obligatorias.

### Solicitudes interactivas {#3-interactive-prompts}

Use [Kit](../kit/index.md) para recopilar opciones locales. Acepte entradas
explícitas en CI, donde nadie puede responder a una solicitud interactiva.

### Seguimiento del progreso {#4-progress-tracking}

Nombre cada paso según su resultado observable. Una comprobación fallida debe
indicar al operador qué prueba ejecutar directamente.

## Solución de problemas {#common-gotchas}

### Rutas {#1-path-differences}

Si falta un archivo, compare el directorio del paquete original con el
directorio desde el que invocó Xec.

### Shells {#2-shell-differences}

Si el entrecomillado cambia los argumentos, use la
[API de argumentos directos](../core/execution-engine/template-literals.md#direct-arguments-without-a-shell).

### Entorno {#3-environment-variables}

Si un comando depende de `npm_package_*` o `npm_lifecycle_event`, proporcione
el valor requerido explícitamente. Compruebe el nombre de la variable sin
registrar su contenido en los logs.

## Obtener ayuda {#getting-help}

Use `npm exec -- xec inspect tasks` para comprobar el descubrimiento y la
[referencia de run](../commands/built-in/run.md) para consultar las opciones.

## Resumen {#summary}

La migración está completa cuando las ejecuciones locales y de CI coinciden en
las entradas, el resultado y los pasos omitidos tras un fallo. Ambas usan la
misma tarea.
