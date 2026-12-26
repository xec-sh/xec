---
title: "Conexões e falhas"
description: "Gerencie concessões de conexões SSH, cancelamentos e resultados remotos sem reexecutar operações incertas."
slug: "/pt-br/docs/ssh/connections"
locale: "pt-br"
canonicalId: "ssh/connections"
canonicalSha256: "95d4e8940bfb879f"
---

# Conexões e falhas {#connections-and-failures}

Uma conexão bem-sucedida estabelece um transporte autenticado. Ela não torna
os comandos posteriores transacionais. Distinga falha de conexão, falha remota
explícita e uma resposta que nunca foi recebida.

## Propriedade da conexão {#connection-ownership}

Cada `SSHClient` detém um único transporte. Chamadas simultâneas a `connect` e a substituição de uma
conexão ativa são rejeitadas. Chame `dispose()` ao terminar; ele inicia o encerramento
local gracioso com limpeza forçada limitada. O descarte não prova que um processo
remoto parou.

Use um pool quando operações independentes devem reutilizar conexões autenticadas:

```typescript
import { SSHConnectionPool } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const pool = new SSHConnectionPool({ maxConnections: 4 });
try {
  const lease = await pool.acquire({
    host: 'build.example.net',
    username: 'builder',
    agent,
    hostKeyChecking: 'strict',
  }, { signal: AbortSignal.timeout(10_000) });
  try {
    const result = await lease.client.exec('uname -s');
    if (result.code !== 0) throw new Error('Remote inspection failed');
    process.stdout.write(result.stdout);
  } catch (error) {
    lease.markFailed();
    throw error;
  } finally {
    lease.release();
  }
} finally {
  await pool.dispose();
}
```

Uma concessão (*lease*) possui um método `release()` idempotente: chamá-lo duas vezes não pode liberar a
propriedade de outro tomador. A capacidade inclui conexões em estabelecimento. A aposentadoria
aguarda tomadores ativos; a limpeza por inatividade não interrompe o trabalho deles. Quando
toda a capacidade estiver ativa ou reservada e nenhuma conexão correspondente puder ser reutilizada,
`acquire` rejeita com `ENOBUFS`; ele não despeja concessões ativas nem espera em uma
fila global ilimitada. Um `pool.dispose()` explícito encerra as conexões e túneis
restantes do pool, portanto aguarde a conclusão das operações ativas antes de descartá-lo.

A identidade do pool cobre autenticação e política de confiança, incluindo identidade de callbacks,
algoritmos e bytes da chave privada. Girar um arquivo de chave, portanto, não permite emprestar uma
conexão autenticada com seu conteúdo antigo. Sockets fornecidos externamente são exclusivos.
Antes que uma conexão em cache seja emprestada novamente, o pool reverifica a política atual de
confiança do host. Operações ativas existentes não são revogadas retroativamente.

## Prazos limite e cancelamento {#deadlines-and-cancellation}

| Limite | Controle | Significado |
| --- | --- | --- |
| Conexão e verificação do host | `readyTimeout`, `signal` de conexão | Limita o estabelecimento e a espera por um verificador |
| Comando na fila ou em execução | `exec(..., { signal })` | Cancela a admissão ou o canal pertencente |
| Confirmação da requisição de comando | `channelOpenTimeoutMs` | Limita a aceitação da requisição pelo servidor |
| Requisição de shell, subsistema ou encaminhamento | `timeoutMs`, `signal` | Limita a abertura e trata respostas tardias com segurança |
| Atividade SFTP | `operationTimeoutMs` | Limita a inatividade; progresso renova o prazo |
| Admissão SFTP | `maxPendingRequests` | Limita requisições e streams pendentes |

Um prazo de confirmação não é um tempo limite de duração do comando. Use um
`AbortSignal` com o prazo limite desejado para o comando. O cancelamento antes do envio
do comando reporta `ABORT_ERR`. Após o envio, perder a evidência de conclusão reporta
`SSHOutcomeUnknownError`. Fechar o canal local não estabelece que uma
escrita ou processo remoto foi desfeito.

## Trate os resultados explicitamente {#handle-outcomes-explicitly}

```typescript
import { SSHClient, SSHOutcomeUnknownError, SSHOutputLimitError } from '@xec-sh/ssh';

async function inspectHost(ssh: SSHClient): Promise<string> {
  try {
    const result = await ssh.exec('uname -s', {
      signal: AbortSignal.timeout(10_000),
      maxBuffer: 64 * 1024,
    });
    if (result.code !== 0) throw new Error('Remote inspection failed');
    return result.stdout;
  } catch (error) {
    if (error instanceof SSHOutcomeUnknownError || error instanceof SSHOutputLimitError) {
      // Reconcile the operation with its application before deciding to retry.
      console.error('Remote completion is unconfirmed', { code: error.code });
    }
    throw error;
  }
}
```

`SSHError.code` é legível por máquina. `SSHOutcomeUnknownError` carrega
`outcome: 'unknown'` e preserva sua causa. `SSHOutputLimitError` também carrega
um resultado desconhecido, o stream e o limite de bytes, além de stdout/stderr parciais limitados.
Trate a saída parcial como dado da aplicação: ela pode conter segredos e não
pertence a diagnósticos irrestritos.

O pool pode repetir falhas de `ECONNRESET` e `EPIPE` no estabelecimento de conexão.
Seu padrão são três tentativas adicionais com atraso de um segundo; use
`autoReconnect`, `maxReconnectAttempts` e `reconnectDelay` para configurá-las.
Ele nunca reexecuta um comando já enviado. Rejeição de autenticação, rejeição de chave de host e
cancelamento não são falhas transitórias de autoridade para tentar novamente de forma automática.

## Limites de recursos {#resource-limits}

Por padrão, um cliente admite oito canais de comando simultâneos e no máximo 256
requisições em espera. Esses limites de admissão de comandos são fixos nesta versão;
outros tipos de canal também consomem a capacidade de sessão do servidor. A retenção de saída de comando
tem padrão de 10 MiB por stream. O prazo de abertura de requisição tem padrão
de 15 segundos; a inatividade SFTP tem padrão de 30 segundos, com no máximo 256 requisições
e streams pendentes por subsistema.
Use streaming com retenção desabilitada para saídas grandes e mantenha a contrapressão (*backpressure*)
do consumidor intacta.

Os padrões do pool são dez conexões, cinco minutos de tempo de vida ocioso e uma hora de
tempo de vida máximo. Essas são políticas de admissão e reuso, não prazos de processo remoto.
Tempo de vida zero desabilita essa expiração específica; ele não desabilita os
limites de capacidade.

## Veja também {#see-also}

- [Confiança e criptografia](./security.md)
- [Canais e arquivos](./channels-and-files.md)
- [Tratamento de erros do Core](../core/execution-engine/features/error-handling.md)
- [Confiabilidade do destino SSH](../targets/ssh/reliability.md)
