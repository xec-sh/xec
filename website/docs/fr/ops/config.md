---
sidebar_position: 8
sidebar_label: "Configuration"
title: "Gestion de la configuration"
description: "Chargement, validation et interpolation de la configuration .xec"
slug: "/fr/docs/ops/config"
locale: "fr"
canonicalId: "ops/config"
canonicalSha256: "66eab373b9a2425d"
---

# Gestion de la configuration {#configuration-management}

Configuration multi-sources entièrement personnalisable avec profils, interpolation de variables et résolution de secrets.

## Utilisation de base {#basic-usage}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
});

const config = await manager.load();
console.log(config.targets);
console.log(config.tasks);
```

## Personnalisation complète {#full-customization}

Chaque aspect du chargement de la configuration est personnalisable :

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

## Sources de configuration (ordre de priorité) {#config-sources-priority-order}

1. **Profil actif** (par exemple, `.myapp/environments/staging.yaml`)
2. **Surcharges d'environnement** (`MYAPP_*` ou `XEC_*`)
3. **Fichier sélectionné par la variable d'environnement préfixée `CONFIG`**
4. **Configuration du projet** (par exemple, `.myapp/config.yaml`)
5. **Configuration globale** (par exemple, `/etc/myapp/config.yaml`)
6. **Valeurs par défaut intégrées et fournies par l'appelant**

Les sources de priorité supérieure l'emportent sur celles de priorité inférieure. Les objets imbriqués sont fusionnés en profondeur. La découverte au niveau du projet charge le premier fichier de configuration correspondant, y compris les noms de fichiers à la racine lorsqu'aucun candidat antérieur n'existe.

## Interpolation de variables {#variable-interpolation}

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

## Résolution de secrets {#secret-resolution}

```yaml
# config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      password: "${secrets.ssh_password}"   # Resolved from the configured provider
```

Les fournisseurs de secrets implémentés sont `local`, `env` et `git`. Un nom de fournisseur dans une
union de types ne constitue pas une implémentation : Vault, AWS Secrets Manager et 1Password
ne sont pas disponibles via ce gestionnaire. Ne remplacez pas un secret manquant par
une valeur vide. Voir [stockage des secrets](./secrets.md).

Utilisez `strict: true` avec un `configFilePath` explicite pour les contrôles d'admission. Le
chargeur non strict de la version 0.13.0 peut ignorer du YAML malformé et poursuivre avec les valeurs par défaut ;
voir [validation](../configuration/advanced/validation.md).

## Enregistrement de la configuration {#saving-configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({ projectRoot: process.cwd() });
await manager.load();
manager.set('vars.app_name', 'myapp');
await manager.save();
await manager.save('/custom/path/config.yaml');
```
