---
sidebar_position: 4
title: "SSH-Tunneling"
description: "Lokale und umgekehrte SSH-Portweiterleitung"
slug: "/de/docs/targets/ssh/tunneling"
locale: "de"
canonicalId: "targets/ssh/tunneling"
canonicalSha256: "5f30f99e6cf32c35"
---

# SSH-Tunneling {#ssh-tunneling}

## Übersicht {#overview}

Der SSH-Kontext stellt zwei Tunneltypen bereit: eine lokale Weiterleitung (`ssh -L`) und eine umgekehrte Weiterleitung (`ssh -R`), die beide von `@xec-sh/ssh` verwaltet und im kommenden Release 0.13 über den Core-Adapter bereitgestellt werden. Es gibt keine dynamische/SOCKS-Weiterleitung und kein eingebautes Jump-Host-Chaining – beides existiert im Adapter an keiner Stelle.

Die Beispiele erfordern einen laufenden SSH-Agenten mit dem richtigen Schlüssel und einen verifizierten Eintrag in `known_hosts`; ein fehlender Agent ist keine implizite Authentifizierung. Beide Methoden bauen ihre Verbindung bei Bedarf auf. Beide Arten der Weiterleitung binden direkt an das Ziel des SSH-Kontexts, auch wenn verschiedene Ziele gleichzeitig Tunnel öffnen; ein vorbereitender Befehl ist nicht erforderlich.

## Lokale Weiterleitung {#local-forwarding}

Leitet einen lokalen Port an ein Ziel weiter, das vom entfernten Host aus erreichbar ist:

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 5432,           // 0 picks a free port — read back tunnel.localPort
  localHost: '127.0.0.1',    // default; the bind address for the local listener
  remoteHost: 'db.internal', // reachable from bastion, not necessarily from you
  remotePort: 5432,
});

console.log(`listening on localhost:${tunnel.localPort}`);
// connect to localhost:5432 locally — it reaches db.internal:5432 via bastion

