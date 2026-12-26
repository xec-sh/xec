---
title: "logs"
description: "Visualiza y transmite registros en tiempo real desde cualquier destino"
slug: "/es/docs/commands/built-in/logs"
locale: "es"
canonicalId: "commands/built-in/logs"
canonicalSha256: "4ccb14bc843ee153"
---

# logs {#logs}

Visualiza y transmite registros desde destinos locales, hosts SSH, contenedores Docker y pods de Kubernetes con capacidades avanzadas de filtrado y análisis.

## Sinopsis {#synopsis}

```bash
xec logs [options] [target] [path]
xec l [options] [target] [path]  # Alias
```

## Descripción {#description}

El comando `logs` proporciona visualización y transmisión unificada de registros en todos los tipos de destino de tu entorno Xec. Admite transmisión de registros en tiempo real, filtrado por patrones, consultas basadas en tiempo y tareas de análisis de registros. Cuando no se especifica ningún destino, inicia un modo interactivo para ayudarte a seleccionar destinos y configurar opciones de visualización.

## Argumentos {#arguments}

- `[target]` - Especificación del destino (opcional en modo interactivo)
- `[path]` - Ruta del archivo de registro (obligatorio para destinos SSH/locales, opcional para contenedores/pods)

### Formato de destino {#target-format}

- `local` - Sistema de archivos local
- `hosts.name` - Host SSH
- `containers.name` - Contenedor Docker
- `pods.name` - Pod de Kubernetes
- `containers.*` - Todos los contenedores (admite comodines)
- `hosts.web-*` - Coincidencia por patrón

## Opciones {#options}

### Opciones comunes {#common-options}

- `-o, --output <format>` - Formato de salida: `text` (predeterminado), `json`, `yaml`, `csv`
- `-c, --config <path>` - Ruta al archivo de configuración

### Opciones generales {#general-options}

- `-p, --profile <profile>` - Perfil de configuración a usar
- `-v, --verbose` - Habilita salida detallada con información de depuración
- `-q, --quiet` - Suprime el progreso y la salida de metadatos
- `--dry-run` - Previsualiza las operaciones de registro sin ejecutarlas

### Opciones de visualización de registros {#log-viewing-options}

- `-f, --follow` - Sigue la salida de registros (transmite nuevos registros en tiempo real)
- `-n, --tail <lines>` - Número de líneas a mostrar desde el final (predeterminado: 50)
- `--since <time>` - Muestra registros desde una marca de tiempo (p. ej., 10m, 1h, 2d)
- `--until <time>` - Muestra registros hasta una marca de tiempo
- `-t, --timestamps` - Muestra marcas de tiempo junto a las líneas de registro
- `--previous` - Muestra registros del contenedor anterior (solo Kubernetes)

### Opciones específicas de contenedor/pod {#containerpod-specific-options}

- `--container <name>` - Nombre del contenedor (para pods con múltiples contenedores)

### Opciones de filtrado {#filtering-options}

- `-g, --grep <pattern>` - Filtra registros mediante un patrón de expresión regular
- `-v, --invert` - Invierte la coincidencia de grep (excluye líneas coincidentes)
- `-A, --after <lines>` - Muestra N líneas después de la coincidencia de grep
- `-B, --before <lines>` - Muestra N líneas antes de la coincidencia de grep
- `-C, --context <lines>` - Muestra N líneas antes y después de la coincidencia de grep

### Opciones de formato de salida {#output-format-options}

- `--no-color` - Deshabilita la salida con color para los niveles de registro
- `--json` - Emite los registros en formato JSON con metadatos
- `--prefix` - Antepone a cada línea el nombre del destino
- `--timestamps` - Añade marcas de tiempo a las líneas de registro

### Opciones multidestino {#multi-target-options}

- `--parallel` - Visualiza registros de múltiples destinos en paralelo
- `--aggregate` - Agrega registros de múltiples fuentes (ordenados por tiempo)

### Integración de tareas {#task-integration}

- `--task <task>` - Ejecuta una tarea de análisis de registros sobre los registros

## Ejemplos {#examples}

### Visualización básica de registros {#basic-log-viewing}

Visualiza registros recientes de diferentes tipos de destino:

```bash
# View container logs
xec logs containers.app

# View SSH host logs
xec logs hosts.web-1 /var/log/nginx/access.log

# View Kubernetes pod logs
xec logs pods.api --tail 100

# View local log file
xec logs local /var/log/system.log
```

