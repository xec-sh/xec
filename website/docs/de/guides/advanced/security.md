---
sidebar_position: 3
title: "Bewährte Sicherheitspraktiken"
description: "Xec-Anmeldedaten, Befehlsgrenzen und verifizierte Remote-Ziele verwenden"
slug: "/de/docs/guides/advanced/security"
locale: "de"
canonicalId: "guides/advanced/security"
canonicalSha256: "956bb70462a56e66"
---

# Bewährte Sicherheitspraktiken {#security-best-practices}

## Problem {#problem}

Automatisierung besitzt die Berechtigungen des Kontos, unter dem sie ausgeführt wird. Binden Sie jeden Befehl an ein beabsichtigtes Ziel, validieren Sie Anwendungseingaben und beschränken Sie Anmeldedaten auf die Operation, die sie tatsächlich benötigt.

## Voraussetzungen {#prerequisites}

- Xec CLI und seine öffentlichen Pakete
- Ein Konto mit den für die Operation erforderlichen Berechtigungen
- Unabhängig verifizierte SSH-Host-Identitäten für Remote-Ziele
- Ein für die Umgebung konfigurierter Credential-Provider

## Lösung {#solution}

### Befehlsdiagnose {#command-diagnostics}

Xec maskiert erkannte Formen von Anmeldedaten in Befehlsfehlern, erfassten Ausgaben und Ereignissen. Registrieren Sie Laufzeit-Secrets, bevor sie in einem Befehl oder dessen Ausgabe erscheinen könnten. Verwenden Sie den bestehenden Secret-Manager, um den Wert abzurufen.

```typescript
import { registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const password = await secrets.getRequired('service-password');
if (!registerSecret(password)) throw new Error('Secret is too short to register');
```

Der Standard-Umgebungsprovider liest für diesen Schlüssel `SECRET_SERVICE_PASSWORD`. Die Diagnose-Schwärzung deckt den registrierten Wert ab. Beschränken Sie den Zugriff auf Prozessspeicher, Umgebungsvariablen und externe Programme separat.

### Schritt 1: Sichere Verwaltung von Anmeldedaten {#step-1-secure-credential-management}

`SecretManager` stellt den gemeinsamen Provider-Vertrag bereit. Die implementierten Provider-Typen sind `env`, `local` und `git`. Konfigurieren Sie einen davon explizit und lassen Sie eine fehlende Anmeldeinformation fehlschlagen, bevor eine Operation beginnt. Der Umgebungsprovider speichert Werte für den aktuellen Prozess. Seine Quelle kann ein CI-Secret-Store oder die freigegebene Credential-Umgebung des Betreibers sein.

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');

