---
title: "forward"
description: "Reenvía puertos desde destinos remotos hacia la máquina local"
slug: "/es/docs/commands/built-in/forward"
locale: "es"
canonicalId: "commands/built-in/forward"
canonicalSha256: "89cb639e31cc7713"
---

# forward {#forward}

Reenvía puertos entre el sistema local y destinos remotos (hosts SSH, contenedores Docker, pods de Kubernetes).

## Sinopsis {#synopsis}

```bash
xec forward [options] <target> <port-mapping>
xec fwd [options] <target> <port-mapping>  # Alias
```

## Descripción {#description}

El comando `forward` establece túneles de reenvío de puertos entre tu máquina local y los destinos remotos. Admite el reenvío de puertos SSH, el mapeo de puertos de contenedores Docker y el reenvío de puertos de pods de Kubernetes.

## Argumentos {#arguments}

- `<target>` - Destino desde el cual reenviar (host SSH, contenedor Docker o pod de Kubernetes)
- `<port-mapping>` - Especificación del mapeo de puertos (consulta el Formato de mapeo de puertos más abajo)

### Formato de mapeo de puertos {#port-mapping-format}

Los mapeos de puertos pueden especificarse como:
- `PORT` - Reenvía el mismo número de puerto (local:PORT → remoto:PORT)
- `LOCAL:REMOTE` - Reenvía un puerto local a un puerto remoto diferente
- `0:REMOTE` - Selecciona automáticamente un puerto local disponible
- `PORT1,PORT2` - Reenvía múltiples puertos (separados por comas)
- `LOCAL1:REMOTE1,LOCAL2:REMOTE2` - Múltiples mapeos personalizados

## Opciones {#options}

### Opciones comunes {#common-options}

- `-o, --output <format>` - Formato de salida: `text` (predeterminado), `json`, `yaml`, `csv`
- `-c, --config <path>` - Ruta al archivo de configuración

### Opciones generales {#general-options}

- `-p, --profile <profile>` - Perfil de configuración a utilizar
- `-i, --interactive` - Modo interactivo para configurar el reenvío de puertos
- `-b, --bind <address>` - Dirección local de enlace (predeterminado: 127.0.0.1)
- `-r, --reverse` - Reenvío de puertos inverso (de remoto a local) - solo destinos SSH
- `--background` - Ejecuta el reenvío de puertos en segundo plano
- `-v, --verbose` - Habilita la salida detallada
- `-q, --quiet` - Suprime la salida
- `--dry-run` - Previsualiza el reenvío de puertos sin establecerlo

## Ejemplos {#examples}

### Reenvío básico de puertos {#basic-port-forwarding}

Reenvía puertos de servicios comunes:

```bash
# Forward PostgreSQL from SSH host
xec forward hosts.db 5432

# Forward MySQL from Docker container
xec forward containers.mysql 3306

# Forward Redis from Kubernetes pod
xec forward pods.redis 6379
```

### Mapeo de puertos personalizado {#custom-port-mapping}

Asigna a puertos locales diferentes:

```bash
# Forward remote port 80 to local port 8080
xec forward pods.webapp 8080:80

# Forward remote PostgreSQL to local port 15432
xec forward hosts.database 15432:5432

# Forward multiple services
xec forward hosts.server 8080:80,8443:443
```

### Selección automática de puerto {#auto-port-selection}

Deja que Xec elija puertos locales disponibles:

```bash
# Auto-select local port for remote service
xec forward hosts.api 0:3000

# Auto-select for multiple ports
xec forward containers.app 0:8080,0:9090
```

### Diferentes direcciones de enlace {#different-bind-addresses}

Controla la dirección local de enlace:

```bash
# Bind to all interfaces (accessible from network)
xec forward --bind 0.0.0.0 hosts.web 8080:80

# Bind to specific interface
xec forward --bind 192.168.1.100 containers.api 3000

# Default: localhost only (127.0.0.1)
xec forward hosts.db 5432
```

### Modo en segundo plano {#background-mode}

Ejecuta el reenvío de puertos en segundo plano:

```bash
# Start forwarding in background
xec forward --background pods.service 8080

# Multiple background forwards
xec forward --background hosts.db 5432
xec forward --background hosts.cache 6379
```

### Modo interactivo {#interactive-mode}

Usa indicaciones interactivas para la configuración:

```bash
# Interactive setup
xec forward -i

# Prompts for:
# - Target type (SSH/Docker/Kubernetes)
# - Specific target selection
# - Remote port
# - Local port configuration
# - Additional options
```

## Tipos de destino {#target-types}

### Hosts SSH {#ssh-hosts}

Reenvía puertos a través de túneles SSH:

```bash
# Basic SSH forwarding
xec forward hosts.prod 3000

# Multiple SSH forwards
xec forward hosts.gateway 80,443,3306

# Custom SSH host configuration
xec forward hosts.bastion 22222:22
```

### Contenedores Docker {#docker-containers}

Reenvía puertos desde contenedores Docker:

