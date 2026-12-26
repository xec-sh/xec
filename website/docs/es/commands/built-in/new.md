---
title: "new"
description: "Crea plantillas iniciales ejecutables de proyectos, scripts, comandos, tareas y perfiles"
slug: "/es/docs/commands/built-in/new"
locale: "es"
canonicalId: "commands/built-in/new"
canonicalSha256: "ef1ee28157377344"
---

# new {#new}

`new` genera una pequeña estructura inicial que usted controla y revisa. No despliega
una aplicación ni registra un entorno de ejecución de extensiones.

:::note Estructura inicial en Xec 0.13.0
Los ejemplos usan Xec 0.13.10. La versión 0.12.0 tiene plantillas anteriores de proyecto,
tarea y perfil, un generador de extensiones inoperante y opciones que
no implementan el comportamiento anunciado. La fuente actual corrige esas
plantillas iniciales, rechaza vistas previas no admitidas y elimina `--from` y la opción
ineficaz `new --profile`. En 0.12.0, utilice configuración explícita y revisada.
:::

## Sinopsis {#synopsis}

```bash
pnpm exec xec new [type] [name] [options]
pnpm exec xec n [type] [name] [options]
pnpm exec xec init [type] [name] [options]
```

## Argumentos {#arguments}

Los tipos admitidos son `project`, `script`, `command`, `task` y `profile`.
En un terminal interactivo, se solicitan las opciones omitidas. En una tubería o en CI, proporcione
el tipo y el nombre explícitamente; `new project` puede inicializar el directorio actual.

## Opciones {#options}

| Opción | Alcance |
| --- | --- |
| `-d, --desc <text>` | Descripción del artefacto |
| `-f, --force` | Reemplaza explícitamente el artefacto existente indicado por nombre |
| `-m, --minimal` | Proyecto sin el script de ejemplo ni la documentación |
| `--skip-git` | No inicializa Git para un proyecto |
| `--advanced` | Script/comando extendido o tarea multipaso/perfil de destino local |
| `--js` | Genera JavaScript en lugar de TypeScript para un script/comando |
| `-c, --config <path>` | Archivo explícito editado por `new task` o `new profile` |

No existe ninguna operación de descarga de plantillas ni de activación de perfiles. La fuente actual
rechaza `--dry-run` y `--output` en formato distinto de texto antes de escribir nada: no puede
generar una vista previa general fiel de la estructura ni un recibo estructurado. Genere en
un directorio aislado para inspeccionar una plantilla inicial antes de adoptarla.

## Inicializar un proyecto {#project-creation}

