---
title: "Descripción general de objetivos"
description: "Cómo funcionan los objetivos de ejecución en Xec"
slug: "/es/docs/configuration/targets/overview"
locale: "es"
canonicalId: "configuration/targets/overview"
canonicalSha256: "2f7c6b6aac6d1180"
---

# Descripción general de objetivos {#targets-overview}

Los objetivos (targets) definen dónde se ejecutan los comandos. Un objetivo se declara una vez en `.xec/config.yaml` y luego se referencia por nombre desde la línea de comandos, las tareas y los scripts.

## Tipos de objetivos {#target-types}

Xec admite cuatro tipos de objetivos:

### 1. Local {#1-local}

La máquina en la que se ejecuta Xec. Siempre está disponible como `local` sin necesidad de configuración:

```bash
xec in local "make build"
```

### 2. Hosts SSH {#2-ssh-hosts}

Servidores remotos, declarados bajo `targets.hosts`:

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      privateKey: ~/.ssh/prod_key
```

### 3. Contenedores Docker {#3-docker-containers}

Contenedores, declarados bajo `targets.containers` —ya sea un contenedor existente o uno nuevo por cada comando:

```yaml
targets:
  containers:
    app:
      container: my-app-container   # exec in a running container
    build:
      image: node:22                # fresh container per command
      volumes:
        - .:/src
```

### 4. Pods de Kubernetes {#4-kubernetes-pods}

Pods, declarados bajo `targets.pods`:

```yaml
targets:
  pods:
    api:
      namespace: production
      pod: "-l app=api"
      container: app
```

## Resolución de objetivos {#target-resolution}

Los objetivos se referencian mediante notación con puntos:

```bash
xec in hosts.production "ls -la"
xec in containers.app "ps aux"
xec in pods.api "env"
```

Los patrones seleccionan varios objetivos a la vez; tanto los comodines como la expansión con llaves funcionan:

```bash
# All hosts matching a wildcard, in parallel
xec on "hosts.web-*" "uptime" --parallel

# Brace expansion
xec on "hosts.web-{1,2,3}" "systemctl status nginx"
```

## Valores predeterminados {#defaults}

`targets.defaults` establece valores heredados por cada objetivo; los bloques específicos por tipo se aplican según el tipo. Un objetivo individual sobrescribe ambos:

```yaml
targets:
  defaults:
    ssh:
      user: deploy        # every SSH host logs in as deploy
      port: 22

  hosts:
    web:
      host: web.example.com          # inherits user and port
    special:
      host: special.example.com
      port: 2222                     # overrides only the port
```

## Variables de entorno {#environment-variables}

Cada tipo de objetivo acepta `env`, que se aplica a cada comando ejecutado en él:

```yaml
targets:
  hosts:
    app:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
```

## Múltiples objetivos en tareas {#multiple-targets-in-tasks}

Un paso de tarea puede ejecutarse en varios objetivos:

```yaml
targets:
  hosts:
    web-1:
      host: web1.example.com
      user: deploy
    web-2:
      host: web2.example.com
      user: deploy

tasks:
  restart-web:
    targets:
      - hosts.web-1
      - hosts.web-2
    command: systemctl restart nginx
```

Consulta [Tareas multipaso](../tasks/multi-step-tasks.md).

## Comportamiento de conexión {#connection-behaviour}

Las conexiones SSH se agrupan en un pool y se reutilizan automáticamente; los comandos de Docker y Kubernetes pasan por `docker` y `kubectl`. Los tamaños de pool, sudo y límites de SFTP forman parte de la configuración de adaptador a nivel de proceso en `@xec-sh/core`, no del YAML por objetivo; consulta [Configuración de conexión](../../targets/ssh/connection-config.md).

## Buenas prácticas {#best-practices}

### Usa nombres significativos {#use-meaningful-names}

```yaml
# Good - the name says what it is
targets:
  hosts:
    web-production:
      host: web1.prod.example.com
      user: deploy

# Bad - unclear
targets:
  hosts:
    srv2:
      host: 10.0.0.2
      user: root
```

### Guarda las credenciales en secretos {#keep-credentials-in-secrets}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      passphrase: ${secrets.ssh_passphrase}
```

### Varía los entornos con perfiles {#vary-environments-with-profiles}

```yaml
profiles:
  dev:
    targets:
      hosts:
        app:
          host: localhost
          port: 2222
  prod:
    targets:
      hosts:
        app:
          host: app.example.com
```

Consulta [Perfiles](../profiles/overview.md).

## Solución de problemas {#troubleshooting}

```bash
# Test a target
xec in hosts.production "echo ok"

# Verbose output
xec --verbose in hosts.production "echo ok"

# Show the resolved configuration
xec config get targets.hosts.production

# Validate the whole config file
xec config validate
```

## Próximos pasos {#next-steps}

- [Objetivos SSH](./ssh-targets.md) - Configuración de servidores remotos
- [Objetivos Docker](./docker-targets.md) - Configuración de contenedores
- [Objetivos Kubernetes](./kubernetes-targets.md) - Configuración de pods

## Véase también {#see-also}

- [Comando in](../../commands/built-in/in.md) - Ejecución de comandos en objetivos
- [Comando on](../../commands/built-in/on.md) - Ejecución de comandos en hosts SSH
