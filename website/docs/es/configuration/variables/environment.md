---
title: "Variables de entorno"
description: "Entradas de configuración, entornos de procesos hijos y secretos sin autoridad implícita"
slug: "/es/docs/configuration/variables/environment"
locale: "es"
canonicalId: "configuration/variables/environment"
canonicalSha256: "5017ea94d93283dd"
---

# Variables de entorno {#environment-variables}

Use variables de entorno para valores proporcionados por una estación de trabajo, un ejecutor de CI o un
gestor de servicios. Mantenga las definiciones de operaciones, la selección de destinos y la validación en
la configuración revisada del proyecto. Un valor no constituye permiso para ejecutar un comando.

Tres entornos son distintos: el proceso que ejecuta Xec, la configuración
resuelta por Xec y el proceso hijo o destino remoto. Establecer una variable de
configuración no la exporta automáticamente a un proceso hijo ni a un host remoto.

:::note Alcance de la versión
El tratamiento literal de las entradas en tiempo de ejecución, la interpolación segura de tareas, las vistas
previas sin comandos y `envMode: 'replace'` describen la implementación 0.13.0.
No asuma estas garantías en la versión publicada Xec 0.12.0. Mantenga los valores no confiables fuera
de la configuración ejecutable en esa versión; actualice antes de depender de estos
límites. Los ejemplos que solo leen valores de entorno ordinarios no necesitan
el modo de reemplazo.
:::

## Tipos de variables de entorno {#environment-variable-types}

### Ajustes de Xec {#1-xec-system-variables}

| Variable | Propósito |
| --- | --- |
| `XEC_CONFIG` | Archivo de configuración adicional, fusionado sobre la configuración del proyecto |
| `XEC_PROFILE` | Perfil seleccionado cuando quien invoca no ha seleccionado explícitamente uno |
| `XEC_HOME_DIR` | Directorio de configuración global; por defecto `~/.xec` |
| `XEC_COMMANDS_PATH` | Directorios adicionales de comandos del proyecto |
| `XEC_DEBUG` | Habilita la salida de diagnóstico; desactívela para operación normal |
| `NO_COLOR` | Solicita salida de terminal sin color |

Las rutas de comandos usan el delimitador de listas de rutas de la plataforma en desarrollo: `:` en POSIX,
`;` en Windows. Xec 0.12.0 divide este ajuste por `:`, lo cual no es adecuado para una
ruta con letra de unidad en Windows. Los directorios de comandos contienen código ejecutable; agregue solo
directorios de confianza. `XEC_NO_INTERACTIVE` es consumido por la generación de estructura inicial; **no** es
una garantía universal de que todo comando evitará solicitar confirmación. Use las opciones
explícitas no interactivas de cada comando y el comportamiento documentado en CI.

### Variables de configuración {#2-configuration-variables}

Use `XEC_VARS_` para datos de configuración. Cada guion bajo se convierte en un separador de ruta,
y los valores permanecen como cadenas:

```bash
XEC_VARS_DATABASE_HOST=db.example.com pnpm exec xec config get vars.database.host
```

Esto sobrescribe `vars.database.host`, no `vars.database_host`. Para una clave que contenga
un guion bajo, declare la clave en YAML y haga referencia a una variable de entorno
ordinaria con `${env.NAME}`. No use nombres `XEC_` arbitrarios para ajustes de la
aplicación. El cargador asigna los nombres con prefijo a rutas de configuración; las rutas no compatibles
pueden fallar la validación. La versión en desarrollo rechaza intentos de definir `tasks` o `profiles`
mediante sobrescrituras de entorno.

### Secretos {#3-secret-variables}

