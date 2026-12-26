---
sidebar_position: 8
sidebar_label: "Konfiguracja"
title: "Zarządzanie konfiguracją"
description: "Ładowanie, walidacja i interpolacja konfiguracji .xec"
slug: "/pl/docs/ops/config"
locale: "pl"
canonicalId: "ops/config"
canonicalSha256: "66eab373b9a2425d"
---

# Zarządzanie konfiguracją {#configuration-management}

W pełni konfigurowalne wieloźródłowe zarządzanie konfiguracją z profilami, interpolacją zmiennych i rozwiązywaniem sekretów.

## Podstawowe użycie {#basic-usage}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
});

const config = await manager.load();
console.log(config.targets);
console.log(config.tasks);
```

## Pełna personalizacja {#full-customization}

Każdy aspekt ładowania konfiguracji można dostosować:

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

## Źródła konfiguracji (kolejność priorytetów) {#config-sources-priority-order}

1. **Aktywny profil** (np. `.myapp/environments/staging.yaml`)
2. **Nadpisania środowiskowe** (`MYAPP_*` lub `XEC_*`)
3. **Plik wskazany przez prefiksowaną zmienną środowiskową `CONFIG`**
4. **Konfiguracja projektu** (np. `.myapp/config.yaml`)
5. **Konfiguracja globalna** (np. `/etc/myapp/config.yaml`)
6. **Wartości domyślne wbudowane oraz dostarczone przez wywołującego**

Źródła o wyższym priorytecie nadpisują źródła o niższym priorytecie. Zagnieżdżone obiekty są głęboko scalane. Wykrywanie projektu ładuje pierwszy pasujący plik konfiguracyjny, w tym nazwy plików głównych, gdy nie istnieje żaden wcześniejszy kandydat.

## Interpolacja zmiennych {#variable-interpolation}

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

## Rozwiązywanie sekretów {#secret-resolution}

```yaml
# config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      password: "${secrets.ssh_password}"   # Resolved from the configured provider
```

Zaimplementowanymi dostawcami sekretów są `local`, `env` i `git`. Nazwa dostawcy w unii typów nie jest implementacją: Vault, AWS Secrets Manager oraz 1Password nie są dostępne przez tego menedżera. Nie zastępuj brakującego sekretu pustą wartością. Zobacz [przechowywanie sekretów](./secrets.md).

Użyj `strict: true` z jawnym `configFilePath` dla kontroli dopuszczenia. Nieścisły loader z wersji 0.13.0 potrafi pominąć niepoprawny YAML i kontynuować z wartościami domyślnymi; zobacz [walidacja](../configuration/advanced/validation.md).

## Zapisywanie konfiguracji {#saving-configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({ projectRoot: process.cwd() });
await manager.load();
manager.set('vars.app_name', 'myapp');
await manager.save();
await manager.save('/custom/path/config.yaml');
```
