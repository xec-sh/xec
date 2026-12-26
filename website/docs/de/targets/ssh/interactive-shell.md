---
sidebar_position: 8
title: "Interaktive SSH-Shells"
description: "Die bestehende SSHClient-Verbindung von Xec für gepinnte interaktive PTYs mit Abbruch und begrenzten Shell-Anfragen verwenden."
slug: "/de/docs/targets/ssh/interactive-shell"
locale: "de"
canonicalId: "targets/ssh/interactive-shell"
canonicalSha256: "452cbfc9c8cd3203"
---

# Interaktive SSH-Shells {#interactive-ssh-shells}

Importieren Sie die bestehende SSH-Implementierung direkt, wenn Sie ein
interaktives Terminal erstellen:

```typescript
import { SSHClient, sshHostFingerprint } from '@xec-sh/ssh';
```

Dieses veröffentlichte 0.13.0-Paket besitzt denselben Client und Pool, der auch
vom SSH-Adapter von Core verwendet wird. Siehe
[den Bibliotheksleitfaden](../../ssh/overview.md) für die öffentliche
Schnittstellengrenze.

## Host vor dem Senden von Anmeldedaten pinnen {#pin-the-host-before-sending-credentials}

`SSHClient.probeHostKey({ host, port?, timeoutMs?, signal? })` beobachtet einen
SHA256-Host-Fingerabdruck ohne Authentifizierung. Der beobachtete Wert ist
nicht vertrauenswürdig, bis er mit einer unabhängigen Quelle verglichen wurde.
`sshHostFingerprint(rawPublicKey)` berechnet denselben Fingerabdruck im
OpenSSH-Format aus einem binären öffentlichen Schlüssel; eine Zeile aus
`authorized_keys` muss zuerst aus Base64 dekodiert werden.

Übergeben Sie einen zuvor verifizierten Fingerabdruck an `connect`:

```typescript
import { SSHClient } from '@xec-sh/ssh';

const privateKey = process.env.SSH_PRIVATE_KEY;
const fingerprint = process.env.SSH_HOST_FINGERPRINT;
if (!privateKey || !fingerprint) throw new Error('Provide a private key and independently verified fingerprint');
const ssh = new SSHClient();
try {
  await ssh.connect({
    host: 'edge-1.example.com',
    username: 'operator',
    privateKey,
    expectedHostFingerprint: fingerprint,
    readyTimeout: 20_000,
    signal: AbortSignal.timeout(20_000),
  });
  const shell = await ssh.requestShell(
    { term: 'xterm-256color', cols: 100, rows: 30 },
    { timeoutMs: 15_000 },
  );
  shell.on('data', (bytes: Buffer) => process.stdout.write(bytes));
  shell.stderr.on('data', (bytes: Buffer) => process.stderr.write(bytes));
  shell.setWindow(40, 120, 0, 0); // rows, columns, pixel height, pixel width
  shell.write("printf 'connected\\n'\n");
  await new Promise<void>((resolve, reject) => {
    shell.once('close', () => resolve());
    shell.once('error', reject);
    shell.end('exit\n');
  });
} finally {
  ssh.dispose(true);
}
```

Verlangen Sie beide Konfigurationswerte, bevor Sie dieses Beispiel verwenden.
Ohne Pin verwendet der Client standardmäßig eine strikte
`known_hosts`-Überprüfung. Weisen Sie das Ergebnis von `probeHostKey()`
niemals ohne unabhängige Überprüfung direkt einem vertrauenswürdigen Pin zu.

Ein nicht übereinstimmender Pin schlägt vor der Authentifizierung mit
`EHOSTKEY` fehl. `expectedHostFingerprint` kann nicht mit einem
benutzerdefinierten `hostVerifier` kombiniert werden; er hasht den rohen
Schlüssel. Die veraltete Option `hostHash` wird abgelehnt. Bestehende
Adapter-Nutzer können `hostKeyChecking` und `knownHostsPath` beibehalten: Die
Vertrauensrichtlinie fließt in den Pool-Schlüssel ein und bleibt bei erneuter
Verbindung erhalten.

## Lebenszyklus und Byte-Verarbeitung {#lifecycle-and-byte-handling}

`connect` akzeptiert ein Abort-Signal für den Verbindungsaufbau. `requestShell`
akzeptiert sein eigenes `{ timeoutMs, signal }`; sein Standard-Timeout beträgt
15 Sekunden. Ein Timeout, ein Abbruch oder eine geschlossene Verbindung lehnt
die Anfrage ab, entfernt ihre Listener und zerstört einen verspätet
eintreffenden Kanal. Diese Optionen begrenzen den Aufbau; der Aufrufer besitzt
die Lebensdauer einer bereits aufgebauten Shell.

`dispose()` fordert eine geordnete Trennung an und hat einen Ein-Sekunden-Fallback.
`dispose(true)` zerstört die Verbindung sofort. Geben Sie sie immer frei, wenn
der Eigentümer sie verlässt oder die Berechtigung verliert. Interaktive Befehle
dürfen nach einem Verbindungsfehler nicht automatisch wiederholt werden.

Belassen Sie Terminalausgaben als Bytes, bis sie einen Streaming-Decoder oder
Terminal-Emulator erreichen. Nutzen Sie den Gegendruck des Kanals, wenn Sie
Eingaben entgegennehmen. Anwendungen, die diese API entfernt bereitstellen,
müssen außerdem Autorisierung, Speicherung des Host-Vertrauens, Sitzungslimits
pro Eigentümer, Ausgabegrenzen, Trennungs-Timeouts und Auditierung
implementieren. Der Terminal-Dienst von Omnitron ist ein solcher Konsument;
diese Control-Plane-Belange gehören nicht in die Transport-Implementierung von
Xec.
