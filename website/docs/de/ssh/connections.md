---
title: "Verbindungen und Fehler"
description: "SSH-Verbindungsleases, Abbrüche und Remote-Ergebnisse verwalten, ohne unsichere Operationen erneut auszuführen."
slug: "/de/docs/ssh/connections"
locale: "de"
canonicalId: "ssh/connections"
canonicalSha256: "95d4e8940bfb879f"
---

# Verbindungen und Fehler {#connections-and-failures}

Eine erfolgreiche Verbindung stellt einen authentifizierten Transport her. Sie macht
spätere Befehle nicht transaktional. Unterscheiden Sie Verbindungsfehler, explizite Remote-Fehler
und eine Antwort, die nie empfangen wurde.

## Verbindungseigentümerschaft {#connection-ownership}

Jeder `SSHClient` besitzt einen Transport. Gleichzeitige `connect`-Aufrufe und das Ersetzen einer
aktiven Verbindung werden abgelehnt. Rufen Sie `dispose()` auf, wenn Sie fertig sind; dies startet ein geordnetes
lokales Schließen mit begrenzter erzwungener Bereinigung. Die Bereinigung ist kein Beweis dafür, dass ein Remote-Prozess
beendet wurde.

Verwenden Sie einen Pool, wenn unabhängige Operationen authentifizierte Verbindungen wiederverwenden sollen:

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

Ein Lease besitzt ein idempotentes `release()`: Ein doppelter Aufruf kann nicht die Eigentümerschaft eines anderen
Entleihers freigeben. Die Kapazität schließt Verbindungen ein, die gerade aufgebaut werden. Die Ausmusterung
wartet auf aktive Entleiher; die Leerlaufbereinigung unterbricht deren Arbeit nicht. Wenn
die gesamte Kapazität aktiv oder reserviert ist und keine passende Verbindung wiederverwendet werden kann,
lehnt `acquire` mit `ENOBUFS` ab; es verdrängt keine aktiven Leases und wartet nicht in einer
unbegrenzten globalen Warteschlange. Ein explizites `pool.dispose()` beendet die verbleibenden
Verbindungen und Tunnel des Pools; führen Sie daher aktive Operationen vor dem Aufruf von `dispose()` zusammen.

Die Pool-Identität umfasst Authentifizierungs- und Vertrauensrichtlinien, einschließlich Callback-Identität,
Algorithmen und Private-Key-Bytes. Das Rotieren einer Schlüsseldatei kann daher keine Verbindung
ausleihen, die mit deren alten Inhalten authentifiziert wurde. Bereitgestellte Sockets sind exklusiv.
Bevor eine zwischengespeicherte Verbindung erneut ausgeliehen wird, prüft der Pool die aktuelle
Host-Vertrauensrichtlinie erneut. Bestehende aktive Operationen werden nicht rückwirkend widerrufen.

## Fristen und Abbruch {#deadlines-and-cancellation}

| Grenze | Steuerung | Bedeutung |
| --- | --- | --- |
| Verbindung und Host-Überprüfung | `readyTimeout`, Verbindungs-`signal` | Verbindungsaufbau und Warten auf einen Verifier begrenzen |
| Eingereihter oder laufender Befehl | `exec(..., { signal })` | Zulassung oder den eigenen Kanal abbrechen |
| Bestätigung der Befehlsanfrage | `channelOpenTimeoutMs` | Die Annahme der Anfrage durch den Server begrenzen |
| Shell-, Subsystem- oder Weiterleitungsanfrage | `timeoutMs`, `signal` | Das Öffnen begrenzen und verspätete Antworten sicher abwickeln |
| SFTP-Aktivität | `operationTimeoutMs` | Inaktivität begrenzen; Fortschritt verlängert die Frist |
| SFTP-Zulassung | `maxPendingRequests` | Ausstehende Anfragen und Streams begrenzen |

Eine Bestätigungsfrist ist kein Timeout für die Befehlsdauer. Verwenden Sie ein
`AbortSignal` mit der gewünschten Befehlsfrist. Ein Abbruch vor dem Versand des Befehls
meldet `ABORT_ERR`. Nach dem Versand meldet der Verlust von Abschlussnachweisen
`SSHOutcomeUnknownError`. Das Schließen des lokalen Kanals kann nicht belegen, dass ein
Remote-Schreibvorgang oder -Prozess rückgängig gemacht wurde.

## Ergebnisse explizit behandeln {#handle-outcomes-explicitly}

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

`SSHError.code` ist maschinenlesbar. `SSHOutcomeUnknownError` trägt
`outcome: 'unknown'` und bewahrt seine Ursache auf. `SSHOutputLimitError` trägt ebenfalls
ein unbekanntes Ergebnis, den Stream und das Byte-Limit sowie begrenzte partielle stdout/stderr-Daten.
Behandeln Sie partielle Ausgaben als Anwendungsdaten: Sie können Geheimnisse enthalten und gehören
nicht in uneingeschränkte Diagnosen.

Der Pool kann `ECONNRESET`- und `EPIPE`-Fehler beim Verbindungsaufbau wiederholen.
Standardmäßig sind drei zusätzliche Versuche mit einer Sekunde Verzögerung vorgesehen; nutzen Sie
`autoReconnect`, `maxReconnectAttempts` und `reconnectDelay` zur Konfiguration.
Ein bereits versandter Befehl wird niemals erneut abgespielt. Authentifizierungsablehnung, Host-Key-Ablehnung und
Abbruch sind keine vorübergehenden Autorisierungsfehler für einen automatischen Neuversuch.

## Ressourcenlimits {#resource-limits}

Standardmäßig lässt ein Client acht gleichzeitige Befehlskanäle und höchstens 256
wartende Anfragen zu. Diese Limits für die Befehlszulassung sind in dieser Version fest;
andere Kanalarten beanspruchen ebenfalls die Sitzungskapazität des Servers. Die Aufbewahrung von Befehlsausgaben
beträgt standardmäßig 10 MiB pro Stream. Die Frist zum Öffnen von Anfragen beträgt standardmäßig
15 Sekunden; SFTP-Inaktivität liegt standardmäßig bei 30 Sekunden, mit höchstens 256 ausstehenden
Anfragen und Streams pro Subsystem.
Nutzen Sie Streaming mit deaktivierter Aufbewahrung für große Ausgaben und halten Sie nachgelagerte
Backpressure intakt.

Die Pool-Standards sind zehn Verbindungen, fünf Minuten Leerlauflebensdauer und eine Stunde
maximale Lebensdauer. Dies sind Zulassungs- und Wiederverwendungsrichtlinien, keine Fristen für Remote-Prozesse.
Eine Lebensdauer von null deaktiviert diesen spezifischen Ablauf; sie deaktiviert keine
Kapazitätslimits.

## Siehe auch {#see-also}

- [Vertrauen und Kryptografie](./security.md)
- [Kanäle und Dateien](./channels-and-files.md)
- [Core-Fehlerbehandlung](../core/execution-engine/features/error-handling.md)
- [Zuverlässigkeit des SSH-Ziels](../targets/ssh/reliability.md)
