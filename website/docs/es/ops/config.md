---
sidebar_position: 8
sidebar_label: "Configuración"
title: "Gestión de configuración"
description: "Carga, validación e interpolación de la configuración de .xec"
slug: "/es/docs/ops/config"
locale: "es"
canonicalId: "ops/config"
canonicalSha256: "66eab373b9a2425d"
---

# Gestión de configuración {#configuration-management}

Configuración multifuente totalmente personalizable con perfiles, interpolación de variables y resolución de secretos.

## Uso básico {#basic-usage}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
});

const config = await manager.load();
console.log(config.targets);
console.log(config.tasks);
```

## Personalización completa {#full-customization}

Cada aspecto de la carga de configuración es personalizable:

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  // Where to look
  projectRoot: '/my/project',
  globalHomeDir: '/etc/myapp',

  // Config directory and file names
  configDirName: '.myapp',                         // Default: '.xec'
  configFileNames: ['config.yaml', 'config.yml'], // Default: ['config.yaml', 'config.yml']
  rootConfigFileNames: ['myapp.yaml'],              // Default: ['xec.yaml', 'xec.yml']

  // Profiles
  profile: 'staging',
  profilesDirName: 'environments',                  // Default: 'profiles'

  // Storage paths
  secretsDir: '/var/secrets/myapp',
  moduleCacheDir: '/tmp/myapp-cache',

  // Additional config search paths
  extraConfigPaths: ['/etc/myapp/global.yaml'],

  // Custom defaults
  defaults: {
    version: '1.0',
    commands: { run: { defaultTimeout: '60s' } },
  },

  // Environment variable prefix
  envPrefix: 'MYAPP_',                              // Default: 'XEC_'

  // Secrets
  secretProvider: {
    type: 'env',
  },
});
```

## Fuentes de configuración (orden de prioridad) {#config-sources-priority-order}

1. **Perfil activo** (p. ej., `.myapp/environments/staging.yaml`)
2. **Anulaciones de entorno** (`MYAPP_*` o `XEC_*`)
3. **Archivo seleccionado por la variable de entorno prefijada `CONFIG`**
4. **Configuración del proyecto** (p. ej., `.myapp/config.yaml`)
5. **Configuración global** (p. ej., `/etc/myapp/config.yaml`)
6. **Valores predeterminados integrados y suministrados por el llamador**

Las fuentes de mayor prioridad sobrescriben a las de menor prioridad. Los objetos anidados se fusionan en profundidad. El descubrimiento del proyecto carga el primer archivo de configuración coincidente, incluidos los nombres de archivo en la raíz cuando no existe ningún candidato anterior.

## Interpolación de variables {#variable-interpolation}

```yaml
# config.yaml
vars:
  app_name: myapp
  version: "1.0.0"

targets:
  hosts:
    production:
      host: "${env.PROD_HOST}"
      user: "${env.PROD_USER}"

tasks:
  deploy:
    command: "docker image inspect ${vars.app_name}:${vars.version}"
```

## Resolución de secretos {#secret-resolution}

```yaml
# config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      password: "${secrets.ssh_password}"   # Resolved from the configured provider
```

Los proveedores de secretos implementados son `local`, `env` y `git`. Un nombre de proveedor en una
unión de tipos no es una implementación: Vault, AWS Secrets Manager y 1Password
no están disponibles a través de este gestor. No sustituyas un secreto faltante por
un valor vacío. Consulta [almacenamiento de secretos](./secrets.md).

Usa `strict: true` con un `configFilePath` explícito para comprobaciones de admisión. El
cargador no estricto de la 0.13.0 puede omitir YAML mal formado y continuar con valores
predeterminados; consulta [validación](../configuration/advanced/validation.md).

## Guardado de configuración {#saving-configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({ projectRoot: process.cwd() });
await manager.load();
manager.set('vars.app_name', 'myapp');
await manager.save();
await manager.save('/custom/path/config.yaml');
```
