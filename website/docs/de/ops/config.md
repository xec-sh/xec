---
sidebar_position: 8
sidebar_label: "Konfiguration"
title: "Konfigurationsverwaltung"
description: "Laden, Validieren und Interpolieren der .xec-Konfiguration"
slug: "/de/docs/ops/config"
locale: "de"
canonicalId: "ops/config"
canonicalSha256: "66eab373b9a2425d"
---

# Konfigurationsverwaltung {#configuration-management}

Vollständig anpassbare Multi-Source-Konfiguration mit Profilen, Variableninterpolation und Secret-Auflösung.

## Grundlegende Verwendung {#basic-usage}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
});

const config = await manager.load();
console.log(config.targets);
console.log(config.tasks);
```

## Vollständige Anpassung {#full-customization}

Jeder Aspekt des Ladens der Konfiguration ist anpassbar:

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

## Konfigurationsquellen (Prioritätsreihenfolge) {#config-sources-priority-order}

1. **Aktives Profil** (z. B. `.myapp/environments/staging.yaml`)
2. **Umgebungs-Überschreibungen** (`MYAPP_*` oder `XEC_*`)
3. **Datei, die durch die mit Präfix versehene `CONFIG`-Umgebungsvariable ausgewählt wird**
4. **Projektkonfiguration** (z. B. `.myapp/config.yaml`)
5. **Globale Konfiguration** (z. B. `/etc/myapp/config.yaml`)
6. **Integrierte und vom Aufrufer bereitgestellte Standardwerte**

Quellen mit höherer Priorität überschreiben solche mit niedrigerer Priorität. Verschachtelte Objekte werden tief zusammengeführt (Deep Merge). Die Projektsuche lädt die erste passende Konfigurationsdatei, einschließlich der Dateinamen im Stammverzeichnis, wenn kein früherer Kandidat existiert.

## Variableninterpolation {#variable-interpolation}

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

## Secret-Auflösung {#secret-resolution}

```yaml
# config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      password: "${secrets.ssh_password}"   # Resolved from the configured provider
```

Implementierte Secret-Provider sind `local`, `env` und `git`. Ein Providername in einer Type-Union ist keine Implementierung: Vault, AWS Secrets Manager und 1Password sind über diesen Manager nicht verfügbar. Ersetzen Sie ein fehlendes Secret niemals durch einen leeren Wert. Siehe [Secret-Speicherung](./secrets.md).

Verwenden Sie `strict: true` mit einem expliziten `configFilePath` für Zulassungsprüfungen. Der nicht-strikte Loader von 0.13.0 kann fehlerhaftes YAML überspringen und mit Standardwerten fortfahren; siehe [Validierung](../configuration/advanced/validation.md).

## Konfiguration speichern {#saving-configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({ projectRoot: process.cwd() });
await manager.load();
manager.set('vars.app_name', 'myapp');
await manager.save();
await manager.save('/custom/path/config.yaml');
```
