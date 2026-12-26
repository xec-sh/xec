---
sidebar_position: 2
title: "Autenticação SSH"
description: "Configure chaves, agentes, senhas e confiança estrita de host através do contrato compartilhado de conexão SSH do Xec."
slug: "/pt-br/docs/targets/ssh/authentication"
locale: "pt-br"
canonicalId: "targets/ssh/authentication"
canonicalSha256: "58ff14a24982d742"
---

# Autenticação SSH {#ssh-authentication}

## Visão geral {#overview}

A API publicada 0.13.0 do Xec usa um único `SSHConnectionConfig` de `@xec-sh/ssh`.
O Core aceita essa política de conexão em `$.ssh(...)`. A autenticação pode usar
conteúdo ou caminho de chave privada, senha, agente ou um manipulador
keyboard-interactive. A autenticação de host é um requisito separado e adota por padrão a
verificação estrita de hosts conhecidos.

## Autenticação por chave privada {#private-key-authentication}

`privateKey` contém a chave, enquanto `privateKeyPath` nomeia um arquivo. Forneça um
desses campos, não ambos. As APIs de sistema de arquivos não expandem `~`; construa um caminho
absoluto relativo ao diretório home:

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
    passphrase: process.env.SSH_KEY_PASSPHRASE,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

Contêineres OpenSSH e chaves PEM não criptografadas usam o mesmo decodificador para validação
e autenticação. PEM/PKCS8 criptografado é rejeitado antes do parsing nativo; use
uma chave OpenSSH criptografada limitada ou um agente SSH em seu lugar. Os algoritmos suportados e os limites de tamanho/trabalho estão documentados em
[confiança e criptografia](../../ssh/security.md#keys-and-signing). Chaves PuTTY PPK e
chaves DSA legadas são rejeitadas.

### Validando uma chave antes do uso {#validating-a-key-before-use}

Use o pacote SSH quando um formulário de configurações ou ferramenta de provisionamento precisar de uma verificação
antes de conectar. A validação não autentica um host nem autoriza o uso de
uma chave.

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { SSHKeyValidator } from '@xec-sh/ssh';

const keyPath = join(homedir(), '.ssh', 'id_ed25519');
const result = await SSHKeyValidator.validateKeyFile(keyPath);
if (!result.isValid) throw new Error(result.issues.join('; '));

const access = await SSHKeyValidator.checkKeyFilePermissions(keyPath);
if (!access.isSecure) throw new Error(access.issues.join('; '));
```

`validatePrivateKey` e `validatePublicKey` são assíncronos e decodificam material
de chave real. `validateSSHOptions` verifica as entradas de conexão e a presença de
um método explícito de autenticação. A autenticação faz o parse da chave uma vez; o pool
não faz o parse novamente de forma separada antes de entregá-la ao transporte.

A verificação de permissões é independente da validação criptográfica. Verificações POSIX
rejeitam acesso de grupo/outros e exigem um arquivo regular legível pelo proprietário. A proteção
de ACL do Windows precisa de uma verificação apropriada para a plataforma e é relatada como não suportada
pelo auxiliar POSIX.

## Autenticação por senha {#password-authentication}

Exija a credencial antes de construir o alvo e mantenha-a fora dos
argumentos de comando e diagnósticos:

```typescript
import { $ } from '@xec-sh/core';

const password = process.env.SSH_PASSWORD;
if (!password) throw new Error('Provide SSH_PASSWORD through the credential provider');
try {
  await $.ssh({
    host: 'build.example.net',
    username: 'builder',
    password,
    hostKeyChecking: 'strict',
  })`uname -s`;
} finally {
  await $.dispose();
}
```

Para um agente, forneça o caminho de seu socket ou uma implementação tipada de `SSHAgent`.
Encaminhar um agente concede ao lado remoto acesso à sua capacidade de assinatura;
habilite `agentForward` apenas para um alvo pretendido. `authHandler` controla uma
sequência explícita de autenticação; `tryKeyboard` e `onKeyboardInteractive`
lidam com desafios interativos.

## Verificação de chave de host {#host-key-verification}

| Configuração | Efeito |
| --- | --- |
| `hostKeyChecking: 'strict'` | Padrão: recusa uma chave desconhecida, alterada ou revogada |
| `hostKeyChecking: 'accept-new'` | Registra explicitamente uma chave desconhecida; recusa alterações e revogação |
| `hostKeyChecking: 'off'` | Desabilita explicitamente a autenticação de host |
| `expectedHostFingerprint` | Exige uma impressão digital SHA256 verificada de forma independente |
| `hostVerifier` | Aplica um verificador booleano/Promise de chave bruta fornecido pela aplicação |

Defina `knownHostsPath` para um arquivo de confiança explícito; caso contrário, o cliente usa
`~/.ssh/known_hosts`. Não combine um pin e um verificador personalizado. A opção legada
`hostHash` é rejeitada. Restrições de algoritmo são suportadas, mas não podem
habilitar algoritmos que o runtime ou a política do pacote não suportam.

Uma rejeição de autenticação ou de chave de host não é repetida automaticamente. Uma chave nova
observada através de `probeHostKey` continua não confiável até ser verificada de forma
independente. Para recuperação de escrita no primeiro uso e comportamento de revogação, consulte
[confiança de host](../../ssh/security.md#host-trust).

## Melhores práticas de segurança {#security-best-practices}

Provisione a confiança de host antes de conexões de produção. Mantenha chaves privadas e
senhas em um provedor de credenciais apropriado. Prefira um agente ou chave com a
autoridade mínima necessária. Evite encaminhar um agente quando a operação remota
puder usar uma credencial dedicada.

A rotação de chaves altera a identidade de autenticação do pool. A confiança de host é verificada novamente
antes que uma conexão em cache seja emprestada outra vez, mas sessões ativas não são revogadas
remotamente por uma edição de arquivo. Encerre essas sessões de acordo com a política de
autorização da aplicação.

Login SSH e sudo são limites distintos: a entrega de credenciais sudo é descrita
em [segurança do sudo](./sudo-security.md).

## Documentação relacionada {#related-documentation}

- [Biblioteca SSH](../../ssh/overview.md)
- [Configuração de conexão](./connection-config.md)
- [Shells interativos e pins de host](./interactive-shell.md)
- [Confiança e criptografia](../../ssh/security.md)
