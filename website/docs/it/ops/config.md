---
sidebar_position: 8
sidebar_label: "Configurazione"
title: "Gestione della configurazione"
description: "Caricamento, validazione e interpolazione della configurazione .xec"
slug: "/it/docs/ops/config"
locale: "it"
canonicalId: "ops/config"
canonicalSha256: "66eab373b9a2425d"
---

# Gestione della configurazione {#configuration-management}

Configurazione multi-sorgente completamente personalizzabile con profili, interpolazione delle variabili e risoluzione dei segreti.

## Utilizzo di base {#basic-usage}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
});

const config = await manager.load();
console.log(config.targets);
console.log(config.tasks);
```

## Personalizzazione completa {#full-customization}

Ogni aspetto del caricamento della configurazione è personalizzabile:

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

## Fonti di configurazione (ordine di priorità) {#config-sources-priority-order}

1. **Profilo attivo** (ad es., `.myapp/environments/staging.yaml`)
2. **Override tramite ambiente** (`MYAPP_*` o `XEC_*`)
3. **File selezionato dalla variabile d'ambiente `CONFIG` con prefisso**
4. **Configurazione di progetto** (ad es., `.myapp/config.yaml`)
5. **Configurazione globale** (ad es., `/etc/myapp/config.yaml`)
6. **Valori predefiniti integrati e forniti dal chiamante**

Le fonti con priorità più alta prevalgono su quelle con priorità più bassa. Gli oggetti annidati vengono uniti in profondità (deep-merge). L'individuazione nel progetto carica il primo file di configurazione corrispondente, inclusi i nomi dei file nella root quando non esiste alcun candidato precedente.

## Interpolazione delle variabili {#variable-interpolation}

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

## Risoluzione dei segreti {#secret-resolution}

```yaml
# config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      password: "${secrets.ssh_password}"   # Resolved from the configured provider
```

I provider di segreti implementati sono `local`, `env` e `git`. Il nome di un provider in una union di tipi non costituisce un'implementazione: Vault, AWS Secrets Manager e 1Password non sono disponibili tramite questo gestore. Non sostituire un segreto mancante con un valore vuoto. Vedi [archiviazione dei segreti](./secrets.md).

Usa `strict: true` con un `configFilePath` esplicito per i controlli di ammissione. Il loader non-strict della versione 0.13.0 può saltare file YAML malformati e proseguire con i valori predefiniti; vedi [validazione](../configuration/advanced/validation.md).

## Salvataggio della configurazione {#saving-configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({ projectRoot: process.cwd() });
await manager.load();
manager.set('vars.app_name', 'myapp');
await manager.save();
await manager.save('/custom/path/config.yaml');
```
