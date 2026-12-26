---
title: "SSH-Bibliothek"
description: "@xec-sh/ssh für typisierte Verbindungen, Kanäle, SFTP und Weiterleitungen unabhängig von der Xec-Befehlsausführung nutzen."
slug: "/de/docs/ssh/overview"
locale: "de"
canonicalId: "ssh/overview"
canonicalSha256: "0acf72fb7148b98e"
---

# SSH-Bibliothek {#ssh-library}

`@xec-sh/ssh` ist die Verbindungs- und Protokollschicht, die von Xec Core
verwendet wird. Nutzen Sie sie, wenn Sie ein Terminal, einen Dateimanager,
einen Übertragungsdienst oder eine andere Anwendung entwickeln, die SSH-Kanäle
direkt besitzen muss. Verwenden Sie [SSH-Ziele](../targets/ssh/overview.md) für
die Befehlsautomatisierung: Core ergänzt Argument-Maskierung,
Arbeitsverzeichnisse, Umgebungsvariablen, Sudo-Richtlinien und einheitliche
Ausführungsergebnisse.

**Verfügbarkeit:** `@xec-sh/ssh` ist ab Xec 0.13.0 veröffentlicht. Pinnen Sie
diese oder eine spätere Version, wenn Sie diesem Leitfaden folgen. Xec 0.12.0
enthält das SSH-Paket nicht.

## Mit einer Verbindung starten {#start-with-one-connection}

Das folgende Beispiel verwendet einen Agenten, dessen Socket bereits
konfiguriert ist. Hinterlegen Sie zuerst einen unabhängig verifizierten
Server-Schlüssel in `~/.ssh/known_hosts`.

```typescript
import { SSHClient } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const ssh = await new SSHClient().connect({
  host: 'build.example.net',
  username: 'builder',
  agent,
  hostKeyChecking: 'strict',
  readyTimeout: 10_000,
});

try {
  const result = await ssh.exec('uname -s', {
    signal: AbortSignal.timeout(10_000),
    maxBuffer: 64 * 1024,
  });
  if (result.code !== 0) throw new Error('The remote command did not exit successfully');
  process.stdout.write(result.stdout);
} finally {
  ssh.dispose();
}
```

`exec` akzeptiert eine vollständige Befehlszeichenkette, die vom entfernten
Server interpretiert wird. Es maskiert keinen beliebigen Text, der in diese
Zeichenkette eingefügt wird. Bevorzugen Sie für dynamische Argumente die Tagged
Templates von Core. Die zurückgegebene Ausgabe behält Leerzeichen bei. Ein
entfernter Exit-Code ungleich null ist ein Ergebnis; der Verlust der
Abschlussbestätigung lehnt mit einem expliziten Fehler wegen unbekannten
Ausgangs ab.

## Die zuständige API wählen {#choose-the-owning-api}

| Bedarf | Öffentlicher Einstiegspunkt |
| --- | --- |
| Befehle mit maskierten Argumenten und einheitlichen Ergebnissen ausführen | `$` aus `@xec-sh/core` |
| Eine Verbindung und ihre Kanäle besitzen | `SSHClient` aus `@xec-sh/ssh` |
| Authentifizierte Verbindungen mit begrenzter Kapazität teilen | `SSHConnectionPool` |
| Schlüssel ohne Verbindung prüfen | `SSHKeyValidator` |
| Explizites Host-Vertrauen prüfen oder pflegen | `KnownHostsVerifier` und `sshHostFingerprint` |
| Anwendungsgesteuertes Signieren implementieren | `SSHAgent` |
| Deployments und wiederherstellbare Workflows orchestrieren | `@xec-sh/ops` |

Das Paket besitzt Authentifizierung, Host-Vertrauen, Multiplexing,
Kanalbegrenzungen, SFTP, Weiterleitungen und Transportbereinigung. Core nutzt
diese Implementierung, anstatt einen zweiten Pool oder Protokoll-Wrapper zu
pflegen. Protokollinterna haben keinen öffentlichen Paketexport.

## Laufzeitvertrag {#runtime-contract}

Die Mindestversion für Node.js ist 20.19.0. Die Implementierung verwendet ESM
und Standard-APIs aus `node:crypto`, `node:net`, `node:fs` und `node:stream`.
Sie enthält kein C++-Addon, keine NAN-Abhängigkeit, kein WASM-Krypto und keine
Kompilierung zur Installationszeit.

Bun und Deno nutzen ihre Node-Kompatibilitäts-APIs und erfordern eine
Interoperabilitätsqualifizierung für die verwendete Version. Die
Algorithmenverfügbarkeit wird anhand der tatsächlichen Laufzeitfähigkeiten
ermittelt und nicht aus einer Versionsnummer abgeleitet. Eine fehlende Fähigkeit
entfernt diesen Algorithmus aus der Aushandlung; sie wählt keinen schwächeren
Ersatz aus.

Dies ist eine Client-Bibliothek. Sie stellt keinen SSH-Server bereit, bildet
nicht den Konfigurationsdatei-Interpreter von OpenSSH nach und implementiert
keinen Browser-SSH-Transport. Private Implementierungstests sind keine
Zertifizierung jedes Betriebssystems oder Servers.

## Siehe auch {#see-also}

- [Verbindungen und Fehler](./connections.md)
- [Kanäle und Dateien](./channels-and-files.md)
- [Vertrauen und Kryptografie](./security.md)
- [Vergleich und Migration von ssh2](./comparison.md)