await $.exec('docker', {
  args: ['login', 'registry.example.com', '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
  timeout: '30s',
});
```

Hier erreicht das Token Docker über die Standardeingabe (`stdin`). Beschränken Sie das Registry-Konto auf die benötigten Repositories und Operationen. Lokaler und Git-basierter Provider-Speicher haben eigene Anforderungen an Schlüssel und Zugriff. [Konfiguration der Secret-Provider](../../ops/secrets.md)

### Schritt 2: Eingabevalidierung und -bereinigung {#step-2-input-validation-and-sanitization}

Wählen Sie Befehle aus anwendungseigenen Operationen aus. Übergeben Sie Eingaben als Argumente und verwenden Sie den Optionstrenner der ausführbaren Datei, wo dies unterstützt wird. `shell: false` behält den lokalen Argumentvektor bei.

```typescript
import { $ } from '@xec-sh/core';

const branch = process.argv[2];
if (!branch || !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(branch)) {
  throw new Error('Provide a branch name');
}
await $.exec('git', { args: ['check-ref-format', '--branch', branch], shell: false });
await $.exec('git', { args: ['show', '--stat', '--end-of-options', branch], shell: false });
```

Bei Shell-Befehlen maskiert die getaggte Template-Interpolation Werte für die Ziel-Shell. Das Skript bestimmt selbst die Shell-Syntax und den Namen der ausführbaren Datei.

```typescript
import { $ } from '@xec-sh/core';

const fileName = process.argv[2];
if (!fileName) throw new Error('Provide a file name');
await $`ls -ld -- ${fileName}`;
```

Für Dateizugriffe, die auf ein Verzeichnis beschränkt sind, lösen Sie den realen Pfad auf und prüfen Sie die Eingrenzung. Der folgende Lesezugriff setzt voraus, dass das Verzeichnis und seine übergeordneten Verzeichnisse einem vertrauenswürdigen Konto gehören, damit kein anderer Akteur Pfade nach der Prüfung ersetzen kann.

```typescript
import { realpath, readFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const root = await realpath('./reports');
const requested = process.argv[2];
if (!requested) throw new Error('Provide a report path');
const file = await realpath(resolve(root, requested));
const inside = relative(root, file);
if (!inside || isAbsolute(inside) || inside === '..' || inside.startsWith(`..${sep}`)) {
  throw new Error('Report must be inside the configured directory');
}
const content = await readFile(file, 'utf8');
console.log(content);
```

Befehls-Timeouts und Ausgabegrenzen begrenzen den Ressourcenverbrauch. Sie wirken innerhalb der Berechtigungen des Prozesses. Verwenden Sie eine Betriebssystem-Sandbox, eine Container-Richtlinie oder ein dediziertes Konto, wenn Sie nicht vertrauenswürdige Programme ausführen.

### Schritt 3: Sichere SSH- und Remote-Verbindungen {#step-3-secure-ssh-and-remote-connections}

Verwenden Sie eine `known_hosts`-Datei, die aus einer unabhängig verifizierten Identität befüllt wurde. Der strenge Modus von Xec lehnt unbekannte oder geänderte Schlüssel ab.

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $, dispose } from '@xec-sh/core';

const server = $.ssh({
  host: 'deploy.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'deploy_ed25519'),
  knownHostsPath: join(homedir(), '.ssh', 'known_hosts'),
  hostKeyChecking: 'strict',
});

try {
  console.log(await server`id -un`.timeout('10s').text());
} finally {
  await dispose();
}
```

Eine Änderung des Host-Schlüssels erfordert eine Überprüfung über den vertrauenswürdigen Verwaltungskanal des Servers. `ssh-keyscan` kann einen Kandidatenschlüssel einsammeln, aber die Übernahme seiner Ausgabe ohne unabhängige Verifizierung würde genau dem gerade getesteten Netzwerkpfad vertrauen.
Verwenden Sie einen dedizierten Deployment-Schlüssel und schränken Sie die Rechte des Remote-Kontos ein.

### Schritt 4: Sichere Dateioperationen {#step-4-secure-file-operations}

Erstellen Sie temporäre Anmeldedaten in einem privaten Verzeichnis, verwenden Sie exklusive Dateierstellung und warten Sie die Bereinigung ab (`await`). Dieses Beispiel schreibt ein synthetisches Credential ausschließlich in sein eigenes neues Verzeichnis.

```typescript
import { chmod, mkdtemp, open, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = await mkdtemp(join(tmpdir(), 'xec-private-'));
try {
  await chmod(directory, 0o700);
  const file = await open(join(directory, 'credential.txt'), 'wx', 0o600);
  try {
    await file.writeFile('synthetic-example-credential', 'utf8');
    await file.sync();
  } finally {
    await file.close();
  }
} finally {
  await rm(directory, { recursive: true });
}
```

Die gezeigten Berechtigungen gelten für POSIX-Dateisysteme. Konfigurieren Sie unter Windows gleichwertige ACLs. Das Löschen einer Datei gibt ihren Verzeichniseintrag frei. Verschlüsselung im Ruhezustand und Lebenszyklusrichtlinien für Schlüssel bieten Schutz für Kopien, die in Snapshots, Backups und Speichergeräten verbleiben.

### Schritt 5: Audit-Protokollierung und Überwachung {#step-5-audit-logging-and-monitoring}

Abonnieren Sie Engine-Ereignisse und protokollieren Sie ein kleines, explizites Schema. Der Kern maskiert Befehlsereignisse. Anwendungsseitig hinzugefügter Kontext sollte Kennungen und Ergebnisse enthalten, nicht jedoch Anmeldedaten oder ganze Umgebungen.

```typescript
import { ExecutionEngine } from '@xec-sh/core';

const engine = new ExecutionEngine({ defaultTimeout: '10s' });
engine.on('command:start', event => {
  console.log(JSON.stringify({
    event: 'command:start',
    at: event.timestamp,
    adapter: event.adapter,
    command: event.command,
  }));
});
engine.on('command:complete', event => {
  console.log(JSON.stringify({
    event: 'command:complete',
    at: event.timestamp,
    duration: event.duration,
    exitCode: event.exitCode,
  }));
});
engine.on('command:error', event => {
  console.error(JSON.stringify({ event: 'command:error', at: event.timestamp, error: event.error }));
});

try {
  await engine.execute({ command: process.execPath, args: ['--version'], shell: false });
} finally {
  await engine.dispose();
}
```

Leiten Sie diese Datensätze an den Protokollierungsdienst der Umgebung weiter und konfigurieren Sie dessen Aufbewahrung, Zugriffskontrollen und Zustellungsüberwachung.

## Bewährte Praktiken {#best-practices}

- Fixieren Sie das Remote-Ziel, die Host-Identität und das Deployment-Artefakt.
- Halten Sie geheime Werte im gemeinsamen Provider- und Schwärzungsfluss.
- Geben Sie Automatisierungen dedizierte Anmeldedaten mit genau dem erforderlichen Berechtigungsumfang.
- Nutzen Sie die Standardeingabe für Anmeldedaten, wenn das Zielprogramm dies unterstützt.
- Validieren Sie Pfade und Operationsnamen, bevor ein Befehl den Zustand verändern kann.
- Warten Sie die Prozessbeendigung ab und prüfen Sie den resultierenden Zustand der Anwendung.

## Häufige Fallstricke {#common-pitfalls}

Eine Befehls-Blockliste lässt alternative Syntax und andere ausführbare Dateien offen. Definieren Sie die zulässige Operation und validieren Sie deren Argumente. Erzwingen Sie für beliebigen Code eine Isolation an der Betriebssystem- oder Container-Grenze.

Ein Transport-Timeout kann das Ergebnis einer Remote-Änderung ungewiss lassen. Prüfen Sie den dauerhaften Zustand der Anwendung, bevor Sie über einen erneuten Versuch entscheiden. [Fehlerbehandlung](./error-handling.md)

## Fehlerbehebung {#troubleshooting}

### Problem: Fehler wegen fehlender Berechtigung {#issue-permission-denied-errors}

Prüfen Sie das vorgesehene Konto und die Dateiberechtigungen, bevor Sie sie ändern.

```bash
id
ls -ld ~/.ssh
ls -l ~/.ssh/deploy_ed25519
```

Für einen eigenen POSIX-Deployment-Schlüssel sind die üblichen Berechtigungen `0700` für `.ssh` und `0600` für den privaten Schlüssel. Passen Sie nur die vorgesehenen Dateien an.

### Problem: SSH-Schlüsselauthentifizierung schlägt fehl {#issue-ssh-key-authentication-failing}

Prüfen Sie den Schlüsselpfad, den Remote-Benutzernamen und den verifizierten Host-Eintrag. Verwenden Sie dasselbe Konto und denselben Schlüssel in der Zugriffsrichtlinie des Servers.

```bash
ssh-keygen -F deploy.example.com -f ~/.ssh/known_hosts
ssh -o StrictHostKeyChecking=yes -i ~/.ssh/deploy_ed25519 deploy@deploy.example.com id -un
```

### Problem: Secret nicht gefunden {#issue-secret-not-found}

Prüfen Sie das Vorhandensein, ohne den Wert auszugeben.

```typescript
import { SecretManager } from '@xec-sh/ops';

const secrets = new SecretManager({ type: 'env' });
console.log(await secrets.has('registry-token') ? 'Credential configured' : 'Credential missing');
```

Dieser Provider verwendet `SECRET_REGISTRY_TOKEN`. Prüfen Sie die Provider-Konfiguration, wenn das Credential unter einem anderen Präfix oder Provider gespeichert wurde.

### Problem: Audit-Protokoll wird zu groß {#issue-audit-log-growing-too-large}

Konfigurieren Sie Rotation und Aufbewahrung im Log-Collector. Prüfen Sie die Zustellung, bevor Sie lokale Datensätze entfernen, und bewahren Sie Datensätze auf, die für eine Deployment-Wiederherstellung erforderlich sind.

## Verwandte Leitfäden {#related-guides}

- [Secret-Provider](../../ops/secrets.md)
- [Fehlerbehandlung](./error-handling.md)
- [Serververwaltung](../infrastructure/server-management.md)
