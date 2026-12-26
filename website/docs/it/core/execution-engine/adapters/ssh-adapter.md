---
title: "Adapter SSH"
description: "L'API SSH di Xec, le regole di ownership e i collegamenti alle guide complete d'uso."
slug: "/it/docs/core/execution-engine/adapters/ssh-adapter"
locale: "it"
canonicalId: "core/execution-engine/adapters/ssh-adapter"
canonicalSha256: "ca5af09f43ea8d07"
---

# Adapter SSH {#ssh-adapter}

Usa un target SSH per comandi, trasferimenti di file e tunnel. L'adapter gestisce la composizione dei comandi, la consegna dell'output e i risultati dell'esecuzione; `@xec-sh/ssh` gestisce la verifica dell'host, le connessioni in pool e il ciclo di vita dei canali. La versione pubblicata 0.13.0 rimuove i meccanismi duplicati di basso livello da Core.

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'app.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote.cd('/srv/app').timeout('30s')`./check-health`;
await remote.uploadDirectory('./dist', '/srv/app/candidate', { concurrency: 4 });
await remote.downloadDirectory('/srv/app/reports', './reports', { operationTimeoutMs: 30_000 });
```

| API | Ownership e risultato |
| --- | --- |
| `$.ssh(target)` | Contesto target invocabile; i metodi di configurazione preservano il target e gli helper SSH. |
| `uploadFile`, `downloadFile` | Trasferimento SFTP con cancellazione, limiti di inattività e un lease mantenuto sul pool. |
| `uploadDirectory`, `downloadDirectory` | Copie concorrenti limitate, inclusi file nascosti e directory vuote; rifiutano i trasferimenti incompleti. |
| `tunnel`, `reverseTunnel` | Target esplicito, conferma di chiusura, promise `closed` e lease di connessione mantenuto. |
| `SSHClient` da `@xec-sh/ssh` | Client avanzato per canali, SFTP, autenticazione personalizzata, sottosistemi e inoltro. |
| `SSHAgent`, `SSHChannel`, `SFTPClient` | Contratti pubblici di Xec; nessuna dipendenza aggiuntiva sui tipi di trasporto. |

Un comando interrotto può avere un esito sconosciuto. Xec segnala questa condizione e non lo riesegue automaticamente. Un trasferimento può lasciare una destinazione parziale. Consulta [Affidabilità e ownership](../../../targets/ssh/reliability.md) prima di progettare il ripristino.

- [Panoramica del target](../../../targets/ssh/overview.md): comandi, operazioni sui file ed eventi.
- [Configurazione della connessione](../../../targets/ssh/connection-config.md): durata del pool e timeout.
- [Autenticazione](../../../targets/ssh/authentication.md): chiavi, agenti e verifica dell'host.
- [Shell interattive](../../../targets/ssh/interactive-shell.md): PTY, ridimensionamento e cancellazione.
- [Tunnel](../../../targets/ssh/tunneling.md): inoltro locale e inverso.
- [Operazioni batch](../../../targets/ssh/batch-operations.md): target multipli e concorrenza.
- [Sicurezza sudo](../../../targets/ssh/sudo-security.md): escalation dei privilegi e consegna delle credenziali.
