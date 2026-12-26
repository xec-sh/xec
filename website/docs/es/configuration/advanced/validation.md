---
title: "Validación de configuración"
description: "Comprueba la configuración, comprende el resultado y añade comprobaciones previas explícitas sin ejecutar un despliegue."
slug: "/es/docs/configuration/advanced/validation"
locale: "es"
canonicalId: "configuration/advanced/validation"
canonicalSha256: "2ffc2465c3fd1ac8"
---

# Validación de configuración {#configuration-validation}

Comprueba la configuración antes de ejecutar una operación. Separa tres preguntas:
¿se puede cargar el documento?, ¿su configuración es compatible? y ¿puede el
destino previsto realizar la operación? Una comprobación de configuración exitosa solo responde
por las comprobaciones que realmente ejecutó; no es un comprobante de despliegue.

:::warning Limitación de Xec 0.13.0
La CLI puede informar una configuración predeterminada válida después de que el cargador no estricto
omitiera un archivo YAML mal formado. No uses `xec config validate` por sí solo como una
comprobación de admisión fail-closed para un archivo no confiable o recién editado. La comprobación estricta
explícita de la biblioteca que figura más abajo rechaza los fallos de carga. Esta limitación permanece en
0.13.0. La próxima versión rechaza los archivos de configuración mal formados o ilegibles en
todos los modos del cargador y rechaza la ausencia de un archivo seleccionado explícitamente. Las rutas de
descubrimiento opcionales pueden seguir ausentes. Hasta que se instale esa versión, utiliza la
comprobación estricta que aparece a continuación.
:::

## Qué se comprueba {#validation-levels}

| Capa | Comprobaciones | Qué no establece |
| --- | --- | --- |
| Carga | Análisis sintáctico de YAML, selección de origen, resolución de perfiles e interpolación de valores | Que todos los archivos esperados hayan sido cargados por un llamador no estricto |
| Configuración | Sintaxis de versión, campos de destino, definiciones de tareas, herencia de perfiles, proveedores de secretos compatibles y valores predeterminados de comandos CLI | Conectividad remota ni disponibilidad de la aplicación |
| Comprobación previa de la operación | Comprobaciones implementadas explícitamente por tu tarea o aplicación | Reversión automática, ejecución exactamente una vez ni autorización para mutar un destino |

La validación puede cargar la configuración. Un `${cmd:...}` declarado es código ejecutable,
y los proveedores de secretos pueden leer estado externo. Usa `evaluateCommands: false` para
una comprobación de biblioteca que deba rechazar esas evaluaciones. Un rechazo significa que el
valor no pudo establecerse bajo esa política.

### Validación de esquema {#1-schema-validation}
El validador comprueba los campos de configuración compatibles. No garantiza una
comprobación completa de JSON Schema para cada valor arbitrario bajo `vars`.

### Validación semántica {#2-semantic-validation}
El análisis de tareas, la herencia de perfiles y los esquemas de valores predeterminados de comandos ofrecen diferentes
comprobaciones. La falta de valores en tiempo de ejecución o la resolución de destinos pueden fallar más adelante durante la ejecución.

### Validación en tiempo de ejecución {#3-runtime-validation}
Ejecuta sondeos explícitos y acotados contra el destino previsto. La validación de
configuración por sí sola no ejecuta una prueba de disponibilidad remota.

## Forma de la configuración {#configuration-schema}

### Estructura {#schema-structure}
Una configuración tiene una clave `version` y opcionalmente `vars`, `targets`, `tasks`,
`profiles`, `scripts`, `commands` y `secrets`. Consulta la
[referencia de configuración](../config-file.md) para ver cada contrato compatible.

### Tipos {#type-validation}
Mantén los números y booleanos tipados en YAML. Las anulaciones de entorno son cadenas de texto;
valida las conversiones específicas de la aplicación en lugar de asumir una coerción automática.

## Inspeccionar una configuración {#validation-commands}

### Validación básica {#basic-validation}

Ejecuta estos comandos en un proyecto con una configuración revisada:

```bash
pnpm exec xec config validate
pnpm exec xec config --output json validate
pnpm exec xec config --config .xec/config.yaml --profile staging validate
pnpm exec xec config tasks validate
```

`--config` selecciona el archivo y `--profile` selecciona el entorno. `tasks
validate` comprueba las definiciones de tareas; no las ejecuta. `config validate` no tiene
opciones `--runtime`, `--strict`, `--targets`, `--errors-only` ni `--report`. Usa
`xec config --help` y la ayuda de los subcomandos para consultar el esquema del comando instalado.

