---
sidebar_position: 8
title: "SSH-Zuverlässigkeit und -Verantwortlichkeit"
description: "Xec verwaltet Verbindungsrichtlinien, begrenzte Operationen und eindeutige Fehlerberichte."
slug: "/de/docs/targets/ssh/reliability"
locale: "de"
canonicalId: "targets/ssh/reliability"
canonicalSha256: "bc489996c07a4235"
---

# SSH-Zuverlässigkeit und -Verantwortlichkeit {#ssh-reliability-and-ownership}

Verwenden Sie `@xec-sh/core` für targetorientierte Operationen und `@xec-sh/ssh`, wenn eine Anwendung interaktive Kanäle oder den vollständigen SFTP-Client benötigt. Öffentliche Typen, Authentifizierungsadapter und Operationslebenszyklen gehören zu Xec. Anwendungen importieren das eigene SSH-Paket und dessen Verträge; das interne Protokoll leitet sich von ssh2 ab. Es sind weder ein System-SSH-Programm noch separate Transport-Typen erforderlich. Diese Seite beschreibt die veröffentlichte API der Version 0.13.0.

## Befehle und ungewisse Ergebnisse {#commands-and-uncertain-outcomes}

Ein erfolgreicher Befehl erfordert einen Exit-Status oder ein Signal sowie eine abgeschlossene Kanalübertragung. Ein Kanal, der ohne eines von beidem geschlossen wird, schlägt mit `EXECUTION_OUTCOME_UNKNOWN`, `kind: 'outcome-unknown'` und `recoverable: false` fehl. Dasselbe gilt, wenn die Verbindung oder die Bestätigung nach dem Versand des Befehls verloren geht. Weder der Adapter noch `.retry()` wiederholen diese Operation. So wird vermieden, dass ein Deployment oder eine Datenbankänderung zweimal ausgeführt wird, nur weil die Antwort verloren ging.

Der Verbindungsaufbau kann vor dem Versand erneut versucht werden. Eine explizite Ablehnung beim Kanalöffnen kann innerhalb eines begrenzten Budgets wiederholt werden, da der Befehl noch nicht gestartet wurde. Sobald die Ausführung begonnen haben könnte, erfordert die Wiederherstellung die Überprüfung ihrer Auswirkungen oder eine Operations-ID auf Anwendungsebene mit dauerhafter Quittung.

`SSHClient.exec` begrenzt die vorgehaltene Ausgabe standardmäßig auf 10 MiB pro Stream. Konfigurieren Sie `maxBuffer` oder verwenden Sie `collectStdout: false` / `collectStderr: false` mit Streaming-Konsumenten. UTF-8-Ausgaben werden nach dem Zusammensetzen der Pakete dekodiert; `Buffer`-Eingaben behalten ihre Bytes bei. `AbortSignal` bricht sowohl eingereihte als auch laufende Arbeiten ab. Es garantiert jedoch nicht, dass ein entfernter Prozess oder seine Kindprozesse beendet wurden.

## Verwaltete Dateiübertragungen {#managed-file-transfers}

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

Dieselben Anfrageoptionen gelten für `uploadFile`, `downloadFile` und `uploadDirectory`. `timeoutMs` begrenzt das Öffnen des Subsystems; `operationTimeoutMs` misst die Inaktivität bei Anfragen. Übertragungsfortschritt erneuert die Inaktivitätsfrist. Ein Abbruch oder eine blockierte Anfrage schließt dieses SFTP-Subsystem und beendet alle ausstehenden Operationen, ohne unbeteiligte SSH-Kanäle zu schließen. Streams respektieren den Backpressure des Konsumenten; ein geöffneter, untätiger Writer läuft nicht in ein Timeout, nur weil der Aufrufer noch keine weiteren Daten geliefert hat.

Die Standardwerte betragen 15 Sekunden zum Öffnen eines Subsystems, 30 Sekunden ohne Anfragefortschritt und 256 ausstehende Anfragen/Streams pro Subsystem. Eine Dateioperation hält die gepoolte Verbindung bis zur Bereinigung; eine Leerlauf-Räumung im Pool kann sie nicht unterbrechen. Ein fehlgeschlagener Batch stoppt den Versand neuer Aufgaben und wartet bereits versandte Aufgaben ab, bevor das Subsystem freigegeben wird. High-Level-Verzeichnisübertragungen lehnen bei unvollständigen Übertragungen ab, statt eine Teilkopie stillschweigend als Erfolg zu werten.

