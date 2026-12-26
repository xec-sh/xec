---
sidebar_position: 3
title: "SSH-Verbindungskonfiguration"
description: "Verbindungs-Pooling, Timeouts und adapterweite SSH-Konfiguration"
slug: "/de/docs/targets/ssh/connection-config"
locale: "de"
canonicalId: "targets/ssh/connection-config"
canonicalSha256: "b7b5df76bd0e91da"
---

# SSH-Verbindungskonfiguration {#ssh-connection-configuration}

## Überblick {#overview}

Es gibt zwei verschiedene Konfigurationsebenen. Befehlsbezogene Optionen (`host`, `username`, `privateKey`, `hostKeyChecking`, ...) werden unter [Authentifizierung](./authentication.md) behandelt und bei jedem `$.ssh({...})`-Aufruf angegeben. Diese Seite behandelt die andere Ebene: adapterweite Einstellungen – Größe des Verbindungspools, SFTP-Nebenläufigkeit, `sudo`-Standardwerte –, die für jede SSH-Verbindung gelten, die der Prozess herstellt, und einmalig statt pro Aufruf konfiguriert werden.

## Verbindungs-Pooling {#connection-pooling}

Pooling ist standardmäßig aktiviert. Aufrufe an denselben Host über denselben `$.ssh(...)`-Kontext verwenden eine zugrunde liegende Verbindung gemeinsam:

```typescript
const web = $.ssh('deploy@web-1');
await web`uptime`;   // opens a connection
await web`df -h`;    // reuses it
```

Verbindungen werden nach Benutzername, Host, Port **und** einem Fingerabdruck der Zugangsdaten (Schlüssel/Passphrase/Passwort, gehasht – niemals im Klartext gespeichert oder protokolliert) gepoolt. Zwei Aufrufe mit unterschiedlichen Zugangsdaten für dasselbe `user@host` erhalten getrennte Verbindungen, anstatt stillschweigend eine zu teilen.

### Pool-Standardwerte {#pool-defaults}

| Einstellung | Standard | Bedeutung |
|---|---|---|
| `enabled` | `true` | Pooling ein/aus |
| `maxConnections` | `10` | Obergrenze pro Adapterinstanz |
| `idleTimeout` | `300000` (5 Min.) | Inaktive Verbindungen werden danach geschlossen |
| `maxLifetime` | `3600000` (1 Std.) | Inaktive Verbindungen werden danach zum Recycling freigegeben; aktive Leases bleiben erhalten |
| `keepAlive` | `true` | Keep-Alive in einem festen Intervall senden |
| `keepAliveInterval` | `30000` (30 Sek.) | Wie oft |
| `autoReconnect` | `true` | Eine beim Checkout als tot erkannte gepoolte Verbindung neu verbinden |
| `maxReconnectAttempts` | `3` | Bevor aufgegeben und eine neue Verbindung geöffnet wird |
| `reconnectDelay` | `1000` | Basisverzögerung zwischen Verbindungsversuchen (multipliziert mit der Versuchsnummer) |

Keep-Alive verwendet SSH-Transportanfragen. Es führt keine Shell-Befehle auf dem entfernten Host aus.

### Adapterweite Konfiguration anwenden {#applying-adapter-wide-configuration}

In `.xec/config.yaml` gibt es keine zielbezogene Pool-Konfiguration – der Target-Resolver der CLI (`apps/xec/src/utils/command-base.ts`) leitet lediglich `host`, `username`, `port`, `privateKey`, `password`, `passphrase`, `hostKeyChecking`, `knownHostsPath` und `env` von einem konfigurierten Ziel an `$.ssh(...)` weiter. Pool-, SFTP- und `sudo`-Einstellungen werden im Code einmalig für den gesamten Prozess konfiguriert:

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 20,
        idleTimeout: 600_000,
      },
      sftp: { enabled: true, concurrency: 10 },
      hostKeyChecking: 'strict',
      sudo: { enabled: false, method: 'stdin' },
    },
  },
});
```

`configure()` ersetzt die Standard-`$`-Instanz – rufen Sie es daher einmal beim Start auf, bevor `$.ssh(...)` verwendet wird. Für mehrere unabhängige Konfigurationen im selben Prozess konstruieren und registrieren Sie Adapter stattdessen direkt:

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const highTraffic = new SSHAdapter({
  connectionPool: { enabled: true, maxConnections: 50, idleTimeout: 600_000 },
});
$.registerAdapter('ssh', highTraffic);
```

### Pool-Verhalten {#pool-behavior}

