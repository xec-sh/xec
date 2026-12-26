---
title: "Verbindungs-Pooling"
description: "Begrenzte Wiederverwendung von SSH-Verbindungen, nebenläufige Leases und Wiederherstellung"
slug: "/de/docs/core/execution-engine/features/connection-pooling"
locale: "de"
canonicalId: "core/execution-engine/features/connection-pooling"
canonicalSha256: "1aab4f03ead03eef"
---

# Verbindungs-Pooling {#connection-pooling}

Die SSH-Authentifizierung ist aufwendig. Verwenden Sie eine authentifizierte Verbindung für Befehle wieder, die dieselben Anmeldedaten und Vertrauensrichtlinien teilen, während Abbruch und Lebensdauer jeder einzelnen Operation getrennt bleiben.

> Die nachfolgenden Verträge zu Eigentümerschaft und strenger Vertrauensprüfung beschreiben die kommende Implementierung in Version 0.13. Die veröffentlichte Version 0.12 bietet weder das eigenständige Paket `@xec-sh/ssh` noch eine erneute Prüfung von `known_hosts` vor jeder Ausleihe aus dem Pool.

## Überblick {#overview}

`@xec-sh/ssh` verwaltet Verbindungen, begrenzte Zulassung (Admission), Leases und Tunnel-Listener.
Der SSH-Adapter von Core nutzt diesen Pool für die Befehlsausführung und Dateiübertragungen. Er übernimmt das Shell-Quoting, `sudo` sowie die Ausführungsergebnisse und unterhält keinen zweiten Pool.

Ein Pool gehört zu genau einem Adapter. Das Erstellen eines weiteren Zielkontexts auf derselben Engine ist kostengünstig und kann diesen Pool wiederverwenden. Unterschiedliche Engines teilen keine Verbindungen.

## SSH-Verbindungs-Pooling {#ssh-connection-pooling}

### Grundlegende Verwendung {#basic-usage}

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

const remote = $.ssh({
  host: 'server.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
  hostKeyChecking: 'strict',
});

try {
  await remote`uptime`;
  await remote`df -h`;
} finally {
  await $.dispose();
}
```

Vertrauen Sie zuerst dem verifizierten Schlüssel des Servers in der ausgewählten `known_hosts`-Datei. Ein Ziel muss eine Authentifizierungsmethode deklarieren; das bloße Erstellen eines Kontexts authentifiziert noch nicht.

### Pool-Konfiguration {#pool-configuration}

Konfigurieren Sie die Verbindungsverwaltung auf dem Adapter und nicht auf jedem einzelnen Ziel:

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300_000,
        maxLifetime: 3_600_000,
        keepAlive: true,
        keepAliveInterval: 30_000,
        autoReconnect: true,
        maxReconnectAttempts: 3,
        reconnectDelay: 1_000,
      },
    },
  },
}));

try {
  // Use run.ssh(...) for this operation's remote work.
} finally {
  await run.dispose();
}
```

Dies sind die Standardwerte. Zeitangaben erfolgen in Millisekunden. `maxConnections` muss eine positive Ganzzahl sein und umfasst ausstehende Handshakes, aktive Verbindungen sowie inaktive Verbindungen. Bei Erreichen der Kapazitätsgrenze kann der Pool eine inaktive Verbindung schließen; bestehen ausschließlich aktive Verbindungen, lehnt er die Zulassung mit `ENOBUFS` ab. Er beendet keinen aktiven Befehl, um Platz zu schaffen, und führt keine unbegrenzte Warteschlange für freie Kapazität.

`idleTimeout: 0` deaktiviert die Verdrängung inaktiver Verbindungen. `maxLifetime: 0` deaktiviert die altersbedingte Rotation.
Die regelmäßige Bereinigung läuft jede Minute und entfernt niemals einen aktiven Lease. Eine abgelaufene Verbindung wird geschlossen, sobald ihr letzter Lease freigegeben wird. `enabled: false` erstellt pro Operation eine eigene Verbindung und schließt sie bei Freigabe; die Kapazitätsgrenze gilt dennoch.

