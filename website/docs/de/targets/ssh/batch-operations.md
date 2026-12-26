---
sidebar_position: 5
title: "SSH-Batch-Operationen"
description: "Befehle über mehrere SSH-Hosts hinweg ausführen"
slug: "/de/docs/targets/ssh/batch-operations"
locale: "de"
canonicalId: "targets/ssh/batch-operations"
canonicalSha256: "5a3da9f5184f7339"
---

# SSH-Batch-Operationen {#ssh-batch-operations}

## Überblick {#overview}

Es gibt keine dedizierte API vom Typ „Führe dies auf N Hosts aus“. Die Ausführung auf mehreren Hosts erfolgt über normales `Promise.all`/`Promise.allSettled` über eine Liste von `$.ssh(host)`-Kontexten oder über `xec on` in der CLI mit einem Zielmuster. (`$.batch()` existiert zwar, hat damit aber nichts zu tun: Es parallelisiert ein Array aus Befehlsstrings oder `Command`-Objekten gegen ein einzelnes Ziel und gibt direkt ein `Promise` zurück, anstatt als Tagged Template aufrufbar zu sein — `$.batch(hosts)\`cmd\`` funktioniert nicht.)

## Auf jedem Host ausführen {#running-on-every-host}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com', 'web3.example.com'];

// Fails fast: rejects as soon as any host fails
const uptimes = await Promise.all(
  hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.text())
);
uptimes.forEach((up, i) => console.log(`${hosts[i]}: ${up}`));
```

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

// Resilient: every host runs regardless of others failing
const settled = await Promise.allSettled(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl status nginx`.text())
);

for (const [i, result] of settled.entries()) {
  if (result.status === 'fulfilled') {
    console.log(`${hosts[i]}: ${result.value}`);
  } else {
    console.error(`${hosts[i]} failed:`, result.reason.message);
  }
}
```

`.nothrow()` ist meist die bessere Wahl als `Promise.allSettled`, wenn Sie einfach das Ergebnis jedes Hosts benötigen, ohne ein abgelehntes Promise auspacken zu müssen:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

const results = await Promise.all(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.nothrow()));
const failed = results.filter(r => !r.ok);
```

## Nebenläufigkeit begrenzen {#limiting-concurrency}

Der Aufruf von `Promise.all` über hunderte Hosts öffnet ebenso viele SSH-Verbindungen gleichzeitig. Teilen Sie die Arbeit stattdessen in Blöcke (Chunks) auf:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

async function runWithConcurrency<T>(items: string[], limit: number, fn: (item: string) => Promise<T>): Promise<T[]> {
  const results: T[] = [];
  for (let i = 0; i < items.length; i += limit) {
    const chunk = items.slice(i, i + limit);
    results.push(...await Promise.all(chunk.map(fn)));
  }
  return results;
}

await runWithConcurrency(hosts, 5, host => $.ssh(`deploy@${host}`)`apt-get update`);
```

## Fehlgeschlagene Hosts erneut ausführen {#retrying-failed-hosts}

`$.ssh(target).retry({ maxRetries, initialDelay, maxDelay })` wiederholt den Befehl eines einzelnen Hosts im Fehlerfall (siehe [SSH-Überblick](./overview.md)). Verwenden Sie Wiederholungsversuche für Operationen, deren Auswirkungen sicher wiederholt werden können. Hier ist `command` ein anwendungseigenes Shell-Skript. Um nur die Hosts erneut auszuführen, die in einem Batch fehlgeschlagen sind, prüfen Sie jedes abgeschlossene Ergebnis.

```typescript
async function withHostRetry(hosts: string[], command: string, maxAttempts = 3) {
  let remaining = hosts;
  const succeeded: string[] = [];

  for (let attempt = 1; attempt <= maxAttempts && remaining.length > 0; attempt++) {
    const results = await Promise.allSettled(
      remaining.map(host => $.ssh(`deploy@${host}`)`sh -c ${command}`)
    );

    const stillFailing: string[] = [];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') succeeded.push(remaining[i]!);
      else stillFailing.push(remaining[i]!);
    });

    remaining = stillFailing;
    if (remaining.length > 0 && attempt < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }

  return { succeeded, failed: remaining };
}
```

## Rollierende / sequenzielle Ausführung {#rolling--sequential-execution}

Für Änderungen, die nicht alle Hosts gleichzeitig treffen dürfen, führen Sie die Befehle der Reihe nach aus und brechen beim ersten Fehler ab:

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

for (const host of hosts) {
  console.log(`Deploying to ${host}...`);
  await $.ssh(`deploy@${host}`)`
    cd /app &&
    git pull &&
    npm ci &&
    npm run build &&
    pm2 reload app
  `;
}
```

Umschließen Sie den Schleifenrumpf mit `try`/`catch`, wenn nachfolgende Hosts auch nach dem Fehlschlag eines Hosts weiter ausgeführt werden sollen.

## Über die CLI {#from-the-cli}

`xec on` führt einen Befehl auf einem oder mehreren konfigurierten Hosts aus. Ein Zielmuster mit `*` oder `{...}` wird gegen `targets.hosts` aus der `.xec/config.yaml` aufgelöst:

```bash
xec on hosts.web-1 "uptime"
xec on "hosts.web-*" "systemctl status nginx" --parallel
xec on "hosts.*" --task deploy --parallel --max-concurrent 5 --fail-fast
```

`--parallel` führt auf den passenden Hosts gleichzeitig aus (standardmäßig maximal 10 gleichzeitig, einstellbar über `--max-concurrent`); ohne dieses Flag laufen die Hosts nacheinander. `--fail-fast` stoppt das Starten neuer Hosts, sobald einer fehlgeschlagen ist (bereits laufende Hosts werden nicht abgebrochen). Zielmuster gleichen Hostnamen ab — es gibt keine Tag-basierte Auswahl.

## Weiterführende Dokumentation {#related-documentation}

- [SSH-Überblick](./overview.md) - `.retry()` und weitere Kettenmethoden pro Befehl
- [Verbindungskonfiguration](./connection-config.md) - Pool-Dimensionierung beim Auffächern auf viele Hosts
- [Authentifizierung](./authentication.md) - Zugangsdaten pro Host
