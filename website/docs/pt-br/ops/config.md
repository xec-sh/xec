---
sidebar_position: 8
sidebar_label: "Configuração"
title: "Gerenciamento de Configuração"
description: "Carregamento, validação e interpolação de configurações .xec"
slug: "/pt-br/docs/ops/config"
locale: "pt-br"
canonicalId: "ops/config"
canonicalSha256: "66eab373b9a2425d"
---

# Gerenciamento de Configuração {#configuration-management}

Configuração multifonte totalmente personalizável com perfis, interpolação de variáveis e resolução de segredos.

## Uso Básico {#basic-usage}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
});

const config = await manager.load();
console.log(config.targets);
console.log(config.tasks);
```

## Personalização Completa {#full-customization}

Todos os aspectos do carregamento de configuração são personalizáveis:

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

## Fontes de Configuração (Ordem de Prioridade) {#config-sources-priority-order}

1. **Perfil ativo** (por exemplo, `.myapp/environments/staging.yaml`)
2. **Substituições de ambiente** (`MYAPP_*` ou `XEC_*`)
3. **Arquivo selecionado pela variável de ambiente `CONFIG` prefixada**
4. **Configuração do projeto** (por exemplo, `.myapp/config.yaml`)
5. **Configuração global** (por exemplo, `/etc/myapp/config.yaml`)
6. **Padrões integrados e fornecidos pelo chamador**

Fontes de prioridade mais alta substituem as mais baixas. Objetos aninhados passam por mesclagem profunda (deep-merge). A descoberta do projeto carrega o primeiro arquivo de configuração correspondente, incluindo os nomes de arquivo na raiz quando nenhum candidato anterior existe.

## Interpolação de Variáveis {#variable-interpolation}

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

## Resolução de Segredos {#secret-resolution}

```yaml
# config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      password: "${secrets.ssh_password}"   # Resolved from the configured provider
```

Os provedores de segredos implementados são `local`, `env` e `git`. Um nome de provedor em uma
união de tipos não é uma implementação: Vault, AWS Secrets Manager e 1Password
não estão disponíveis por meio deste gerenciador. Não substitua um segredo ausente por
um valor vazio. Veja [armazenamento de segredos](./secrets.md).

Use `strict: true` com um `configFilePath` explícito para verificações de admissão. O
carregador não estrito da versão 0.13.0 pode ignorar YAML malformado e continuar com os padrões;
veja [validação](../configuration/advanced/validation.md).

## Salvando a Configuração {#saving-configuration}

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({ projectRoot: process.cwd() });
await manager.load();
manager.set('vars.app_name', 'myapp');
await manager.save();
await manager.save('/custom/path/config.yaml');
```
