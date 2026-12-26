---
sidebar_position: 3
title: "Umgebungsübergreifendes Arbeiten"
description: "Typisierte Schritte über lokale, SSH-, Docker- und Kubernetes-Ziele hinweg gemeinsam nutzen"
slug: "/de/docs/guides/infrastructure/multi-environment"
locale: "de"
canonicalId: "guides/infrastructure/multi-environment"
canonicalSha256: "21625d0d71af98a5"
---

# Umgebungsübergreifendes Arbeiten {#working-across-environments}

Xec verwendet eine einheitliche Befehlsschnittstelle über lokale Prozesse, SSH-Hosts, Docker-Container
und Kubernetes-Pods hinweg. Teilen Sie den Befehlsschritt und wählen Sie sein Ziel erst
an der Aufrufstelle aus. Die Beispiele gehen davon aus, dass die benannten Hosts, Container und Pods
bereits existieren und der Aufrufer Zugriff darauf hat.

## Ein Schritt ist eine Funktion, die eine Engine entgegennimmt {#a-step-is-a-function-that-takes-an-engine}

Ein gemeinsamer Schritt benötigt lediglich die aufrufbare Befehlsschnittstelle. Zielkontexte stellen
zusätzliche Operationen wie SSH-Übertragungen oder Kubernetes-Logs bereit.

```typescript
import { $, type ProcessPromise } from '@xec-sh/core';

type CommandTarget = (strings: TemplateStringsArray, ...values: unknown[]) => ProcessPromise;

async function diskFree(target: CommandTarget): Promise<string> {
  return target`df -Pk /`.text();
}

await diskFree($);
await diskFree($.ssh('deploy@web-1'));
await diskFree($.docker('api'));
await diskFree($.k8s({ pod: 'api-pod', namespace: 'prod', context: 'production' }));
```

## Einen Schritt auf vielen Zielen ausführen {#running-one-step-against-many-targets}

`parallel` startet verzögert ausgeführte Befehle mit dem deklarierten Parallelitätslimit und wartet
auf ihre Ergebnisse. Eine schreibgeschützte Flottenprüfung kann jedes Ziel in einem einzigen Lauf inspizieren.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2', 'web-3', 'web-4'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

console.log(`${outcome.succeeded.length} active, ${outcome.failed.length} failed`);
```

Das Standardverhalten `stopOnError: false` sammelt sowohl abgelehnte Befehle als auch zurückgegebene
Ergebnisse mit Exit-Code ungleich null. `.nothrow()` bewahrt das Ergebnis eines fehlgeschlagenen Befehls zur Auswertung auf.

### Das fehlgeschlagene Ziel benennen {#naming-which-target-failed}

`results` behält die Eingabereihenfolge bei. Ein Fehlschlag kann ein Ausführungsergebnis oder
einen Fehler enthalten, der ausgelöst wurde, bevor der Befehl abgeschlossen werden konnte.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const outcome = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl is-active api`.nothrow()),
  { maxConcurrent: 2 }
);

for (const [index, result] of outcome.results.entries()) {
  if (result instanceof Error) {
    console.error(hosts[index], result.message);
  } else if (!result.ok) {
    console.error(hosts[index], result.exitCode, result.stderr);
  }
}
```

### Beim ersten fehlerhaften Ziel anhalten {#stopping-at-the-first-bad-target}

Verwenden Sie `stopOnError` mit einer Parallelität von eins für ein sequenzielles Rollout. Befehle, die
bereits gestartet wurden, dürfen noch abgeschlossen werden. Halten Sie die Eingabebefehle verzögert, sodass das
Limit steuert, wann sie starten.

```typescript
import { $, parallel } from '@xec-sh/core';

const hosts = ['web-1', 'web-2'];
const rollout = await parallel(
  hosts.map(host => $.ssh(`deploy@${host}`).cd('/srv/app')`./deploy.sh`.nothrow()),
  { maxConcurrent: 1, stopOnError: true }
);

