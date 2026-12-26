---
title: "Adaptador SSH"
description: "A API SSH do Xec, suas regras de responsabilidade e links para guias de uso completos."
slug: "/pt-br/docs/core/execution-engine/adapters/ssh-adapter"
locale: "pt-br"
canonicalId: "core/execution-engine/adapters/ssh-adapter"
canonicalSha256: "ca5af09f43ea8d07"
---

# Adaptador SSH {#ssh-adapter}

Use um alvo SSH para comandos, transferência de arquivos e túneis. O adaptador é responsável pela composição de comandos, entrega de saída e resultados de execução; o pacote @xec-sh/ssh é responsável pela confiança no host, conexões em pool e ciclos de vida de canais. O limite publicado da versão 0.13.0 remove mecanismos duplicados de baixo nível do Core.

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'app.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote.cd('/srv/app').timeout('30s')`./check-health`;
await remote.uploadDirectory('./dist', '/srv/app/candidate', { concurrency: 4 });
await remote.downloadDirectory('/srv/app/reports', './reports', { operationTimeoutMs: 30_000 });
```

| API | Responsabilidade e resultado |
| --- | --- |
| `$.ssh(target)` | Contexto de alvo invocável; métodos de configuração preservam o alvo e os auxiliares SSH. |
| `uploadFile`, `downloadFile` | Transferência SFTP com cancelamento, limites de inatividade e uma concessão retida no pool. |
| `uploadDirectory`, `downloadDirectory` | Cópias concorrentes limitadas, incluindo arquivos ocultos e diretórios vazios; rejeitam transferências incompletas. |
| `tunnel`, `reverseTunnel` | Alvo explícito, confirmação de fechamento, promise `closed` e concessão de conexão retida. |
| `SSHClient` de `@xec-sh/ssh` | Cliente avançado para canais, SFTP, autenticação personalizada, subsistemas e encaminhamento. |
| `SSHAgent`, `SSHChannel`, `SFTPClient` | Contratos públicos do Xec; nenhuma dependência adicional de tipo de transporte. |

Um comando interrompido pode ter um resultado desconhecido. O Xec reporta essa condição e não o reexecuta automaticamente. Uma transferência pode deixar um destino parcial. Consulte [Confiabilidade e propriedade](../../../targets/ssh/reliability.md) antes de projetar a recuperação.

- [Visão geral do alvo](../../../targets/ssh/overview.md): comandos, operações de arquivo e eventos.
- [Configuração de conexão](../../../targets/ssh/connection-config.md): tempo de vida do pool e timeouts.
- [Autenticação](../../../targets/ssh/authentication.md): chaves, agentes e verificação de host.
- [Shells interativos](../../../targets/ssh/interactive-shell.md): PTY, redimensionamento e cancelamento.
- [Túneis](../../../targets/ssh/tunneling.md): encaminhamento local e reverso.
- [Operações em lote](../../../targets/ssh/batch-operations.md): múltiplos alvos e concorrência.
- [Segurança com sudo](../../../targets/ssh/sudo-security.md): escalonamento de privilégios e entrega de credenciais.
