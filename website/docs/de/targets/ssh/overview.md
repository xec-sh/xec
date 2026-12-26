---
sidebar_position: 1
title: "SSH-Target-Überblick"
description: "Entfernte Befehlsausführung über SSH mit Connection Pooling, Sudo und Tunneling"
slug: "/de/docs/targets/ssh/overview"
locale: "de"
canonicalId: "targets/ssh/overview"
canonicalSha256: "cb68d800bb592637"
---

# SSH-Target-Überblick {#ssh-target-overview}

## Überblick {#overview}

SSH-Targets führen Befehle auf entfernten Hosts über den Connection Pool, die Host-Verifizierung, den Befehls-Lifecycle sowie die SFTP- und Weiterleitungs-APIs von Xec aus. Der veröffentlichte Adapter 0.13.0 delegiert Verbindungen und Protokolllebensdauern an [die SSH-Bibliothek](../../ssh/overview.md). Ein Verbindungsfehler vor dem Versand kann wiederholt werden; eine verlorene Befehlsantwort lässt sich nicht sicher erneut abspielen. Siehe [SSH-Zuverlässigkeit und Eigentümerschaft](./reliability.md).

```typescript
import { $ } from '@xec-sh/core';
import path from 'node:path';
import os from 'node:os';

// Shorthand: user@host[:port] — omitted user defaults to the local OS user
await $.ssh('deploy@web-1')`systemctl status nginx`;

// Object form — username is required here
await $.ssh({ host: 'web-1', username: 'deploy', privateKeyPath: path.join(os.homedir(), '.ssh/id_ed25519') })`uptime`;
```

## Target-Konfiguration {#target-configuration}

In `.xec/config.yaml` definierte Targets werden von der CLI (`xec on`, `xec in`, `$target` in Skripten) exakt in diese Felder aufgelöst – alles andere im YAML eines Targets wird nicht an die Verbindung weitergeleitet:

```yaml
# .xec/config.yaml
targets:
  hosts:
    production:
      host: prod.example.com
      user: deploy
      port: 22                    # optional, default 22
      privateKey: ~/.ssh/id_ed25519
      passphrase: ${SSH_KEY_PASSPHRASE}
      hostKeyChecking: strict     # strict (default) | accept-new | off
      knownHostsPath: ~/.ssh/known_hosts
      env:
        NODE_ENV: production
```

```bash
xec on hosts.production "systemctl status nginx"
xec on "hosts.web-*" "uptime" --parallel
```

Connection Pooling, Sudo und SFTP-Parallelität sind keine YAML-Einstellungen pro Target – sie sind eine prozessweite Adapter-Konfiguration. Siehe [Verbindungskonfiguration](./connection-config.md).

## Befehlsausführung {#command-execution}

`$.ssh(target)` gibt einen aufrufbaren Kontext zurück. Der Aufruf mit einem Template-Literal führt über SSH aus; verketten Sie vor dem Aufruf Methoden, um den Befehl zu konfigurieren:

```typescript
const web = $.ssh('deploy@web-1');

await web`ls -la`;
await web.env({ NODE_ENV: 'production' })`npm run build`;
await web.cd('/app')`git pull`;
await web.timeout(60_000)`./long-script.sh`;

// sudo prepends `sudo` to the command — do not write `sudo` yourself
await web`sudo systemctl restart nginx`.nothrow(); // fails without NOPASSWD; see sudo-security.md
```

Jede dieser Methoden gibt einen neuen Kontext zurück, sodass sie sich zusammensetzen lassen: `$.ssh(target).cd('/app').timeout('30s')`. Ein Timeout akzeptiert Millisekunden oder eine Dauerangabe als Zeichenkette.

Target-Kontexte teilen die getaggte Befehlsausführung und die Fluent-Befehlskonfiguration. Akzeptieren Sie die Befehlsfunktion, wenn ein Schritt lediglich einen Befehl ausführen muss:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

const restart = (target: CallableExecutionEngine['run'], service: string) =>
  target`systemctl restart ${service}`;

await restart($.ssh('deploy@web-1'), 'api');
await restart($.docker('api'), 'nginx');
```

Darüber hinaus bietet ein SSH-Kontext das, was nur SSH leisten kann: `.tunnel()`, `.reverseTunnel()`, `.uploadFile()`, `.downloadFile()`, `.uploadDirectory()` und `.downloadDirectory()`. Diese bleiben über `.with()` hinweg erhalten, sodass die Konfiguration eines Targets Sie nicht den Grund kostet, aus dem Sie es gewählt haben.

### Streaming {#streaming}

Das beim Aufruf des Kontexts zurückgegebene Objekt ist ein reguläres `ProcessPromise`:

```typescript
await $.ssh('deploy@web-1')`tail -f /var/log/app.log`.stdout(process.stdout);

for await (const line of $.ssh('deploy@web-1')`cat large-file.txt`) {
  console.log(line);
}

// Pipe between two hosts
await $.ssh('deploy@host1')`cat data.csv`
  .pipe($.ssh('deploy@host2')`import-data`);
```

## Dateiübertragung {#file-transfer}

SFTP-Operationen sind Methoden auf dem SSH-Kontext, kein separater Client:

```typescript
const web = $.ssh('deploy@web-1');