### Transmisión de registros en tiempo real {#real-time-log-streaming}

Transmite registros en vivo con la bandera `--follow`:

```bash
# Stream container logs
xec logs containers.app -f

# Stream with limited initial lines
xec logs hosts.web-1 /var/log/app.log -f --tail 20

# Stream from specific container in pod
xec logs pods.worker --container sidecar -f
```

### Filtrado basado en tiempo {#time-based-filtering}

Filtra registros por rango de tiempo:

```bash
# Logs from last hour
xec logs containers.db --since 1h

# Logs from specific time range
xec logs hosts.api /var/log/app.log --since "2h ago" --until "1h ago"

# Recent logs with timestamps
xec logs pods.frontend --since 30m --timestamps
```

### Filtrado por patrones y búsqueda {#pattern-filtering-and-search}

Usa filtrado estilo grep para el análisis de registros:

```bash
# Find error logs
xec logs containers.app --grep "ERROR|FATAL"

# Exclude debug logs
xec logs hosts.web-1 /var/log/app.log --grep "DEBUG" --invert

# Search with context lines
xec logs pods.api --grep "exception" --context 5

# Complex regex patterns
xec logs containers.* --grep "user.*login.*failed" --before 2 --after 3
```

### Visualización de registros multidestino {#multi-target-log-viewing}

Visualiza registros de múltiples destinos simultáneamente:

```bash
# Parallel viewing with prefixes
xec logs containers.* --parallel --prefix

# Sequential viewing from pattern
xec logs hosts.web-* /var/log/nginx/error.log

# Mixed target types
xec logs "containers.app,hosts.backup" --parallel
```

Las lecturas finitas en paralelo y agregadas esperan a cada fuente admitida. Una fuente fallida hace que el comando falle, conservando la salida de las fuentes exitosas. Seguir múltiples fuentes con `--parallel --follow` cancela y une los demás flujos si uno falla.

`--aggregate` ordena un resultado finito. Combinarlo con `--follow` se rechaza antes de conectar. Usa `--parallel --follow --prefix` para salida en vivo de múltiples fuentes. `--dry-run` muestra las operaciones seleccionadas sin abrir ningún flujo de registros.

### Funciones específicas de contenedor y pod {#container-and-pod-specific-features}

Aprovecha capacidades específicas de contenedores/pods:

```bash
# Kubernetes pod logs with timestamps
xec logs pods.database --timestamps --since 10m

# Previous container instance (after restart)
xec logs pods.api --previous

# Specific container in multi-container pod
xec logs pods.worker --container init --tail 50

# Docker logs with since parameter
xec logs containers.web --since 5m --timestamps
```

### Formato de salida {#output-formatting}

Controla el formato y la apariencia de la salida:

```bash
# JSON output for parsing
xec logs containers.app --json --tail 10

# Disable colors for pipelines
xec logs hosts.web-1 /var/log/app.log --no-color

# Add prefixes for multi-target clarity
xec logs containers.* --prefix --tail 20

# Combined formatting options
xec logs pods.api --json --timestamps --since 1h
```

### Tareas de análisis de registros {#log-analysis-tasks}

Ejecuta tareas de análisis sobre datos de registros:

```bash
# Run custom analysis task
xec logs hosts.web-* /var/log/access.log --task analyze-traffic

# Error analysis across containers
xec logs containers.* --task find-errors --since 1d

# Performance analysis with custom task
xec logs pods.database --task performance-check
```

### Modo interactivo {#interactive-mode}

Usa el modo interactivo para una visualización guiada de registros:

```bash
# Start interactive mode
xec logs

# The interactive mode will guide you through:
# - Selecting log source type (container, pod, file, syslog)
# - Choosing specific targets
# - Configuring viewing options (tail, follow, search)
# - Setting time ranges and filters
# - Choosing output formats
```

### Casos de uso avanzados {#advanced-use-cases}

Operaciones y flujos de trabajo complejos con registros:

```bash
# Follow logs with filtering and context
xec logs containers.app -f --grep "ERROR|WARN" --context 2

# Multi-target error hunting
xec logs "containers.*,pods.*" --grep "exception" --parallel --prefix

# Time-windowed analysis
xec logs hosts.api-* /var/log/app.log --since "1h ago" --grep "slow.*query" --context 3

# JSON output for log aggregation
xec logs containers.microservice-* --json --since 30m | jq '.[] | select(.level == "ERROR")'

# Continuous monitoring setup
xec logs pods.critical-service -f --grep "CRITICAL|FATAL" --timestamps
```

