---
sidebar_position: 8
title: "Confiabilidade e propriedade no SSH"
description: "O Xec controla a política de conexão, operações limitadas e relato inequívoco de falhas."
slug: "/pt-br/docs/targets/ssh/reliability"
locale: "pt-br"
canonicalId: "targets/ssh/reliability"
canonicalSha256: "bc489996c07a4235"
---

# Confiabilidade e propriedade no SSH {#ssh-reliability-and-ownership}

Use `@xec-sh/core` para operações orientadas a alvos e `@xec-sh/ssh` quando uma aplicação precisar de canais interativos ou do cliente SFTP completo. Tipos públicos, adaptadores de autenticação e ciclos de vida de operações pertencem ao Xec. As aplicações importam o pacote SSH próprio e seus contratos; seu protocolo privado deriva do ssh2. Não é necessário nenhum executável SSH do sistema nem tipos de transporte separados. Esta página descreve a API publicada na versão 0.13.0.

## Comandos e resultados incertos {#commands-and-uncertain-outcomes}

Um comando bem-sucedido exige um status de saída ou sinal e entrega completa do canal. Um canal que fecha sem nenhum dos dois falha com `EXECUTION_OUTCOME_UNKNOWN`, `kind: 'outcome-unknown'` e `recoverable: false`. O mesmo se aplica quando a conexão ou confirmação é perdida após o envio do comando. Nem o adaptador nem `.retry()` repetem essa operação. Isso evita executar uma implantação ou alteração de banco de dados duas vezes apenas porque a resposta foi perdida.

O estabelecimento de conexão pode tentar novamente antes do envio. Uma recusa explícita de abertura de canal pode ser tentada novamente dentro de um orçamento limitado porque o comando não começou. Depois que a execução pode ter começado, a recuperação exige inspecionar seus efeitos ou usar um ID de operação no nível da aplicação e um recibo durável.

`SSHClient.exec` limita a saída retida a 10 MiB por stream por padrão. Configure `maxBuffer` ou use `collectStdout: false` / `collectStderr: false` com consumidores em streaming. A saída UTF-8 é decodificada após a montagem dos pacotes; entradas em `Buffer` mantêm seus bytes. `AbortSignal` cancela tanto trabalhos na fila quanto em execução. Ele não certifica que um processo remoto ou seus descendentes tenham terminado.