await web.uploadFile('./dist/app.js', '/var/www/app.js');
await web.downloadFile('/var/log/app.log', './app.log');
await web.uploadDirectory('./dist', '/var/www/html');
await web.downloadDirectory('/var/log/app', './logs');
```

Verzeichnisübertragungen erhalten leere Verzeichnisse und schließen versteckte Dateien ein, sofern ein `validate`-Callback sie nicht ausschließt. Symbolische Links und Spezialdateien werden weder durchlaufen noch kopiert. SFTP kann adapterweit deaktiviert werden (`sftp: { enabled: false }`); siehe [Verbindungskonfiguration](./connection-config.md).

## Sudo {#sudo}

```typescript
await $.ssh({
  host: 'web-1',
  username: 'deploy',
  sudo: { enabled: true, password: process.env['SUDO_PASSWORD'], passwordMethod: 'secure' }
})`apt-get update`;
```

Das Setzen von `sudo.enabled` umschließt den gesamten Befehl mit `sudo` (oder `sudo -u <user>`) – der von Ihnen geschriebene Befehl sollte nicht selbst mit `sudo` beginnen. Siehe [Sichere Sudo-Passwortbehandlung](./sudo-security.md) für die Passwortmethoden und deren tatsächliche Sicherheitseigenschaften.

## Port-Weiterleitung {#port-forwarding}

```typescript
const tunnel = await $.ssh('deploy@bastion').tunnel({
  localPort: 5432,
  remoteHost: 'db.internal',
  remotePort: 5432,
});
// localhost:5432 now reaches db.internal:5432 through bastion
await tunnel.close();
```

Es gibt weder dynamisches (SOCKS-)Forwarding noch Jump-Host-Verkettung – siehe [Tunneling](./tunneling.md) für das, was die beiden unterstützten Tunneltypen tatsächlich leisten.

## Fehlerbehandlung {#error-handling}

```typescript
import { ConnectionError, TimeoutError, CommandError } from '@xec-sh/core';

try {
  await $.ssh('deploy@web-1')`command`;
} catch (error) {
  if (error instanceof ConnectionError) {
    console.error(`Could not reach ${error.host}:`, error.originalError.message);
  } else if (error instanceof TimeoutError) {
    console.error(`Timed out after ${error.timeout}ms`);
  } else if (error instanceof CommandError) {
    console.error(`Exit ${error.exitCode}:`, error.stderr);
  }
}
```

Jeder vom Adapter geworfene Fehler erweitert `ExecutionError`, der ein stabiles `.kind` (`'connection-lost' | 'connection-refused' | 'timeout' | 'authentication' | 'host-key-mismatch' | 'command-failed' | ...`) und einen `.recoverable`-Getter trägt – verzweigen Sie anhand von `.kind`, nicht anhand von `.message`, da sich diese zwischen Versionen ändert. `error.code` ist eine feste Zeichenkette wie `'CONNECTION_FAILED'`, keine OS-errno; die errno (`ECONNREFUSED` usw.) befindet sich bei `ConnectionError` auf `error.originalError`.

Ein Befehl, dessen Abschluss nicht bestätigt werden kann, schlägt mit `kind: 'outcome-unknown'` und `recoverable: false` fehl. Xec spielt ihn nicht erneut ab, auch nicht über `.retry()`. Prüfen Sie vor einer expliziten Wiederholung die entfernte Auswirkung. Abbruch und Kanalschließung beweisen nicht die Beendigung abgekoppelter (detached) entfernter Prozesse.

## Ereignisse {#events}

```typescript
$.on('ssh:connect', ({ host, port }) => console.log(`connected to ${host}:${port}`));
$.on('ssh:reconnect', ({ host, attempts }) => console.log(`reconnecting to ${host}, attempt ${attempts}`));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
```

Weitere echte Ereignisse sind: `ssh:disconnect`, `ssh:execute`, `ssh:key-validated`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed` sowie die adapterunabhängigen Ereignisse `connection:open` / `connection:close`.

## Interaktive Terminals {#interactive-terminals}

Verwenden Sie die bestehende Klasse `SSHClient` über `@xec-sh/ssh` für [interaktive PTY-Shells](./interactive-shell.md), unabhängig verifizierte Host-Pins, abbrechbaren Verbindungsaufbau und begrenzte Shell-Anfragen.

## Verwandte Dokumentation {#related-documentation}

- [Authentifizierung](./authentication.md) - Passwort- und Private-Key-Authentifizierung, Host-Key-Verifizierung
- [Verbindungskonfiguration](./connection-config.md) - Pooling, Timeouts und adapterweite Einstellungen
- [Tunneling](./tunneling.md) - Lokale und umgekehrte Port-Weiterleitung
- [Batch-Operationen](./batch-operations.md) - Befehle über mehrere Hosts hinweg ausführen
- [Sichere Sudo-Passwortbehandlung](./sudo-security.md) - Methoden zur Übergabe von Sudo-Passwörtern
- [SSH-Adapter-API](../../core/execution-engine/adapters/ssh-adapter.md) - API-Referenz
