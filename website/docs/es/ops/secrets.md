---
sidebar_position: 9
sidebar_label: "Secretos"
title: "Gestión de secretos"
description: "Almacenamiento cifrado de secretos y la API de SecretManager"
slug: "/es/docs/ops/secrets"
locale: "es"
canonicalId: "ops/secrets"
canonicalSha256: "f8bbb6b5d9a98f8c"
---

# Gestión de secretos {#secret-management}

Almacenamiento cifrado de secretos con múltiples proveedores de respaldo.

## Uso {#usage}

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/path/to/secrets' },
});

// Store a secret
await secrets.set('db_password', 'my-secret-value');

// Retrieve a secret
const password = await secrets.get('db_password');

// Delete a secret
await secrets.delete('db_password');
```

## Proveedores {#providers}

| Proveedor | Descripción |
|----------|-------------|
| `local` | Almacenamiento en archivos cifrados (AES-256-GCM) |
| `env` | Variables de entorno |
| `dotenv` | Archivo `.env` |
| `vault` | HashiCorp Vault |
| `aws-secrets` | AWS Secrets Manager |
| `1password` | 1Password |

## Configuración {#configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const config = new ConfigurationManager({
  secretProvider: {
    type: 'local',
    config: { dir: '/var/secrets/myapp' },
  },
  secretsDir: '/var/secrets/myapp',
});
```

## En archivos de configuración {#in-config-files}

Referencia secretos en la configuración YAML:

```yaml
targets:
  production:
    type: ssh
    host: prod.example.com
    password: "${secret:ssh_password}"
```

La sintaxis `${secret:name}` se resuelve mediante `VariableInterpolator` durante la carga de la configuración.

## Cifrado {#encryption}

El proveedor `local` cifra con **AES-256-GCM**, derivando la clave con **scrypt** a partir de una sal aleatoria por cada secreto. Los archivos se escriben solo para el propietario (`0600`) en un directorio solo para el propietario (`0700`).

### De qué está hecha la clave y qué protege {#what-the-key-is-made-of-and-what-that-protects}

De forma predeterminada, el material de la clave es un identificador de máquina: el UUID de hardware en macOS o `/etc/machine-id` en Linux. Eso basta para inutilizar el archivo almacenado en cualquier otro lugar: una copia de seguridad, una carpeta sincronizada, un repositorio al que nunca debió entrar o un disco robado.

**No** es una defensa frente a alguien que ya pueda leer el archivo en esa máquina. El identificador no es un secreto —`/etc/machine-id` es legible por cualquier usuario— por lo que cualquiera que tenga el texto cifrado *y* acceso local dispone de ambas mitades. Los permisos del archivo son lo que lo detiene, y el cifrado es la segunda capa detrás de ellos.

Añade una frase de contraseña cuando necesites que la clave dependa de algo que la máquina no contiene:

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/var/secrets/myapp', passphrase: process.env.XEC_SECRETS_PASSPHRASE },
});
```

La frase de contraseña se combina con el identificador de máquina, por lo que ambas son necesarias para descifrar. `changePassphrase()` vuelve a cifrar todos los secretos; los escribe todos o ninguno, de modo que una frase de contraseña incorrecta a mitad del proceso no puede dejar el almacén dividido entre dos claves.

Para secretos que deban sobrevivir a la pérdida de la máquina o compartirse entre más de una persona, utiliza un proveedor diseñado para ello: `vault`, `aws-secrets` o `1password`.