Antes de ejecutar `pnpm add`, configure el [registro de pnpm 12](../../introduction/installation.md#project-installation)
en el proyecto generado.

```bash
pnpm exec xec new project automation --skip-git --desc 'Project operations'
cd automation
pnpm add -D -E @xec-sh/cli@0.13.10
pnpm exec xec run check
```

En un proyecto Node existente, el comando utiliza el directorio actual del proyecto y
sus metadatos. Revise el directorio detectado; pasar un nombre no fuerza un
proyecto anidado cuando `package.json` ya está presente. `--force` autoriza
reemplazar la configuración de Xec de ese proyecto.

La estructura inicial estándar incluye una tarea ejecutable `hello` y una secuencia `check`
que inspecciona Node y llama a `hello`. El modo minimal mantiene la configuración reducida.
El comando no instala las dependencias por usted.

:::filetree{title="Proyecto estándar"}
- `.xec/`
  - `config.yaml` — Definiciones de tareas ejecutables
  - `.gitignore` — Exclusiones generadas para artefactos locales
  - `scripts/`
    - `example.ts` — Ejemplo de script local
  - `commands/` — Comandos nativos del proyecto
- `package.json` — Metadatos del nuevo proyecto y tipos de comandos
- `README.md` — Uso; se conserva el contenido existente de README
:::

### Inicialización de Git {#git-integration}

En un terminal interactivo se ofrece inicializar Git, salvo que se proporcione `--skip-git`.
La generación no interactiva no inicializa Git. La fuente actual
solo ejecuta `git init` tras confirmación; no añade archivos al área de preparación ni
crea un commit. Revise el contenido generado y confírmelo usted mismo.

## Scripts {#script-creation}

```bash
pnpm exec xec new script inspect-runtime --desc 'Inspect the local runtime'
pnpm exec xec run .xec/scripts/inspect-runtime.ts
pnpm exec xec new script inspect-target --advanced --js
pnpm exec xec run .xec/scripts/inspect-target.js -- --dry-run
```

### Archivos de script {#file-permissions}

Los scripts se escriben en `.xec/scripts/` y se marcan como ejecutables. La plantilla básica
realiza observaciones locales. La plantilla avanzada analiza sus propios argumentos
`--env`, `--dry-run` y `--verbose`. `development` selecciona ejecución local;
`staging`/`production` requieren el destino SSH configurado correspondiente y nunca
recurren a ejecución local. El reintento cubre únicamente la comprobación idempotente del entorno de ejecución.

En la fuente actual, su vista previa prohíbe la evaluación de comandos de configuración y
no ejecuta la comprobación del entorno de ejecución. Sigue siendo un programa normal que debe
revisar antes de añadir efectos o más lógica de reintento.

## Comandos nativos {#command-creation}

```bash
pnpm exec xec new command inspect-app
pnpm exec xec inspect-app --help
pnpm exec xec new command inventory --advanced --js
pnpm exec xec inventory list
```

Los comandos se escriben en `.xec/commands/` y se registran mediante Commander.
El ejemplo avanzado demuestra subcomandos y confirmación explícita. Sus
acciones de ejemplo create/delete son demostraciones; no persisten un
inventario. Reemplácelas con la operación propietaria real antes de presentar el
comando como una API de aplicación.

No se requiere manifiesto de extensiones, ni clase base privada de CLI ni un segundo analizador
de reenvío. Consulte [desarrollo de comandos nativos](../custom/creating-commands.md).

## Tareas y perfiles {#task-creation}

```bash
pnpm exec xec new task inspect --advanced --desc 'Check runtime and print a message'
pnpm exec xec run inspect --message 'Reviewed input'
pnpm exec xec new profile staging --advanced
XEC_PROFILE=staging pnpm exec xec run inspect
```

Las tareas y los perfiles se añaden al archivo del proyecto o al archivo `--config`
seleccionado explícitamente. Las entradas existentes con el mismo nombre requieren `--force` para ser reemplazadas. La
configuración generada se valida antes de guardarse, y las descripciones permanecen como datos
YAML literales incluso cuando contienen puntuación o saltos de línea.

La tarea avanzada tiene un parámetro de cadena declarado, un mapeo de entorno de tarea
y dos pasos de comando locales. No inventa programación periódica, ganchos de eventos,
despliegue automático ni reversión.

### Perfiles {#profile-creation}

El perfil avanzado añade `NODE_ENV` para destino local; no hace referencia a ningún
perfil base inexistente ni a un servidor remoto. El último ejemplo utiliza la sintaxis POSIX
de asignación de entorno.

## Extensiones no admitidas {#extension-creation}

`new extension` ahora falla antes de crear archivos, porque Xec no dispone de cargador
de extensiones. Una clave de configuración antigua `extensions` también se rechaza antes de la
inicialización de proveedores o de la sustitución de comandos. Utilice comandos nativos, tareas explícitas o
paquetes importados normales en su lugar.

## Validación y fallos {#validation}

Los nombres no pueden contener separadores de ruta. Los nombres de proyecto usan letras, dígitos,
guiones y guiones bajos; los nombres de script admiten además puntos; los nombres de comando/tarea/perfil
admiten además dos puntos. El directorio actual es un caso explícito de inicialización de proyecto,
no un escape de ruta arbitrario.

### Fallos {#error-handling}

En un proceso no interactivo no se asume que ningún aviso haya sido aceptado. Entradas no válidas,
funciones no admitidas y sobrescrituras rechazadas producen un estado de fallo. Consulte el
[contrato compartido de códigos de salida](../cli-reference.md#exit-codes); no se prometen códigos numéricos
específicos por artefacto.

## Véase también {#see-also}

- [Run](./run.md)
- [Edición de configuración](./config.md)
- [Desarrollo de comandos nativos](../custom/creating-commands.md)
- [Instalación](../../introduction/installation.md)
