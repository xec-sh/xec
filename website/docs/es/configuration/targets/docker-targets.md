---
title: "Destinos Docker"
description: "Configuración de destinos de contenedores Docker para ejecución en contenedores"
slug: "/es/docs/configuration/targets/docker-targets"
locale: "es"
canonicalId: "configuration/targets/docker-targets"
canonicalSha256: "4a2f834f61fc9851"
---

# Destinos Docker {#docker-targets}

Los destinos Docker ejecutan comandos dentro de contenedores. Decláralos bajo `targets.containers` en `.xec/config.yaml`; referéncialos como `containers.<name>`.

Un destino nombra un contenedor existente (`container:`) o una imagen (`image:`). Ambos se comportan de manera diferente.

## Contenedor existente {#existing-container}

Con `container:`, cada comando es un `docker exec` en ese contenedor en ejecución:

```yaml
targets:
  containers:
    app:
      container: my-app-container
      user: node
      workdir: /app
      env:
        NODE_ENV: production
```

```bash
xec in containers.app "ps aux"
```

El contenedor ya debe estar en ejecución; Xec no lo inicia.

## Contenedor efímero {#ephemeral-container}

Con `image:`, cada comando se ejecuta en un contenedor nuevo a partir de esa imagen, que se elimina cuando el comando finaliza:

```yaml
targets:
  containers:
    build:
      image: node:22-alpine
      workdir: /src
      volumes:
        - ./src:/src
      env:
        CI: "true"
```

```bash
xec in containers.build "npm test"
```

Dos comandos consecutivos se ejecutan en dos contenedores diferentes — el estado no persiste entre ellos. Usa `container:` cuando deba persistir.

## Referencia {#reference}

Campos que la CLI reenvía al adaptador Docker:

```yaml
targets:
  containers:
    example:
      # Identification (exactly one)
      container: existing-container  # exec in a running container
      image: ubuntu:24.04            # or: fresh container per command

      # Both modes
      user: "1000:1000"              # user ID or name
      workdir: /workspace            # working directory inside the container
      env:                           # environment for every command
        DEBUG: "1"

      # Ephemeral mode only
      volumes:
        - ./src:/app                 # host:container
        - ./config:/config:ro        # read-only mount
```

Si se establecen tanto `container` como `image`, `image` tiene prioridad y los comandos se ejecutan en contenedores nuevos.

Otras claves bajo una entrada de contenedor (`ports`, `network`, `restart`, `privileged`, `labels`, `healthcheck`, `tty`, `runMode`, límites de recursos) son aceptadas por el analizador sintáctico pero no se reenvían a la conexión. El ciclo de vida del contenedor — crear, iniciar, conectar en red, publicar puertos — pertenece a la [API fluida de Docker](../../targets/docker/overview.md) en scripts o al [comando docker](../../commands/built-in/docker.md), no al YAML de destino.

## Variables de entorno {#environment-variables}

`env` se aplica a cada comando ejecutado en el destino:

```yaml
targets:
  containers:
    ci:
      image: node:22
      env:
        CI: "true"
        NODE_ENV: test
```

## Ejemplos {#examples}

### Pruebas contra un contenedor de base de datos {#tests-against-a-database-container}

```yaml
targets:
  containers:
    postgres:
      container: dev-postgres
      user: postgres
```

```bash
xec in containers.postgres "psql -c 'select 1'"
```

### Entorno de compilación reproducible {#reproducible-build-environment}

```yaml
targets:
  containers:
    builder:
      image: golang:1.23
      workdir: /build
      volumes:
        - .:/build
```

```bash
xec in containers.builder "go build ./..."
```

## Solución de problemas {#troubleshooting}

```bash
# Test the target
xec in containers.app "echo ok"

# Verbose output
xec --verbose in containers.app "echo ok"

# Show the resolved target configuration
xec config get targets.containers.app
```

Fallos comunes:

- **No such container** — el nombre en `container:` no coincide con ningún contenedor en ejecución. Comprueba `docker ps`.
- **Fallos al descargar la imagen** — la imagen en `image:` no está disponible localmente y no se puede descargar. Descárgala primero.
- **Permiso denegado en archivos montados** — el usuario del contenedor no es propietario de la ruta montada. Establece `user:` para que coincida con el UID del host.

## Próximos pasos {#next-steps}

- [Destinos Kubernetes](./kubernetes-targets.md) - Configuración de pods
- [Destinos SSH](./ssh-targets.md) - Configuración de hosts remotos

## Véase también {#see-also}

- [Ejecución en Docker](../../targets/docker/overview.md) - El adaptador Docker y la API fluida
- [Comando in](../../commands/built-in/in.md) - Ejecutar comandos en contenedores
- [Comando docker](../../commands/built-in/docker.md) - Gestión de contenedores, imágenes y redes