## Configuración de destinos {#target-configuration}

Los destinos se resuelven desde tu archivo `.xec/config.yaml`:

```yaml
targets:
  hosts:
    web-1:
      type: ssh
      host: 192.168.1.100
      username: deploy
      logPath: /var/log/nginx/access.log  # Default log path
    api-server:
      type: ssh
      host: api.example.com
      username: app
      
  containers:
    app:
      type: docker
      container: my-app-container
    database:
      type: docker
      container: postgres-db
      
  pods:
    frontend:
      type: k8s
      namespace: production
      pod: frontend-abc123
    worker:
      type: k8s
      namespace: default
      pod: worker-def456
      container: main  # Default container for multi-container pods
```

## Especificaciones de tiempo {#time-specifications}

Los valores de tiempo admiten múltiples formatos:

### Tiempo relativo {#relative-time}
- `5s`, `30s` - Segundos
- `10m`, `45m` - Minutos  
- `2h`, `12h` - Horas
- `1d`, `7d` - Días

### Tiempo absoluto {#absolute-time}
- `2024-01-01T10:00:00Z` - Formato ISO 8601
- `2024-01-01 10:00:00` - Formato estándar
- `Jan 1 10:00` - Formato Syslog

### Legible por humanos {#human-friendly}
- `1h ago`, `30m ago` - Descripciones relativas
- `yesterday`, `today` - Referencias de días

## Filtrado por patrones de registro {#log-pattern-filtering}

La opción `--grep` admite patrones completos de expresiones regulares:

```bash
# Basic patterns
--grep "ERROR"                    # Simple string match
--grep "ERROR|WARN|FATAL"        # Multiple levels
--grep "user.*login.*failed"     # Complex patterns
--grep "^\d{4}-\d{2}-\d{2}"      # Timestamp patterns
--grep "exception.*stack"        # Multi-word patterns

# With context
--grep "ERROR" --context 3        # 3 lines before and after
--grep "ERROR" --before 2 --after 5  # Asymmetric context

# Inverted matching
--grep "DEBUG|TRACE" --invert     # Exclude debug logs
```

## Formatos de salida {#output-formats}

Cuando stdout no es una terminal (una tubería, CI, `NO_COLOR`), la salida son únicamente las
líneas de registro: sin color, sin indicador giratorio, sin banner, y las coincidencias de grep no se
envuelven en ANSI. `--no-color` fuerza lo mismo en una terminal. El modo de seguimiento
transmite líneas hacia la tubería a medida que llegan.

### Salida estándar {#standard-output}
Formato predeterminado legible por humanos con colorización opcional:

```
2024-01-01 10:00:00 [INFO] Application started
2024-01-01 10:00:01 [ERROR] Database connection failed
2024-01-01 10:00:02 [WARN] Retrying connection
```

### Salida JSON {#json-output}
Salida estructurada para procesamiento programático:

```json
{
  "target": "containers.app",
  "timestamp": "2024-01-01T10:00:00Z",
  "message": "Application started"
}
```

### Salida con prefijo {#prefixed-output}
Salida multidestino con identificación del destino:

```
[app [docker]] 2024-01-01 10:00:00 Application started
[web-1 [ssh]] 2024-01-01 10:00:01 HTTP request processed
[api [k8s]] 2024-01-01 10:00:02 API call completed
```

## Tareas de análisis de registros {#log-analysis-tasks-1}

Crea tareas de análisis personalizadas en tu configuración:

```yaml
tasks:
  analyze-errors:
    description: Analyze error patterns in logs
    steps:
      - name: Count errors
        command: |
          grep -c "ERROR" "$LOG_PATH" || echo "0"
      - name: Find common errors
        command: |
          grep "ERROR" "$LOG_PATH" | sort | uniq -c | sort -nr | head -10
          
  performance-check:
    description: Check for performance issues
    steps:
      - name: Slow queries
        command: |
          grep -i "slow.*query" "$LOG_PATH" | wc -l
      - name: High memory usage
        command: |
          grep -i "memory.*high" "$LOG_PATH" | tail -5
```

## Consideraciones de rendimiento {#performance-considerations}

