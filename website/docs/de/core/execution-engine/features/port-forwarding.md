---
title: "Port-Weiterleitung"
description: "Erreichen entfernter Dienste über eigene SSH- und Kubernetes-Weiterleitungen"
slug: "/de/docs/core/execution-engine/features/port-forwarding"
locale: "de"
canonicalId: "core/execution-engine/features/port-forwarding"
canonicalSha256: "1cd23a91a5313b68"
---

# Port-Weiterleitung {#port-forwarding}

Eine Weiterleitung stellt einen entfernten Dienst über einen lokalen Listener
bereit. Eine umgekehrte SSH-Weiterleitung stellt einen lokalen Dienst über einen
Listener auf dem SSH-Server bereit. Behalten Sie das Handle über die gesamte
Operation hinweg und schließen Sie es im `finally`-Block.

## Überblick {#overview}

- Lokale SSH-Tunnel leiten an einen entfernten Host und Port weiter.
- Umgekehrte SSH-Tunnel leiten einen entfernten Listener an einen lokalen Host
  und Port weiter.
- Kubernetes-Weiterleitungen stellen einen bestimmten Pod-Port über `kubectl`
  bereit.

Verwenden Sie vom Betriebssystem zugewiesene Ports, wenn der Aufrufer die
zurückgegebene Adresse verwenden kann. Die Anwendung, die die Weiterleitung
nutzt, bleibt weiterhin für die Dienstauthentifizierung und -bereitschaft
verantwortlich.

## SSH-Port-Weiterleitung {#ssh-port-forwarding}

