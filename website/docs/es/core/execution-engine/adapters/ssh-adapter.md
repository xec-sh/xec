---
title: "Adaptador SSH"
description: "La API SSH de Xec, sus reglas de propiedad y enlaces a guías completas de uso."
slug: "/es/docs/core/execution-engine/adapters/ssh-adapter"
locale: "es"
canonicalId: "core/execution-engine/adapters/ssh-adapter"
canonicalSha256: "ca5af09f43ea8d07"
---

# Adaptador SSH {#ssh-adapter}

Utilice un destino SSH para comandos, transferencia de archivos y túneles. El adaptador se encarga de la composición de comandos, la entrega de la salida y los resultados de ejecución; @xec-sh/ssh se encarga de la confianza del host, las conexiones agrupadas y los ciclos de vida de los canales. El límite publicado en la versión 0.13.0 elimina mecanismos duplicados de bajo nivel de Core.

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'app.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote.cd('/srv/app').timeout('30s')`./check-health`;
await remote.uploadDirectory('./dist', '/srv/app/candidate', { concurrency: 4 });
await remote.downloadDirectory('/srv/app/reports', './reports', { operationTimeoutMs: 30_000 });
```

| API | Propiedad y resultado |
| --- | --- |
| `$.ssh(target)` | Contexto de destino invocable; los métodos de configuración conservan el destino y los asistentes SSH. |
| `uploadFile`, `downloadFile` | Transferencia SFTP con cancelación, límites de inactividad y una concesión retenida del pool. |
| `uploadDirectory`, `downloadDirectory` | Copias concurrentes acotadas, incluidos archivos ocultos y directorios vacíos; rechazan las transferencias incompletas. |
| `tunnel`, `reverseTunnel` | Destino explícito, confirmación de cierre, promesa `closed` y concesión de conexión retenida. |
| `SSHClient` de `@xec-sh/ssh` | Cliente avanzado para canales, SFTP, autenticación personalizada, subsistemas y reenvío. |
| `SSHAgent`, `SSHChannel`, `SFTPClient` | Contratos públicos de Xec; sin dependencia adicional de tipos de transporte. |

Un comando interrumpido puede tener un resultado desconocido. Xec informa de esa condición y no lo vuelve a reproducir automáticamente. Una transferencia puede dejar un destino parcial. Consulte [Fiabilidad y propiedad](../../../targets/ssh/reliability.md) antes de diseñar la recuperación.

- [Descripción general del destino](../../../targets/ssh/overview.md): comandos, operaciones de archivo y eventos.
- [Configuración de conexión](../../../targets/ssh/connection-config.md): tiempo de vida del pool y tiempos de espera.
- [Autenticación](../../../targets/ssh/authentication.md): claves, agentes y verificación de host.
- [Shells interactivas](../../../targets/ssh/interactive-shell.md): PTY, cambio de tamaño y cancelación.
- [Túneles](../../../targets/ssh/tunneling.md): reenvío local e inverso.
- [Operaciones por lotes](../../../targets/ssh/batch-operations.md): múltiples destinos y concurrencia.
- [Seguridad con sudo](../../../targets/ssh/sudo-security.md): escalado de privilegios y entrega de credenciales.