### Rendimiento de transmisión {#streaming-performance}
- Usa `--tail` para limitar el volumen inicial de registros
- Aplica filtros `--grep` para reducir la salida
- Considera `--since` para consultas acotadas en el tiempo

### Operaciones multidestino {#multi-target-operations}
- `--parallel` mejora el rendimiento para múltiples destinos
- La latencia de red afecta al rendimiento de destinos SSH

### Archivos de registro grandes {#large-log-files}
- La transmisión (`-f`) es más eficiente que lecturas por lotes grandes
- El filtrado basado en tiempo (`--since`, `--until`) reduce el procesamiento
- El filtrado con grep ocurre en el origen cuando es posible

## Manejo de errores {#error-handling}

Escenarios de error comunes y soluciones:

### Destino no encontrado {#target-not-found}
```bash
Error: Target 'containers.missing' not found
Solution: Check target configuration in .xec/config.yaml
```

### Archivo de registro no encontrado {#log-file-not-found}
```bash
Error: No such file: /var/log/missing.log
Solution: Verify log file path exists on target
```

### Permiso denegado {#permission-denied}
```bash
Error: Permission denied: /var/log/secure
Solution: Ensure SSH user has read access to log files
```

### Contenedor no en ejecución {#container-not-running}
```bash
Error: Container 'app' is not running
Solution: Start container or check container name
```

## Consideraciones de seguridad {#security-considerations}

### Autenticación SSH {#ssh-authentication}
- Usa autenticación por clave SSH cuando sea posible
- Evita la autenticación por contraseña en automatizaciones
- Configura una verificación adecuada de claves de host SSH

### Contenido de los registros {#log-content}
- Los datos confidenciales en los registros se muestran tal cual
- Usa `--grep` para filtrar información confidencial si es necesario
- Considera políticas de rotación y retención de registros

### Acceso a archivos {#file-access}
- Los usuarios SSH necesitan permiso de lectura sobre los archivos de registro
- Los registros de contenedores son accesibles a través del daemon de Docker
- Los registros de Kubernetes requieren los permisos RBAC adecuados

## Comandos relacionados {#related-commands}

- [on](on.md) - Ejecuta comandos en hosts SSH
- [in](in.md) - Ejecuta comandos en contenedores/pods  
- [copy](copy.md) - Copia archivos entre destinos
- [forward](forward.md) - Reenvío de puertos

## Configuración {#configuration}

Establece los valores predeterminados del comando en `.xec/config.yaml`:

```yaml
commands:
  logs:
    tail: 100              # Default number of lines
    timestamps: true       # Always show timestamps
    color: true           # Enable colors by default
    follow: false         # Default to batch mode
    prefix: false         # Disable prefixes by default
    since: null           # No default time filter
    grep: null            # No default pattern filter
```

## Códigos de salida {#exit-codes}

- `0` - Éxito
- `1` - Error general (destino no encontrado, archivo inaccesible)
- `2` - Argumentos u opciones no válidos
- `3` - Error de configuración
- `4` - Error de red/conexión
- `5` - Error de procesamiento de registros

## Consejos y mejores prácticas {#tips-and-best-practices}

### Monitoreo eficiente de registros {#efficient-log-monitoring}
```bash
# Monitor critical services
xec logs containers.critical -f --grep "ERROR|FATAL" --timestamps

# Track deployment progress
xec logs pods.app -f --since 5m --grep "deploy|start|ready"

# Debug application issues
xec logs hosts.api /var/log/app.log --grep "exception" --context 5
```

### Flujos de trabajo de análisis de registros {#log-analysis-workflows}
```bash
# Error trend analysis
xec logs containers.* --since 1d --grep "ERROR" --json | jq -r '.timestamp' | sort | uniq -c

# Performance monitoring
xec logs pods.database --grep "slow.*query" --context 2 --since 1h

# Security monitoring
xec logs hosts.* /var/log/auth.log --grep "failed.*login" --timestamps
```

### Integración en automatizaciones {#automation-integration}
```bash
# CI/CD log monitoring
xec logs pods.deployment -f --grep "DEPLOY" --json > deployment.log

# Health check automation
xec logs containers.healthcheck --tail 1 --grep "healthy" > /dev/null && echo "OK"

# Alert on errors
xec logs pods.critical --since 5m --grep "FATAL" && ./send-alert.sh
```