## Transferências gerenciadas de arquivos {#managed-file-transfers}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'storage.example.com', username: 'deploy', hostKeyChecking: 'strict' });
const controller = new AbortController();
await remote.downloadDirectory('/srv/assets', './assets', {
  signal: controller.signal,
  timeoutMs: 15_000,
  operationTimeoutMs: 30_000,
  maxPendingRequests: 64,
  concurrency: 4,
  validate: path => !path.endsWith('.tmp'),
});
```

As mesmas opções de requisição aplicam-se a `uploadFile`, `downloadFile` e `uploadDirectory`. `timeoutMs` limita a abertura do subsistema; `operationTimeoutMs` mede a inatividade da requisição. O progresso da transferência renova o prazo de inatividade. Cancelamento ou uma requisição travada fecha esse subsistema SFTP e finaliza todas as suas operações pendentes, sem fechar canais SSH não relacionados. Os streams respeitam a contrapressão (backpressure) do consumidor; um escritor ocioso aberto não sofre timeout apenas porque o chamador ainda não forneceu mais dados.

Os padrões são 15 segundos para abrir um subsistema, 30 segundos sem progresso da requisição e 256 requisições/streams pendentes por subsistema. Uma operação de arquivo retém a conexão do pool até a limpeza; o despejo do pool por ociosidade não pode interrompê-la. Um lote com falha interrompe o envio de novos trabalhos e drena os trabalhos já enviados antes de liberar seu subsistema. Transferências de diretórios de alto nível rejeitam em transferências incompletas em vez de tratar silenciosamente uma cópia parcial como sucesso.

Escritas interrompidas relatam um resultado desconhecido: bytes podem já existir no destino. Transferências não são substituições atômicas, snapshots, transações retomáveis ou replicação automática entre servidores. Verifique ou remova destinos parciais de acordo com a política da aplicação antes de tentar novamente. Arquivos ocultos e diretórios vazios são incluídos; links simbólicos e arquivos especiais não são copiados. Nomes de diretórios baixados que contêm separadores de caminho são rejeitados. O chamador ainda deve escolher um destino local confiável: esses utilitários não são um sandbox de sistema de arquivos e não protegem um diretório local modificado simultaneamente contra substituição por symlink.

## Conexões e ouvintes reversos {#connections-and-reverse-listeners}

`connectionPool.maxConnections` limita conexões prontas **e handshakes em andamento** (padrão 10). Comandos, transferências e túneis locais adquirem uma concessão (lease) antes que a conexão possa ser despejada. Na capacidade máxima, o Xec pode substituir uma conexão ociosa; se todos os espaços estiverem ocupados, a nova operação falha com `ENOBUFS`. Cancele ou conclua o trabalho, ou aumente explicitamente o limite. Desabilitar a reutilização ainda rastreia conexões, aplica o limite e as fecha após a última operação. `dispose()` é terminal e cancela handshakes pendentes; crie um novo adaptador para um novo ciclo de vida.

Os diagnósticos do pool contam conexões com concessões ativas como ativas e conexões sem concessão como ociosas. Keepalives do protocolo SSH verificam a vivacidade sem executar comandos no alvo. Conexões ociosas expiradas e seu estado de bloqueio por alvo são recuperados; a limpeza não pode desconectar uma fila de bloqueio ativa.

Um túnel reverso possui uma **conexão dedicada**, usando o mesmo alvo, credenciais, verificação de host e orçamento de conexão que outras operações. Isso isola requisições globais SSH incertas de comandos e transferências. `reverseTunnel({ remotePort: 0, localPort: 3000, timeoutMs: 15_000, signal })` aguarda uma porta confirmada pelo servidor. `timeoutMs` limita a confirmação de alocação após a autenticação; o `readyTimeout` da conexão limita a autenticação. O cancelamento aplica-se ao estabelecimento de conexão e à alocação, não a um túnel já retornado; feche esse túnel explicitamente.

`SSHClient.forwardIn(address, port, onConnection, request)` e `forwardInStreamLocal(path, onConnection, request)` usam o mesmo prazo padrão de confirmação de 15 segundos. Uma recusa explícita do servidor deixa a conexão de baixo nível reutilizável. Um timeout, desconexão ou cancelamento após o envio relata `SSH_OUTCOME_UNKNOWN` (mapeado para `EXECUTION_OUTCOME_UNKNOWN` pelo Core) e invalida essa conexão, pois o ouvinte pode já existir remotamente e respostas globais SSH não possuem IDs de requisição. Uma resposta tardia não pode reativar o ouvinte. Chamadores de baixo nível que compartilham um cliente devem considerar essa falha em toda a conexão; use um cliente dedicado para ouvintes reversos.

Um `close()` bem-sucedido aguarda a confirmação de desvinculação (unbind). Se a desvinculação for recusada ou expirar, o identificador permanece sob posse e o fechamento pode ser tentado novamente. `closed` também é resolvido quando o transporte desaparece; isso libera a **posse local**, não sendo prova de limpeza remota imediata durante uma partição de rede. Não repita cegamente uma alocação com resultado desconhecido.

## Clientes interativos e avançados {#interactive-and-advanced-clients}

```typescript
import { SSHClient, type SFTPClient, type SSHChannel } from '@xec-sh/ssh';

