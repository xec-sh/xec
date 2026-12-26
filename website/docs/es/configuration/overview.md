---
title: "Descripción general de la configuración"
description: "Elige qué corresponde a la configuración, a los scripts y a los comandos nativos del proyecto"
slug: "/es/docs/configuration/overview"
locale: "es"
canonicalId: "configuration/overview"
canonicalSha256: "2e91938c2dfdb1e8"
---

# Descripción general de la configuración {#configuration-overview}

Usa `.xec/config.yaml` para nombrar destinos de ejecución, componer tareas repetibles y
seleccionar valores específicos de cada entorno. Mantén la lógica de bifurcación de la aplicación en
scripts de TypeScript. Dale a una operación su propio comando nativo del proyecto cuando
necesite opciones validadas, ayuda generada y una interfaz de operador clara.

La configuración describe comandos a ejecutar. No reconcilia infraestructura de forma
continua, no descubre un procedimiento de reversión ni demuestra que un despliegue remoto
se haya completado. Un flujo de despliegue debe definir esas operaciones y verificar sus
resultados. Omnitron gestiona el ciclo de vida de las aplicaciones administradas por Omnitron.

## Comienza con una tarea ejecutable {#quick-start-example}

Crea `.xec/config.yaml` en un proyecto con la [CLI fijada](../introduction/installation.md):

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example

tasks:
  runtime:
    description: Inspect the local Node runtime
    command: node --version
  hello:
    params:
      - name: message
        type: string
        default: Hello from Xec
    env:
      MESSAGE: ${params.message}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: hello
```

```bash
pnpm exec xec config validate
pnpm exec xec run check
pnpm exec xec run hello --message 'A message with spaces'
```

Las dos primeras tareas son operaciones independientes. `check` las compone en orden;
un fallo detiene la secuencia a menos que la tarea declare explícitamente otra política.
El mensaje son datos del proceso, no un fragmento de texto de programa de shell.

## Elige al responsable de cada aspecto {#key-concepts}

| Aspecto | Configuración o API |
| --- | --- |
| Dónde se ejecuta un comando | `targets` y el `target` de una tarea |
| Comando repetido o pasos ordenados | `tasks` |
| Valores compartidos entre tareas | `vars` |
| Anulaciones de entorno con nombre | `profiles` |
| Credenciales | Proveedor de secretos implementado y referencias a secretos |
| Valores predeterminados para un comando CLI existente | `commands.<canonical-name>` |
| Bifurcaciones, datos tipados, recuperación personalizada | `.xec/scripts/*.ts` y APIs de Core/Ops |
| Una interfaz de operador específica del proyecto | `.xec/commands/*.ts` o `.js` |

Un script se ejecuta localmente; sus llamadas a `$` seleccionan motores de ejecución locales o remotos.
Cargar un script no equivale a subir todo su entorno de ejecución de JavaScript a
un destino. Xec puede invocar a Turbo para usar un grafo de dependencias de paquetes y caché
de compilación existentes; las tareas YAML no reemplazan el grafo de paquetes de Turbo.

## Jerarquía de configuración {#configuration-hierarchy}

El gestor combina estos orígenes, de menor a mayor prioridad:

1. Línea base integrada compartida.
2. Archivo global `~/.xec/config.yaml`, o `$XEC_HOME_DIR/config.yaml`.
3. El archivo de proyecto descubierto, o un archivo seleccionado explícitamente mediante una opción `--config` compatible.
4. Un archivo adicional indicado por `XEC_CONFIG`.
5. Anulaciones de entorno basadas en rutas `XEC_*`.
6. El perfil seleccionado, incluidos sus valores heredados.

Los objetos se fusionan de forma recursiva; los arreglos se reemplazan. Los parámetros de tarea se proporcionan para
una invocación y tienen su propio espacio de nombres `${params.name}`. No constituyen una
séptima capa de configuración.

Cada guion bajo en una anulación de entorno separa un segmento de ruta:
`XEC_VARS_APP_NAME=service` establece `vars.app.name`, no `vars.app_name`. Los valores de
este origen son cadenas de texto. Un perfil tiene mayor precedencia que esta capa de entorno,
por lo que puede volver a reemplazar el valor.

## Organizar un proyecto {#file-structure}

:::filetree{title="Automatización del proyecto"}
- `.xec/`
  - `config.yaml` — Destinos, tareas y valores reutilizables
  - `profiles/`
    - `staging.yaml` — Un perfil separado opcional
  - `scripts/`
    - `check.ts` — Orquestación tipada
  - `commands/`
    - `deploy.ts` — Registro e implementación de comando nativo
- `package.json` — Dependencia fijada de Xec y alias de tareas conocidos
- `pnpm-lock.yaml` — Resolución exacta de dependencias
:::

Haz commit de la configuración y del lockfile. Mantén las credenciales en el proveedor de secretos
o en el entorno del proceso, no en ejemplos, argumentos de tareas ni en el control de versiones.

## Validar antes de ejecutar {#configuration-validation}

```bash
pnpm exec xec config validate
pnpm exec xec config tasks validate
pnpm exec xec inspect tasks
```

La validación detecta errores de configuración y de definición de tareas. No se conecta
a cada host declarado, ni verifica permisos remotos ni ejecuta cada script. Una
comprobación de esquema exitosa es evidencia de preparación, no un comprobante de despliegue.

`${cmd:...}` ejecuta código al cargar la configuración y, por lo tanto, requiere confianza
en el archivo exacto revisado. Prefiere configuración literal más una tarea explícita
cuando una observación pueda ser lenta, fallar o tener un efecto.

:::note Alcance de la versión
Estas guías describen Xec 0.13.0. Los valores predeterminados de comandos usan el esquema CLI registrado,
`doctor` valida los cambios propuestos y el scaffolding genera tareas
y perfiles compatibles. Consulta [validación de configuración](./advanced/validation.md) para ver la
limitación restante del cargador y la comprobación estricta explícita.
:::

## Véase también {#see-also}

- [Referencia del archivo de configuración](./config-file.md)
- [Destinos](./targets/overview.md)
- [Tareas](./tasks/simple-tasks.md)
- [Perfiles](./profiles/overview.md)
- [Comandos nativos del proyecto](../commands/custom/creating-commands.md)
