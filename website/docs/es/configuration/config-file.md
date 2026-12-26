---
title: "Estructura del archivo de configuración"
description: "Campos de configuración, precedencia de fuentes y límites de ejecución implementados"
slug: "/es/docs/configuration/config-file"
locale: "es"
canonicalId: "configuration/config-file"
canonicalSha256: "609d5eb3fbf64b4f"
---

# Estructura del archivo de configuración {#configuration-file-structure}

El archivo del proyecto describe valores reutilizables, destinos de ejecución y tareas. La versión del formato es `version: '1.0'`; es independiente de la versión del paquete Xec instalado. `name` y `description` son metadatos opcionales.

## Ubicación del archivo {#file-location}

Desde el directorio de trabajo, el descubrimiento prefiere el ancestro más cercano que contenga `.xec/config.yaml` o `.xec/config.yml`, luego el `package.json` más cercano con `workspaces`, y después la raíz `.git` más cercana. Como última opción, recurre al directorio de trabajo.

Dentro de la raíz elegida, `.xec/config.yaml` y `.xec/config.yml` preceden a `xec.yaml` y `xec.yml` en el nivel raíz. Si el directorio de trabajo difiere, sus candidatos `.xec` también se comprueban antes que los archivos de nivel raíz. Se utiliza el primer archivo de proyecto encontrado; estos candidatos no se fusionan entre sí.

```bash
pnpm exec xec config validate
pnpm exec xec config --config .xec/preview.yaml validate
```

Un `--config` explícito reemplaza el descubrimiento de proyecto en los comandos que admiten esa opción. En cambio, `XEC_CONFIG` añade un archivo de mayor prioridad a la configuración descubierta. Ninguno de los dos elimina las capas global, de entorno o de perfil.

## Estructura raíz {#root-structure}

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example
targets:
  local:
    type: local
tasks:
  runtime:
    command: node --version
profiles:
  staging:
    vars:
      app:
        name: example-staging
```

### Formato del archivo {#file-format}

Usa YAML en UTF-8 y pon entre comillas los valores que deban permanecer como cadenas. La sangría de dos espacios mantiene legibles los mapeos. Evita claves de mapeo duplicadas: no pueden representar capas de configuración separadas.

## Variables {#variables-section}

Las variables son datos de configuración reutilizables: cadenas, números, booleanos, arreglos y objetos anidados.

### Interpolación {#variable-interpolation}

| Referencia | Significado |
| --- | --- |
| `${vars.app.name}` o `${app.name}` | Una variable de configuración |
| `${env.HOME}` | Una variable de entorno del proceso |
| `${env.DEPLOY_ENV:staging}` | Variable de entorno con un valor alternativo literal |
| `${params.message}` | Un parámetro de tarea, resuelto para esa invocación |
| `${secrets.api_key}` o `${secret:api_key}` | Un valor del proveedor de secretos seleccionado |
| `${cmd:git rev-parse --short HEAD}` | Salida estándar recortada de un comando de shell en tiempo de carga |

El separador de valor alternativo es `:`, no `:-` de Bash. Una referencia sin resolver falla; no se reemplaza silenciosamente por un valor vacío. No nombres una variable de configuración `env`, `params`, `cmd` o `secret`, ya que son espacios de nombres reservados.

### Sustitución de comandos {#command-substitution}

Una referencia de comando es configuración ejecutable. Revisa y aprueba el archivo exacto antes de cargarlo con [confianza de configuración](../commands/built-in/config.md#configuration-trust). Un comando que falla hace fallar la carga. Guardar mediante `ConfigurationManager` conserva la plantilla original en lugar de escribir secretos resueltos o salida estándar en el disco.

El código fuente actual trata los parámetros, las anulaciones de entorno, los secretos y la salida estándar de comandos como datos terminales; no los evalúa recursivamente como nuevas plantillas. Esta corrección de seguridad es posterior a la versión publicada 0.12.0. Hasta actualizar, no pases valores no confiables a definiciones de comandos de shell interpoladas.

## Destinos {#targets-section}

```yaml
targets:
  defaults:
    timeout: 30000
  local:
    type: local
  hosts:
    staging:
      host: staging.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
      hostKeyChecking: strict
  containers:
    worker:
      container: existing-worker
  pods:
    api:
      namespace: staging
      selector: app=api
```

Estas son declaraciones; este ejemplo no crea el host, contenedor o pod. Usa referencias cualificadas como `hosts.staging` cuando otro destino pueda tener el mismo nombre corto. Para la configuración SSH el campo es `user`; la API programática de Core usa `username`. Revisa la clave de host verificada antes de conectar.

Coloca una fecha límite de ejecución en `targets.defaults.timeout` o en la tarea específica. No existe ningún ajuste de ejecución `timeout` de nivel raíz ni `XEC_TIMEOUT`. Los valores predeterminados específicos de cada adaptador van bajo `targets.defaults.ssh`, `.docker` o `.kubernetes`; consulta la [referencia de destinos](./targets/overview.md) para ver los campos admitidos.

## Tareas {#tasks-section}

```yaml
tasks:
  runtime:
    command: node --version
  message:
    params:
      - name: text
        type: string
        default: Ready
    env:
      MESSAGE: ${params.text}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: message
        args:
          text: Checks completed
