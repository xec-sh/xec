---
title: "Canais e arquivos"
description: "Use PTYs tipados, streams SFTP e encaminhamento com propriedade explícita e limpeza delimitada."
slug: "/pt-br/docs/ssh/channels-and-files"
locale: "pt-br"
canonicalId: "ssh/channels-and-files"
canonicalSha256: "df41c98cd07f508a"
---

# Canais e arquivos {#channels-and-files}

Comandos, terminais interativos, transferências de arquivos e encaminhamento compartilham uma única
implementação de conexão SSH. Mantenha o tempo de vida do recurso dentro do callback que
detém sua propriedade, ou descarte explicitamente o manipulador retornado.

## Canais interativos {#interactive-channels}

`withShell` detém a propriedade de um PTY durante o tempo de vida do callback. Aguarde o fechamento do canal
remoto antes de retornar. O timeout da requisição limita a abertura; a aplicação
limita separadamente o uso do canal retornado:

```typescript
import { once } from 'node:events';
import { SSHClient } from '@xec-sh/ssh';

async function terminalProbe(ssh: SSHClient): Promise<void> {
  const signal = AbortSignal.timeout(10_000);
  await ssh.withShell(async channel => {
    channel.setWindow(40, 120, 0, 0);
    const closed = once(channel, 'close', { signal });
    channel.end('exit\n');
    await closed;
  }, { term: 'xterm-256color' }, { timeoutMs: 5_000, signal });
}
```

Use `requestShell` quando outro proprietário precisar do canal além de um callback.
O canal é um stream duplex tipado com operações de stdout, stderr, resize e sinal.
Enviar um sinal solicita uma ação remota; isso não comprova a entrega
nem o encerramento. Anexe ouvintes de erro e de término antes de gravar. Um sinal de requisição interrompe
a abertura; após a entrega do controle, o proprietário do canal deve gerenciar seu tempo de vida contínuo. No
exemplo, o mesmo sinal limita a espera pelo fechamento, e `withShell` destrói
o canal quando o callback é finalizado.

Para um exemplo completo de conexão e chave fixada em uma aplicação de terminal, consulte
[SSH interativo](../targets/ssh/interactive-shell.md).

## Streams SFTP {#sftp-streams}

Use composição de streams do Node para que erros de leitura, erros de escrita e contrapressão (backpressure) cheguem
ao mesmo proprietário:

```typescript
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { SSHClient } from '@xec-sh/ssh';

async function download(ssh: SSHClient, destination: string): Promise<void> {
  await ssh.withSFTP(async sftp => {
    await pipeline(
      sftp.createReadStream('/srv/export/data.csv'),
      createWriteStream(destination, { flags: 'wx', mode: 0o600 }),
    );
  }, {
    signal: AbortSignal.timeout(60_000),
    operationTimeoutMs: 15_000,
    maxPendingRequests: 32,
  });
}
```

O prazo limite (deadline) limita o tempo total; o limite de inatividade SFTP limita requisições
travadas. Contrapressão normal a jusante não conta como travamento de rede.
Um download interrompido pode deixar um arquivo local parcial. Para publicação, grave
um arquivo temporário pertencente à aplicação, verifique-o e só então execute a
operação de commit pretendida pela aplicação.

`requestSFTP` expõe a interface tipada de callback/stream quando a propriedade via callback é
inconveniente. O chamador deve encerrar ou destruir esse subsistema. O fechamento da sessão
finaliza operações pendentes; callbacks tardios não podem ressuscitar a propriedade.

Para arquivos pequenos, `sftp.readFile(path, options, callback)` coleta até 64 MiB
por padrão. Sua opção `maxBytes` aceita inteiros de 0 a 1 GiB e é verificada
antes de abrir o arquivo; uma violação de limite falha a leitura e fecha o manipulador
pertencente. O limite se aplica aos bytes recebidos, não ao tamanho de arquivo declarado pelo servidor.
Use streams para arquivos maiores. As contagens de workers de transferência e tamanhos de bloco são limitadas;
uma operação de manipulador que falhou não é repetida silenciosamente usando o caminho.