if (rollout.failed.length > 0) {
  throw new Error(`Stopped after ${rollout.succeeded.length} successful deployments`);
}
```

## Einen instabilen Schritt wiederholen {#retrying-a-flaky-step}

`retry` klassifiziert Befehlsergebnisse mithilfe von `isRetryable`. Dieses Beispiel wiederholt eine
schreibgeschützte Bereitschaftsanfrage bei ausgewählten curl-Fehlern. Ein SSH-Verbindungsverlust
mit unbekanntem Remote-Ergebnis wird zur Prüfung an den Aufrufer weitergegeben.

```typescript
import { $, retry, RetryError } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
try {
  await retry(
    () => web`curl --fail --silent --show-error --max-time 5 http://localhost:8080/health`,
    {
      maxRetries: 5,
      initialDelay: 500,
      maxDelay: 4000,
      isRetryable: result => [7, 22, 28].includes(result.exitCode),
    }
  );
} catch (error) {
  if (error instanceof RetryError) {
    console.error(`Readiness failed after ${error.attempts} attempts`);
    console.error(error.lastResult.stderr);
  }
  throw error;
}
```

Bestimmen Sie bei zustandsverändernden Operationen das Ergebnis des vorherigen Versuchs und
seinen Idempotenzvertrag, bevor Sie über eine erneute Ausführung entscheiden.

## Voneinander abhängige Phasen {#stages-that-depend-on-each-other}

Bei einem kurzen Skript macht `await` die Reihenfolge explizit. Die öffentlichen Transfermethoden von SSH
teilen sich dessen Zielkonfiguration und Verbindungsbehandlung.

```typescript
import { $ } from '@xec-sh/core';

const web = $.ssh('deploy@web-1');
await $`npm ci`;
await $`npm run build`;
await web`mkdir -p /srv/app/candidate`;
await web.uploadDirectory('./dist', '/srv/app/candidate');
await web`test -f /srv/app/candidate/index.html`;
```

Verwenden Sie für wiederverwendbare Build-Graphen Xec-Tasks mit `dependsOn`, Parallelität, Matrix
und Cache-Konfiguration. Nutzen Sie für Anwendungs-Deployments die gemeinsamen Deployment-Operationen
und definieren Sie die Integritätsprüfungs- und Rollback-Verfahren der Anwendung. [Task-Konfiguration](../../configuration/tasks/overview.md), [Deployment-Operationen](../../ops/deploy.md)

## Konfiguration zwischen Zielen teilen {#sharing-configuration-between-targets}

Erstellen Sie ein konfiguriertes Ziel einmal und übergeben Sie es an die Schritte, die es benötigen.

```typescript
import { $ } from '@xec-sh/core';

export const web = (host: string) =>
  $.ssh(`deploy@${host}`).with({
    defaultCwd: '/srv/app',
    defaultEnv: { NODE_ENV: 'production' },
    timeout: '5m',
  });

console.log(await web('web-1')`node --version`.text());
```

`within()` begrenzt Konfiguration auf den Geltungsbereich einer asynchronen Operation einschließlich ihrer
nebenläufigen Tasks.

```typescript
import { $, within } from '@xec-sh/core';

await within({ defaultEnv: { DEPLOY_ID: 'candidate-42' } }, async () => {
  await Promise.all([
    $`node -e 'console.log(process.env.DEPLOY_ID)'`,
    $`node --version`,
  ]);
});
```

## Was dies nicht bietet {#what-this-does-not-give-you}

Anwendungsspezifische Wiederherstellung erfordert weiterhin ein deklariertes Verfahren und eine
Integritätsprüfung. Ein abgeschlossener Befehl belegt nur seinen eigenen Exit-Status. Verifizieren Sie die
bereitgestellte Version und den Dienstzustand, bevor Sie ein Rollout als akzeptiert vermerken. Persistente
Controller können auf diesen Befehls-, Task- und Deployment-APIs aufbauen und dabei ihre
eigene Anwendungsregistrierung sowie Wiederherstellungsrichtlinie verwalten.