await tunnel.close();
```

`tunnel.isOpen` spiegelt den aktuellen Zustand wider. Der Tunnel lauscht bereits, wenn `tunnel()` aufgelöst wird. Die alte wirkungslose Methode `open()` wird in 0.13 entfernt; öffnen Sie einen neuen Tunnel, um einen weiteren Listener zu erstellen.

Mehrere Tunnel können gleichzeitig geöffnet sein, auch mehrere über denselben Host:

```typescript
const [http, db] = await Promise.all([
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 8080, remoteHost: 'localhost', remotePort: 80 }),
  $.ssh({ host: 'host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({ localPort: 5432, remoteHost: 'localhost', remotePort: 5432 }),
]);
```

## Lebensdauer und Wiederherstellung {#lifetime-and-recovery}

Jeder lokale oder umgekehrte Tunnel hält eine Lease auf seiner gepoolten SSH-Verbindung, bis er geschlossen wird. Leerlauf- und Maximalalter-Bereinigungen können diese Verbindung nicht verdrängen, solange der Tunnel geöffnet ist. `connectionPool.maxLifetime` beträgt standardmäßig eine Stunde; setzen Sie den Wert auf `0`, um die Altersrotation zu deaktivieren. Die Rotation greift, sobald eine Verbindung nicht mehr verwendet wird.

`await tunnel.close()` ist idempotent. Es stoppt die Annahme von Clients, bricht ausstehende Weiterleitungsanfragen ab und zerstört bestehende weitergeleitete Sockets; es wartet nicht darauf, dass ein halb offener Client sein eigenes FIN sendet. Schließen Sie explizit, wenn Sie einen Tunnel aufgeben. Das `closed`-Promise wird ebenfalls aufgelöst, falls der zugrunde liegende SSH-Transport fehlschlägt, und `isOpen` wird `false`:

```typescript
const tunnel = await $.ssh({ host: 'bastion', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).tunnel({
  localPort: 0, remoteHost: 'db.internal', remotePort: 5432,
});
await tunnel.closed;
// Stop using the old endpoint. Open and authenticate a new connection if needed.
```

Das Öffnen jedes weitergeleiteten Kanals hat eine Frist von 15 Sekunden. Die Low-Level-API `SSHClient.forwardOut` akzeptiert ein optionales Argument `{ timeoutMs, signal }`; Abbruch, Timeout oder Transportschließung lehnt die Anfrage ab und gibt jeden nach dem Abbruch zurückgegebenen Kanal frei. Ein geschlossener Tunnel wird nicht stillschweigend neu erstellt: Sein Aufrufer besitzt die Reconnect-/Backoff-Richtlinie und entscheidet, welche Operationen sicher wiederholt werden können.

## Umgekehrte Weiterleitung {#reverse-forwarding}

Macht einen lokalen Dienst vom entfernten Host aus erreichbar:

```typescript
const tunnel = await $.ssh({ host: 'public-host', username: 'deploy', agent: process.env.SSH_AUTH_SOCK }).reverseTunnel({
  remotePort: 8080,        // 0 asks the server to pick a free port — read tunnel.remotePort
  remoteHost: '127.0.0.1', // default; binds loopback-only on the remote side
  localHost: 'localhost',  // default; where the remote's connections are forwarded to
  localPort: 3000,
});

console.log(`remote :${tunnel.remotePort} now reaches local :3000`);

await tunnel.close();
```

`remoteHost` ist standardmäßig `127.0.0.1`, nicht `0.0.0.0` – der entfernte Listener beschränkt sich auf Loopback, sofern Sie ihn nicht ausdrücklich breiter binden. Das Bereitstellen eines lokalen Dienstes für ein ganzes entferntes Netzwerk ist eine bewusste Entscheidung, nicht der Standard.

Umgekehrte Tunnel sind an das Ziel ihres SSH-Kontexts gebunden. Identische entfernte Ports auf verschiedenen Servern bleiben getrennte Ressourcen, selbst wenn sie gleichzeitig geöffnet werden. Vorab muss kein Befehl ausgeführt werden. Ein umgekehrter Tunnel besitzt eine exklusive Verbindungs-Lease, sodass eine unsichere globale Zuweisung den Transport eines anderen Befehls nicht ungültig machen kann. Er stellt `closed` bereit, genau wie eine lokale Weiterleitung.

Bei der umgekehrten Weiterleitung wird `close()` aufgelöst, nachdem der Server die Entfernung des Listeners bestätigt hat. Außerdem werden lokale Brücken-Sockets zerstört. Eine fehlgeschlagene Bestätigung lässt `isOpen` auf `true` und behält die Verbindungs-Lease bei; versuchen Sie denselben Handle erneut. Ein unbeantwortetes Schließen wird nach 15 Sekunden mit `ETIMEDOUT` abgelehnt, da das Ergebnis unbestätigt ist. Eine verspätete erfolgreiche Bestätigung schließt `closed` dennoch ab. Der Verlust des SSH-Transports gibt lokale Ressourcen frei und löst `closed` auf; dies ist ein Beleg dafür, dass der lokale Tunnel unbrauchbar ist, kein Beweis dafür, wann ein getrennter Server den Verlust bemerkt hat. Xec verbindet einen umgekehrten Listener niemals stillschweigend neu.

Die Low-Level-TCP- und Unix-Remote-Weiterleitungen (`SSHClient.forwardIn` und `forwardInStreamLocal`) verwenden denselben `dispose()`/`closed`-Vertrag. Das Schließen einer lokalen Weiterleitung wird durch das Schließen ihres lokalen Listeners bestätigt; ein fehlgeschlagenes Schließen behält ebenfalls die Lease bei, bis ein erneuter Versuch erfolgreich ist oder der Transport geschlossen wird.

## Verwandte Dokumentation {#related-documentation}

- [SSH-Übersicht](./overview.md) – Grundlagen und Befehlsausführung
- [Verbindungskonfiguration](./connection-config.md) – die gepoolte Verbindung, über die Tunnel laufen
- [Authentifizierung](./authentication.md) – Verbindung zum Host herstellen, durch den ein Tunnel führt
