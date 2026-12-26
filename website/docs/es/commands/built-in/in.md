---
title: "in"
description: "Ejecuta comandos en contenedores Docker o pods de Kubernetes"
slug: "/es/docs/commands/built-in/in"
locale: "es"
canonicalId: "commands/built-in/in"
canonicalSha256: "d24a224d44294ded"
---

# in {#in}

Ejecuta comandos dentro de contenedores Docker o pods de Kubernetes.

## Sinopsis {#synopsis}

```bash
xec in [options] <target> [command...]
```

## Descripción {#description}

El comando `in` ejecuta comandos, scripts o tareas dentro de contenedores Docker y pods de Kubernetes. Proporciona una interfaz unificada para la ejecución en contenedores entre distintos entornos de ejecución de contenedores.

## Argumentos {#arguments}

- `<target>` - Contenedor o pod de destino (admite patrones)
- `[command...]` - Comando a ejecutar (opcional; por defecto abre un shell interactivo)

### Patrones de destino {#target-patterns}

- `containers.name` - Contenedor Docker específico
- `pods.name` - Pod de Kubernetes específico
- `containers.*` - Todos los contenedores Docker
- `pods.*` - Todos los pods de Kubernetes
- `{containers.web,containers.api}` - Múltiples destinos específicos

## Opciones {#options}

### Opciones comunes {#common-options}

- `-o, --output <format>` - Formato de salida: `text` (predeterminado), `json`, `yaml`, `csv`
- `-c, --config <path>` - Ruta al archivo de configuración

### Opciones generales {#general-options}

- `-p, --profile <profile>` - Perfil de configuración a utilizar
- `-i, --interactive` - Modo interactivo (adjuntar al contenedor)
- `--task <task>` - Ejecutar una tarea configurada en el destino
- `--repl` - Iniciar una sesión REPL con `$target` disponible
- `-t, --timeout <duration>` - Tiempo de espera del comando (p. ej., `30s`, `5m`)
- `-e, --env <key=value>` - Variables de entorno (puede usarse varias veces)
- `-d, --cwd <path>` - Directorio de trabajo en el contenedor
- `-u, --user <user>` - Usuario con el que ejecutar el comando
- `--parallel` - Ejecutar en múltiples destinos en paralelo
- `--max-concurrent <n>` - Máximo de ejecuciones simultáneas (predeterminado: 10)
- `--fail-fast` - Detener al primer fallo en modo paralelo
- `--max-failures <n>` - Detener tras `n` fallos o un porcentaje de la flota (`20%`)
- `-v, --verbose` - Habilitar salida detallada
- `-q, --quiet` - Suprimir la salida
- `--dry-run` - Previsualizar la ejecución sin ejecutarla

## Ejemplos {#examples}

### Ejecución básica de comandos {#basic-command-execution}

Ejecuta comandos simples en contenedores:

```bash
# Execute in Docker container
xec in containers.app "ls -la"

# Execute in Kubernetes pod
xec in pods.webapp "date"

# Check running processes
xec in containers.db "ps aux"

# Run package manager commands
xec in containers.node "npm test"
```

### Shell interactivo {#interactive-shell}

Inicia sesiones de shell interactivo:

```bash
# Interactive shell in container (default)
xec in containers.app

# Interactive shell with specific user
xec in -u root containers.web

# Interactive shell with custom working directory
xec in -d /app containers.api
```

### Ejecución de scripts {#script-execution}

Ejecuta scripts con contexto del contenedor:

```bash
# Execute TypeScript script
xec in containers.app ./scripts/deploy.ts

# Execute JavaScript file
xec in pods.worker ./migrate.js

# Script with $target context available
xec in containers.test ./test-runner.js
```

### Ejecución de tareas {#task-execution}

Ejecuta tareas configuradas en contenedores:

```bash
# Run test task
xec in containers.app --task test

# Run build task
xec in pods.builder --task build

# Run custom task
xec in containers.* --task migrate --parallel
```

### Modo REPL {#repl-mode}

Inicia el REPL con el contexto del contenedor:

```bash
# Start REPL with $target available
xec in containers.app --repl

# REPL for debugging
xec in pods.api --repl

# Access container filesystem in REPL
# > await $target`ls -la`
# > const config = await $target`cat /app/config.json`
```

### Ejecución en múltiples destinos {#multiple-target-execution}

Ejecuta en múltiples destinos:

