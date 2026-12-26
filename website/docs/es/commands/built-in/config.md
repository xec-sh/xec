---
title: "config"
description: "Inspecciona y edita la configuración del proyecto, los objetivos, las variables y las tareas"
slug: "/es/docs/commands/built-in/config"
locale: "es"
canonicalId: "commands/built-in/config"
canonicalSha256: "213c8db2cf57f69c"
---

# config {#config}

`xec config` edita la configuración del proyecto a través del mismo cargador, esquema y definiciones de objetivos que utiliza la ejecución. Los cambios conservan los comentarios y los ajustes no relacionados del archivo del proyecto.

```bash
xec config [command]
xec conf [command]
xec cfg [command]
```

## Leer la configuración {#read-configuration}

```bash
xec config list
xec config list --path targets
xec config list --output json
xec config get targets.hosts.staging.host
xec config view --defaults
```

`list` lee la configuración resuelta. `--path` selecciona un subárbol anidado. `--json` también es aceptado por `list`. `get` selecciona un valor mediante notación de puntos. `view --defaults` distingue los valores predeterminados heredados en la vista legible para humanos.

## Editar valores {#edit-values}

```bash
xec config set name example
xec config set vars.REGION eu-west-1
xec config set targets.hosts.staging.port 2222 --json
xec config set vars.FEATURES '["search","reports"]' --json
xec config unset vars.OLD_REGION
```

Los valores siguen siendo cadenas de texto a menos que `--json` analice un valor JSON. `set` y `unset` aceptan `--dry-run` para mostrar el cambio propuesto sin modificar el archivo. Una edición modifica el documento del proyecto y mantiene la configuración heredada en su origen original.

```bash
xec config set vars.REGION eu-central-1 --dry-run
xec config --dry-run unset vars.OLD_REGION
```

## Edición interactiva {#interactive-editing}

Ejecuta `xec config` en un terminal para explorar objetivos, variables, tareas, valores predeterminados y ajustes personalizados. El editor interactivo utiliza indicaciones de Kit. La cancelación finaliza la edición actual antes de que se confirme.

Los comandos interactivos requieren tanto entrada como salida de terminal. Los entornos de CI, la entrada redirigida, `--quiet` y los modos de salida legible por máquina requieren argumentos explícitos para las operaciones que los admiten.

## Objetivos {#targets}

```bash
xec config targets list
xec config targets add
xec config targets edit hosts.staging
xec config targets delete hosts.staging
xec config targets delete hosts.staging --force
```

`add` solicita un host SSH, un contenedor Docker o un pod de Kubernetes y sus ajustes de conexión. `edit` abre la definición indicada. Un identificador calificado selecciona su entrada exacta, como `hosts.staging` o `containers.worker`. Se acepta un nombre simple cuando identifica una única definición.

`delete` solicita confirmación. `--force` confirma explícitamente la eliminación de la definición indicada para automatización. `add`, `edit` y `delete` admiten `--dry-run`.

## Variables {#variables}

```bash
xec config vars list
xec config vars set REGION eu-west-1
xec config vars set EMPTY ''
xec config vars set REGION
xec config vars delete REGION --force
xec config vars import .env.local
xec config vars export .env.export
```

Al proporcionar un valor a `vars set`, ese valor se escribe directamente, incluida una cadena vacía. Si se omite el valor, se abre un indicador interactivo. Los nombres de variables usan letras mayúsculas, dígitos y guiones bajos, comenzando por una letra o un guion bajo.

`import` lee las asignaciones del archivo `.env` indicado. `export` escribe las variables actuales en el archivo indicado. Las referencias almacenadas `$secret:` se emiten como comentarios que remiten al lector a `xec secrets get`.

`vars delete` pide confirmación en un terminal a menos que esté presente `--force`. `set`, `delete` e `import` aceptan `--dry-run`.

## Tareas {#tasks}

```bash
xec config tasks list
xec config tasks view build
xec config tasks create
xec config tasks validate
xec config tasks delete build --force
```

`view` muestra la tarea indicada. `create` abre un editor interactivo de definiciones. `validate` comprueba las formas de tarea admitidas por el ejecutor. `delete` confirma la tarea exacta indicada, con `--force` para automatización. `create` y `delete` aceptan `--dry-run`.

## Valores predeterminados {#defaults}

```bash
xec config defaults view
xec config defaults ssh
xec config defaults docker
xec config defaults k8s
xec config defaults commands
```

Los cuatro editores escriben los valores predeterminados del objetivo o del comando después de que el flujo completo de indicaciones tenga éxito. Cada uno acepta `--dry-run`. Los archivos ordinarios pueden mantener los valores predeterminados implícitos. Usa `config set` para realizar un cambio explícito de forma desatendida.

La versión fuente actual deriva el editor de valores predeterminados de comandos a partir de las opciones y subcomandos nativos registrados. Ya no anuncia esquemas inexistentes como `exec`, `sync` ni `cp` solo como alias. Las claves desconocidas y los controles exclusivos de invocación se rechazan. Este cambio es posterior a la versión publicada 0.12.0.

## Validación y doctor {#validation-and-doctor}

```bash
xec config validate
xec config doctor --dry-run
xec config doctor
xec config doctor --defaults
```

`validate` carga la configuración e informa de los problemas de esquema, objetivos y definiciones de tareas. Los errores de validación producen un estado de salida con fallo. `validate --output json` devuelve un único documento con `valid`, `errors` y `warnings`. `doctor --output json` incluye sus cambios y el resultado de la validación en un único documento.

`doctor` normaliza la versión de la configuración y propone los metadatos del proyecto que falten. En la versión fuente actual valida el candidato completo propuesto antes de escribir ninguna corrección; las opciones de comando nativas no válidas también bloquean la escritura. `--dry-run` valida y previsualiza ese candidato sin guardarlo. `--defaults` añade la línea base compartida (`version: '1.0'` y el objetivo local), no un segundo inventario de cada valor predeterminado de la CLI o del adaptador.

Estas correcciones de validación y valores predeterminados son posteriores a la versión 0.12.0 de npm. En esa versión, revisa las ediciones propuestas y ejecuta una validación explícita después de editar. Los metadatos son opcionales, y un objetivo de Kubernetes puede seleccionar pods legítimamente por etiqueta sin un nombre de pod explícito.

## Confianza de la configuración {#configuration-trust}

Una configuración que contiene sustitución de comandos puede ejecutar código durante la carga. La aprobación se asocia al contenido revisado del archivo.

```bash
xec config trust
xec config trust --list
xec config trust --revoke
```

`trust` busca el archivo `.xec/config.yaml` o `.xec/config.yml` más cercano sin cargar sus comandos y, a continuación, solicita aprobación. `--list` muestra las aprobaciones existentes. `--revoke` elimina la aprobación de la configuración del proyecto seleccionada.

## Guías relacionadas {#related-guides}

- [Archivos de configuración](../../configuration/config-file.md)
- [Validación de la configuración](../../configuration/advanced/validation.md)
- [Inspect](./inspect.md)
- [Secrets](./secrets.md)
