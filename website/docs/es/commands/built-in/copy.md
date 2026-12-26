---
title: "copy"
description: "Copia archivos y directorios entre destinos"
slug: "/es/docs/commands/built-in/copy"
locale: "es"
canonicalId: "commands/built-in/copy"
canonicalSha256: "5b38083cf450e5d7"
---

# copy {#copy}

Copia archivos y directorios entre destinos (local, hosts SSH, contenedores Docker y pods de Kubernetes).

## Sinopsis {#synopsis}

```bash
xec copy [options] <source> <destination>
xec cp [options] <source> <destination>  # Alias
```

## Descripción {#description}

El comando `copy` transfiere archivos y directorios entre diferentes destinos en tu entorno de Xec. Admite la copia entre cualquier combinación del sistema de archivos local, hosts SSH, contenedores Docker y pods de Kubernetes.

## Argumentos {#arguments}

- `<source>` - Ruta de origen con formato `[target:]path`
- `<destination>` - Ruta de destino con formato `[target:]path`

### Formato de rutas {#path-format}

Las rutas pueden especificarse como:
- `path` - Ruta local (relativa o absoluta)
- `local:path` - Ruta local explícita
- `hosts.name:path` - Ruta en host SSH
- `containers.name:path` - Ruta en contenedor Docker
- `pods.name:path` - Ruta en pod de Kubernetes

## Opciones {#options}

### Opciones comunes {#common-options}

- `-o, --output <format>` - Formato de salida: `text` (predeterminado), `json`, `yaml`, `csv`
- `-c, --config <path>` - Ruta al archivo de configuración

### Opciones generales {#general-options}

- `-p, --profile <profile>` - Perfil de configuración a utilizar
- `-i, --interactive` - Modo interactivo para seleccionar archivos y opciones
- `-r, --recursive` - Copiar directorios de forma recursiva
- `--preserve` - Conservar atributos de archivos (marcas de tiempo, permisos)
- `-f, --force` - Forzar la sobrescritura de archivos existentes
- `--parallel` - Copiar múltiples archivos en paralelo
- `--max-concurrent <n>` - Máximo de operaciones de copia simultáneas (predeterminado: 4)
- `-v, --verbose` - Habilitar salida detallada
- `-q, --quiet` - Suprimir la salida
- `--dry-run` - Previsualizar las operaciones de copia sin ejecutarlas

## Ejemplos {#examples}

### Copia básica de archivos {#basic-file-copy}

Copia un único archivo de local a remoto:

```bash
# Copy file to SSH host
xec copy ./config.json hosts.web-server:/etc/app/config.json

# Copy file from Docker container
xec copy containers.app:/app/data.csv ./backup/data.csv

# Copy file from Kubernetes pod
xec copy pods.database:/var/lib/mysql/backup.sql ./backups/
```

### Copia de directorios {#directory-copy}

Copia directorios completos con la opción `-r`:

```bash
# Copy directory to Docker container
xec copy -r ./src containers.app:/app/src

# Copy directory from SSH host
xec copy -r hosts.backup:/var/backups/ ./local-backups/

# Copy with attribute preservation
xec copy -r --preserve ./build/ hosts.prod:/var/www/html/
```

### Múltiples destinos {#multiple-targets}

Copia desde o hacia múltiples destinos usando comodines:

```bash
# Copy from all containers
xec copy containers.*:/app/config.json ./configs/{name}.json

# Copy to multiple SSH hosts
xec copy ./deploy.sh hosts.web-*:/tmp/deploy.sh

# Copy between multiple targets
xec copy containers.app:/data/* hosts.backup:/backup/app/
```

### Copia entre distintos tipos de destino {#cross-target-copy}

Copia directamente entre diferentes tipos de destino:

```bash
# From Docker to SSH
xec copy containers.db:/backup.sql hosts.backup:/var/backups/

# From SSH to Kubernetes
xec copy hosts.source:/data/* pods.processor:/input/

# From Kubernetes to Docker
xec copy pods.app:/logs/* containers.logstash:/data/
```

### Uso avanzado {#advanced-usage}

```bash
# Interactive mode - prompts for options
xec copy -i

# Parallel copy with concurrency limit
xec copy --parallel --max-concurrent 8 ./files/* hosts.storage:/data/

# Force overwrite existing files
xec copy -f ./config.new hosts.*:/etc/app/config.json

# Dry run to preview operations
xec copy --dry-run -r ./dist/ containers.app:/app/
```

## Patrones y comodines {#patterns-and-wildcards}

El comando `copy` admite varias coincidencias de patrones:

- `*` - Coincide con cualquier carácter
- `?` - Coincide con un único carácter
- `{a,b,c}` - Expansión de llaves
- `**` - Coincidencia recursiva (cuando se usa en rutas)

```bash
# Copy all log files
xec copy hosts.server:/var/log/*.log ./logs/

# Copy specific file types
xec copy ./src/**/*.js containers.app:/app/src/

# Copy from multiple specific targets
xec copy {hosts.web1,hosts.web2}:/etc/nginx/nginx.conf ./configs/
```

## Resolución de destinos {#target-resolution}

Los destinos se resuelven desde tu `.xec/config.yaml`:

```yaml
targets:
  hosts:
    web-server:
      type: ssh
      host: 192.168.1.100
      username: deploy
  containers:
    app:
      type: docker
      container: my-app
  pods:
    database:
      type: k8s
      namespace: default
      pod: mysql-abc123
```

## Consideraciones de rendimiento {#performance-considerations}

- Usa `--parallel` para operaciones con múltiples archivos
- Ajusta `--max-concurrent` según la capacidad de la red
- Los archivos grandes se transmiten por flujo (streaming), no se cargan en memoria
- Se muestra un indicador de progreso para operaciones largas

## Manejo de errores {#error-handling}

El comando maneja los errores comunes de forma controlada:

- Archivo de origen no encontrado
- Permiso denegado en el destino
- Problemas de conectividad de red
- Destino no accesible
- Problemas de espacio en disco

Usa `-v, --verbose` para obtener información detallada del error.

## Notas de seguridad {#security-notes}

- Se prefiere la autenticación mediante clave SSH frente a contraseñas
- Los permisos de archivo se conservan con `--preserve`
- Los archivos temporales se limpian en caso de fallo
- Los datos sensibles no se registran en el modo detallado

## Comandos relacionados {#related-commands}

- [on](on.md) - Ejecutar comandos en hosts SSH
- [in](in.md) - Ejecutar comandos en contenedores o pods
- [watch](watch.md) - Observar cambios en archivos

## Configuración {#configuration}

Los valores predeterminados del comando se pueden establecer en `.xec/config.yaml`:

```yaml
commands:
  copy:
    recursive: true
    preserve: true
    maxConcurrent: 8
```

## Códigos de salida {#exit-codes}

- `0` - Éxito
- `1` - Error general
- `2` - Argumentos no válidos
- `3` - Origen no encontrado
- `4` - Error de destino
- `5` - Error de red
