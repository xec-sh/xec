---
title: "Wiederverwendung von Verbindungen"
description: "Wiederholte SSH-Handshakes vermeiden, ohne Operationslebenszyklen zu teilen"
slug: "/de/docs/core/execution-engine/performance/connection-reuse"
locale: "de"
canonicalId: "core/execution-engine/performance/connection-reuse"
canonicalSha256: "8c7a48b1eb5a822a"
---

# Wiederverwendung von Verbindungen {#connection-reuse}

Verwenden Sie authentifizierte SSH-Verbindungen für zusammengehörige Operationen wieder. Halten Sie Abbruch-, Ausgabe- und Abschlussnachweise für jeden Befehl getrennt.

## Übersicht {#overview}

Die Wiederverwendung von Verbindungen ist adapterspezifisch:

- **SSH** bündelt aktive Verbindungen nach ihrer vollständigen Authentifizierungs- und Vertrauensidentität im Pool.
- **Docker** und **Kubernetes** rufen für jeden Befehl ihre native CLI auf. Eine etwaige Wiederverwendung von Daemon-Verbindungen liegt bei diesen Tools, nicht bei einem Xec-Pool.
- Die **lokale** Ausführung startet einen Prozess und hat keine Transportverbindung zur Wiederverwendung.

Die kommende Implementierung in 0.13 verlagert das SSH-Pooling in `@xec-sh/ssh`. Core nutzt diesen einzigen Eigentümer, statt einen eigenen doppelten Pool vorzuhalten. Siehe [Connection-Pooling](/de/docs/core/execution-engine/features/connection-pooling) für Versionsgrenzen, Standardwerte und Fehlerverhalten.

## SSH-Connection-Pooling {#ssh-connection-pooling}

### Automatische Wiederverwendung {#automatic-reuse}

```typescript
import { $ } from '@xec-sh/core';

const target = {
  host: 'server.example.com', username: 'deploy',
  agent: process.env.SSH_AUTH_SOCK,
  hostKeyChecking: 'strict' as const,
};
if (!target.agent) throw new Error('Start an SSH agent and load the deployment key');

try {
  await $.ssh(target)`uptime`;
  await $.ssh(target)`df -h`;
} finally {
  await $.dispose();
}
```

Beide Kontexte teilen dieselbe Engine und effektive Verbindungsidentität. Das Erstellen eines Kontexts baut noch keine Verbindung auf; erst der erste Befehl öffnet und authentifiziert einen Transport. Ein anderes Passwort, ein anderer Schlüssel, Agent oder eine andere Vertrauensrichtlinie erhält eine eigene Verbindung.

### Pool-Konfiguration {#pool-configuration}

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        maxConnections: 10,
        idleTimeout: 60_000,
        maxLifetime: 3_600_000,
        keepAliveInterval: 30_000,
      },
    },
  },
}));

try {
  // A bounded operation owns run and any target contexts derived from it.
} finally {
  await run.dispose();
}
```

Die Kapazität umfasst ausstehende Authentifizierungen und langlebige Tunnel-Leases. Ein ausgelasteter Pool weist eine neue Identität ab, anstatt eine aktive Operation zu verdrängen. Max-Age und Leerlauf-Bereinigung greifen, sobald eine Verbindung nicht mehr genutzt wird. Die alten `multiplexing`-Einstellungen implementierten keine OpenSSH-Control-Sockets und werden in 0.13 abgelehnt.

### Den Pool beobachten {#observing-the-pool}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:pool-metrics', ({ metrics }) => {
  console.log({ active: metrics.activeConnections, idle: metrics.idleConnections,
    reused: metrics.reuseCount });
});
$.on('ssh:reconnect', ({ host, attempts }) => {
  console.log('retrying handshake', host, attempts);
});
```

`activeConnections` zählt Verbindungen, keine Befehle. Ein Reconnect-Ereignis kündigt einen Versuch an, nicht dessen Erfolg. Keines der Ereignisse belegt, dass eine entfernte Mutation abgeschlossen wurde; nutzen Sie das Befehlsergebnis und gleichen Sie unklare Ergebnisse ab.

## Docker und Kubernetes {#docker-and-kubernetes}

Jeder Befehl ist ein separater `docker exec`/`docker run`- oder `kubectl exec`-Aufruf. Verwenden Sie Target-Kontexte für bessere Lesbarkeit und gemeinsame Konfiguration; erwarten Sie keinen persistenten SSH-ähnlichen Transport und konfigurieren Sie für diese Adapter keinen nicht existierenden Pool.

## Best Practices {#best-practices}

Verwenden Sie eine Engine für zusammengehörige Aufgaben wieder, geben Sie sie nach Abschluss der Arbeit frei und begrenzen Sie die Nebenläufigkeit auf die tatsächliche Kapazität des Servers. Beobachten Sie fehlgeschlagene Handshakes getrennt von der Befehlslatenz. Führen Sie keine Benchmarks einer aufgewärmten Verbindung als Kaltstart-Login durch und umgehen Sie niemals die Host-Verifizierung, um Latenz zu sparen. In 0.13 prüft jede Ausleihe aus dem Pool den gespeicherten Host-Schlüssel erneut gegen die aktuelle Vertrauensrichtlinie.

## Implementierung {#implementation}

- `packages/ssh/src/connection-pool.ts`: Eigentümerschaft von Verbindungen und Listenern.
- `packages/core/src/adapters/ssh/index.ts`: Core-Anpassung für Befehle, Streams und Ergebnisse.

## Siehe auch {#see-also}

- [Connection-Pooling](/de/docs/core/execution-engine/features/connection-pooling)
- [Leistungsoptimierung](/de/docs/core/execution-engine/performance/optimization)
- [SSH-Adapter](/de/docs/core/execution-engine/adapters/ssh-adapter)
- [Parallele Ausführung](/de/docs/core/execution-engine/performance/parallel-execution)
