---
title: "Tareas de múltiples pasos"
description: "Compón tareas con orden predecible, paralelismo acotado, limpieza explícita y resultados de fallo"
slug: "/es/docs/configuration/tasks/multi-step-tasks"
locale: "es"
canonicalId: "configuration/tasks/multi-step-tasks"
canonicalSha256: "deaf81ff55532efd"
---

# Tareas de múltiples pasos {#multi-step-tasks}

Un pipeline coordina comandos que pertenecen a una misma operación. Puede detener el trabajo
en cola tras un fallo y ejecutar una limpieza explícita. No proporciona una transacción
duradera, reversión automática de servicios ni entrega exactamente una vez.

El contrato de ejecución corregido que se describe a continuación corresponde a **Xec 0.13.0**. La versión publicada
0.12.0 pierde algunos valores predeterminados heredados y puede omitir `alwaysRun` tras un fallo rápido (`fail-fast`);
consulta el [límite de versiones](./overview.md#version-boundary).

## Estructura básica de múltiples pasos {#basic-multi-step-structure}

```yaml
version: "1.0"
tasks:
  check:
    description: Validate this package
    timeout: 2m
    steps:
      - name: Type-check
        command: pnpm typecheck
      - name: Test
        command: pnpm test
```

Los pasos se ejecutan secuencialmente de forma predeterminada. El siguiente comando comienza solo después de que finaliza el
comando anterior. `timeout` se aplica a cada comando, no al pipeline completo.

## Tipos de pasos {#step-types}

Un paso elige exactamente uno de `command`, `task` o `script`:

```yaml
version: "1.0"
tasks:
  types:
    command: pnpm typecheck
  check:
    steps:
      - name: Reuse the type check
        task: types
      - name: Test
        command: pnpm test
      - name: Write the report
        script: .xec/scripts/report.ts
        args: [--format, json]
```

El archivo de informe es un script propiedad del proyecto. Las tareas anidadas heredan parámetros y luego
aplican sus propios valores predeterminados para los valores ausentes. Los parámetros obligatorios ausentes, los ciclos
y el anidamiento superior a diez tareas fallan de forma explícita. Los argumentos de script son cadenas pasadas
a través del contexto de script de Xec; una tarea anidada recibe parámetros, no `args`.

## Ámbito de ejecución {#execution-scope}

El destino, el entorno, el directorio de trabajo y el tiempo de espera de comando de la tarea contenedora
fluyen hacia los pasos y las tareas anidadas. `step.target` selecciona un destino distinto para
ese paso; `step.env` sobrescribe el entorno de la tarea y el entorno del invocador tiene
la prioridad más alta. Un paso no define su propio `workdir` ni `timeout`. Las opciones heredadas
del invocador también tienen prioridad sobre los valores predeterminados de una tarea anidada. Usa una tarea
de nivel superior independiente o un manejador de ejecución de TypeScript explícito cuando se necesite un ámbito distinto.

`step.targets` admite la distribución acotada (fan-out) de comandos. No se puede combinar con un
único destino, un paso de script o tarea anidada ni manejadores de recuperación de tipo objeto. Compón
tareas por destino independientes cuando la recuperación dependa de la máquina que falló.

## Ejecución condicional {#conditional-execution}

```yaml
version: "1.0"
tasks:
  check:
    params:
      - name: tests
        type: boolean
        default: true
    steps:
      - command: pnpm typecheck
      - command: pnpm test
        when: '${params.tests} == true'
```

Una condición puede ser un booleano, un número o una cadena de expresión; el cero numérico equivale a falso.
Una condición falsa registra un paso omitido. Una expresión mal formada o un valor sin resolver
es un error, no una omisión exitosa. Las condiciones utilizan el evaluador de expresiones de configuración;
no ejecutan JavaScript arbitrario ni comandos de shell.

## Salida registrada {#registered-output}

```yaml
version: "1.0"
tasks:
  revision:
    steps:
      - command: git rev-parse --short HEAD
        register: revision
      - command: printf 'Revision: %s\n' ${vars.revision}
```

`register` almacena la salida estándar (stdout) recortada en `vars` para pasos secuenciales posteriores. No es un
analizador JSON ni un artefacto persistente. Se puede registrar una salida vacía. Los pasos fallidos u
omitidos no proporcionan un valor nuevo. El texto almacenado sigue siendo datos, incluso cuando
contiene `${cmd:...}`. Los pasos paralelos no pueden registrar salidas dependientes.

## Fallos y limpieza {#failure-and-cleanup}

```yaml
version: "1.0"
tasks:
  check:
    failFast: true
    steps:
      - name: Run checks
        command: pnpm test
      - name: Summarize
        command: pnpm report
      - name: Release the test fixture
        command: pnpm fixture:release
        alwaysRun: true
```

El proyecto debe proporcionar `report` y `fixture:release`. La limpieza debe abordar únicamente
los recursos propiedad de esta operación y ser segura cuando la configuración inicial no haya finalizado.

| Configuración | Efecto |
| --- | --- |
| `failFast: true` (predeterminado) | Deja de iniciar pasos ordinarios tras un fallo no controlado |
| `failFast: false` | Continúa los pasos ordinarios conservando el fallo |
| `onFailure: continue` o `ignore` | Acepta explícitamente este paso fallido para la continuación del pipeline y el éxito agregado; el paso sigue figurando como fallido en los resultados |
| `onFailure: abort` | Detiene los pasos ordinarios en cola incluso cuando `fail-fast` está deshabilitado |
| `onSuccess: abort` | Finaliza el trabajo ordinario después de este paso exitoso |
| `alwaysRun: true` | Ejecuta este paso incluso cuando el trabajo ordinario se ha detenido |

Un error al evaluar una condición no puede ser aceptado como condición exitosa por un
manejador de errores. Un fallo en la limpieza también hace que falle el pipeline. Los resultados mantienen el orden
original con índices estables y motivos de omisión, de modo que los nombres visibles duplicados no
alteran la clasificación del fallo.

## Reintento y recuperación {#retry-and-recovery}

Un `onFailure` de tipo objeto puede especificar `retry` y `delay` para un **único comando en un
destino**. Solo se reintenta una salida de comando distinta de cero confirmada. Un tiempo de espera agotado, un
transporte cancelado o un resultado desconocido no se repiten a ciegas. El autor de la tarea debe asegurarse aún
de que repetir un comando completado con fallo sea seguro.

Una vez agotados los reintentos, `onFailure.command` o `onFailure.task` pueden ejecutar una acción
de recuperación explícita. Elige una. Su resultado se registra por separado como
`recovery`; incluso una limpieza exitosa no convierte la acción original fallida
en un éxito. Si la recuperación también falla, ambos errores permanecen disponibles.

Para un despliegue, inspecciona el estado real de la operación antes de decidir reintentar.
Usa la [API de Pipeline](../../ops/pipeline.md) o el propietario nativo del despliegue del sistema
cuando se requiera su contrato de estado y reversión; la programación en YAML por sí sola no
proporciona ese contrato.

## Ejecución en paralelo {#parallel-execution}

```yaml
version: "1.0"
tasks:
  independent-checks:
    parallel: true
    maxConcurrent: 2
    steps:
      - name: Package A
        command: pnpm --filter package-a test
      - name: Package B
        command: pnpm --filter package-b test
```

Úsalo únicamente para operaciones independientes. El límite paralelo predeterminado es 8.
`fail-fast` detiene los pasos en cola, pero espera a los que ya se han iniciado. Los pasos `alwaysRun`
forman una fase de limpieza ordenada después de que todo el trabajo ordinario iniciado haya finalizado, evitando
que la limpieza compita con un worker que aún está en ejecución.

Los scripts en proceso no pueden ejecutarse en un pipeline paralelo, ni siquiera a través de una tarea anidada.
Sus efectos globales o de proceso no pueden aislarse mediante una Promise. Usa pasos de comando
para procesos de programas aislados, o deja que un programa TypeScript gestione explícitamente
su concurrencia.

## Véase también {#see-also}

- [Contrato de tareas y límite de versiones](./overview.md)
- [Tareas de comando y script](./simple-tasks.md)
- [Parámetros y configuración](../variables/overview.md)
- [API de Pipeline](../../ops/pipeline.md)