const ssh = await new SSHClient().connect({
  host: 'storage.example.com', username: 'deploy',
  agent: process.env['SSH_AUTH_SOCK'], hostKeyChecking: 'strict',
});
try {
  ssh.connection?.once('close', () => console.error('SSH connection closed'));
  await ssh.withSFTP(async (sftp: SFTPClient) => {
    await new Promise<void>((resolve, reject) => sftp.stat('/srv/assets', error => error ? reject(error) : resolve()));
  }, { operationTimeoutMs: 10_000 });
  await ssh.withShell(async (channel: SSHChannel) => {
    channel.setWindow(40, 120, 0, 0);
    await new Promise<void>((resolve, reject) => {
      channel.once('close', () => resolve()); channel.once('error', reject);
      channel.end('exit\n');
    });
  }, { term: 'xterm-256color' });
} finally { ssh.dispose(); }
```

O cliente fornece shell, exec, subsistema, encaminhamento TCP e de socket Unix, encaminhamento reverso, streams/handles/metadados/extensões SFTP, autenticação keyboard-interactive, fixação de chaves de host (host-key pins) e agentes personalizados. Importe `SSHAgent` para implementar um assinante respaldado por hardware ou controlado pela aplicação; o Xec o adapta ao seu transporte. `connection` expõe apenas eventos de ciclo de vida. Substitua chamadas diretas de transporte por `requestSubsystem`, `setNoDelay`, `denyNewSessions`, `requestSFTP`, métodos de encaminhamento ou de comando. Descarte um cliente existente antes de conectá-lo a outro host. Chamadas diretas a `SSHAdapter.tunnel` e `reverseTunnel` exigem um argumento de alvo explícito; use `$.ssh(target).tunnel(...)` para vinculação automática de alvo. Executar um comando previamente não seleciona mais um destino de encaminhamento.

Use `stat` para distinguir um arquivo ausente de um erro de conexão. O callback de compatibilidade `exists` também fornece um erro opcional como seu segundo argumento. Um booleano negativo por si só não pode estabelecer que um arquivo está ausente.

## Um contrato de conexão {#one-connection-contract}

`$.ssh(...)`, alvos `SSHAdapter` e `SSHClient.connect(...)` compartilham `SSHConnectionConfig` do Xec. Sockets de agente e objetos `SSHAgent` simples, manipuladores keyboard-interactive, impressões digitais (fingerprints) explícitas de host, algoritmos e cancelamento de handshake não exigem importações da biblioteca de transporte. Os padrões do adaptador fornecem uma política comum; opções definidas no alvo os sobrescrevem.

```typescript
import { $ } from '@xec-sh/core';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const host = $.ssh({
  host: 'build.example.net',
  username: 'builder',
  agent,
  expectedHostFingerprint: 'SHA256:replace-with-an-independently-verified-pin',
  readyTimeout: 10_000,
});
await host`uname -s`;
```

As identidades do pool abrangem a política efetiva de conexão, incluindo identidade de agente/callback e restrições de algoritmos. Arquivos de chave são lidos antes da aquisição, portanto bytes de chave rotacionados não podem reutilizar a conexão anterior. Sockets fornecidos permanecem exclusivos. Um empréstimo cancelado não pode adquirir um socket já autenticado. Timeouts de comando cancelam seu canal; falhas repetidas aposentam uma conexão depois que seus usuários restantes terminam. A confiança atual do host é revalidada antes de cada reutilização; revogar um agente ou autoridade não interrompe retroativamente operações ativas. Descarte essas sessões de acordo com a política da aplicação.

## Transporte próprio e artefatos de lançamento {#transport-patches-and-release-artifacts}

O protocolo e o ciclo de vida de baixo nível pertencem a @xec-sh/ssh. O Core delega a esse pacote; patches de dependência apenas na raiz, empacotamento de transporte e cópias especiais de pré-empacotamento foram removidos. Consulte [a comparação](../../ssh/comparison.md) para proveniência do código-fonte, correções específicas e alterações intencionais de compatibilidade.

O portão de lançamento (release gate) de SSH instala os arquivos exatos de Core e SSH aceitos para publicação e verifica sua API pública, declarações estritas e comportamento diante de pares hostis. Em um checkout de desenvolvimento, o mesmo comando pode empacotar as builds existentes uma vez. A preparação de lançamento fornece seus arquivos já empacotados; a aceitação não os recompila nem reempacota. Verificações de rede sintéticas usam loopback e prazos externos, sem Docker nem credenciais funcionais de aplicação.

## Verificação e limites {#verification-and-limits}

Testes nativos de protocolo exercitam criptografia, chaves, enquadramento de agente, troca de chaves (rekeying), crédito de canal e confirmações SFTP. Testes de ciclo de vida cobrem callbacks ausentes, cancelamento, respostas perdidas, filas limitadas e caminhos do sistema de arquivos. Fixtures de interoperabilidade OpenSSH são uma suíte separada; uma fixture obrigatória indisponível é uma falha de configuração, não um teste aprovado.

Essas são verificações específicas de cenário, não uma afirmação de que todos os possíveis defeitos de protocolo foram eliminados. A publicação e a ativação em frota possuem limites separados de evidência e autorização.

## Veja também {#see-also}

- [Biblioteca SSH](../../ssh/overview.md)
- [Confiança e criptografia](../../ssh/security.md)
- [Comparação com ssh2](../../ssh/comparison.md)
