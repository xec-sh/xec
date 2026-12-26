---
title: "SSH-Adapter"
description: "Die Xec-SSH-API, ihre Zuständigkeitsregeln und Links zu vollständigen Nutzungsanleitungen."
slug: "/de/docs/core/execution-engine/adapters/ssh-adapter"
locale: "de"
canonicalId: "core/execution-engine/adapters/ssh-adapter"
canonicalSha256: "ca5af09f43ea8d07"
---

# SSH-Adapter {#ssh-adapter}

Verwenden Sie ein SSH-Ziel für Befehle, Dateiübertragungen und Tunnel. Der Adapter verantwortet die Befehlszusammenstellung, die Ausgabelieferung und die Ausführungsergebnisse; @xec-sh/ssh verantwortet Host-Vertrauen, gepoolte Verbindungen und Kanal-Lebensdauern. Die veröffentlichte Abgrenzung in 0.13.0 entfernt doppelte Low-Level-Mechanismen aus Core.

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'app.example.com', username: 'deploy', hostKeyChecking: 'strict' });
await remote.cd('/srv/app').timeout('30s')`./check-health`;
await remote.uploadDirectory('./dist', '/srv/app/candidate', { concurrency: 4 });
await remote.downloadDirectory('/srv/app/reports', './reports', { operationTimeoutMs: 30_000 });
```

| API | Zuständigkeit und Ergebnis |
| --- | --- |
| `$.ssh(target)` | Aufrufbarer Zielkontext; Konfigurationsmethoden bewahren das Ziel und die SSH-Hilfsfunktionen. |
| `uploadFile`, `downloadFile` | SFTP-Übertragung mit Abbruchmöglichkeit, Inaktivitätslimits und gehaltenem Pool-Lease. |
| `uploadDirectory`, `downloadDirectory` | Begrenzte parallele Kopiervorgänge einschließlich versteckter Dateien und leerer Verzeichnisse; unvollständige Übertragungen werden abgelehnt. |
| `tunnel`, `reverseTunnel` | Explizites Ziel, Schließbestätigung, `closed`-Promise und gehaltener Verbindungs-Lease. |
| `SSHClient` aus `@xec-sh/ssh` | Erweiterter Client für Kanäle, SFTP, benutzerdefinierte Authentifizierung, Subsysteme und Weiterleitungen. |
| `SSHAgent`, `SSHChannel`, `SFTPClient` | Öffentliche Xec-Verträge; keine zusätzliche Transporttyp-Abhängigkeit. |

Ein unterbrochener Befehl kann ein unbekanntes Ergebnis hinterlassen. Xec meldet diesen Zustand und wiederholt den Befehl nicht automatisch. Eine Übertragung kann ein unvollständiges Ziel hinterlassen. Lesen Sie [Zuverlässigkeit und Zuständigkeit](../../../targets/ssh/reliability.md), bevor Sie eine Wiederherstellungslogik entwerfen.

- [Zielübersicht](../../../targets/ssh/overview.md): Befehle, Dateioperationen und Ereignisse.
- [Verbindungskonfiguration](../../../targets/ssh/connection-config.md): Pool-Lebensdauer und Zeitlimits.
- [Authentifizierung](../../../targets/ssh/authentication.md): Schlüssel, Agenten und Host-Verifizierung.
- [Interaktive Shells](../../../targets/ssh/interactive-shell.md): PTY, Größenänderung und Abbruch.
- [Tunnel](../../../targets/ssh/tunneling.md): Lokale Weiterleitung und Reverse-Forwarding.
- [Batch-Operationen](../../../targets/ssh/batch-operations.md): Mehrere Ziele und Parallelität.
- [Sudo-Sicherheit](../../../targets/ssh/sudo-security.md): Rechteerweiterung und Übergabe von Zugangsdaten.