### Lokale Port-Weiterleitung {#local-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({
  localHost: '127.0.0.1',
  remoteHost: 'api.internal',
  remotePort: 8080,
});
try {
  const response = await fetch(`http://127.0.0.1:${tunnel.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await tunnel.close();
  await dispose();
}
```

Das zurückgegebene Handle stellt `localPort`, `localHost`, `remoteHost`,
`remotePort`, `isOpen` und `closed` bereit. `open()` öffnet einen
geschlossenen lokalen Tunnel erneut.

### Umgekehrte Port-Weiterleitung {#reverse-port-forwarding}

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.reverseTunnel({
  remoteHost: '127.0.0.1', remotePort: 8080,
  localHost: '127.0.0.1', localPort: 3000,
});
try {
  await remote`curl --fail --silent --show-error --max-time 5 http://127.0.0.1:${tunnel.remotePort}/health`;
} finally {
  await tunnel.close();
  await dispose();
}
```

Der lokale Dienst muss bereits laufen. Der entfernte Listener bindet
standardmäßig an Loopback. Binden Sie eine andere Adresse nur dann, wenn die
Zugriffsrichtlinie des Deployments diese Freigabe erfordert.

## Kubernetes-Port-Weiterleitung {#kubernetes-port-forwarding}

Die Pod-API wartet darauf, dass `kubectl` Bereitschaft meldet, bevor das Handle
zurückgegeben wird. Verwenden Sie den zurückgegebenen Port, auch bei der
Auswahl eines dynamischen Ports.

```typescript
import { $ } from '@xec-sh/core';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const forward = await pod.portForwardDynamic(3000, { timeout: 10_000 });
try {
  const response = await fetch(`http://127.0.0.1:${forward.localPort}/health`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Health check returned ${response.status}`);
} finally {
  await forward.close();
}
```

Für einen festen lokalen Port verwenden Sie `pod.portForward(8080, 3000, options)`.
Die Weiterleitung meldet `localPort`, `remotePort`, `isOpen`, `open()` und
`close()`.

## Mehrere Weiterleitungen {#multiple-forwards}

Wenn Sie einen Batch öffnen, behalten Sie erfolgreiche Handles auch dann, wenn
ein anderer Öffnungsvorgang fehlschlägt. Warten Sie vor der Bereinigung auf
alle Öffnungsergebnisse, damit auch ein verspäteter Erfolg geschlossen wird.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const opened = await Promise.allSettled([
  remote.tunnel({ remoteHost: 'api.internal', remotePort: 8080 }),
  remote.tunnel({ remoteHost: 'metrics.internal', remotePort: 9090 }),
]);
const handles = opened.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
try {
  const failures = opened.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward setup failed');
  console.log(handles.map(handle => handle.localPort));
} finally {
  const closed = await Promise.allSettled(handles.map(handle => handle.close()));
  await dispose();
  const failures = closed.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
  if (failures.length) throw new AggregateError(failures, 'Forward cleanup failed');
}
```

Dieselbe Eigentumsregel gilt für mehrere Pod-Weiterleitungen.

## Sicherheitsüberlegungen {#security-considerations}

Binden Sie Listener an Loopback, überprüfen Sie SSH-Host-Identitäten und
pinnen Sie Kubernetes-Kontext und -Namespace. Die Weiterleitung gewährt Zugriff
über die Berechtigungen des SSH- oder Kubernetes-Kontos. Wenden Sie zusätzlich
die eigene Authentifizierungs- und Autorisierungsrichtlinie des Zieldienstes an.

## Anwendungsfälle {#use-cases}

### Datenbankzugriff {#database-access}

Verwenden Sie den Datenbank-Client über den zurückgegebenen Listener. Dieses
Beispiel setzt voraus, dass die PostgreSQL-Authentifizierung für `psql` über
eine freigegebene Passwortdatei oder Umgebungsvariablen konfiguriert ist.

```typescript
import { $, dispose } from '@xec-sh/core';

const remote = $.ssh('deploy@bastion.example.com');
const tunnel = await remote.tunnel({ remoteHost: 'postgres.internal', remotePort: 5432 });
try {
  await $.exec('psql', {
    args: ['--host', '127.0.0.1', '--port', String(tunnel.localPort),
      '--dbname', 'app', '--set', 'ON_ERROR_STOP=1', '--command', 'SELECT 1'],
    shell: false,
    timeout: '10s',
  });
} finally {
  await tunnel.close();
  await dispose();
}
```

### Debuggen eines entfernten Pods {#debugging-a-remote-pod}

Geben Sie den Inspector des Pods auf einem dynamischen lokalen Port frei und
halten Sie ihn offen, bis der Bediener fertig ist. Die Anwendung muss ihren
Inspector zuvor aktiviert haben.

```typescript
import { $ } from '@xec-sh/core';
import { confirm } from '@xec-sh/kit';

const pod = $.k8s({ pod: 'api-0', namespace: 'staging', context: 'staging' }).pod('api-0');
const inspector = await pod.portForwardDynamic(9229, { timeout: 10_000 });
try {
  console.log(`Inspector is available at 127.0.0.1:${inspector.localPort}`);
  await confirm({ message: 'Close the inspector forward?' });
} finally {
  await inspector.close();
}
```

## Was nicht unterstützt wird {#what-isnt-supported}

Diese APIs beschreiben einzelne Weiterleitungen mit festem Ziel. SOCKS-Proxying,
Auswahl von Kubernetes-Services und automatische Wiederverbindung erfordern
zusätzliche Verträge. Eine Wiederverbindung ändert den Transportweg und kann
aktive Client-Sitzungen ungültig machen, sodass Anwendungen das Ergebnis
laufender Anfragen prüfen müssen, bevor sie ihre Arbeit fortsetzen.

## Fehlerbehandlung {#error-handling}

Ein Fehler bei der Einrichtung lässt den Öffnungsaufruf fehlschlagen. Nach der
Einrichtung können Fehler über die Client-Anfrage oder einen geschlossenen
Transport auftreten. Halten Sie die Dienstoperation und die Bereinigung in einem
einzigen `await`-Bereich und bewahren Sie deren Fehler in der
Anwendungsdiagnose auf.

### Automatische Port-Auswahl {#automatic-port-selection}

Lassen Sie unter SSH `localPort` weg oder rufen Sie
`pod.portForwardDynamic(remotePort)` auf, damit das Betriebssystem den Listener
auswählt. Lesen Sie den tatsächlich zurückgegebenen Port aus, nachdem das
Öffnungs-Promise aufgelöst wurde. Ein angeforderter fester Port kann
fehlschlagen, wenn er bereits belegt ist.

## Bewährte Praktiken {#best-practices}

### Empfehlungen ✅ {#dos-}

- Behalten Sie jedes Handle und warten Sie auf `close()` in `finally`.
- Prüfen Sie den Zieldienst nach dem Öffnen des Listeners.
- Verwenden Sie die zurückgegebenen Ports in der Client-Konfiguration.
- Begrenzen Sie Einrichtung und Client-Anfragen mit expliziten Fristen.
- Verfolgen Sie erfolgreiche Handles, wenn mehrere Weiterleitungen gleichzeitig
  geöffnet werden.

### Zu vermeiden ❌ {#donts-}

- Ein bereiter Listener beweist nicht die Gesundheit von Datenbank oder Anwendung.
- Ein Transportfehler beweist nicht, dass eine laufende Mutation abgelehnt wurde.
- Ein fehlgeschlagenes Batch-Öffnen schließt bereits erfolgreiche Handles nicht
  automatisch.

## Implementierungsdetails {#implementation-details}

Der SSH-Kontext verwendet den gemeinsamen SSH-Adapter. Kubernetes verwendet den
allgemeinen Lebenszyklus lokaler Prozesse für `kubectl` und bestätigt die
Weiterleitungsbereitschaft anhand dessen Ausgabe. Jedes Handle besitzt den von
ihm erstellten Listener oder Prozess.

## Siehe auch {#see-also}

- [SSH-Adapter](/de/docs/core/execution-engine/adapters/ssh-adapter)
- [Kubernetes-Adapter](/de/docs/core/execution-engine/adapters/k8s-adapter)
- [Connection Pooling](/de/docs/core/execution-engine/features/connection-pooling)
