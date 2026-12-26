---
title: "Destinos SSH"
description: "Configuración de destinos de host SSH para ejecución remota"
slug: "/es/docs/configuration/targets/ssh-targets"
locale: "es"
canonicalId: "configuration/targets/ssh-targets"
canonicalSha256: "8dbacf6f5a8c0e7a"
---

# Destinos SSH {#ssh-targets}

Los destinos SSH ejecutan comandos en hosts remotos. Declárelos bajo `targets.hosts` en `.xec/config.yaml`; referéncielos como `hosts.<name>`.

## Configuración básica {#basic-configuration}

```yaml
targets:
  hosts:
    web-server:
      host: web.example.com
      user: deploy
      privateKey: ~/.ssh/id_rsa
```

```bash
xec on hosts.web-server "uptime"
```

## Referencia {#reference}

Campos que la CLI reenvía a la conexión SSH:

```yaml
targets:
  hosts:
    server:
      # Required
      host: server.example.com       # Hostname or IP address

      # Authentication (key or password)
      user: deploy                   # SSH username
      privateKey: ~/.ssh/id_rsa      # Path to private key
      password: ${secrets.password}  # Password (store as a secret)
      passphrase: ${secrets.phrase}  # Key passphrase

      # Connection
      port: 22                       # SSH port (default: 22)
      hostKeyChecking: accept-new    # accept-new | strict | off
      knownHostsPath: ~/.ssh/known_hosts

      # Environment for every command on this target
      env:
        NODE_ENV: production
```

El analizador acepta otras claves dentro de una entrada de host, pero no modifican la conexión. La agrupación de conexiones, sudo, la concurrencia SFTP y keep-alive son configuraciones de adaptador a nivel de proceso en `@xec-sh/core`, no por destino en YAML — consulte [Configuración de conexión](../../targets/ssh/connection-config.md) y [Sudo y seguridad](../../targets/ssh/sudo-security.md).

## Autenticación {#authentication}

### Clave privada {#private-key}

```yaml
targets:
  hosts:
    secure:
      host: secure.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      passphrase: ${secrets.key_passphrase}  # only if the key is encrypted
```

`privateKey` es una única ruta. No hay integración con agente SSH: un destino necesita una clave o una contraseña.

### Contraseña {#password}

```yaml
targets:
  hosts:
    legacy:
      host: old-server.example.com
      user: admin
      password: ${secrets.legacy_password}  # never hardcode
```

## Verificación de clave de host {#host-key-checking}

`hostKeyChecking` toma por defecto el valor `accept-new`: la clave del host se registra en la primera conexión y cualquier discrepancia posterior se rechaza.

```yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      hostKeyChecking: strict        # refuse hosts not already in known_hosts

    test-fixture:
      host: localhost
      port: 2222
      user: test
      hostKeyChecking: off           # disposable hosts whose keys change on rebuild
      knownHostsPath: ./test/known_hosts
```

Use `off` solo para hosts desechables, como contenedores de prueba.

## Variables de entorno {#environment-variables}

`env` se aplica a cada comando ejecutado en el destino:

```yaml
targets:
  hosts:
    app-server:
      host: app.example.com
      user: deploy
      env:
        NODE_ENV: production
        API_URL: https://api.example.com
```

## Organización de hosts {#organizing-hosts}

Los hosts relacionados son entradas independientes; una convención de nombres los mantiene direccionables:

```yaml
targets:
  hosts:
    web-1:
      host: web1.example.com
      user: deploy
    web-2:
      host: web2.example.com
      user: deploy
    db-primary:
      host: db1.example.com
      user: dba
```

Las tareas pueden ejecutar un paso en varios hosts — consulte [Tareas multipaso](../tasks/multi-step-tasks.md).

## Ejemplos {#examples}

### Servidor web de producción {#production-web-server}

```yaml
targets:
  hosts:
    production-web:
      host: prod-web.example.com
      user: deploy
      privateKey: ~/.ssh/prod_deploy_key
      hostKeyChecking: strict
      env:
        NODE_ENV: production
        PORT: "3000"
```

### Servidor de desarrollo {#development-server}

```yaml
targets:
  hosts:
    dev-server:
      host: dev.example.com
      user: developer
      privateKey: ~/.ssh/id_rsa
      env:
        NODE_ENV: development
        DEBUG: "*"
```

## Solución de problemas {#troubleshooting}

```bash
# Test the connection
xec on hosts.production-web "echo ok"

# Verbose output
xec --verbose on hosts.production-web "echo ok"

# Show the resolved target configuration
xec config get targets.hosts.production-web
```

Fallos comunes:

- **Permiso denegado** — `user` incorrecto, ruta de clave incorrecta o permisos de clave incorrectos. Las claves deben tener `chmod 600`.
- **Error en la verificación de clave de host** — la clave del host cambió desde que se registró. Elimine la entrada obsoleta de `known_hosts` o apunte `knownHostsPath` al archivo correcto.
- **Conexión rechazada** — `port` incorrecto o sshd no se está ejecutando en el destino.

## Prácticas de seguridad {#security-practices}

- Prefiera la autenticación por clave frente a las contraseñas.
- Mantenga las contraseñas y frases de paso en [secretos](../../commands/built-in/secrets.md) (`${secrets.name}`), nunca en el YAML.
- Use `hostKeyChecking: strict` para destinos de producción.
- Coloque solo las variables necesarias en `env`; los secretos no pertenecen allí.

## Próximos pasos {#next-steps}

- [Destinos Docker](./docker-targets.md) - Configuración de contenedores
- [Destinos Kubernetes](./kubernetes-targets.md) - Configuración de pods

## Véase también {#see-also}

- [Ejecución SSH](../../targets/ssh/overview.md) - El propio adaptador SSH: sudo, SFTP, túneles
- [Comando on](../../commands/built-in/on.md) - Ejecución de comandos en hosts SSH
- [Comando copy](../../commands/built-in/copy.md) - Copia de archivos mediante SSH
- [Comando forward](../../commands/built-in/forward.md) - Túneles SSH
