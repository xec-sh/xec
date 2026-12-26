---
title: "Resumen de variables"
description: "Cómo funciona el sistema de variables en la configuración de Xec"
slug: "/es/docs/configuration/variables/overview"
locale: "es"
canonicalId: "configuration/variables/overview"
canonicalSha256: "235c22a4a23ea287"
---

# Resumen de variables {#variables-overview}

Las variables proporcionan valores de configuración dinámicos que pueden reutilizarse en toda su configuración de Xec. Permiten crear configuraciones flexibles bajo el principio DRY (Don't Repeat Yourself, «no te repitas») que se adaptan a distintos entornos y contextos.

## Tipos de variables {#variable-types}

### Variables simples {#simple-variables}

```yaml
vars:
  # Strings
  appName: myapp
  environment: production
  
  # Numbers
  port: 8080
  replicas: 3
  timeout: 30000
  
  # Booleans
  debug: false
  enableCache: true
```

### Variables complejas {#complex-variables}

```yaml
vars:
  # Objects
  database:
    host: db.example.com
    port: 5432
    name: production_db
    credentials:
      username: dbuser
      password: ${secrets.db_password}
  
  # Arrays
  servers:
    - web1.example.com
    - web2.example.com
    - web3.example.com
  
  # Mixed structures
  config:
    features:
      - name: feature-a
        enabled: true
      - name: feature-b
        enabled: false
    settings:
      maxConnections: 100
      timeout: 30s
```

## Interpolación de variables {#variable-interpolation}

### Interpolación básica {#basic-interpolation}

```yaml
vars:
  name: myapp
  version: "1.2.3"
  tag: "${name}:${version}"  # Result: myapp:1.2.3

tasks:
  deploy:
    command: docker run ${tag}
```

### Variables anidadas {#nested-variables}

```yaml
vars:
  env: production
  region: us-east-1
  endpoint: "https://api.${region}.example.com/${env}"
  
  database:
    host: db.example.com
    port: 5432
    url: "postgres://${database.host}:${database.port}/mydb"
```

### Acceso a arreglos {#array-access}

Los elementos de un arreglo se referencian con notación de índice por punto (la sintaxis con corchetes como `${servers[0]}` no es compatible):

```yaml
vars:
  servers:
    - primary.example.com
    - secondary.example.com
  
  primaryServer: ${servers.0}
  backupServer: ${servers.1}
```

## Fuentes de variables {#variable-sources}

### 1. Variables de configuración {#1-configuration-variables}

Definidas en la sección `vars`:

```yaml
vars:
  appName: myapp
  version: "2.0.0"
```

### 2. Variables de entorno {#2-environment-variables}

Acceso al entorno del sistema:

```yaml
vars:
  home: ${env.HOME}
  user: ${env.USER}
  customPath: ${env.CUSTOM_PATH}
  
  # With defaults (everything after ':' is the default)
  apiUrl: ${env.API_URL:http://localhost:3000}
  logLevel: ${env.LOG_LEVEL:info}
```

### 3. Secretos {#3-secrets}

Acceso a valores seguros:

```yaml
vars:
  apiKey: ${secrets.api_key}
  dbPassword: ${secrets.database_password}
  sshKey: ${secrets.deploy_key}
```

### 4. Parámetros de tareas {#4-task-parameters}

Acceso a los parámetros de una tarea:

```yaml
tasks:
  deploy:
    params:
      - name: version
        required: true
    command: |
      docker pull myapp:${params.version}
      docker run myapp:${params.version}
```

### 5. Sustitución de comandos {#5-command-substitution}

`${cmd:command}` ejecuta un comando de shell **al cargar la configuración** y lo sustituye por su salida estándar (stdout) sin espacios iniciales ni finales:

```yaml
vars:
  git_sha: ${cmd:git rev-parse --short HEAD}
  build_date: ${cmd:date +%Y-%m-%d}
  current_user: ${cmd:whoami}
```

Mantenga estos comandos rápidos, ya que se ejecutan en cada carga de configuración. Si el comando falla, la carga falla con un error descriptivo. La salida resuelta nunca se vuelve a escribir en el disco al guardar la configuración.

:::danger Una configuración que usa esto es código ejecutable

El comando se ejecuta como usted, con sus credenciales, cada vez que cualquier comando de `xec`
lee el archivo. Una configuración llega mediante `git clone` como cualquier otro archivo,
así que, sin una barrera de aprobación, entrar en un directorio y ejecutar `xec` ejecutaría los
comandos de su autor.

Por lo tanto, Xec se niega a cargar una configuración que contenga `${cmd:...}` hasta que
la haya aprobado y le muestra qué ejecutaría:

```console
$ xec config get vars.sha
Error: /srv/app/.xec/config.yaml runs commands when it is loaded, and has
not been approved.

    git rev-parse --short HEAD

These run as you, with your credentials, every time any xec command reads
this configuration. Review them, then approve with:

    xec config trust
```

La aprobación se registra respecto al **contenido** del archivo, de modo que editarlo vuelve a pedir
confirmación: una configuración aprobada no puede cambiarse silenciosamente por otra
distinta. `xec config trust --revoke` la revoca; `--list` muestra
todo lo aprobado.

En un pipeline que ejecuta una configuración propia, `XEC_TRUST_CONFIG=1` la aprueba
para esa ejecución sin registrar nada. Úselo únicamente cuando la
configuración sea suya.

Las configuraciones que no usan sustitución de comandos nunca se bloquean ni solicitan
confirmación.
:::

## Alcance de las variables {#variable-scope}

### Alcance global {#global-scope}

Disponible en todas partes:

```yaml
vars:
  globalVar: "available-everywhere"

tasks:
  use-global:
    command: echo ${globalVar}

profiles:
  prod:
    vars:
      url: "https://${globalVar}.example.com"
```

### Alcance de perfil {#profile-scope}

Sobrescribe las variables globales:

```yaml
vars:
  environment: development

profiles:
  production:
    vars:
      environment: production  # Overrides global

tasks:
  show-env:
    command: echo ${environment}  # Uses profile value
```

### Alcance de tarea {#task-scope}

Las tareas no tienen su propia sección `vars:` — use parámetros de tarea con valores predeterminados para valores locales de una tarea:

```yaml
tasks:
  scoped:
    params:
      - name: taskVar
        default: "only-in-this-task"
    command: echo ${params.taskVar}
```

### Alcance de paso {#step-scope}

La salida de un paso puede registrarse como una variable para pasos posteriores. El valor registrado es la **salida recortada del paso como cadena de texto**:

```yaml
tasks:
  multi-step:
    steps:
      - command: echo "test"
        register: output
      
      - command: echo "Result: ${output}"
        # output only available after registration
```

## Valores predeterminados {#default-values}

Los valores predeterminados usan dos puntos simples — todo lo que sigue al primer `:` es el valor predeterminado. El estilo de Bash `:-` **no** es compatible (con `${env.PORT:-8080}` el valor predeterminado sería literalmente `-8080`):

```yaml
vars:
  port: ${env.PORT:8080}
  
  # Nested defaults
  database:
    host: ${env.DB_HOST:localhost}
    port: ${env.DB_PORT:5432}
    name: ${env.DB_NAME:development}
```

Una referencia sin valor predeterminado hace que la carga de la configuración falle cuando no puede resolverse:

```yaml
vars:
  required: ${env.REQUIRED_VAR}       # Fails if not set
  optional: ${env.OPTIONAL_VAR:default}  # Has default
```

## Qué puede y qué no puede hacer la interpolación {#what-interpolation-can-and-cannot-do}

La interpolación es una **búsqueda de ruta**, no un lenguaje de expresiones. No hay llamadas a métodos, aritmética ni operadores ternarios dentro de `${...}`:

```yaml
vars:
  name: "My App"
  servers: [web1, web2, web3]

  first: ${servers.0}              # ✅ path lookup
  greeting: "Hello ${name}"        # ✅ string composition
  # lower: ${name.toLowerCase()}   # ❌ not supported
  # port: ${base + offset}         # ❌ not supported
  # replicas: ${env == 'prod' ? 5 : 1}  # ❌ not supported
```

Para valores calculados, ejecute un comando de shell al cargar con `${cmd:...}`:

```yaml
vars:
  name: "My App"
  slug: ${cmd:echo "My App" | tr ' ' '-' | tr '[:upper:]' '[:lower:]'}
  host_count: ${cmd:wc -l < hosts.txt}
```

La lógica condicional pertenece a las cláusulas `when:` de las tareas (que admiten `==`, `!=`, `<`, `<=`, `>`, `>=`, `&&`, `||`, `!` y paréntesis) o a los pasos de script.

## Orden de resolución de variables {#variable-resolution-order}

Las fuentes de configuración se fusionan en este orden — las fuentes posteriores sobrescriben a las anteriores:

1. **Valores predeterminados integrados** - Prioridad más baja
2. **Configuración global** - `~/.xec/config.yaml`
3. **Configuración del proyecto** - `.xec/config.yaml` (o `xec.yaml`)
4. **Archivo `XEC_CONFIG`** - Archivo adicional referenciado por la variable de entorno
5. **Variables de entorno `XEC_*`** - p. ej., `XEC_VARS_PORT=9000` establece `vars.port`
6. **Perfil activo** - Seleccionado mediante `XEC_PROFILE`; máxima prioridad

Los parámetros de tarea (`${params.name}`) se proporcionan por invocación y se resuelven en su propio espacio de nombres, fuera de esta fusión.

## Escape de variables {#escaping-variables}

Solo se interpolan las secuencias `${...}`. Para emitir un `${...}` literal, escápelo con una barra invertida:

```yaml
vars:
  literal: "costs \${amount} dollars"   # stays ${amount}
  price: "Price: $100"                  # no ${...}, left untouched
  command: echo $HOME                   # shell variable, untouched by Xec
```

## Mejores prácticas {#best-practices}

### 1. Use nombres descriptivos {#1-use-descriptive-names}

```yaml
# Good
vars:
  apiEndpoint: https://api.example.com
  maxRetries: 3

# Bad
vars:
  url: https://api.example.com
  n: 3
```

### 2. Agrupe variables relacionadas {#2-group-related-variables}

```yaml
vars:
  database:
    host: db.example.com
    port: 5432
    name: myapp
  
  cache:
    host: cache.example.com
    port: 6379
```

### 3. Proporcione valores predeterminados {#3-provide-defaults}

```yaml
vars:
  # Always provide sensible defaults
  port: ${env.PORT:8080}
  environment: ${env.NODE_ENV:development}
```

### 4. Documente las variables {#4-document-variables}

```yaml
vars:
  # Maximum number of retry attempts for API calls
  maxRetries: 3
  
  # API endpoint URL (must include protocol)
  apiUrl: https://api.example.com
```

### 5. Valide de forma temprana {#5-validate-early}

Las referencias sin valores predeterminados hacen que la carga de la configuración falle cuando no se pueden resolver, por lo que los valores requeridos se detectan de inmediato:

```yaml
vars:
  apiKey: ${secrets.api_key}       # load fails if the secret is missing
  dbHost: ${env.DB_HOST}           # load fails if DB_HOST is not set
```

```bash
# Check the configuration before running tasks
xec config validate
```

## Problemas comunes {#common-issues}

### Referencias circulares {#circular-references}

```yaml
# This causes infinite loop
vars:
  a: ${b}
  b: ${a}  # Error: circular reference
```

### Variables no definidas {#undefined-variables}

```yaml
vars:
  # This fails if MISSING is not defined
  value: ${env.MISSING}
  
  # Use default to prevent failure
  value: ${env.MISSING:default}
```

### Incompatibilidades de tipo {#type-mismatches}

Una variable que constituye todo el valor conserva su tipo YAML (número, booleano, objeto); una variable incrustada en una cadena más larga se convierte en cadena de texto:

```yaml
vars:
  port: 8080         # Number — stays a number in ${port}
  portString: "8080" # String

tasks:
  connect:
    command: connect --port ${port}
```

## Depuración de variables {#debugging-variables}

### Mostrar valores resueltos {#show-resolved-values}

```bash
# Show all variables
xec config list --path vars

# Show specific variable
xec config get vars.database.host

# Debug configuration loading
XEC_DEBUG=true xec run task
```

## Próximos pasos {#next-steps}

- [Variables de entorno](./environment.md) - Uso de variables de entorno

## Véase también {#see-also}

- [Archivo de configuración](../config-file.md) - Definición de variables
- [Perfiles](../profiles/overview.md) - Variables específicas de perfil
- [Mejores prácticas](../advanced/best-practices.md) - Patrones de variables