### Validación detallada {#detailed-validation}
El resultado JSON separa los errores y las advertencias. Es la misma ruta de validación
que la salida legible por humanos, con los mismos límites.

Inspecciona los valores resueltos por separado:

```bash
pnpm exec xec config list --path targets
pnpm exec xec config get vars.region
pnpm exec xec config --profile staging view
pnpm exec xec inspect tasks check --explain
```

La configuración resuelta puede contener valores confidenciales. Evita recopilar una configuración completa
en un registro de CI compartido; selecciona únicamente los campos necesarios para el diagnóstico.

### Validación selectiva {#selective-validation}
`config tasks validate` comprueba las definiciones de tareas. Para otra sección, selecciónala
con `config list --path` y añade la comprobación tipada de la aplicación propietaria; no existe
ningún modificador genérico `--targets` ni `--variables` para validar.

## Rechazar fallos de carga explícitamente {#custom-validation}

### Scripts de validación {#validation-scripts}

Instala `@xec-sh/ops` como una dependencia fijada del proyecto. Guarda esto como
`.xec/check-config.ts` y ejecuta `pnpm exec xec run .xec/check-config.ts`:

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
  configFilePath: '.xec/config.yaml',
  strict: true,
  evaluateCommands: false,
});

await manager.load();
const diagnostics = await manager.validate();
if (diagnostics.length > 0) {
  throw new Error(diagnostics.map(item => `${item.path}: ${item.message}`).join('\n'));
}
console.log('Configuration loaded and validated');
```

Un archivo seleccionado ausente o mal formado provoca un rechazo. La carga estricta rechaza tanto las advertencias
de validación como los errores. Esta comprobación de Ops no reemplaza la validación que hace la CLI
de las opciones de comandos integrados; usa ambas cuando la configuración declare `commands`.
Si la validación necesita un proveedor de secretos o ejecutable, decide su alcance permitido
de forma explícita en lugar de sustituirlo por un valor vacío.

### Validación previa a la ejecución {#pre-execution-validation}

Una tarea de script en YAML hace referencia a ese archivo; no contiene JavaScript en línea:

```yaml
version: "1.0"
tasks:
  check-config:
    script: .xec/check-config.ts
  check:
    steps:
      - task: check-config
      - command: pnpm typecheck
