---
title: "Kanäle und Dateien"
description: "Typisierte PTYs, SFTP-Streams und Forwarding mit expliziter Eigentümerschaft und begrenzter Bereinigung verwenden."
slug: "/de/docs/ssh/channels-and-files"
locale: "de"
canonicalId: "ssh/channels-and-files"
canonicalSha256: "df41c98cd07f508a"
---

# Kanäle und Dateien {#channels-and-files}

Befehle, interaktive Terminals, Dateiübertragungen und Port-Forwarding teilen sich eine einzige SSH-Verbindungsimplementierung. Belassen Sie die Lebensdauer der Ressource innerhalb des Callbacks, dem sie gehört, oder geben Sie das zurückgegebene Handle explizit frei.

## Interaktive Kanäle {#interactive-channels}

`withShell` hält ein PTY für die Lebensdauer des Callbacks. Warten Sie auf das Schließen des entfernten Kanals, bevor Sie zurückkehren. Das Request-Timeout begrenzt das Öffnen; die Anwendung begrenzt die Nutzung des zurückgegebenen Kanals separat:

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

Verwenden Sie `requestShell`, wenn ein anderer Eigentümer den Kanal über einen Callback hinaus benötigt. Der Kanal ist ein typisierter Duplex-Stream mit Operationen für `stdout`, `stderr`, Größenänderung und Signale. Das Senden eines Signals fordert eine entfernte Aktion an; es beweist weder die Zustellung noch die Beendigung. Registrieren Sie Fehler- und Beendigungs-Listener vor dem Schreiben. Ein Request-Signal bricht das Öffnen ab; nach der Übergabe muss der Eigentümer des Kanals dessen laufende Lebensdauer verwalten. Im Beispiel begrenzt dasselbe Signal das Warten auf das Schließen, und `withShell` zerstört den Kanal, sobald der Callback abgeschlossen ist.

Ein vollständiges Verbindungs- und Pinned-Key-Beispiel für eine Terminal-Anwendung finden Sie unter [Interaktives SSH](../targets/ssh/interactive-shell.md).

## SFTP-Streams {#sftp-streams}

Verwenden Sie Node-Stream-Komposition, sodass Lesefehler, Schreibfehler und Backpressure denselben Eigentümer erreichen:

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

Die Deadline begrenzt die Gesamtzeit; das SFTP-Inaktivitätslimit begrenzt hängende Anfragen. Normaler nachgelagerter Backpressure zählt nicht als Netzwerkstillstand. Ein unterbrochener Download kann eine unvollständige lokale Datei hinterlassen. Schreiben Sie zur Veröffentlichung eine anwendungseigene temporäre Datei, überprüfen Sie diese und führen Sie erst dann die vorgesehene Commit-Operation der Anwendung aus.

`requestSFTP` stellt die typisierte Callback-/Stream-Schnittstelle bereit, wenn eine Callback-Eigentümerschaft unpraktisch ist. Der Aufrufer muss dieses Subsystem beenden oder zerstören. Das Schließen der Sitzung beendet ausstehende Operationen; späte Callbacks können eine Eigentümerschaft nicht wiederbeleben.

Für kleine Dateien liest `sftp.readFile(path, options, callback)` standardmäßig bis zu 64 MiB ein. Die Option `maxBytes` akzeptiert Ganzzahlen von 0 bis 1 GiB und wird vor dem Öffnen der Datei geprüft; eine Überschreitung des Limits lässt den Lesevorgang fehlschlagen und schließt das gehaltene Handle. Das Limit bezieht sich auf tatsächlich empfangene Bytes, nicht auf die vom Server behauptete Dateigröße. Verwenden Sie Streams für größere Dateien. Die Anzahl der Transfer-Worker und die Chunk-Größen sind begrenzt; eine fehlgeschlagene Handle-Operation wird nicht stillschweigend gegen den Pfad erneut versucht.

## Komfort-Übertragungen {#convenience-transfers}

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