Abgebrochene Schreibvorgänge melden ein unbekanntes Ergebnis: Bytes können am Zielort bereits vorhanden sein. Übertragungen sind keine atomaren Ersetzungen, Snapshots, fortsetzbaren Transaktionen oder automatischen serverübergreifenden Replikationen. Überprüfen oder entfernen Sie Teilziele gemäß der Anwendungsrichtlinie, bevor Sie einen neuen Versuch starten. Versteckte Dateien und leere Verzeichnisse werden einbezogen; symbolische Links und Spezialdateien werden nicht kopiert. Heruntergeladene Verzeichnisnamen mit Pfadtrennzeichen werden abgelehnt. Der Aufrufer muss dennoch ein vertrauenswürdiges lokales Ziel wählen: Diese Hilfsfunktionen sind keine Dateisystem-Sandbox und schützen ein gleichzeitig verändertes lokales Verzeichnis nicht vor Symlink-Substitution.

## Verbindungen und Reverse-Listener {#connections-and-reverse-listeners}

`connectionPool.maxConnections` begrenzt bereite Verbindungen **sowie laufende Handshakes** (Standard: 10). Befehle, Übertragungen und lokale Tunnel erwerben ein Lease, bevor die Verbindung verdrängt werden kann. Bei voller Kapazität kann Xec eine ungenutzte Verbindung ersetzen; sind alle Slots belegt, schlägt die neue Operation mit `ENOBUFS` fehl. Brechen Sie Aufgaben ab, warten Sie deren Abschluss ab oder erhöhen Sie das Budget explizit. Auch bei deaktivierter Wiederverwendung werden Verbindungen nachverfolgt, das Budget angewendet und nach ihrer letzten Operation geschlossen. `dispose()` ist endgültig und bricht ausstehende Handshakes ab; erstellen Sie für einen neuen Lebenszyklus einen neuen Adapter.

Die Pool-Diagnose zählt Verbindungen mit aktiven Leases als aktiv und Verbindungen ohne Lease als im Leerlauf. SSH-Protokoll-Keepalives prüfen die Erreichbarkeit, ohne Befehle auf dem Target auszuführen. Abgelaufene Leerlaufverbindungen und ihr targetbezogener Sperrzustand werden freigegeben; die Bereinigung kann eine aktive Sperrwarteschlange nicht ablösen.

Ein Reverse-Tunnel besitzt eine **dedizierte Verbindung** und nutzt dasselbe Target, dieselben Zugangsdaten, dieselbe Host-Verifizierung und dasselbe Verbindungsbudget wie andere Operationen. Dadurch werden unsichere globale SSH-Anfragen von Befehlen und Übertragungen isoliert. `reverseTunnel({ remotePort: 0, localPort: 3000, timeoutMs: 15_000, signal })` wartet auf einen vom Server bestätigten Port. `timeoutMs` begrenzt die Zuweisungsbestätigung nach der Authentifizierung; `readyTimeout` der Verbindung begrenzt die Authentifizierung. Ein Abbruch gilt für Verbindungsaufbau und Zuweisung, nicht für einen bereits zurückgegebenen Tunnel; schließen Sie diesen Tunnel explizit.

`SSHClient.forwardIn(address, port, onConnection, request)` und `forwardInStreamLocal(path, onConnection, request)` verwenden dieselbe Standardfrist von 15 Sekunden für die Bestätigung. Eine explizite Serverablehnung lässt die Low-Level-Verbindung wiederverwendbar. Ein Timeout, Verbindungsabbruch oder Abbruch nach dem Versand meldet `SSH_OUTCOME_UNKNOWN` (von Core auf `EXECUTION_OUTCOME_UNKNOWN` abgebildet) und macht diese Verbindung ungültig, da der Listener entfernt möglicherweise bereits existiert und globale SSH-Antworten keine Request-IDs haben. Eine verspätete Antwort kann den Listener nicht wiederbeleben. Low-Level-Aufrufer, die sich einen Client teilen, müssen diesen verbindungsweiten Fehler berücksichtigen; verwenden Sie einen dedizierten Client für Reverse-Listener.

Ein erfolgreiches `close()` wartet auf die Bestätigung des Unbind. Wird das Unbind abgelehnt oder überschreitet es das Zeitlimit, bleibt das Handle im Besitz und das Schließen kann erneut versucht werden. `closed` wird auch aufgelöst, wenn der Transport verschwindet; dies gibt die **lokale Eigentümerschaft** frei, ist aber während einer Netzwerkpartition kein Beleg für eine sofortige Bereinigung auf der Gegenseite. Wiederholen Sie eine Zuweisung mit unbekanntem Ergebnis nicht blind.

## Interaktive und erweiterte Clients {#interactive-and-advanced-clients}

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

