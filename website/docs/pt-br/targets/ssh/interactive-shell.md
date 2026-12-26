---
sidebar_position: 8
title: "Shells SSH interativos"
description: "Use a conexão SSHClient existente do Xec para PTYs interativos fixados com cancelamento e solicitações de shell limitadas."
slug: "/pt-br/docs/targets/ssh/interactive-shell"
locale: "pt-br"
canonicalId: "targets/ssh/interactive-shell"
canonicalSha256: "452cbfc9c8cd3203"
---

# Shells SSH interativos {#interactive-ssh-shells}

Importe a implementação SSH existente diretamente ao construir um terminal
interativo:

```typescript
import { SSHClient, sshHostFingerprint } from '@xec-sh/ssh';
```

Este pacote publicado na 0.13.0 é o dono do mesmo cliente e pool usados pelo
adaptador SSH do Core. Consulte [o guia da biblioteca](../../ssh/overview.md)
para ver seus limites públicos.

## Fixe o host antes de enviar credenciais {#pin-the-host-before-sending-credentials}

`SSHClient.probeHostKey({ host, port?, timeoutMs?, signal? })` observa uma
impressão digital de host SHA256 sem autenticar. O valor observado não é
confiável até ser comparado com uma fonte independente.
`sshHostFingerprint(rawPublicKey)` calcula a mesma impressão digital no formato
OpenSSH a partir de uma chave pública binária; uma linha de texto de chave
autorizada precisa primeiro ser decodificada de base64.

Forneça uma impressão digital previamente verificada para `connect`:

```typescript
import { SSHClient } from '@xec-sh/ssh';

const privateKey = process.env.SSH_PRIVATE_KEY;
const fingerprint = process.env.SSH_HOST_FINGERPRINT;
if (!privateKey || !fingerprint) throw new Error('Provide a private key and independently verified fingerprint');
const ssh = new SSHClient();
try {
  await ssh.connect({
    host: 'edge-1.example.com',
    username: 'operator',
    privateKey,
    expectedHostFingerprint: fingerprint,
    readyTimeout: 20_000,
    signal: AbortSignal.timeout(20_000),
  });
  const shell = await ssh.requestShell(
    { term: 'xterm-256color', cols: 100, rows: 30 },
    { timeoutMs: 15_000 },
  );
  shell.on('data', (bytes: Buffer) => process.stdout.write(bytes));
  shell.stderr.on('data', (bytes: Buffer) => process.stderr.write(bytes));
  shell.setWindow(40, 120, 0, 0); // rows, columns, pixel height, pixel width
  shell.write("printf 'connected\\n'\n");
  await new Promise<void>((resolve, reject) => {
    shell.once('close', () => resolve());
    shell.once('error', reject);
    shell.end('exit\n');
  });
} finally {
  ssh.dispose(true);
}
```

Exija ambos os valores de configuração antes de usar este exemplo. Sem uma
fixação, o cliente usa por padrão a verificação estrita de known-hosts. Não
atribua o resultado de `probeHostKey()` diretamente a uma fixação confiável sem
verificação independente.

Uma fixação incompatível falha antes da autenticação com `EHOSTKEY`.
`expectedHostFingerprint` não pode ser combinado com um `hostVerifier`
personalizado; ele aplica hash sobre a chave bruta. A opção legada `hostHash` é
rejeitada. Usuários existentes do adaptador podem manter `hostKeyChecking` e
`knownHostsPath`: a política de confiança participa da chave do pool e é
preservada na reconexão.

## Ciclo de vida e manipulação de bytes {#lifecycle-and-byte-handling}

`connect` aceita um sinal de aborto para a configuração da conexão.
`requestShell` aceita seu próprio `{ timeoutMs, signal }`; seu timeout padrão é
de 15 segundos. Um timeout, aborto ou conexão fechada rejeita a solicitação,
remove seus listeners e destrói um canal que chegue atrasado. Essas opções
limitam a configuração; o chamador é dono do tempo de vida de um shell já
estabelecido.

`dispose()` solicita desconexão graciosa e tem um fallback de um segundo.
`dispose(true)` destrói a conexão imediatamente. Sempre execute `dispose` quando
o proprietário sair ou perder autorização. Comandos interativos não devem ser
reexecutados automaticamente após uma falha de conexão.

Mantenha a saída do terminal como bytes até que chegue a um decodificador em
streaming ou emulador de terminal. Use a contrapressão do canal ao aceitar
entrada. Aplicações que expõem essa API remotamente também devem implementar
autorização, armazenamento de confiança de host, limites de sessão por
proprietário, limites de saída, timeouts de desconexão e auditoria. O serviço de
terminal do Omnitron é um desses consumidores; essas preocupações de plano de
controle não pertencem à implementação de transporte do Xec.