El proveedor de secretos `env` lee `SECRET_` por defecto. Por ejemplo,
`${secrets.api-key}` lee `SECRET_API_KEY`: la clave se convierte a mayúsculas y los puntos/guiones
se convierten en guiones bajos. Proporcione el valor a través del entorno del proceso Xec,
no en un archivo confirmado en el repositorio ni en un argumento de línea de comandos. Consulte [gestión de secretos](#secret-management).

### Variables de aplicación {#4-user-environment-variables}

Nombres como `APP_API_URL`, `NODE_ENV` y `PATH` pertenecen a la aplicación o al
host. Xec los lee mediante `${env.NAME}` en la configuración o `process.env.NAME`
en un script local. Use un prefijo de aplicación en lugar del prefijo reservado
`XEC_`. Conserve variables del host como `HOME` y `PATH` a menos que la operación
necesite explícitamente un valor diferente.

## Uso de variables de entorno {#using-environment-variables}

### Valores de configuración {#in-configuration-files}

```yaml
version: '1.0'
vars:
  apiUrl: ${env.APP_API_URL:http://localhost:3000}
  mode: ${env.NODE_ENV:development}
```

Un valor no establecido sin valor por defecto produce un error. Una cadena vacía es un valor suministrado;
no activa el valor por defecto. El interpolador en desarrollo acepta tanto
`${env.NAME:default}` como `${env.NAME:-default}` con la misma semántica de **solo si no está establecido**;
esto no es el operador `:-` de vacío o no establecido del shell.

Los valores de entorno, parámetros de tareas, resultados de secretos y salidas de comandos permanecen
literales en desarrollo, incluso cuando su texto contiene `${cmd:...}`. Las plantillas de
configuración revisadas pueden hacer referencia a otras variables; los datos en tiempo de ejecución no pueden
convertirse recursivamente en texto de plantilla ejecutable. Esto no convierte a un archivo de
configuración en un entorno aislado: las expresiones `${cmd:...}` escritas en él son código ejecutable y requieren
[confianza de configuración](../../commands/built-in/config.md).

### Tareas de comandos {#in-tasks}

```yaml
version: '1.0'
tasks:
  show-mode:
    command: node -e 'console.log(process.env.NODE_ENV)'
    env:
      NODE_ENV: ${env.APP_MODE:development}
```

Ejecute `pnpm exec xec run show-mode`. El campo `env` de la tarea suministra valores al proceso hijo;
no reemplaza el entorno local heredado. Para una tarea multipaso,
los valores del paso sobrescriben los valores de la tarea, y las opciones explícitas de ejecución sobrescriben ambos.
Los valores predeterminados del destino se aplican antes que los valores de tarea/ejecución. Un destino remoto recibe
sus valores declarados; no asuma que todo su entorno local se reenvía.

Para argumentos de comando interpolados, deje que Xec gestione el escape. En desarrollo,
`${params.name}` es un dato, incluso dentro de palabras entre comillas ordinarias de POSIX/PowerShell.
Las referencias después de escapes de shell, en comentarios o en programas de shell anidados ambiguos
se rechazan; los arreglos de argumentos no pueden aparecer dentro de comillas. Prefiera
la interpolación sin comillas y el uso explícito de argv siempre que sea posible. No construya texto de comandos
de shell a partir de cadenas no confiables.

### Scripts {#in-scripts}

El campo `script` de una tarea es una ruta de archivo, no un cuerpo JavaScript en línea. Este script comprueba
la presencia sin imprimir credenciales:

```ts
// verify-environment.ts
const required = ['APP_API_URL', 'SECRET_API_KEY'];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  throw new Error(`Missing environment variables: ${missing.join(', ')}`);
}
console.log('Required environment variables are present');
```

Ejecute `pnpm exec xec run ./verify-environment.ts`. Los scripts se ejecutan localmente en el proceso
de Xec. Los valores predeterminados de entorno de tarea/destino se aplican a su motor de comandos `$target`;
no reescriben `process.env`, no reubican el script en una máquina remota ni
aíslan sus importaciones. Use una tarea de comando para un proceso hijo de propiedad independiente.

## Precedencia de variables de entorno {#environment-variable-precedence}

Las fuentes de configuración se fusionan de menor a mayor prioridad:

1. Valores predeterminados integrados.
2. Configuración global en `XEC_HOME_DIR` (normalmente `~/.xec`).
3. Configuración del proyecto.
4. El archivo seleccionado por `XEC_CONFIG`.
5. Sobrescrituras de entorno con prefijo como `XEC_VARS_PORT`.
6. Las sobrescrituras de variables y destinos del perfil activo.

Por lo tanto, los valores del perfil pueden sobrescribir `XEC_VARS_PORT`. Esta es la precedencia de
configuración, independiente de la fusión del entorno del proceso hijo. Para un valor no secreto,
inspeccione el resultado con `pnpm exec xec config get vars.port`; no vuelque
configuración resuelta que contenga credenciales en los registros de CI.

## Establecimiento de variables de entorno {#setting-environment-variables}

### Invocación actual o shell {#shell-export}

En shells POSIX, anteponga en una invocación:

```bash
APP_MODE=development pnpm exec xec run show-mode
```

En PowerShell, establezca el entorno del proceso antes de invocar el mismo comando:

```powershell
$env:APP_MODE = 'development'
pnpm exec xec run show-mode
```

Estos ejemplos asumen la tarea `show-mode` anterior. No crean una configuración persistente
en el host ni despliegan una aplicación.

### Archivos `.env` {#env-files}

Xec no carga automáticamente archivos `.env`, y `dotenv` no es un proveedor
de secretos implementado. Use la inyección de entorno de su CI o gestor de servicios, o un
cargador de archivos de entorno explícito y de confianza antes de iniciar Xec. El comando `source` del shell
ejecuta un archivo como código; no es un analizador seguro de dotenv. Evite `export $(cat .env |
xargs)`, que pierde el entrecomillado y puede exponer valores. Mantenga los archivos `.env` reales fuera
del control de versiones; un `.env.example` debe contener nombres y valores predeterminados inofensivos.

### Trabajos de CI {#cicd-systems}

Proporcione secretos usando el entorno protegido del sistema de CI, limitado al paso
que los necesita. Instale las dependencias fijadas del proyecto antes de `pnpm exec xec run
<task>`. Revise qué revisiones del flujo de trabajo y qué contribuciones no confiables pueden acceder a
esos valores. Xec no configura los permisos de CI, no aprovisiona secretos ni hace que un
despliegue repetido sea seguro simplemente por tratarse de una tarea.

### GitHub Actions {#github-actions}

Establezca las entradas no secretas en el mapa `env` del trabajo o paso e inyecte las credenciales desde el
almacén de secretos del repositorio o del entorno. Restrinja los entornos de despliegue y los
permisos independientemente de Xec. Se requieren una descarga del código (checkout), la instalación de dependencias y un
paso `run` explícito; un bloque `env` por sí solo no constituye un flujo de trabajo.

### GitLab CI {#gitlab-ci}

Use variables de CI protegidas y restringidas al entorno y trabajo previstos. Enmascarar
los registros no impide que un trabajo lea su entorno; revise el código del trabajo y la
confianza del ejecutor antes de proporcionar credenciales.

### Jenkins {#jenkins}

Vincule las credenciales dentro de la etapa del pipeline correspondiente. Invoque allí el mismo comando
fijado del proyecto Xec; no coloque valores de credenciales en cadenas de comandos de shell ni
los persista en la configuración generada del proyecto.

## Selección de perfil mediante entorno {#profile-selection-via-environment}

### Valor predeterminado de sesión {#default-profile}

`XEC_PROFILE` selecciona un perfil declarado para los comandos que cargan la configuración
del proyecto. No afecta a un script independiente simplemente por estar definido.
Use un entorno explícito o un trabajo de CI revisado en lugar de adivinar un perfil de
producción a partir del nombre de usuario, nombre de rama o la presencia de `CI`.

### Una invocación {#override-profile}

```bash
XEC_PROFILE=staging pnpm exec xec run show-mode
```

Esto asume que existe un perfil `staging`. Un perfil explícito pasado por quien llama a la API
tiene prioridad sobre `XEC_PROFILE`. Consulte [perfiles](../profiles/overview.md)
para ver las declaraciones y la herencia.

### Selección explícita en automatización {#dynamic-profile-selection}

Un trabajo de CI puede elegir un perfil revisado a partir de su entrada de entorno declarada.
Valide esa elección antes de invocar Xec y rechace valores desconocidos; no use
producción como respaldo para una rama o usuario no reconocido.

## Gestión de secretos {#secret-management}

### Proveedor de entorno {#environment-based-secrets}

```yaml
version: '1.0'
secrets:
  provider: env
  config:
    prefix: SECRET_
vars:
  apiKey: ${secrets.api-key}
```

Proporcione `SECRET_API_KEY` antes de cargar esta configuración. Un valor de proveedor vacío
se trata como faltante; no use un secreto vacío como centinela. Los proveedores
implementados son `local`, `env` y `git`; Vault, AWS Secrets Manager, 1Password y
dotenv no están implementados. La búsqueda de secretos también tiene un respaldo de entorno `SECRET_`;
un prefijo de proveedor personalizado no constituye un límite de aislamiento.

Las escrituras del proveedor en `env` cambian solo el proceso actual. No persisten
entre invocaciones ni actualizan un almacén de secretos de CI. No coloque secretos en `vars` a menos que
un consumidor necesite ese valor resuelto, y nunca imprima el resultado completo.

## Depuración de variables de entorno {#debugging-environment-variables}

### Rastrear una entrada no secreta {#trace-variable-resolution}

Siga la entrada nombrada a través de su entorno del host, su referencia de configuración y la
asignación de `env` del proceso hijo. Inspeccione la presencia en cada límite en lugar de
imprimir todos los valores de entorno o configuración. La [lista de precedencia](#environment-variable-precedence)
explica qué perfil definido puede sobrescribirla.

### Probar una sobrescritura {#test-variable-override}

```bash
XEC_VARS_PORT=3000 pnpm exec xec config get vars.port
```

Use un valor inofensivo y el perfil previsto del proyecto. Esto verifica la resolución,
no si la aplicación acepta ese puerto ni si un proceso remoto lo recibió.

## Patrones comunes {#common-patterns}

### Desarrollo {#development-environment}

Mantenga las direcciones de API locales y los modos en un perfil de desarrollo o en valores predeterminados no secretos.
Exija las credenciales explícitamente. Evite un `DEBUG=*` general en ejemplos que puedan
copiarse en entornos compartidos.

### Producción {#production-environment}

Deje que el gestor de servicios o el entorno protegido de CI proporcione los secretos en tiempo de ejecución.
Seleccione explícitamente el destino de despliegue y el perfil. No guarde una configuración
resuelta que contenga credenciales como un artefacto de lanzamiento reutilizable.

### Docker {#docker-environment}

Declare el entorno del contenedor a través del destino Docker o su configuración de despliegue
propietaria. No integre secretos en instrucciones `ENV` de Dockerfile ni en capas de
imagen. El `process.env` local no es el entorno del contenedor.

### Kubernetes {#kubernetes-environment}

Use las referencias de entorno/Secret revisadas de la carga de trabajo y los controles de acceso
de Kubernetes. Pasar valores a un comando `kubectl exec` no actualiza un Deployment
ni rota sus pods. Xec no proporciona esos efectos de ciclo de vida implícitamente.

## Mejores prácticas de seguridad {#security-best-practices}

### Mantenga las credenciales fuera del código fuente {#1-never-commit-secrets}

Mantenga las credenciales, los archivos de entorno reales y la configuración resuelta fuera de Git.
Ignorar un archivo después de confirmarlo no elimina su historial; rote las credenciales
expuestas a través de su propietario. Use [proveedores de secretos](#secret-management) para
suministrar datos sin incrustarlos en el texto del comando.

### Elija el propietario del secreto {#2-use-secret-management}

Use el proveedor propietario de la credencial, con acceso limitado a la operación.
Una variable de entorno es un transporte para un valor, no almacenamiento cifrado ni un
servicio persistente de gestión de secretos.

### Valide antes de los efectos {#3-validate-required-variables}

Compruebe los nombres requeridos, los formatos de valor y el destino seleccionado antes de iniciar una
mutación. Una dependencia de tarea o una comprobación explícita en script puede hacerse cargo de esta validación;
no existe un contrato de tarea `hooks.before`. Una ejecución en seco (dry-run) es una vista previa, no permiso
para omitir la validación ni prueba de que un despliegue tendrá éxito.

### Limite la salida {#4-sanitize-output}

Informe los nombres de variables faltantes, no sus valores. La redacción en diagnósticos es una
medida de respaldo, no una garantía de que se reconozca todo secreto específico de la aplicación.
Los flujos stdout/stderr sin procesar de la API están disponibles intencionadamente para quien invoca; sanee lo que
publique en registros o informes.

### Limite las entradas del hijo {#5-use-minimal-exposure}

Un mapa `env` normalmente se **fusiona** con las variables locales heredadas. No es una
lista de permitidos. La versión en desarrollo de Core admite `envMode: 'replace'` local explícito, también
reenviado por Pipeline y las operaciones de lanzamiento. Ese modo pasa solo el mapa
suministrado, incluyendo un `PATH` explícito cuando se requiere; un mapa omitido significa un entorno
vacío. Los adaptadores remotos rechazan el modo de reemplazo antes de la ejecución. Consulte
[entornos de Pipeline](../../ops/pipeline.md) y [entradas de lanzamiento](../../ops/release.md).

El modo de reemplazo limita las entradas del proceso; no aísla el sistema de archivos, la red
ni el acceso al núcleo. El campo `env` de las tareas YAML no lo habilita. Elija la API de
ejecución adecuada y la identidad de proceso/contenedor de mínimos privilegios para la operación.

## Solución de problemas {#troubleshooting}

### Valores faltantes {#variable-not-found}

Compruebe la presencia sin exponer ningún valor:

```bash
pnpm exec xec -e 'console.log("APP_API_URL present:", process.env.APP_API_URL !== undefined)'
```

Si falla la carga de configuración, verifique que la variable esté exportada al proceso
Xec y que coincidan mayúsculas y minúsculas. Un valor en un archivo de shell padre o servicio remoto no
está disponible automáticamente en local. Inspeccione solo claves de configuración no secretas
conocidas.

### Precedencia inesperada {#variable-not-overriding}

Compruebe el perfil activo y el orden de fuentes de configuración anterior. `XEC_VARS_APP_NAME`
significa `vars.app.name`, no `vars.app_name`. Las sobrescrituras de entorno son cadenas;
valide/convierta entradas numéricas o booleanas de la aplicación en su límite propietario.
Desactive `XEC_DEBUG` después del diagnóstico y revise cualquier registro de depuración antes de compartirlo.

### Caracteres especiales {#special-characters}

Entrecomille los valores según el shell del host antes de que Xec comience. Por ejemplo, las comillas
simples POSIX conservan `$`, acentos graves y espacios literalmente:

```bash
APP_LABEL='release $candidate with spaces' pnpm exec xec -e 'console.log(process.env.APP_LABEL)'
```

La interpolación de Xec y el análisis del shell son etapas diferentes. Evite un segundo análisis
del shell sobre datos en tiempo de ejecución; use argumentos de plantilla o argv explícito a través de Core.

## Notas específicas de plataforma {#platform-specific-notes}

### Linux y macOS {#linuxmacos}

Las exportaciones afectan al shell actual y a sus descendientes. Un gestor de servicios puede usar
un entorno diferente al de un shell interactivo. No asuma que editar un archivo de
inicio del shell actualiza un servicio que ya está en ejecución.

### Windows {#windows}

`$env:NAME` de PowerShell y `set NAME=value` de CMD afectan al árbol de procesos actual.
Los ajustes persistentes de usuario/máquina afectan a procesos futuros, no a una instancia de Xec
en ejecución. Use `;` para listas de directorios de comandos con la CLI en desarrollo.

### WSL {#wsl}

Los procesos de Windows y WSL tienen convenciones de entorno y rutas distintas. Reenvíe
solo los valores nombrados que necesite; no comparta todo un entorno con secretos
ni mezcle rutas de comandos de Windows con las de Linux.

## Configuración mantenible {#best-practices}

### Documente los nombres requeridos {#1-document-required-variables}

Para cada entrada, documente su propietario, formato esperado, si es obligatoria y
si puede aparecer en los registros. Una lista en un README es documentación, no validación
ejecutable; la tarea o aplicación debe realizar la comprobación.

### Proporcione ejemplos inofensivos {#2-provide-example-configuration}

Un `.env.example` puede enumerar valores predeterminados locales no secretos y marcadores vacíos para
las credenciales requeridas. Explique cómo lo carga el entorno de ejecución elegido; Xec no
carga archivos implícitamente solo porque tengan ese nombre.

### Mantenga claros los espacios de nombres {#4-use-consistent-naming}

Reserve `XEC_` para ajustes y sobrescrituras de Xec. Use un prefijo de aplicación estable para
valores ordinarios y el prefijo del proveedor de secretos configurado para credenciales.

### Agrupe la configuración deliberadamente {#5-group-related-variables}

Use objetos `vars` anidados para ajustes relacionados y valídelos en conjunto. Recuerde
que `XEC_VARS_DATABASE_HOST` apunta a una ruta anidada; los guiones bajos son separadores,
no caracteres literales en esa sintaxis de sobrescritura.

## Véase también {#see-also}

- [Variables](./overview.md): referencias e interpolación.
- [Perfiles](../profiles/overview.md): configuración revisada específica por entorno.
- [Comandos de configuración](../../commands/built-in/config.md): inspección y confianza.
- [Tareas](../tasks/overview.md): operaciones ejecutables y dependencias.
