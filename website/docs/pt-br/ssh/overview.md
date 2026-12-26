---
title: "Biblioteca SSH"
description: "Use @xec-sh/ssh para conexões tipadas, canais, SFTP e encaminhamento, independentemente da execução de comandos do Xec."
slug: "/pt-br/docs/ssh/overview"
locale: "pt-br"
canonicalId: "ssh/overview"
canonicalSha256: "0acf72fb7148b98e"
---

# Biblioteca SSH {#ssh-library}

`@xec-sh/ssh` é a camada de conexão e protocolo usada pelo Xec Core. Use-a ao
construir um terminal, gerenciador de arquivos, serviço de transferência ou outra
aplicação que precise controlar canais SSH diretamente. Use
[alvos SSH](../targets/ssh/overview.md) para automação de comandos: o Core
adiciona escape de argumentos, diretórios de trabalho, variáveis de ambiente,
política de sudo e resultados comuns de execução.

**Disponibilidade:** `@xec-sh/ssh` é publicado a partir do Xec 0.13.0. Fixe essa
versão ou posterior ao usar este guia. O Xec 0.12.0 não contém o pacote SSH.

## Comece com uma conexão {#start-with-one-connection}

O exemplo a seguir usa um agente cujo socket já está configurado. Provisione
primeiro uma chave de servidor verificada de forma independente em
`~/.ssh/known_hosts`.

```typescript
import { SSHClient } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const ssh = await new SSHClient().connect({
  host: 'build.example.net',
  username: 'builder',
  agent,
  hostKeyChecking: 'strict',
  readyTimeout: 10_000,
});

try {
  const result = await ssh.exec('uname -s', {
    signal: AbortSignal.timeout(10_000),
    maxBuffer: 64 * 1024,
  });
  if (result.code !== 0) throw new Error('The remote command did not exit successfully');
  process.stdout.write(result.stdout);
} finally {
  ssh.dispose();
}
```

`exec` aceita uma string de comando completa interpretada pelo servidor remoto.
Ele não escapa texto arbitrário inserido nessa string. Prefira as tagged
templates do Core para argumentos dinâmicos. A saída retornada preserva espaços
em branco. Uma saída remota diferente de zero é um resultado; a perda da
confirmação de conclusão rejeita com um erro explícito de desfecho desconhecido.

## Escolha a API responsável {#choose-the-owning-api}

| Necessidade | Ponto de entrada público |
| --- | --- |
| Executar comandos com argumentos com aspas/escape e resultados comuns | `$` de `@xec-sh/core` |
| Controlar uma conexão e seus canais | `SSHClient` de `@xec-sh/ssh` |
| Compartilhar conexões autenticadas com capacidade limitada | `SSHConnectionPool` |
| Verificar chaves sem conectar | `SSHKeyValidator` |
| Inspecionar ou manter confiança explícita de host | `KnownHostsVerifier` e `sshHostFingerprint` |
| Implementar assinatura controlada pela aplicação | `SSHAgent` |
| Orquestrar implantação e fluxos recuperáveis | `@xec-sh/ops` |

O pacote é responsável por autenticação, confiança de host, multiplexação,
limites de canal, SFTP, encaminhamento e limpeza de transporte. O Core consome
essa implementação em vez de manter um segundo pool ou wrapper de protocolo.
Os internos do protocolo não possuem exportação pública de pacote.

## Contrato de runtime {#runtime-contract}

O piso do Node.js é 20.19.0. A implementação usa ESM e APIs padrão
`node:crypto`, `node:net`, `node:fs` e `node:stream`. Ela não contém addon em
C++, dependência de NAN, criptografia WASM ou compilação em tempo de
instalação.

Bun e Deno usam suas APIs de compatibilidade com Node e exigem qualificação de
interoperabilidade para o lançamento que está sendo consumido. A disponibilidade
de algoritmos é detectada a partir das capacidades reais do runtime, não
inferida de um número de versão. Uma capacidade ausente remove esse algoritmo da
negociação; ela não seleciona um substituto mais fraco.

Esta é uma biblioteca cliente. Ela não expõe um servidor SSH, não reproduz o
interpretador de arquivos de configuração do OpenSSH nem implementa um
transporte SSH para navegador. Testes da implementação privada não constituem
certificação para todos os sistemas operacionais ou servidores.

## Veja também {#see-also}

- [Conexões e falhas](./connections.md)
- [Canais e arquivos](./channels-and-files.md)
- [Confiança e criptografia](./security.md)
- [Comparação e migração a partir do ssh2](./comparison.md)