```

Una tarea utiliza un comando, un script o una lista de pasos. Los pasos pueden ejecutar comandos, scripts u otra tarea con nombre. No se debe inferir una capacidad no compatible a partir de una clave YAML arbitraria: la programación temporal, el almacenamiento en caché de tareas, los hooks de eventos y la reversión automática no están implementados por el ejecutor de tareas de configuración. El código fuente actual rechaza explícitamente estas declaraciones que antes se aceptaban.

Los valores predeterminados de tareas y pasos, la distribución en paralelo, la cancelación y las políticas de fallo se detallan en la [guía de tareas](./tasks/simple-tasks.md). Un script puede implementar un flujo de trabajo más rico a través de Ops. Un comando de recuperación no es prueba de que la recuperación haya tenido éxito; verifica la poscondición antes de informar éxito.

## Perfiles {#profiles-section}

```yaml
profiles:
  base:
    vars:
      environment: development
  staging:
    extends: base
    vars:
      environment: staging
    targets:
      local:
        type: local
        env:
          NODE_ENV: ${vars.environment}
```

Un perfil anula `vars` y `targets`. Selecciona uno con `XEC_PROFILE=staging`, con la opción `profile` de la biblioteca o con la opción `--profile` declarada por un comando de la CLI. No es una bandera raíz universal; `xec run` usa `XEC_PROFILE`. Un archivo `.xec/profiles/staging.yaml` separado contiene el cuerpo del perfil, sin envoltorio `profiles:`. Los perfiles heredados deben existir; mantén su relación explícita.

## Valores predeterminados de comandos {#commands-section}

```yaml
commands:
  on:
    parallel: true
    maxConcurrent: 4
  logs:
    tail: 100
  docker:
    service:
      redis:
        port: '16379'
```

El código fuente actual valida estos valores frente al mismo árbol de opciones de Commander que analiza la CLI. Usa nombres de comandos canónicos (`copy`, no `cp`), nombres de opciones en camelCase y nombres reales de subcomandos anidados. Los valores configurados anulan los valores predeterminados del analizador; los valores explícitos de la CLI, incluidos `false`, `0` y una cadena vacía, prevalecen. Las claves desconocidas fallan antes de que comience la operación propietaria.

Los comandos que consumen esta sección son `on`, `in`, `copy`, `forward`, `watch`, `logs` y `docker`. Los controles de invocación como `config`, `profile`, `dryRun` y `output` deben seleccionarse en la línea de comandos. No existe ningún comodín `commands.defaults`. Estas correcciones de precedencia y validación no están en npm 0.12.0; con esa versión, pasa explícitamente las opciones críticas y verifica el comportamiento efectivo.

## Scripts {#scripts-section}

El esquema existente contiene `scripts.env`, `scripts.globals` y `scripts.sandbox`, pero el cargador de scripts no implementa esos controles. `profile.env` también alimenta `scripts.env` y no es una forma fiable de configurar procesos. No uses ninguno de ellos como límite de seguridad.

Establece los valores del proceso explícitamente en el script o en un mapeo `env` de tarea/destino. Importa los módulos explícitamente. Para aislamiento, usa un contenedor real u otro límite de ejecución y verifica sus restricciones.

## Secretos {#secrets-section}

```yaml
secrets:
  provider: env
```

Los proveedores implementados son `local`, `env` y `git`. El proveedor de entorno lee variables `SECRET_*` por defecto. El proveedor local almacena secretos cifrados; configura su almacenamiento mediante el [comando secrets](../commands/built-in/secrets.md). Los nombres declarados como `vault`, `aws-secrets`, `1password` y `dotenv` no tienen implementación y se rechazan.

La configuración del proveedor se selecciona antes de la interpolación general de variables; no asumas que una expresión `${...}` dentro de la configuración del proveedor ya se haya resuelto. Pasa al proveedor la configuración concreta que requiere su API.

## Extensiones no compatibles {#extensions-section}

La versión publicada 0.12.0 aceptaba un arreglo `extensions`, pero no cargaba nada de él. El código fuente actual elimina ese esquema y rechaza la clave antes de la inicialización o la sustitución de comandos. Coloca un comando nativo en `.xec/commands/`, importa un paquete normal desde un script o declara las tareas directamente. No existe ningún manifiesto de extensiones ni ciclo de vida de instalación de extensiones.

## Precedencia de configuración {#configuration-precedence}

| Prioridad, de menor a mayor | Fuente |
| --- | --- |
| 1 | Base integrada |
| 2 | Configuración global |
| 3 | Archivo de proyecto o archivo `--config` explícito |
| 4 | Archivo adicional `XEC_CONFIG` |
| 5 | Anulaciones basadas en rutas `XEC_*` |
| 6 | Perfil activo |

Por ejemplo, `XEC_VARS_APP_NAME=web` escribe la cadena `web` en `vars.app.name`. Todos los guiones bajos separan componentes de ruta; este mecanismo no puede escribir un guion bajo literal en una clave. Los parámetros de tarea son datos de invocación separados. El código fuente actual también rechaza definiciones ejecutables de tareas o perfiles suministradas mediante rutas de entorno en lugar de archivos de configuración revisados.

## Validación {#schema-validation}

```bash
pnpm exec xec config --output json validate
pnpm exec xec config doctor --dry-run
```

La CLI comprueba la configuración y el esquema nativo de valores predeterminados de comandos. No demuestra el acceso remoto, la corrección del script ni el estado de salud del despliegue. `doctor` es una edición explícita: revisa sus cambios propuestos antes de aplicarlos. No se promete ninguna migración automática desde un formato de configuración antiguo inventado.

## Véase también {#see-also}

- [Descripción general de la configuración](./overview.md)
- [CLI de configuración](../commands/built-in/config.md)
- [Variables](./variables/overview.md)
- [Tareas](./tasks/simple-tasks.md)
- [Destinos](./targets/overview.md)
