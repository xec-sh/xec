---
sidebar_position: 9
sidebar_label: "Segredos"
title: "Gerenciamento de Segredos"
description: "Armazenamento criptografado de segredos e a API SecretManager"
slug: "/pt-br/docs/ops/secrets"
locale: "pt-br"
canonicalId: "ops/secrets"
canonicalSha256: "f8bbb6b5d9a98f8c"
---

# Gerenciamento de Segredos {#secret-management}

Armazenamento criptografado de segredos com múltiplos backends de provedores.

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

## Provedores {#providers}

| Provedor | Descrição |
|----------|-------------|
| `local` | Armazenamento em arquivo criptografado (AES-256-GCM) |
| `env` | Variáveis de ambiente |
| `dotenv` | Arquivo .env |
| `vault` | HashiCorp Vault |
| `aws-secrets` | AWS Secrets Manager |
| `1password` | 1Password |

## Configuração {#configuration}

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

## Em arquivos de configuração {#in-config-files}

Referencie segredos na configuração YAML:

```yaml
targets:
  production:
    type: ssh
    host: prod.example.com
    password: "${secret:ssh_password}"
```

A sintaxe `${secret:name}` é resolvida pelo `VariableInterpolator` durante o carregamento da configuração.

## Criptografia {#encryption}

O provedor `local` criptografa com **AES-256-GCM**, derivando a chave com
**scrypt** a partir de um salt aleatório por segredo. Os arquivos são gravados apenas para o proprietário
(`0600`) em um diretório apenas para o proprietário (`0700`).

### Do que a chave é feita e o que isso protege {#what-the-key-is-made-of-and-what-that-protects}

Por padrão, o material da chave é um identificador da máquina — o UUID de hardware no
macOS, `/etc/machine-id` no Linux. Isso é suficiente para tornar o arquivo armazenado
inútil em outro lugar: um backup, uma pasta sincronizada, um repositório no qual ele nunca
deveria ter entrado, um disco roubado.

Isso **não** é uma defesa contra alguém que já consegue ler o arquivo
nessa máquina. O identificador não é um segredo — `/etc/machine-id` é
legível por qualquer usuário — portanto, qualquer pessoa com o texto cifrado *e* acesso local possui ambas
as metades. As permissões do arquivo são o que a impede, e a criptografia é a segunda
camada por trás disso.

Adicione uma senha (passphrase) quando precisar que a chave dependa de algo que a máquina
não armazena:

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({
  type: 'local',
  config: { dir: '/var/secrets/myapp', passphrase: process.env.XEC_SECRETS_PASSPHRASE },
});
```

A senha é combinada com o identificador da máquina, portanto ambos são necessários
para descriptografar. `changePassphrase()` recriptografa todos os segredos; ele grava todos
eles ou nenhum, de modo que uma senha incorreta no meio do caminho não deixe o armazenamento
dividido entre duas chaves.

Para segredos que precisam sobreviver à perda da máquina, ou ser compartilhados por mais de
uma pessoa, use um provedor criado para isso — `vault`, `aws-secrets` ou
`1password`.