1. Eine ausgeliehene Verbindung wird mit `.isConnected()` getestet; ist sie tot und `autoReconnect` aktiviert, versucht der Adapter die Verbindung erneut herzustellen (bis zu `maxReconnectAttempts`, mit steigender Verzögerung pro Versuch), bevor er darauf zurückfällt, eine neue Verbindung zu öffnen.
2. Ein Verbindungsfehler vor dem Absenden des Befehls kann wiederholt werden. Sobald ein Befehl den Server möglicherweise erreicht hat, wird eine unterbrochene Antwort an den Aufrufer gemeldet, sodass dieser Auswirkungen abgleichen kann, bevor er es erneut versucht.
3. Ein Hintergrunddurchlauf läuft alle 60 Sekunden und schließt Verbindungen, die länger als `idleTimeout` inaktiv sind, älter als `maxLifetime` sind oder als tot erkannt wurden – Verbindungen mit einem laufenden Befehl werden niemals mitten in der Nutzung verdrängt.
4. Ist der Pool bei `maxConnections` angelangt und wird eine neue Verbindung benötigt, wird die am längsten ungenutzte inaktive Verbindung (LRU) verdrängt, um Platz zu schaffen.

### Metriken {#metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ connectionPool: { enabled: true } });
$.registerAdapter('ssh', adapter);

await $.ssh('deploy@web-1')`uptime`;

const metrics = adapter.getConnectionPoolMetrics();
// { activeConnections, idleConnections, totalConnections, connectionsCreated,
//   connectionsDestroyed, connectionsFailed, reuseCount, averageIdleTime,
//   averageUseCount, lastCleanup }
```

## Timeouts {#timeouts}

Es gibt zwei unabhängige Timeouts:

- **Timeout für die Befehlsausführung** – wie lange ein einzelner Befehl laufen darf, bevor er beendet wird. Wird pro Aufruf mit `.timeout(ms)` auf dem SSH-Kontext oder global über `configure({ defaultTimeout: 30_000 })` festgelegt (30s ist der integrierte Standardwert, den alle Adapter gemeinsam nutzen, nicht SSH-spezifisch).

  ```typescript
  await $.ssh('deploy@web-1').timeout(300_000)`long-running-backup.sh`;
  ```

- **Verbindungs-/Handshake-Timeout** – wie lange der Aufbau des TCP+SSH-Handshakes dauern darf. Setzen Sie `readyTimeout` am SSH-Ziel oder verwenden Sie `defaultConnectOptions` am Adapter für einen gemeinsamen Standardwert.

  ```typescript
  import { SSHAdapter } from '@xec-sh/core';

  const adapter = new SSHAdapter({ defaultConnectOptions: { readyTimeout: 30_000 } });
  $.registerAdapter('ssh', adapter);
  ```

Ein Befehl, der in ein Timeout läuft, entfernt seine Verbindung aus dem Pool (sie könnte sich mitten in einem Schreibvorgang auf einem Kanal befinden, der dem Aufrufer nicht mehr gehört), statt sie zur Wiederverwendung zurückzugeben.

## SFTP-Nebenläufigkeit {#sftp-concurrency}

Die Dateiübertragung (`uploadFile`, `downloadFile`, `uploadDirectory`) nutzt SFTP, das deaktiviert oder angepasst werden kann:

```typescript
import { SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ sftp: { enabled: true, concurrency: 5 } }); // 5 is the default
$.registerAdapter('ssh', adapter);
```

Mit `sftp.enabled: false` lösen `uploadFile`/`downloadFile`/`uploadDirectory` einen `AdapterError` aus, anstatt eine Verbindung herzustellen.

## Fehlerbehebung {#troubleshooting}

| Symptom | Wahrscheinliche Ursache | Was zu ändern ist |
|---|---|---|
| Verbindung hängt und läuft dann ins Timeout | Firewall oder falscher Port | `defaultConnectOptions.readyTimeout`, Port überprüfen |
| `HOST KEY VERIFICATION FAILED` | Host wurde neu aufgesetzt oder etwas fängt die Verbindung ab | Neuen Fingerabdruck über einen vertrauenswürdigen Kanal prüfen, dann den gepinnten Schlüssel ersetzen |
| Pool erschöpft / Befehle stauen sich auf | `maxConnections` für das Fan-out zu niedrig | `connectionPool.maxConnections` erhöhen |
| Jeder Befehl öffnet eine neue Verbindung | Pooling deaktiviert, unterschiedliche Verbindungseinstellungen oder eine fehlerhafte Verbindung | Pool-Einstellungen prüfen und Authentifizierungs- sowie Endpunktoptionen stabil halten |

## Verwandte Dokumentation {#related-documentation}

- [SSH-Überblick](./overview.md) - Grundlagen und Befehlsausführung
- [Authentifizierung](./authentication.md) - Befehlsbezogene Verbindungs- und Auth-Optionen
- [Tunneling](./tunneling.md) - Portweiterleitung über eine gepoolte Verbindung
- [Stapeloperationen](./batch-operations.md) - Gleichzeitige Ausführung auf vielen Hosts