## Transferências de conveniência {#convenience-transfers}

```typescript
import { SSHClient } from '@xec-sh/ssh';

async function transferAssets(ssh: SSHClient): Promise<void> {
  await ssh.putFile('./dist/app.js', '/srv/assets/app.js');
  await ssh.getFile('./downloaded.log', '/srv/log/app.log');
  await ssh.putFiles([
    { local: './dist/index.html', remote: '/srv/assets/index.html' },
    { local: './dist/app.css', remote: '/srv/assets/app.css' },
  ], { concurrency: 2 });
}
```

Tanto `putFile` quanto `getFile` recebem o **caminho local primeiro**. Para controlar o
prazo limite de uma transferência individual ou os limites de admissão SFTP, chame-a dentro de
`withSFTP` e passe esse subsistema como terceiro argumento. O quarto argumento
contém opções de transferência, não as opções de ciclo de vida do subsistema. Transferências não
fornecem transações de implantação, verificação de conteúdo ou rollback. Uma confirmação de
escrita bem-sucedida não é garantia de durabilidade para o sistema de arquivos remoto.
Use a extensão `fsync` do SFTP suportada quando o servidor e a aplicação exigirem,
e inspecione seu resultado real.

Os métodos de transferência de diretório preservam diretórios vazios, não atravessam links simbólicos
ou arquivos especiais e rejeitam nomes de entrada remotos inseguros antes de concatenar caminhos.
A travessia tem como padrão profundidade máxima de 64 e 10.000 entradas, contando também entradas
filtradas; configure esses limites por meio das opções de diretório. Downloads preparam cada
arquivo em área privada antes da substituição, rejeitam destinos que já sejam links simbólicos e
verificam as identidades de diretório observadas. O destino deve pertencer exclusivamente
ao chamador durante a operação. APIs portáteis de sistema de arquivos não tornam isso
seguro contra substituição arbitrária e concorrente de ancestrais por outro gravador local;
o diretório inteiro não é uma transação atômica.
`mkdir` usa SFTP; ele não constrói um comando shell como fallback.

## Encaminhamento {#forwarding}

| API | Propriedade |
| --- | --- |
| `forwardOut` | Um canal TCP de saída, pertencente ao seu chamador |
| `forwardOutStreamLocal` | Um canal Unix-socket de saída |
| `forwardIn` / `forwardInStreamLocal` | Um listener remoto confirmado com `dispose()` e `closed` |
| `SSHConnectionPool.tunnel` | Um listener local e sua concessão de conexão |
| `SSHConnectionPool.reverseTunnel` | Uma conexão dedicada e propriedade de listener remoto |

Ambos os métodos StreamLocal exigem um peer compatível com OpenSSH. Com a verificação de
fornecedor padrão, o peer deve anunciar OpenSSH 5 ou posterior. O peer também deve
suportar encaminhamento de Unix-socket e permiti-lo na configuração do servidor.

Prefira a [API de tunelamento vinculada ao alvo do Core](../targets/ssh/tunneling.md) para
automação de comandos. Os métodos diretos de encaminhamento de um pool exigem uma
configuração de conexão explícita.

Requisições de listener remoto não têm ID de requisição de aplicação no FIFO de resposta
SSH. Perder uma confirmação de alocação invalida essa conexão e
relata um resultado desconhecido; ela não deve emitir silenciosamente uma segunda alocação.
Fechar um listener remoto aguarda confirmação de desvinculação (unbind). Uma desvinculação recusada ou com timeout
mantém a propriedade para reconciliação ou uma nova tentativa deliberada.

## Veja também {#see-also}

- [Conexões e falhas](./connections.md)
- [Confiança e criptografia](./security.md)
- [Operações de arquivo no Core](../core/execution-engine/features/file-operations.md)