```

### Reglas de aplicación {#validation-rules}

Usa un primer paso explícito para las comprobaciones previas. Los campos de tarea `hooks`, `dependsOn`, `schedule`
y las reglas arbitrarias `validation` no están implementados. Para grafos de dependencias,
usa la [API Pipeline](../../ops/pipeline.md); para reglas específicas de la aplicación,
escribe una función tipada invocada por la tarea.

## Diagnosticar una configuración rechazada {#common-validation-errors}

| Diagnóstico | Comprobación |
| --- | --- |
| Fallo de carga YAML | La sintaxis y el archivo exacto seleccionado por `--config` o `configFilePath` |
| Versión ausente o no válida | Una clave `version` de configuración como `"1.0"`; esto es independiente de la versión del paquete Xec |
| Puerto SSH no válido | Un número entre 1 y 65535 |
| Falta referencia de contenedor o pod | Los campos de destino `container`/`image` o `pod`/`selector` |
| Tarea no válida | Exactamente uno de `command`, `script` o `steps`, además de campos de tarea compatibles |
| Error de herencia de perfil | El perfil base indicado existe y la herencia es acíclica |
| Proveedor de secretos no compatible | Un proveedor implementado: `local`, `env` o `git` |
| Valor predeterminado de comando no válido | El nombre y el tipo de la opción en el esquema real de la CLI de ese comando |

### Campos obligatorios ausentes {#missing-required-fields}
Valida la configuración efectiva y confirma que se cargó el origen previsto.
Los valores predeterminados pueden suministrar valores; su presencia no demuestra que el archivo los declarara.

### Referencias no válidas {#invalid-references}
Comprueba el identificador de destino o de tarea anidada frente a la configuración prevista.
Una forma válida por sí sola no demuestra que exista un recurso remoto.

### Dependencias circulares {#circular-dependencies}
Elimina ciclos en la herencia de perfiles y en las llamadas a tareas anidadas. Para un DAG de
dependencias, usa la API Pipeline en lugar de campos `dependsOn` no compatibles en pasos de tarea.

### Discrepancias de tipos {#type-mismatches}
Usa el tipo de parámetro de tarea declarado y convierte la entrada externa explícitamente.
Una cadena como `"8080"` no es automáticamente un valor de puerto a nivel de aplicación.

Las variables son datos, no una declaración de esquema: definir `vars.port` no
establece un mínimo, un máximo ni una regla de negocio. Declara los tipos de parámetros de tarea
cuando corresponda y valida las restricciones de dominio en código. Para valores indefinidos,
usa un valor predeterminado deliberado solo cuando tenga un significado operativo válido.

## Variables {#variable-validation}

### Variables indefinidas {#undefined-variables}
Proporciona los valores obligatorios explícitamente. Un valor predeterminado debe representar una elección válida,
no ocultar una credencial, un destino o una identidad de publicación faltante.

### Resolución {#variable-resolution}
Usa `config get vars.NAME` para un valor seleccionado. Los parámetros de tarea se resuelven en el
contexto de invocación; inspeccionar una definición no suministra sus entradas en tiempo de ejecución.

### Referencias circulares {#circular-references}
Mantén acíclicas las referencias de variables definidas en la configuración. La comprobación directa de autorreferencia del validador
no garantiza que cualquier posible grafo de interpolación vaya a resolverse.

## Destinos {#target-validation}

### Conectividad {#connectivity-testing}
Elige explícitamente un sondeo de solo lectura y un plazo límite. Un sondeo exitoso demuestra
únicamente la capacidad y el destino observados en ese momento.

### SSH {#ssh-target-validation}
El esquema comprueba el host y el puerto. La autenticación, la confianza de la clave de host y los permisos de
comandos los establece la operación SSH, no la validación YAML.

### Docker {#docker-target-validation}
Declara un contenedor o una imagen y listas de volúmenes/puertos correctamente tipadas. El adaptador
Docker es responsable del inventario, los errores del daemon y la disponibilidad; la validación no descarga imágenes.

### Kubernetes {#kubernetes-target-validation}
Declara un pod o selector y el namespace/contexto previsto. La operación de Kubernetes
establece el acceso al clúster, la selección de recursos y los permisos.

## Tareas {#task-validation}

### Forma de ejecución {#task-structure}
Cada tarea selecciona una forma: un comando, una ruta de script o una lista de pasos.
Los campos ejecutables no compatibles se rechazan en lugar de tratarse como capacidades.

### Dependencias entre pasos {#step-dependencies}
Usa pasos ordenados o el modo paralelo acotado de la tarea. Un paso YAML no tiene un
contrato DAG `dependsOn`; la API Pipeline independiente sí lo tiene.

### Parámetros {#parameter-validation}
Declara `required`, `type` y restricciones aplicables como `values` de enumeración o
`min`/`max` numéricos. Comprueba las reglas de negocio entre campos en la función propietaria.

## Perfiles {#profile-validation}

### Herencia {#inheritance-chain}
Mantén definido el perfil base y acíclica la cadena de `extends`. Valida el
perfil realmente seleccionado por el operador, incluidos los archivos de perfil separados.

### Fusión {#profile-merging}
Usa `config --profile staging view` para inspeccionar la vista efectiva seleccionada.
Los perfiles anulan la configuración de proyecto y la derivada del entorno en este cargador;
consulta [precedencia de orígenes](../../ops/config.md#config-sources-priority-order).

## Comprobar el entorno previsto {#environment-validation}

### Comprobaciones de entorno {#environment-checks}

La validación de configuración no se conecta a servidores SSH, no descarga imágenes Docker,
no consulta Kubernetes ni inspecciona la salud de la aplicación. Añade comprobaciones de solo lectura usando el
mismo destino explícito que realizará la operación. Por ejemplo, después de
revisar y registrar la clave de host SSH:

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
  const result = await server`node --version`.timeout('10s');
  console.log(result.stdout.trim());
} finally {
  await dispose();
}
```

Este script independiente libera su motor predeterminado en `finally`. En una aplicación
compartida, el propietario de ese motor controla su liberación. Sondea únicamente las
capacidades que la operación necesita. Que un servidor sea alcanzable no implica espacio en disco
disponible, permisos suficientes ni un servicio saludable; establece todo eso mediante
la API de la aplicación propietaria. Un sondeo fallido no debe recurrir a la ejecución local.

