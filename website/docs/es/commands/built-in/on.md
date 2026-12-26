---
title: "on"
description: "Ejecutar comandos en hosts SSH"
slug: "/es/docs/commands/built-in/on"
locale: "es"
canonicalId: "commands/built-in/on"
canonicalSha256: "aaf4263dad12af43"
---

# on {#on}

Ejecuta comandos en hosts SSH.

## Sinopsis {#synopsis}

```bash
xec on [options] <hosts> [command...]
```

## Descripción {#description}

El comando `on` ejecuta comandos, scripts o tareas en hosts SSH remotos. Proporciona ejecución SSH unificada con soporte para operaciones en paralelo, coincidencia de patrones y conexiones SSH directas.

## Argumentos {#arguments}

- `<hosts>` - Especificación de hosts SSH (admite patrones)
- `[command...]` - Comando a ejecutar (opcional para modos REPL o interactivo)

### Especificación de hosts {#host-specification}

Los hosts se pueden especificar como:
- `hosts.name` - Host SSH configurado
- `hosts.*` - Todos los hosts SSH configurados
- `hosts.web-*` - Coincidencia de patrones
- `{hosts.web1,hosts.web2}` - Múltiples hosts específicos
- `user@hostname` - Conexión SSH directa
- `hostname` - Conexión directa (usa el usuario actual)

## Opciones {#options}

### Opciones comunes {#common-options}

- `-o, --output <format>` - Formato de salida: `text` (predeterminado), `json`, `yaml`, `csv`
- `-c, --config <path>` - Ruta al archivo de configuración

### Opciones generales {#general-options}

- `-p, --profile <profile>` - Perfil de configuración a utilizar
- `-i, --interactive` - Modo interactivo para seleccionar hosts y opciones
- `--task <task>` - Ejecutar una tarea configurada en los hosts
- `--repl` - Iniciar una sesión REPL con $target disponible
- `-t, --timeout <duration>` - Tiempo de espera del comando (p. ej., 30s, 5m)
- `-e, --env <key=value>` - Variables de entorno (se puede usar varias veces)
- `-d, --cwd <path>` - Directorio de trabajo en el host remoto
- `-u, --user <user>` - Usuario con el que ejecutar el comando (anula la configuración)
- `--parallel` - Ejecutar en múltiples hosts en paralelo
- `--max-concurrent <n>` - Máximo de ejecuciones simultáneas (predeterminado: 10)
- `--fail-fast` - Detener en el primer fallo en modo paralelo
- `--max-failures <n>` - Detener después de `n` fallos, o una proporción de la flota (`20%`)
- `-v, --verbose` - Habilitar salida detallada
- `-q, --quiet` - Suprimir salida
- `--dry-run` - Previsualizar la ejecución sin ejecutar

## Ejemplos {#examples}

### Ejecución básica de comandos {#basic-command-execution}

Ejecuta comandos sencillos en hosts SSH:

```bash
# Single host
xec on hosts.web-1 "uptime"

# Multiple hosts with pattern
xec on hosts.web-* "df -h"

# All SSH hosts
xec on hosts.* "date"

# Direct SSH connection
xec on deploy@server.com "ls -la"
```

### Ejecución en paralelo {#parallel-execution}

Ejecuta comandos en múltiples hosts simultáneamente:

```bash
# Check service status on all web servers
xec on hosts.web-* "systemctl status nginx" --parallel

# Deploy to multiple servers
xec on hosts.app-* "./deploy.sh" --parallel --max-concurrent 5

# Stop on first failure
xec on hosts.* "npm test" --parallel --fail-fast

# Or tolerate a few: stop once a fifth of the fleet has failed
xec on hosts.* "./deploy.sh" --parallel --max-failures 20%
```

La salida idéntica se agrupa, de modo que la máquina que difiere es la que ves
en lugar de tener que buscarla:

```console
$ xec on hosts.web-* "cat /etc/os-release | head -1" --parallel
web-1, web-2, web-4, web-5
  PRETTY_NAME="Ubuntu 24.04.1 LTS"
web-3
  PRETTY_NAME="Ubuntu 22.04.5 LTS"
✓ 5/5 in 1.2s
```

Ambos límites impiden que *inicien* nuevos hosts. A los hosts que ya están en ejecución
se les permite finalizar, por lo que sus resultados se informan en lugar de descartarse,
y cualquier host que nunca inició se menciona por su nombre.

### Ejecución de scripts {#script-execution}

Ejecuta scripts con contexto SSH:

```bash
# Execute TypeScript script
xec on hosts.db-master ./scripts/backup.ts

# Execute JavaScript file
xec on hosts.worker ./migrate.js

# Script with $target context
xec on hosts.app ./deploy-script.js
```

### Ejecución de tareas {#task-execution}

Ejecuta tareas configuradas en los hosts:

```bash
# Run deploy task
xec on hosts.production --task deploy

# Run backup task on all databases
xec on hosts.db-* --task backup --parallel

# Run health check task
xec on hosts.* --task health-check
```

### Modo REPL {#repl-mode}

Inicia un REPL con contexto SSH:

```bash
# Start REPL for single host
xec on hosts.dev --repl

# Access host in REPL
# > await $target`ls -la`
# > const mem = await $target`free -m`
```

### Modo interactivo {#interactive-mode}

Usa solicitudes interactivas para la configuración:

```bash
# Interactive host selection and execution
xec on --interactive

# Prompts for:
# - Host selection (single/multiple)
# - Execution type (command/script/task/REPL)
# - Execution options (parallel, timeout, etc.)
```

### Variables de entorno {#environment-variables}

Establece variables de entorno para la ejecución remota:

```bash
# Single variable
xec on hosts.app -e NODE_ENV=production "node server.js"

# Multiple variables
xec on hosts.worker -e DB_HOST=localhost -e DB_PORT=5432 "./process.sh"

# Override PATH
xec on hosts.build -e PATH=/custom/bin:$PATH "which node"
```

### Directorio de trabajo {#working-directory}

Establece el directorio de trabajo remoto:

```bash
# Change to specific directory
xec on hosts.app -d /var/www/html "git pull"

# Run from user home
xec on hosts.backup -d ~ "./backup.sh"

# Temporary directory
xec on hosts.temp -d /tmp "rm -rf old-files-*"
```

### Control de tiempo de espera {#timeout-control}

Establece tiempos de espera de ejecución:

```bash
# 30 second timeout
xec on hosts.test -t 30s "npm test"

# 5 minute timeout for longer operations
xec on hosts.build -t 5m "make all"

# 1 hour for backup operations
xec on hosts.backup -t 1h "./full-backup.sh"
```

### Anulación de usuario {#user-override}

Ejecuta como un usuario diferente:

```bash
# Run as root
xec on hosts.app -u root "apt-get update"

# Run as deploy user
xec on hosts.production -u deploy "./deploy.sh"

# Override configured user
xec on hosts.db -u postgres "psql -c 'SELECT version()'"
```

## Uso avanzado {#advanced-usage}

### Coincidencia de patrones {#pattern-matching}

Usa patrones para seleccionar múltiples hosts:

```bash
# Wildcard matching
xec on hosts.web-* "nginx -t"

# Brace expansion
xec on {hosts.web1,hosts.web2,hosts.db1} "uptime"

# All hosts
xec on hosts.* "uname -a"

# Complex patterns
xec on "hosts.{prod,staging}-web-*" "systemctl status"
```

### Conexiones SSH directas {#direct-ssh-connections}

Conéctate a hosts que no están en la configuración:

```bash
# User@host format
xec on admin@192.168.1.100 "ls -la"

# Hostname only (uses current user)
xec on example.com "date"

# Multiple direct connections
xec on user@host1,user@host2 "uptime" --parallel
```

### Control de ejecución en paralelo {#parallel-execution-control}

Ajusta con precisión la ejecución en paralelo:

```bash
# Limited concurrency
xec on hosts.* "heavy-task.sh" --parallel --max-concurrent 3

# Fail fast on error
xec on hosts.prod-* "test.sh" --parallel --fail-fast

# Progress reporting
xec on hosts.* "backup.sh" --parallel -v
```

### Encadenamiento de comandos {#command-chaining}

Ejecuta múltiples comandos:

```bash
# Sequential commands
xec on hosts.app "cd /app && git pull && npm install && npm run build"

# Conditional execution
xec on hosts.db "pg_isready && pg_dump mydb > backup.sql"

# Pipe operations
xec on hosts.log "tail -f /var/log/app.log | grep ERROR"
```

### Contexto de script {#script-context}

Los scripts tienen acceso al contexto SSH:

```javascript
// deploy.js
const hostname = await $target`hostname`.text();
console.log(`Deploying to ${hostname}`);

await $target`cd /app && git pull`;
await $target`npm install`;
await $target`npm run build`;
```

## Configuración {#configuration}

Configura los hosts SSH en `.xec/config.yaml`:

```yaml
targets:
  hosts:
    web-1:
      type: ssh
      host: 192.168.1.10
      username: deploy
      port: 22
      privateKey: ~/.ssh/id_rsa
    
    db-master:
      type: ssh
      host: db.example.com
      username: admin
      password: $SSH_PASSWORD  # From environment
      
    bastion:
      type: ssh
      host: bastion.example.com
      username: jump
      # SSH config for ProxyJump handled

commands:
  on:
    parallel: true
    maxConcurrent: 10
    timeout: "1m"
```

## Características de SSH {#ssh-features}

### Opciones de conexión {#connection-options}

El comando respeta la configuración de SSH:

```bash
# Uses SSH config file
xec on hosts.configured "date"

# Direct connection with defaults
xec on new-host.com "uptime"

# Connection pooling for efficiency
xec on hosts.* "quick-check" --parallel
```

### Autenticación {#authentication}

Admite múltiples métodos de autenticación:
- Claves SSH (preferido)
- Agente SSH
- Autenticación por contraseña
- `ProxyJump` de la configuración SSH

### Agrupación de conexiones {#connection-pooling}

Las conexiones se agrupan para mayor eficiencia:
- Reutiliza conexiones existentes
- Los comandos en paralelo comparten conexiones
- Limpieza automática al salir

## Manejo de errores {#error-handling}

El comando gestiona los errores de SSH de forma controlada:

- Conexión rechazada
- Autenticación fallida
- Host inaccesible
- Comando no encontrado
- Permiso denegado
- Tiempo de espera agotado

Usa `-v, --verbose` para obtener información detallada del error.

## Consideraciones de rendimiento {#performance-considerations}

- La agrupación de conexiones reduce la sobrecarga
- Ejecución en paralelo para múltiples hosts
- Transmisión por flujo (streaming) para salidas grandes
- Eficiente para operaciones por lotes

## Notas de seguridad {#security-notes}

- Se prefieren claves SSH frente a contraseñas
- Las contraseñas se leen desde variables de entorno
- Los datos confidenciales no se registran en los logs
- Respeta el archivo `known_hosts` de SSH

## Solución de problemas {#troubleshooting}

### Problemas de conexión {#connection-issues}

```bash
# Test SSH connection
ssh -v user@host

# Check SSH config
cat ~/.ssh/config

# Verify host key
ssh-keyscan hostname
```

### Problemas de autenticación {#authentication-problems}

```bash
# Check SSH agent
ssh-add -l

# Test with specific key
xec on hosts.server "date"
# Check config for correct key path
```

### Problemas de tiempo de espera {#timeout-issues}

```bash
# Increase timeout for slow connections
xec on hosts.remote -t 5m "long-running-task"

# Check network latency
ping hostname
```

## Comandos relacionados {#related-commands}

- [in](in.md) - Ejecutar en contenedores/pods
- [run](run.md) - Ejecutar scripts y tareas
- [forward](forward.md) - Reenvío de puertos SSH

## Salida {#output}

stdout transporta la respuesta; stderr transporta todo lo que se dice sobre cómo
producirla. El progreso, las advertencias, los fallos por host y el recuento final son
diagnósticos, por lo que `xec on web-1 "cat /etc/hosts" > hosts` escribe el archivo
y nada más.

Con un solo host, su stdout se pasa byte a byte — sin recortes,
sin prefijo. Con varios, la salida se agrupa como se muestra arriba, y el
informe agrupado es en sí mismo la respuesta, por lo que va a stdout.

El propio stderr de un comando siempre llega a stderr. No necesita
`--verbose`.

`-o json` reemplaza todo esto con un único documento:

```json
{
  "command": "uptime",
  "ok": false,
  "total": 3,
  "succeeded": 2,
  "failed": 1,
  "durationMs": 812,
  "targets": [
    { "target": "web-1", "ok": true, "exitCode": 0, "stdout": "…", "stderr": "", "durationMs": 210 }
  ],
  "skipped": []
}
```

Todos los campos están siempre presentes, incluidos los vacíos.

## Códigos de salida {#exit-codes}

- `0` - Todos los hosts tuvieron éxito
- El propio código de salida del comando, cuando se ejecutó exactamente un host y salió
  con un código distinto de cero — de modo que `xec on web-1 "test -f /etc/nginx.conf"` puede usarse en
  un `if`
- `1` - Cualquier otro caso: un host al que no se pudo llegar, un patrón que
  no coincidió con nada o varios hosts que fallan sin un único código que informar