```bash
# Forward from running container
xec forward containers.webapp 8080

# Forward multiple container ports
xec forward containers.stack 3000,3001,3002

# Uses Docker networking internally
xec forward containers.db 27017
```

### Pods de Kubernetes {#kubernetes-pods}

Reenvía puertos desde pods de Kubernetes:

```bash
# Forward from pod
xec forward pods.frontend 3000

# Forward with namespace (from config)
xec forward pods.backend 8080

# Multiple pod ports
xec forward pods.monitoring 9090,9093,3000
```

## Uso avanzado {#advanced-usage}

### Reenvío de múltiples puertos {#multiple-port-forwarding}

Reenvía múltiples puertos simultáneamente:

```bash
# Forward web and API ports
xec forward hosts.server 80,443,3000,8080

# Different local/remote mappings
xec forward containers.stack 8080:80,8443:443,13306:3306

# Mix auto and fixed ports
xec forward pods.services 0:9090,8080:8080,0:3000
```

### Cadenas de túneles {#tunnel-chains}

Crea escenarios complejos de reenvío:

```bash
# Forward through jump host (configured in SSH)
xec forward hosts.internal-db 5432

# Access container through SSH tunnel
xec forward hosts.docker-host 8080:80

# Kubernetes through bastion
xec forward hosts.k8s-bastion 6443:6443
```

### Descubrimiento de servicios {#service-discovery}

Úsalo con patrones de descubrimiento de servicios:

```bash
# Forward all database ports
xec forward hosts.db 5432,6379,27017

# Forward monitoring stack
xec forward pods.monitoring 3000,9090,9093,8086

# Forward development services
xec forward containers.dev 3000,3001,4200,8080
```

## Configuración {#configuration}

Establece opciones predeterminadas de reenvío en `.xec/config.yaml`:

```yaml
targets:
  hosts:
    database:
      type: ssh
      host: db.internal
      username: deploy
      # SSH config for tunneling
      localForward:
        - 5432:localhost:5432
        - 6379:localhost:6379

commands:
  forward:
    bind: "127.0.0.1"
    background: false
```

## Seguridad de red {#network-security}

### Seguridad de la dirección de enlace {#bind-address-security}

- `127.0.0.1` (predeterminado) - Solo acceso local
- `0.0.0.0` - Accesible desde la red (úsalo con precaución)
- IP específica - Enlaza a una interfaz de red específica

### Consideraciones de firewall {#firewall-considerations}

```bash
# Local-only (safe default)
xec forward hosts.db 5432

# Network accessible (requires firewall rules)
xec forward --bind 0.0.0.0 hosts.api 8080

# Check local port usage
netstat -an | grep LISTEN
```

## Solución de problemas {#troubleshooting}

### Problemas comunes {#common-issues}

**El puerto ya está en uso:**
```bash
# Use different local port
xec forward hosts.service 18080:8080

# Or auto-select
xec forward hosts.service 0:8080
```

**Permiso denegado (puertos < 1024):**
```bash
# Use higher local port
xec forward hosts.web 8080:80

# Or use sudo (not recommended)
sudo xec forward hosts.web 80
```

**Conexión rechazada:**
- Verifica que el servicio de destino esté en ejecución
- Revisa las reglas del firewall
- Confirma la configuración del destino

### Depuración {#debugging}

```bash
# Verbose output for debugging
xec forward -v hosts.service 3000

# Dry run to test configuration
xec forward --dry-run pods.app 8080:80

# Check active forwards
ps aux | grep "xec forward"
netstat -an | grep LISTEN
```

## Limpieza {#cleanup}

Los reenvíos de puertos se limpian automáticamente cuando:
- Se termina el proceso (Ctrl+C)
- Finaliza la sesión de terminal
- Se apaga el sistema

Para reenvíos en segundo plano:
```bash
# Find forward processes
ps aux | grep "xec forward"

# Kill specific forward
kill <pid>

# Kill all forwards
pkill -f "xec forward"
```

## Consideraciones de rendimiento {#performance-considerations}

- El reenvío SSH añade sobrecarga de cifrado
- El reenvío en Docker usa socat para mayor eficiencia
- El reenvío en Kubernetes usa kubectl nativo
- Múltiples puertos comparten el mismo túnel cuando es posible

## Limitaciones {#limitations}

- El reenvío inverso (`-r`) está disponible solo para destinos SSH
- No se admite el reenvío UDP
- El reenvío dinámico de puertos (SOCKS) no está disponible
- Máximo de 65535 puertos por destino

## Comandos relacionados {#related-commands}

- [on](on.md) - Ejecuta comandos en hosts SSH
- [in](in.md) - Ejecuta comandos en contenedores/pods
- [copy](copy.md) - Transfiere archivos hacia/desde destinos

## Códigos de salida {#exit-codes}

- `0` - Éxito, reenvío establecido
- `1` - Error general
- `2` - Argumentos no válidos
- `3` - Destino no encontrado
- `4` - Error al enlazar el puerto
- `5` - Error de red