Sowohl `putFile` als auch `getFile` erwarten den **lokalen Pfad zuerst**. Um die Deadline oder SFTP-Zulassungslimits einer einzelnen Übertragung zu steuern, rufen Sie die Methode innerhalb von `withSFTP` auf und übergeben Sie das Subsystem als drittes Argument. Das vierte Argument enthält Übertragungsoptionen, nicht die Lebenszyklus-Optionen des Subsystems. Übertragungen bieten keine Deployment-Transaktionen, keine Inhaltsprüfung und kein Rollback. Eine erfolgreiche Schreibbestätigung ist keine Dauerhaftigkeitsgarantie für das entfernte Dateisystem. Nutzen Sie die unterstützte SFTP-`fsync`-Erweiterung, wenn Server und Anwendung dies erfordern, und prüfen Sie deren tatsächliches Ergebnis.

Methoden zur Verzeichnisübertragung erhalten leere Verzeichnisse, folgen keinen symbolischen Links oder Spezialdateien und lehnen unsichere entfernte Eintragsnamen ab, bevor Pfade zusammengefügt werden. Die Traversierung ist standardmäßig auf eine maximale Tiefe von 64 und 10.000 Einträge begrenzt, wobei gefilterte Einträge mitgezählt werden; passen Sie dies über die Verzeichnisoptionen an. Downloads bereiten jede Datei vor dem Ersetzen privat vor, lehnen vorhandene Symlink-Ziele ab und prüfen beobachtete Verzeichnisidentitäten. Das Ziel muss während des Vorgangs ausschließlich dem Aufrufer gehören. Portable Dateisystem-APIs machen dies nicht sicher gegen beliebige gleichzeitige Ersetzungen übergeordneter Verzeichnisse durch einen anderen lokalen Schreiber; das gesamte Verzeichnis ist keine atomare Transaktion. `mkdir` nutzt SFTP und baut als Fallback keinen Shell-Befehl zusammen.

## Forwarding {#forwarding}

| API | Eigentümerschaft |
| --- | --- |
| `forwardOut` | Ein ausgehender TCP-Kanal, im Eigentum seines Aufrufers |
| `forwardOutStreamLocal` | Ein ausgehender Unix-Socket-Kanal |
| `forwardIn` / `forwardInStreamLocal` | Ein bestätigter entfernter Listener mit `dispose()` und `closed` |
| `SSHConnectionPool.tunnel` | Ein lokaler Listener und sein Verbindungs-Lease |
| `SSHConnectionPool.reverseTunnel` | Eine dedizierte Verbindung und die Eigentümerschaft am entfernten Listener |

Beide StreamLocal-Methoden erfordern eine OpenSSH-kompatible Gegenstelle. Bei der standardmäßigen Herstellerprüfung muss die Gegenstelle OpenSSH 5 oder neuer ankündigen. Die Gegenstelle muss außerdem Unix-Socket-Forwarding unterstützen und in ihrer Serverkonfiguration erlauben.

Bevorzugen Sie für die Befehlsautomatisierung [Cores zielgebundene Tunneling-API](../targets/ssh/tunneling.md). Die direkten Forwarding-Methoden eines Pools erfordern eine explizite Verbindungskonfiguration.

Anfragen für entfernte Listener haben in der SSH-Antwort-FIFO keine Anwendungs-Request-ID. Der Verlust einer Allokationsbestätigung macht diese Verbindung ungültig und meldet ein unbekanntes Ergebnis; es darf nicht stillschweigend eine zweite Allokation ausgelöst werden. Das Schließen eines entfernten Listeners wartet auf die Unbind-Bestätigung. Ein abgelehntes oder abgelaufenes Unbind behält die Eigentümerschaft für eine Abstimmung oder einen gezielten erneuten Versuch bei.

## Siehe auch {#see-also}

- [Verbindungen und Fehler](./connections.md)
- [Vertrauen und Kryptografie](./security.md)
- [Dateioperationen in Core](../core/execution-engine/features/file-operations.md)
