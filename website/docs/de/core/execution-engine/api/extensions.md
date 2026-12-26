---
title: "Xec erweitern"
description: "Die Engine ohne Plugin-System komponieren und erweitern"
slug: "/de/docs/core/execution-engine/api/extensions"
locale: "de"
canonicalId: "core/execution-engine/api/extensions"
canonicalSha256: "c6816b4bd65e1f94"
---

# Xec erweitern {#extending-xec}

Xec hat bewusst kein Plugin-System. `$` ist eine Funktion und `$.with()`
gibt ein weiteres `$` zurück – genau die Art, wie Sie Funktionen und Objekte in
TypeScript bereits komponieren, dient auch zum Erweitern von Xec. Nichts muss registriert werden, und nichts,
was Sie bauen, kann durch eine Änderung an einem Plugin-Vertrag kaputtgehen.

Diese Seite behandelt die vier vorhandenen Erweiterungspunkte: konfigurierte Engines,
Wrapper, Events und prozessweite Konfiguration.

## Konfigurierte Engines {#configured-engines}

`$.with(config)` gibt eine neue Engine zurück, die Ihre Einstellungen trägt. Das Original bleibt
unberührt, sodass ein Preset einfach ein Wert ist, den Sie exportieren und teilen können.

```typescript
import { $ } from '@xec-sh/core';

export const production = $.with({
  cwd: '/srv/app',
  env: { NODE_ENV: 'production' },
  timeout: 60_000,
});

await production`pnpm build`;
```

Presets lassen sich komponieren, weil das Ergebnis von `.with()` ebenfalls `.with()` besitzt:

```typescript
import { $ } from '@xec-sh/core';

const production = $.cd('/srv/app').env({ NODE_ENV: 'production' });
const patient = production.with({ timeout: 300_000 });
await patient`pnpm build`;
```

Derselbe Aufruf wählt ein Ziel aus – so wird ein Preset umgebungsspezifisch:

```typescript
export const web1 = $.ssh('deploy@web-1').with({ defaultCwd: '/srv/app' });
```

## Wrapper {#wrappers}

Um Verhalten statt Konfiguration hinzuzufügen, verpacken Sie `$` in einem Wrapper. Es ist eine normale Funktion,
daher ist auch ein Wrapper eine normale Funktion.

```typescript
import { $ } from '@xec-sh/core';

/** Run a command, and log how long it took. */
export async function timed(strings: TemplateStringsArray, ...values: unknown[]) {
  const started = performance.now();
  const result = await $(strings, ...values);
  console.log(`${result.command} took ${Math.round(performance.now() - started)}ms`);
  return result;
}

await timed`npm run build`;
```

Für alles, was nicht pro Befehl stattfindet – einen Deployment-Schritt, einen Health-Check, ein
Release –, schreiben Sie eine einfache asynchrone Funktion, die eine Engine entgegennimmt. Sie funktioniert dann
gegenüber jeder Umgebung, ohne zu wissen, welche sie erhalten hat:

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

export async function restart(target: CommandTarget, service: string) {
  await target`systemctl restart ${service}`;
  return target`systemctl is-active ${service}`.text();
}

await restart($.ssh({ host: 'web-1', username: 'deploy' }), 'api');
```

Diese Signatur – eine Engine entgegennehmen, ein Ergebnis zurückgeben – ist das gesamte Erweiterungsmodell.
Deshalb läuft ein Schritt, der für eine Umgebung geschrieben wurde, unverändert auf einer anderen.

## Events {#events}

Die Engine gibt Events für Befehle, Verbindungen, Übertragungen und Caching aus. Nutzen Sie
diese für Logging, Metriken und Audit-Trails.

```typescript
import { $ } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(`→ ${event.command}`);
});

$.on('command:complete', event => {
  console.log(`✓ ${event.command} (${event.duration}ms)`);
});

$.on('command:error', event => {
  console.error(`✗ ${event.command}: ${event.error}`);
});
```

Sensible Werte werden maskiert, bevor ein Event ausgegeben wird, sodass ein Listener, der in
ein Log schreibt, kein Passwort preisgeben kann, das in einem Befehl vorkam.

### Event-Namen {#event-names}

| Gruppe | Events |
|---|---|
| Befehle | `command:start`, `command:complete`, `command:error`, `command:retry` |
| SSH | `ssh:connect`, `ssh:disconnect`, `ssh:execute`, `ssh:reconnect`, `ssh:key-validated`, `ssh:pool-metrics`, `ssh:pool-cleanup`, `ssh:tunnel-created`, `ssh:tunnel-closed` |
| Docker | `docker:run`, `docker:exec` |
| Dateien | `file:read`, `file:write`, `file:delete`, `transfer:start`, `transfer:complete`, `transfer:error` |
| Verbindungen | `connection:open`, `connection:close` |
| Cache | `cache:hit`, `cache:miss`, `cache:set`, `cache:evict` |
| Wiederholungsversuche | `retry:attempt`, `retry:success`, `retry:failed` |
| Temporäre Dateien | `temp:create`, `temp:cleanup` |

### Muster und Filter {#patterns-and-filters}

`onFiltered` akzeptiert einen `*`-Platzhalter und ein optionales Prädikat, das entscheidet,
ob der Listener ausgeführt wird.

```typescript
import { $ } from '@xec-sh/core';

$.onFiltered('ssh:*', event => console.log(event.adapter, event.timestamp));
$.onFiltered('command:complete', event => console.log(event.command, event.duration), event => event.duration > 1000);
```

Listener sind pro Event streng typisiert, sodass `event.duration` bei einem
`command:complete` und `event.host` bei einem `ssh:connect` beide zur Kompilierzeit
geprüft werden.

## Prozessweite Konfiguration {#process-wide-configuration}

`configure()` setzt Standardwerte für das Standard-`$`. Rufen Sie es einmal beim Start auf.

```typescript
import { configure } from '@xec-sh/core';

configure({
  defaultTimeout: 30_000,
  throwOnNonZeroExit: true,
});
```

Bevorzugen Sie `$.with()`, wo immer möglich. `configure()` verändert einen globalen Zustand und eignet sich daher
für den eigenen Einstiegspunkt eines Programms, nicht aber für eine Bibliothek.

Um die Konfiguration für einen Teil eines Programms statt für das gesamte Programm zu ändern, verwenden Sie
`within()`, das die Änderung selbst über nebenläufige Tasks hinweg auf seinen eigenen Gültigkeitsbereich begrenzt:

```typescript
import { within, $ } from '@xec-sh/core';

await within(async () => {
  $.defaults({ env: { DEBUG: '1' } });
  await $`npm test`;      // sees DEBUG
});

await $`npm test`;        // does not
```

## Benutzerdefinierte Adapter {#custom-adapters}

`$.registerAdapter(name, adapter)` existiert, aber `BaseAdapter` gehört nicht zur
öffentlichen API, sodass ein Adapter derzeit nicht außerhalb dieses Pakets geschrieben werden kann. Wenn
Sie möchten, dass Xec eine Umgebung erreicht, die es nicht unterstützt, öffnen Sie ein Issue, anstatt
dies zu umgehen – eine neue Umgebung ist eine Änderung am Kernvertrag
und sollte auch als solche geprüft werden.

Um etwas auszuführen, für das Xec heute noch keinen Adapter hat, verpacken Sie die eigene CLI des Tools in eine
Funktion, die eine Engine entgegennimmt, wie unter [Wrapper](#wrappers) gezeigt. Das hält
die Aufrufstelle einheitlich, ohne vorzugeben, die Umgebung sei nativ.