Der Client bietet Shell, Exec, Subsystem, TCP- und Unix-Socket-Forwarding, Reverse-Forwarding, SFTP-Streams/Handles/Metadaten/Erweiterungen, Keyboard-Interactive-Authentifizierung, Host-Key-Pins und benutzerdefinierte Agents. Importieren Sie `SSHAgent`, um einen hardwaregestützten oder anwendungsgesteuerten Signer zu implementieren; Xec passt ihn an seinen Transport an. `connection` stellt ausschließlich Lebenszyklus-Ereignisse bereit. Ersetzen Sie direkte Transportaufrufe durch `requestSubsystem`, `setNoDelay`, `denyNewSessions`, `requestSFTP`, Forwarding- oder Befehlsmethoden. Verwerfen Sie einen bestehenden Client, bevor Sie ihn mit einem anderen Host verbinden. Direkte Aufrufe von `SSHAdapter.tunnel` und `reverseTunnel` erfordern ein explizites Target-Argument; verwenden Sie `$.ssh(target).tunnel(...)` für eine automatische Target-Bindung. Ein vorab ausgeführter Befehl wählt kein Forwarding-Ziel mehr aus.

Verwenden Sie `stat`, um zwischen einer fehlenden Datei und einem Verbindungsfehler zu unterscheiden. Der Kompatibilitäts-Callback `exists` liefert als zweites Argument ebenfalls einen optionalen Fehler. Ein negatives Boolean allein belegt nicht, dass eine Datei nicht existiert.

## Ein einheitlicher Verbindungsvertrag {#one-connection-contract}

`$.ssh(...)`, `SSHAdapter`-Targets und `SSHClient.connect(...)` teilen sich Xecs `SSHConnectionConfig`. Agent-Sockets und einfache `SSHAgent`-Objekte, Keyboard-Interactive-Handler, explizite Host-Fingerprints, Algorithmen und der Abbruch von Handshakes erfordern keine Importe der Transportbibliothek. Adapter-Standardwerte definieren eine gemeinsame Richtlinie; definierte Target-Optionen überschreiben sie.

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

Pool-Identitäten umfassen die effektive Verbindungsrichtlinie, einschließlich Agent-/Callback-Identität und Algorithmusbeschränkungen. Schlüsseldateien werden vor dem Erwerb eingelesen, sodass rotierte Schlüsselbytes keine frühere Verbindung ausleihen können. Übergebene Sockets bleiben exklusiv. Eine abgebrochene Ausleihe kann keinen bereits authentifizierten Socket übernehmen. Befehls-Timeouts brechen ihren Kanal ab; wiederholte Fehler ziehen eine Verbindung aus dem Verkehr, sobald ihre verbleibenden Nutzer fertig sind. Das aktuelle Host-Vertrauen wird vor jeder Wiederverwendung erneut validiert; das Widerrufen eines Agents oder einer Autorität stoppt laufende Operationen nicht rückwirkend. Beenden Sie solche Sitzungen entsprechend der Anwendungsrichtlinie.

## Eigener Transport und Release-Artefakte {#transport-patches-and-release-artifacts}

Das Protokoll und der Low-Level-Lebenszyklus gehören zu @xec-sh/ssh. Core delegiert an dieses Paket; Root-Abhängigkeitspatches, Transport-Bundling und spezielle Prepack-Kopien sind entfallen. Siehe [den Vergleich](../../ssh/comparison.md) zu Quellherkunft, spezifischen Korrekturen und bewussten Kompatibilitätsänderungen.

Das SSH-Release-Gate installiert exakt die für die Veröffentlichung akzeptierten Core- und SSH-Archive und prüft deren öffentliche API, strikte Deklarationen und Verhalten gegenüber feindlichen Peers. In einem Entwicklungs-Checkout kann derselbe Befehl die vorhandenen Builds einmalig packen. Die Release-Vorbereitung stellt ihre bereits gepackten Dateien bereit; die Abnahme baut oder packt sie nicht neu. Synthetische Netzwerkprüfungen nutzen Loopback und externe Fristen, ohne Docker oder funktionierende Anwendungszugangsdaten.

## Verifizierung und Grenzen {#verification-and-limits}

Native Protokolltests prüfen Kryptographie, Schlüssel, Agent-Framing, Rekeying, Kanal-Credits und SFTP-Bestätigungen. Lebenszyklustests decken fehlende Callbacks, Abbrüche, verlorene Antworten, begrenzte Warteschlangen und Dateisystempfade ab. OpenSSH-Interoperabilitäts-Fixtures bilden eine eigene Suite; ein nicht verfügbares Pflicht-Fixture ist ein Setup-Fehler, kein bestandener Test.

Dies sind szenariospezifische Prüfungen, kein Anspruch darauf, dass alle denkbaren Protokollfehler ausgeschlossen sind. Veröffentlichung und Flottenaktivierung unterliegen getrennten Nachweis- und Autorisierungsgrenzen.

## Siehe auch {#see-also}

- [SSH-Bibliothek](../../ssh/overview.md)
- [Vertrauen und Kryptographie](../../ssh/security.md)
- [Vergleich mit ssh2](../../ssh/comparison.md)
