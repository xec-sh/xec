---
sidebar_position: 1
title: "Visão Geral do Target SSH"
description: "Execução remota de comandos via SSH com pool de conexões, sudo e tunelamento"
slug: "/pt-br/docs/targets/ssh/overview"
locale: "pt-br"
canonicalId: "targets/ssh/overview"
canonicalSha256: "cb68d800bb592637"
---

# Visão Geral do Target SSH {#ssh-target-overview}

## Visão Geral {#overview}

Targets SSH executam comandos em hosts remotos por meio do pool de conexões, verificação de host, ciclo de vida de comandos, SFTP e APIs de encaminhamento do Xec. O adaptador publicado na versão 0.13.0 delega conexões e tempos de vida do protocolo para [a biblioteca SSH](../../ssh/overview.md). Uma falha de conexão antes do despacho pode ser repetida; uma resposta de comando perdida não pode ser repetida com segurança. Consulte [Confiabilidade e propriedade em SSH](./reliability.md).

```typescript
import { $ } from '@xec-sh/core';
import path from 'node:path';
import os from 'node:os';

// Shorthand: user@host[:port] — omitted user defaults to the local OS user
await $.ssh('deploy@web-1')`systemctl status nginx`;

// Object form — username is required here
await $.ssh({ host: 'web-1', username: 'deploy', privateKeyPath: path.join(os.homedir(), '.ssh/id_ed25519') })`uptime`;
```

## Configuração de Targets {#target-configuration}

Targets definidos em `.xec/config.yaml` são resolvidos pela CLI (`xec on`, `xec in`, `$target` em scripts) exatamente nestes campos — qualquer outra coisa no YAML de um target não é repassada para a conexão:

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      port: 22                    # optional, default 22
      privateKey: ~/.ssh/id_ed25519
      passphrase: ${SSH_KEY_PASSPHRASE}
      hostKeyChecking: strict     # strict (default) | accept-new | off
      knownHostsPath: ~/.ssh/known_hosts
      env:
        NODE_ENV: production
```

```bash
xec on hosts.production "systemctl status nginx"
xec on "hosts.web-*" "uptime" --parallel
```

Pool de conexões, sudo e concorrência de SFTP não são configurações YAML por target — são configurações do adaptador em nível de processo. Consulte [Configuração de Conexão](./connection-config.md).

## Execução de Comandos {#command-execution}

`$.ssh(target)` retorna um contexto invocável. Chamá-lo com uma template literal executa via SSH; encadeie métodos antes da chamada para configurar o comando:

```typescript
const web = $.ssh('deploy@web-1');

await web`ls -la`;
await web.env({ NODE_ENV: 'production' })`npm run build`;
await web.cd('/app')`git pull`;
await web.timeout(60_000)`./long-script.sh`;

// sudo prepends `sudo` to the command — do not write `sudo` yourself
await web`sudo systemctl restart nginx`.nothrow(); // fails without NOPASSWD; see sudo-security.md
```

Cada um deles retorna um novo contexto, portanto eles se compõem: `$.ssh(target).cd('/app').timeout('30s')`. Um timeout aceita milissegundos ou uma string de duração.

Contextos de target compartilham execução marcada de comandos e configuração fluente de comandos. Aceite a função de comando quando uma etapa precisar apenas executar um comando:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

const restart = (target: CallableExecutionEngine['run'], service: string) =>
  target`systemctl restart ${service}`;

await restart($.ssh('deploy@web-1'), 'api');
await restart($.docker('api'), 'nginx');
```

Além disso, um contexto SSH adiciona o que apenas o SSH pode oferecer: `.tunnel()`, `.reverseTunnel()`, `.uploadFile()`, `.downloadFile()`, `.uploadDirectory()` e `.downloadDirectory()`. Esses métodos sobrevivem a `.with()`, portanto configurar um target não faz você perder o motivo pelo qual o escolheu.

### Streaming {#streaming}

O objeto retornado ao chamar o contexto é uma `ProcessPromise` normal:

```typescript
await $.ssh('deploy@web-1')`tail -f /var/log/app.log`.stdout(process.stdout);

for await (const line of $.ssh('deploy@web-1')`cat large-file.txt`) {
  console.log(line);
}

// Pipe between two hosts
await $.ssh('deploy@host1')`cat data.csv`
  .pipe($.ssh('deploy@host2')`import-data`);
```

## Transferência de Arquivos {#file-transfer}

Operações SFTP são métodos no contexto SSH, não um cliente separado:

```typescript
const web = $.ssh('deploy@web-1');

await web.uploadFile('./dist/app.js', '/var/www/app.js');
await web.downloadFile('/var/log/app.log', './app.log');
await web.uploadDirectory('./dist', '/var/www/html');
await web.downloadDirectory('/var/log/app', './logs');
```

Transferências de diretório preservam diretórios vazios e incluem arquivos ocultos, a menos que um callback `validate` os exclua. Links simbólicos e arquivos especiais não são percorridos nem copiados. O SFTP pode ser desabilitado no adaptador inteiro (`sftp: { enabled: false }`); consulte [Configuração de Conexão](./connection-config.md).

## Sudo {#sudo}

```typescript
await $.ssh({
  host: 'web-1',
  username: 'deploy',
  sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' }
})`apt-get update`;
```

Definir `sudo.enabled` envolve todo o comando em `sudo` (ou `sudo -u <user>`) — o comando que você escreve não deve começar com `sudo`. Consulte [Manipulação Segura de Senha do Sudo](./sudo-security.md) para os métodos de senha e suas reais propriedades de segurança.

## Encaminhamento de Portas {#port-forwarding}

```typescript
const tunnel = await $.ssh('deploy@bastion').tunnel({
  localPort: 5432,
  remoteHost: 'db.internal',
  remotePort: 5432,
});
// localhost:5432 now reaches db.internal:5432 through bastion
await tunnel.close();
```

Não há encaminhamento dinâmico (SOCKS) nem encadeamento de jump-host — consulte [Tunelamento](./tunneling.md) para ver o que os dois tipos de túnel suportados realmente fazem.

## Tratamento de Erros {#error-handling}

```typescript
import { ConnectionError, TimeoutError, CommandError } from '@xec-sh/core';

try {
  await $.ssh('deploy@web-1')`command`;
} catch (error) {
  if (error instanceof ConnectionError) {
    console.error(`Could not reach ${error.host}:`, error.originalError.message);
  } else if (error instanceof TimeoutError) {
    console.error(`Timed out after ${error.timeout}ms`);
  } else if (error instanceof CommandError) {
    console.error(`Exit ${error.exitCode}:`, error.stderr);
  }
}
```

Todo erro lançado pelo adaptador estende `ExecutionError`, que carrega um `.kind` estável (`'connection-lost' | 'connection-refused' | 'timeout' | 'authentication' | 'host-key-mismatch' | 'command-failed' | ...`) e um getter `.recoverable` — ramifique por `.kind`, não por `.message`, que muda entre versões. `error.code` é uma string fixa como `'CONNECTION_FAILED'`, não um errno do SO; o errno (`ECONNREFUSED`, etc.) está em `error.originalError` para `ConnectionError`.

Um comando cuja conclusão não pode ser confirmada falha com `kind: 'outcome-unknown'` e `recoverable: false`. O Xec não o repete, inclusive via `.retry()`. Verifique o efeito remoto antes de uma nova tentativa explícita. Cancelamento e fechamento de canal não provam o encerramento de processos remotos desanexados.

## Eventos {#events}

```typescript
$.on('ssh:connect', ({ host, port }) => console.log(`connected to ${host}:${port}`));
$.on('ssh:reconnect', ({ host, attempts }) => console.log(`reconnecting to ${host}, attempt ${attempts}`));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
```

Outros eventos reais: `ssh:disconnect`, `ssh:execute`, `ssh:key-validated`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed`, além dos eventos agnósticos ao adaptador `connection:open` / `connection:close`.

## Terminais interativos {#interactive-terminals}

Use a classe `SSHClient` existente por meio de `@xec-sh/ssh` para [shells PTY interativos](./interactive-shell.md), fixação de host verificada de forma independente, preparação cancelável e requisições de shell limitadas.

## Documentação Relacionada {#related-documentation}

- [Autenticação](./authentication.md) - autenticação por senha e chave privada, verificação de chave de host
- [Configuração de Conexão](./connection-config.md) - pooling, timeouts e configurações em nível de adaptador
- [Tunelamento](./tunneling.md) - encaminhamento de portas local e reverso
- [Operações em Lote](./batch-operations.md) - executando comandos em múltiplos hosts
- [Manipulação Segura de Senha do Sudo](./sudo-security.md) - métodos de entrega de senha do sudo
- [API do Adaptador SSH](../../core/execution-engine/adapters/ssh-adapter.md) - referência da API