### Comprobaciones de recursos {#resource-validation}
Mide el espacio en disco, la memoria o la capacidad de servicio requeridos a través de la API habitual del
destino. No uses la capacidad de la máquina local como evidencia para un destino remoto.

## Automatización e informes {#continuous-validation}

### Retroalimentación pre-commit {#pre-commit-hooks}
Una comprobación pre-commit puede acortar el ciclo de retroalimentación tras una edición. Mantenla acotada a las entradas
modificadas; su éxito no autoriza un despliegue posterior.

### Integración en CI {#cicd-integration}

Ejecuta la comprobación estricta explícita y las comprobaciones de proyecto afectadas antes de una mutación.
Fija la CLI y las bibliotecas en el lockfile, instala dependencias congeladas y reutiliza
resultados exitosos únicamente para las entradas exactas que comprobaron. Una comprobación pre-commit
es una retroalimentación útil; la ruta de despliegue sigue siendo dueña de su decisión de admisión.

### Aceptación de operaciones {#automated-testing}
Comprueba tanto las rutas de fallo como las de éxito: archivos ausentes, YAML mal formado, campos de
tarea no compatibles, confianza rechazada y destinos no disponibles. Usa fixtures desechables;
las pruebas de configuración no deben desplegar a producción como efecto secundario.

### Resultado estructurado de la CLI {#validation-reports}

#### Guardar un informe {#generate-reports}

```bash
pnpm exec xec config --output json validate > validation.json
```

#### Campos del informe {#report-format}

El resultado tiene esta estructura:

```json
{
  "valid": true,
  "errors": [],
  "warnings": []
}
```

La CLI establece un código de salida distinto de cero para los errores informados. Las advertencias están separadas de
los errores. Conserva el estado de salida y los diagnósticos; nunca infieras éxito a partir de la
existencia del archivo de salida. La limitación del cargador de 0.13.0 indicada arriba también se aplica a
este resultado JSON. No hay ningún informe HTML integrado ni prueba implícita de conectividad.

## Política de validación {#best-practices}

### Valida en el límite de entrada {#1-validate-early-and-often}
Rechaza entradas no válidas antes de iniciar un efecto y luego traslada los valores validados
a la operación en lugar de volver a analizar datos diferentes más adelante.

### Usa un cargador estricto explícito {#2-use-strict-mode}
Para 0.13.0, usa la comprobación de biblioteca indicada arriba cuando un archivo omitido deba ser un fallo bloqueante.
No existe un equivalente CLI `config validate --strict`.

### Mantén comprobaciones reproducibles {#3-automate-validation}
Fija la cadena de herramientas y las dependencias. Vincula los resultados de aceptación reutilizables con las
identidades reales de configuración y artefacto, no solo con una marca temporal.

### Explica cada regla {#4-document-validation-rules}
Describe el fallo y la acción correctiva junto a la tarea o API propietaria.
No declares datos arbitrarios en `vars.validation` como una política ejecutable.

### Separa comprobaciones estáticas y en vivo {#5-progressive-validation}
Ejecuta comprobaciones estáticas durante la preparación. Comprueba el estado cambiante del destino cerca de la
operación que depende de él, sin repetir compilaciones ni pruebas sin cambios.

## Solución de problemas {#troubleshooting}

### Localizar el fallo {#validation-failures}

Confirma primero la versión instalada, el archivo seleccionado y el perfil activo. Reduce un
fallo a la capa propietaria: carga de YAML, validación de configuración, resolución de
destinos y luego ejecución de la operación. Una previsualización no ejecuta la operación y
no puede demostrar su resultado en tiempo de ejecución. Mantén los secretos fuera de los adjuntos de diagnóstico.

### Corregir la entrada propietaria {#common-solutions}
Corrige el documento, destino o parámetro seleccionado. No reintentes una mutación para comprobar
si desapareció un error de configuración, y no silencies advertencias de carga.

## Aplicar el resultado {#next-steps}
Continúa solo cuando las entradas obligatorias y las observaciones del destino estén establecidas.
Mantén una decisión de recuperación explícita para resultados desconocidos de operaciones; una validación
exitosa no puede convertir un despliegue no confirmado en un fallo conocido.

## Véase también {#see-also}

- [Orígenes y campos de configuración](../config-file.md)
- [Comandos CLI de configuración](../../commands/built-in/config.md)
- [Tareas y sus límites de ejecución](../tasks/overview.md)
- [Valores de entorno](../variables/environment.md)
- [Solución de problemas de configuración](./troubleshooting.md)
