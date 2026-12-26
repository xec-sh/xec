---
sidebar_label: "Tareas simples"
title: "Tareas de comandos y scripts"
description: "Configure un comando o script con parámetros explícitos, destinos y valores predeterminados de ejecución"
slug: "/es/docs/configuration/tasks/simple-tasks"
locale: "es"
canonicalId: "configuration/tasks/simple-tasks"
canonicalSha256: "158e017b0ada8b91"
---

# Tareas simples {#simple-tasks}

Una tarea simple designa un comando de shell o un archivo de script. Comience con un comando cuando la herramienta ya tenga el comportamiento que necesita; utilice un script cuando la operación necesite datos tipados, ramificaciones o una recuperación explícita.

Las correcciones de seguridad y herencia aquí descritas se encuentran en **Xec 0.13.0**. Lea el [límite de la versión publicada 0.12.0](./overview.md#version-boundary) antes de utilizar parámetros o simulaciones (`dry-run`) en una versión instalada.

## Tareas de comando {#command-tasks}

```yaml
version: "1.0"
tasks:
  version: node --version
  types:
    description: Type-check the current project
    command: pnpm typecheck
```

```bash
pnpm exec xec run types
```

`command` es código fuente de shell de confianza. Operadores como tuberías y redirecciones pertenecen a ese código fuente; un parámetro que contenga `|`, `;` o `$()` no adquiere la misma autoridad en el ejecutor reforzado. Para argumentos de programa arbitrarios, los scripts pueden utilizar la API `shell: false` de Core.

## Propiedades de la tarea {#task-properties}

| Propiedad | Contrato |
| --- | --- |
| `description` | Texto de ayuda mostrado al inspeccionar la tarea |
| `command` o `script` | Exactamente una forma ejecutable |
| `target` | Una referencia de destino configurada o resoluble |
| `targets` | Referencias de destino distintas únicamente para una tarea de comando |
| `maxConcurrent` | Entero positivo que limita la concurrencia de comandos; por defecto 8 |
| `workdir` | Directorio de trabajo de los comandos en su destino de ejecución |
| `env` | Entorno explícito reenviado a ese destino |
| `timeout` | Milisegundos por comando o cadena `ms`/`s`/`m`/`h`; cero desactiva el límite |
| `params` | Definiciones de parámetros con nombre y validación |
| `private` | Ocultar del listado normal; no restringe la ejecución |

El tiempo de espera alternativo del comando es de 60 segundos a menos que un invocador, una tarea, un destino o un valor predeterminado del ejecutor proporcione otro. Una cadena numérica sin unidad representa milisegundos en la definición de una tarea; las unidades explícitas facilitan la revisión de la configuración.

## Especificación de destino {#target-specification}

```yaml
version: "1.0"
targets:
  hosts:
    staging:
      host: staging.example.net
      user: deploy
tasks:
  status:
    target: hosts.staging
    workdir: /srv/project
    timeout: 10s
    command: git status --short
```

La referencia selecciona dónde se ejecuta el comando. No copia la copia de trabajo local a esa máquina, ni instala dependencias ni concede acceso. SSH utiliza su política declarada de claves de host y autenticación.

Para varias máquinas, `targets` es una lista de referencias explícitas, no una cadena con comodines:

```yaml
version: "1.0"
tasks:
  versions:
    targets: [hosts.staging, hosts.test]
    maxConcurrent: 2
    command: node --version
```

Ambos hosts referenciados deben existir en la configuración del proyecto. Todos los destinos se resuelven antes de que comience la ejecución. Las operaciones iniciadas se esperan aunque una falle; una distribución parcial se informa como fallo. Utilice tareas separadas para la recuperación por destino.

## Variables de entorno {#environment-variables}

```yaml
version: "1.0"
tasks:
  check:
    command: node --version
    env:
      NODE_ENV: test
    workdir: .
    timeout: 30s
```

La precedencia es destino, tarea, paso y después el entorno explícito del invocador. El `process.env` local está disponible para la resolución de `${env.NAME}`, pero no se copia automáticamente a un host SSH, contenedor o pod. Proporcione únicamente los valores que la operación remota necesite. Las credenciales no deben aparecer en argumentos de comandos ni en ejemplos.

## Parámetros {#parameters}

```yaml
version: "1.0"
tasks:
  report:
    params:
      - name: format
        type: enum
        values: [text, json]
        default: text
      - name: limit
        type: number
        min: 1
        max: 100
        default: 20
    command: node tools/report.js --format ${params.format} --limit ${params.limit}
```

`tools/report.js` es el programa de informes del proyecto; Xec no lo suministra.

```bash
pnpm exec xec run report --format json --limit 10
pnpm exec xec run report -p format=json -p limit=10
```

La validación admite `string`, `number`, `boolean`, `array` y `enum`, con patrones de cadena, límites numéricos, límites de elementos/cantidad de arreglos, parámetros obligatorios y valores predeterminados. Los parámetros de tarea tienen nombre. Los nombres de CLI con puntos son claves literales, no un constructor de objetos; pase un valor JSON cuando el programa necesite una entrada estructurada.

## Tareas de script {#script-tasks}

Un valor `script` apunta a un archivo. No contiene JavaScript en línea:

```yaml
version: "1.0"
tasks:
  report:
    description: Collect a project report
    script: .xec/scripts/report.ts
```

El archivo se ejecuta en el proceso local de Xec mediante el cargador de scripts. En un script de tarea, `$target` proporciona el destino seleccionado y los valores predeterminados del comando. El `$` normal sigue siendo el motor habitual de Core. Las llamadas locales al sistema de archivos en JavaScript y las peticiones HTTP siguen ejecutándose localmente.

`workdir`, `env` y `timeout` configuran los comandos a través de `$target`; no son mutaciones globales del proceso ni un tiempo de espera para la propia CPU, temporizadores o llamadas de red del script. Coloque un programa que necesite un límite estricto de proceso detrás de una tarea de comando.

## Manejo de errores {#error-handling}

Un código de salida distinto de cero en un comando hace que la tarea falle y conserva su código de salida. `onError.command` a nivel de tarea puede ejecutar un comando de limpieza explícito; `onError.emit` emite un evento local del ejecutor para los suscriptores de la API. No es un intermediario de eventos externo. Los mismos campos bajo `onSuccess` se ejecutan tras el éxito en `main` reforzado.

El fallo original permanece visible. Si su manejador de errores también falla, se conservan ambas causas. Los errores de configuración no ejecutan los manejadores de errores. No utilice un comando genérico de limpieza como prueba de que se haya revertido un despliegue completado parcialmente.

## Véase también {#see-also}

- [Contrato de tareas y límite de versión](./overview.md)
- [Tareas multipaso](./multi-step-tasks.md)
- [Interpolación de configuración](../variables/overview.md)
- [Plantillas literales de Core](../../core/execution-engine/template-literals.md)