### Pool-Metriken {#pool-metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('ssh') as SSHAdapter;
const metrics = adapter.getConnectionPoolMetrics();
console.log(metrics.activeConnections, metrics.idleConnections, metrics.reuseCount);
```

`activeConnections` zählt Verbindungen mit einem oder mehreren Leases, nicht die Anzahl der Befehle. `totalConnections` zählt etablierte Pool-Einträge; ausstehende Handshakes belegen Kapazität, gelten aber noch nicht als etablierte Einträge. Der Snapshot enthält außerdem `connectionsCreated`, `connectionsDestroyed`, `connectionsFailed`, `averageIdleTime`, `averageUseCount` und `lastCleanup`.

Geben Sie die besitzende Engine frei (`dispose`), um alle Ressourcen zu schließen. Ein Zielkontext verfügt über keine separaten Operationen wie `disconnect`, `warmPool` oder `drainPool`.

## Lebenszyklusereignisse von Verbindungen {#connection-lifecycle-events}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:connect', ({ host, port }) => console.log('connected', host, port));
$.on('ssh:disconnect', ({ host, reason }) => console.log('disconnected', host, reason));
$.on('ssh:reconnect', ({ host, attempts }) => console.log('retrying handshake', host, attempts));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
$.on('ssh:pool-cleanup', ({ cleaned, remaining }) => console.log('cleanup', cleaned, remaining));
```

Ein Reconnect-Ereignis kündigt den nächsten Handshake-Versuch an; es ist keine Bestätigung für eine erfolgreiche Verbindung. Halten Sie Observer frei von Exceptions. Ein Fehler in einem Admission-Observer gibt diese Zulassung frei und meldet `SSH_OBSERVER_ERROR`. Fehler bei Hintergrundbeobachtungen werden beim Freigeben (Disposal) gemeldet, ohne laufende, unabhängige Aufgaben zu unterbrechen.

### Integritätsprüfungen {#health-checks}

Protokoll-Keepalives erkennen unterbrochene Transporte. Vor der Wiederverwendung einer aktiven Verbindung prüft der Client den gespeicherten Host-Schlüssel gegen die aktuelle `known_hosts`-Datei, einen expliziten Pin oder einen Verifier. Ein widerrufener oder abgelehnter Schlüssel stoppt die Zulassung ohne Neuverbindung und zieht die Verbindung nach Abschluss bestehender Leases aus dem Verkehr. Aktive Remote-Arbeit wird durch eine nachträgliche Bearbeitung der Vertrauensdatei nicht stillschweigend unterbrochen.

## Multi-Host-Pooling {#multi-host-pooling}

Die Identität umfasst die effektive Verbindungskonfiguration: Host, Port, Konto, Authentifizierungsmaterial, Agent-Identität, Algorithmen und Verifizierungsrichtlinie. Anmeldedaten werden im internen Schlüssel gehasht und nicht in Metriken offengelegt. Unterschiedliche Passwörter, Schlüsselbytes oder Vertrauensrichtlinien können keine gemeinsame Verbindung nutzen.
Eine Private-Key-Datei wird bei jeder Anforderung mit einer Größenbegrenzung gelesen; genau diese Bytes werden sowohl für die Identität als auch für die Authentifizierung verwendet, sodass ein Rotieren der Datei die Verbindungsidentität ändert. Abbruchsignale gehören zu einer Operation, nicht zur Identität.

Nebenläufige Operationen auf dasselbe Ziel teilen sich dessen Verbindung über unabhängige Leases. Unabhängige Ziele fordern Verbindungen unabhängig bis zur Kapazitätsgrenze des Pools an.

## Leistungsoptimierung {#performance-optimization}

### Muster für die Wiederverwendung von Verbindungen {#connection-reuse-patterns}

Halten Sie eine Engine für eine zusammengehörige Abfolge von Operationen aktiv. Das Neuerstellen der Engine für jeden Befehl verwirft die Einsparungen bei der Authentifizierung. Begrenzen Sie die Lebensdauer der Engine andererseits über einen eindeutigen Eigentümer mit zuverlässiger Bereinigung im `finally`-Block; lassen Sie keine globalen Sockets nach Abschluss eines Jobs geöffnet.