```bash
# Run on all containers
xec in containers.* "date"

# Parallel execution
xec in containers.* "npm test" --parallel

# Specific containers
xec in {containers.web,containers.api} "health-check"
```

### Variables de entorno {#environment-variables}

Define variables de entorno para la ejecución:

```bash
# Single environment variable
xec in containers.app -e NODE_ENV=production "npm start"

# Multiple environment variables
xec in pods.worker -e DB_HOST=localhost -e DB_PORT=5432 "./run.sh"

# Override container defaults
xec in containers.test -e DEBUG=true "pytest"

# Forward a variable from this environment, the way `docker run -e` does
xec in containers.app -e AWS_REGION "aws s3 ls"
```

#### Valores desde el almacén de secretos {#values-from-the-secret-store}

`secret://name` lee el valor desde el almacén de esta máquina y lo entrega a través del entorno del proceso remoto:

```bash
xec secrets set pgpw            # prompts, or reads stdin when piped
xec in containers.app -e PGPASSWORD=secret://pgpw "psql -c '\\dt'"
```

El valor nunca forma parte de una línea de comandos —ni en el historial del shell, ni en un registro que muestre la invocación, ni en `ps` en ninguna de las dos máquinas— y se registra en el enmascarador antes de transmitirse, de modo que se oculta en salidas, eventos y mensajes de error incluso si el comando lo imprime.

Una referencia a una clave inexistente falla antes de ejecutar nada en ningún sitio, indicando el nombre de la clave, en lugar de hacerlo a mitad de un despliegue.

### Directorio de trabajo {#working-directory}

Define el directorio de trabajo para el comando:

```bash
# Change to specific directory
xec in containers.app -d /app/src "npm test"

# Run from project root
xec in pods.builder -d /workspace "make build"

# Temporary directory
xec in containers.temp -d /tmp "./cleanup.sh"
```

### Control de tiempo de espera {#timeout-control}

Establece tiempos de espera para la ejecución:

```bash
# 30 second timeout
xec in containers.app -t 30s "npm test"

# 5 minute timeout
xec in pods.migration -t 5m "./migrate.js"

# 1 hour timeout for long tasks
xec in containers.backup -t 1h "./backup.sh"
```

### Contexto de usuario {#user-context}

Ejecuta comandos como un usuario específico:

```bash
# Run as root
xec in -u root containers.app "apt-get update"

# Run as application user
xec in -u app containers.web "npm install"

# Run as numeric UID
xec in -u 1000 pods.worker "./script.sh"
```

## Tipos de destino {#target-types}

### Contenedores Docker {#docker-containers}

Ejecuta en contenedores Docker:

```bash
# Named container
xec in containers.myapp "ls"

# Container by ID
xec in containers.abc123 "date"

# All running containers
xec in containers.* "health-check" --parallel
```

### Pods de Kubernetes {#kubernetes-pods}

Ejecuta en pods de Kubernetes:

```bash
# Pod in default namespace
xec in pods.webapp "kubectl version"

# Pod with specific container
xec in pods.multi-container "date"
# (uses container from config)

# All pods matching pattern
xec in pods.worker-* "./process.sh" --parallel
```

## Uso avanzado {#advanced-usage}

### Ejecución en paralelo {#parallel-execution}

Ejecuta comandos en múltiples destinos simultáneamente:

```bash
# Test all services
xec in containers.* --task test --parallel

# Deploy to multiple pods
xec in pods.app-* "./deploy.sh" --parallel

# Collect logs from all containers
xec in containers.* "tail -n 100 /var/log/app.log" --parallel
```

### Encadenamiento de comandos {#command-chaining}

Encadena múltiples comandos:

```bash
# Multiple commands
xec in containers.app "cd /app && npm test && npm build"

# Pipe commands
xec in pods.processor "cat data.json | jq '.items[]' | wc -l"

# Conditional execution
xec in containers.db "pg_isready && psql -c 'SELECT 1'"
```

### Contexto del script {#script-context}

Los scripts tienen acceso al contexto del contenedor:

```javascript
// deploy.js
const output = await $target`npm run build`.text();
console.log(output);

await $target`cp -r dist/* /var/www/`;
```

### Pruebas interactivas {#interactive-testing}

Usa el modo interactivo para depurar:

```bash
# Debug container issues
xec in -i containers.broken

# Inspect pod filesystem
xec in -i pods.debug

# Test connectivity
xec in -i containers.network
```

## Configuración {#configuration}

Configura los valores predeterminados en `.xec/config.yaml`:

```yaml
targets:
  containers:
    app:
      type: docker
      container: my-app
      workdir: /app
      user: node
      shell: /bin/bash
    
  pods:
    worker:
      type: k8s
      namespace: production
      pod: worker-deployment-abc123
      container: worker  # For multi-container pods

commands:
  in:
    timeout: "1m"
    parallel: false
    env:
      - NODE_ENV=production
```

## Funcionalidades específicas de Docker {#docker-specific-features}

### Opciones de Docker Exec {#docker-exec-options}

El comando se traduce a `docker exec` con opciones:

```bash
# Basic execution
xec in containers.app "ls"
# → docker exec app ls

# With user and workdir
xec in -u root -d /tmp containers.app "pwd"
# → docker exec -u root -w /tmp app pwd

# Interactive
xec in -i containers.app
# → docker exec -it app /bin/sh
```

### Estados del contenedor {#container-states}

- El contenedor debe estar en ejecución
- Usa el nombre o el ID del contenedor
- Admite coincidencia de patrones en los nombres

## Funcionalidades específicas de Kubernetes {#kubernetes-specific-features}

### Opciones de Kubectl Exec {#kubectl-exec-options}

El comando se traduce a `kubectl exec` con opciones:

```bash
# Basic execution
xec in pods.webapp "ls"
# → kubectl exec webapp -- ls

# With namespace (from config)
xec in pods.webapp "date"
# → kubectl exec -n production webapp -- date

# Specific container in pod
xec in pods.multi "ps"
# → kubectl exec multi -c app -- ps
```

### Selección de pods {#pod-selection}

- El pod debe estar en estado Running
- Espacio de nombres desde la configuración
- Selección de contenedor para pods con múltiples contenedores

## Manejo de errores {#error-handling}

El comando maneja errores comunes:

- Contenedor o pod no encontrado
- Contenedor no está en ejecución
- Comando no encontrado en el contenedor
- Permiso denegado
- Tiempo de espera excedido

Usa `-v, --verbose` para obtener información detallada del error.

## Consideraciones de rendimiento {#performance-considerations}

- Los comandos se ejecutan directamente en los contenedores (sin sobrecarga de SSH)
- Ejecución en paralelo para múltiples destinos
- Procesamiento por flujo para salidas grandes
- Eficiente para operaciones por lotes

## Notas de seguridad {#security-notes}

- Respeta los permisos de usuario del contenedor
- Las variables de entorno no se registran
- Los comandos sensibles deben usar `--quiet`
- Modo interactivo para entrada segura

## Solución de problemas {#troubleshooting}

### Contenedor no encontrado {#container-not-found}

```bash
# List available containers
docker ps

# Check configuration
xec inspect containers
```

### Pod no listo {#pod-not-ready}

```bash
# Check pod status
kubectl get pods

# Wait for pod ready
kubectl wait --for=condition=ready pod/webapp
```

### Permiso denegado {#permission-denied}

```bash
# Run as root
xec in -u root containers.app "chmod +x script.sh"

# Check container user
xec in containers.app "whoami"
```

## Comandos relacionados {#related-commands}

- [on](on.md) - Ejecutar comandos en hosts SSH
- [run](run.md) - Ejecutar scripts y tareas
- [logs](logs.md) - Ver registros de contenedores o pods

## Salida {#output}

`stdout` transporta la respuesta; `stderr` transporta todo lo que se dice sobre cómo producirla. Con un solo destino, su `stdout` se reenvía byte a byte, de modo que `xec in app "cat /etc/hosts" > hosts` escribe el archivo y nada más. Con varios destinos, las salidas idénticas se agrupan para que sea visible la que discrepa. El `stderr` propio de un comando siempre llega a `stderr`, sin necesidad de `--verbose`.

`-o json` reemplaza todo ello por un único documento —con la misma estructura que produce [on](on.md), de modo que un script que lee uno puede leer el otro.

## Códigos de salida {#exit-codes}

- `0` - Todos los destinos tuvieron éxito
- El propio código de salida del comando, cuando se ejecutó exactamente un destino y salió con un valor distinto de cero —de modo que `xec in app "test -f /etc/passwd"` puede usarse en un `if`
- `1` - Cualquier otro caso: un destino que no pudo alcanzarse, un patrón que no coincidió con nada o varios destinos que fallaron sin un único código que reportar