Wählen Sie die Kapazität anhand der Anzahl unterschiedlicher gleichzeitiger Verbindungsidentitäten, nicht bloß anhand der Anzahl der Befehle. Eine einzige SSH-Verbindung kann mehrere Befehlskanäle tragen. Die Kanallimits des SSH-Servers gelten weiterhin.

## Verbindungs-Multiplexing {#connection-multiplexing}

SSH-Kanäle multiplexen Befehle und Übertragungen über gepoolte Verbindungen. Dies nutzt keine OpenSSH-`ControlMaster`-Sockets. Die alte `multiplexing`-Konfiguration hatte keine Laufzeitimplementierung; Version 0.13 entfernt sie und lehnt übergebene Werte ab. Konfigurieren Sie `connectionPool` für die tatsächliche Wiederverwendung von Verbindungen.

## Fehlerbehandlung {#error-handling}

`autoReconnect` wiederholt ausschließlich einen Handshake, der vor dem Versand eines Befehls mit einem autoritativen `ECONNRESET` oder `EPIPE` fehlgeschlagen ist. `maxReconnectAttempts` gibt die Anzahl zusätzlicher Versuche an; `3` erlaubt höchstens vier Handshakes. Abbruch, Authentifizierungsablehnung und Host-Key-Ablehnung werden niemals wiederholt.

Der Pool wiederholt niemals einen bereits abgesetzten Befehl. Der Verlust einer Bestätigung, der Abbruch eines laufenden Befehls oder das Erreichen seines Zeitlimits kann das Ergebnis auf der Gegenseite ungewiss lassen. Core meldet `ExecutionOutcomeUnknownError`; `.nothrow()` macht aus dieser Ungewissheit kein abgeschlossenes Befehlsergebnis. Prüfen Sie die Auswirkungen auf dem Zielsystem, bevor Sie einen weiteren Versuch in Betracht ziehen. Siehe [SSH-Zuverlässigkeit](/de/docs/targets/ssh/reliability).

## Bewährte Praktiken {#best-practices}

### Empfohlen ✅ {#dos-}

- Deklarieren Sie Authentifizierung und verifiziertes Vertrauen explizit.
- Verwenden Sie eine einzige verwaltete Engine für zusammengehörige Operationen wieder und warten Sie deren Freigabe (`dispose`) ab.
- Dimensionieren Sie die Kapazität für unterschiedliche gleichzeitige Identitäten und langlebige Tunnel.
- Nutzen Sie Metriken und tatsächliche Ergebnisse, um Ressourcenengpässe von Fehlern zu unterscheiden.

### Zu vermeiden ❌ {#donts-}

- Behandeln Sie ein Timeout oder eine verlorene Antwort nicht als Beweis dafür, dass eine Änderung auf dem Zielsystem fehlgeschlagen ist.
- Deaktivieren Sie nicht die Host-Verifizierung, um eine gepoolte Verbindung wiederverwendbar zu machen.
- Erhöhen Sie nicht die Kapazität, um geleakte Leases oder ungeschlossene Tunnel-Handles zu kaschieren.
- Beenden Sie den Prozess nicht, bevor die besitzende Engine die Bereinigung abgeschlossen hat.

## Implementierungsdetails {#implementation-details}

- `packages/ssh/src/connection-pool.ts`: Zulassung (Admission), Leases, Ausmusterung und Tunnel.
- `packages/ssh/src/connection-identity.ts`: effektive Authentifizierungs-/Vertrauensidentität.
- `packages/ssh/src/connection-pool-metrics.ts`: Pool-Snapshots.
- `packages/core/src/adapters/ssh/index.ts`: Anpassung von Befehlen und Ergebnissen.

## Siehe auch {#see-also}

- [SSH-Adapter](/de/docs/core/execution-engine/adapters/ssh-adapter)
- [Verbindungswiederverwendung](/de/docs/core/execution-engine/performance/connection-reuse)
- [SSH-Tunneling](/de/docs/targets/ssh/tunneling)
- [Fehlerbehandlung](/de/docs/core/execution-engine/features/error-handling)
