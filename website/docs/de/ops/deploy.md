---
sidebar_position: 2
sidebar_label: "Bereitstellung"
title: "Deployment-Engine"
description: "Explizite Deployment-Hooks, Target-Parallelität, Verifizierung und Wiederherstellung"
slug: "/de/docs/ops/deploy"
locale: "de"
canonicalId: "ops/deploy"
canonicalSha256: "e05bd0ee7d6358a1"
---

# Deployment-Engine {#deployment-engine}

`Deployer` koordiniert Hooks für eine Liste von Target-Identifikatoren. Die Hooks führen das Deployment und eine etwaige Traffic-Umschaltung durch. Ein Target-Name allein wählt keine SSH-Verbindung aus: `ctx.exec` wird lokal ausgeführt, sofern sein `Command` nicht explizit einen Adapter benennt.

## Grundlegende Verwendung {#basic-usage}

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com', 'web-2.example.com'],
  strategy: 'rolling', maxConcurrent: 1, abortOnFirstFailure: true,
  timeout: 120_000,
  hooks: {
    deploy: async ctx => {
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.version],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
    rollback: async ctx => {
      if (!ctx.previousVersion) throw new Error('No previous version recorded');
      await ctx.exec({
        command: 'deployctl', args: ['activate', ctx.previousVersion],
        adapter: 'ssh',
        adapterOptions: { type: 'ssh', host: ctx.target, username: 'deploy' },
      });
    },
  },
});

const result = await deployer.deploy('v1.2.3');
console.log(result.success, result.targets);
```

`deployctl` ist in diesem Beispiel der eigene Deployment-Befehl der Anwendung. Xec übernimmt Transport, Abbruch und Ausführungsergebnisse; die Anwendung definiert, wie ein Release aktiv wird.

## Strategien {#strategies}

| Strategie | Zeitplanung |
| --- | --- |
| `rolling` | Höchstens `maxConcurrent` Targets; das Standardlimit ist eins. |
| `canary` | Zuerst ein Target einmalig, dieses verifizieren und dann über die übrigen Targets ausrollen. |
| `all-at-once` | Alle Targets gleichzeitig starten. |
| `blue-green` | Gleiche nebenläufige Hook-Planung; Bereitstellung und Traffic-Umschaltung bleiben explizite Hook-Aufgaben. |

`strategy` ist erforderlich. Mit `abortOnFirstFailure` lässt das Rolling-Scheduling nach einem Fehler keine neuen Targets mehr zu, wartet jedoch auf alle laufenden Targets. Nicht gestartete Targets werden mit `skipped: true` und `success: false` erfasst.

## Health Checks {#health-checks}

Ein konfigurierter Health Check läuft nach dem Deploy-Hook, sofern ihn kein benutzerdefinierter `verify`-Hook ersetzt. Sind sowohl URL als auch Befehl angegeben, müssen beide bestehen. `retries` zählt die Versuche; `interval` ist die Verzögerung zwischen fehlgeschlagenen Versuchen.

```typescript
import { Deployer } from '@xec-sh/ops';

const deployer = Deployer.create({
  name: 'api', targets: ['web-1.example.com'], strategy: 'rolling',
  healthCheck: { url: 'https://{{target}}/health', timeout: 5000, retries: 3, interval: 1000 },
  hooks: {
    deploy: async ctx => {
      await ctx.exec`deployment-tool --target ${ctx.target} --version ${ctx.version}`;
    },
  },
});
console.log(await deployer.deploy('v1.2.3'));
```

`healthCheck.command` ist vertrauenswürdiger lokaler Shell-Quellcode. Ein nicht in Anführungszeichen gesetzter Platzhalter `{{target}}` wird durch ein Shell-quotiertes Argument ersetzt. Umschließen Sie diesen Platzhalter nicht mit zusätzlichen Shell-Anführungszeichen. Bevorzugen Sie für komplexere Prüfungen `verify` und ein reguläres `ctx.exec`-Template oder einen literalen Argumentvektor.

## Hooks {#hooks}

| Hook | Zeitpunkt |
| --- | --- |
| `beforeDeploy` | Vor dem Deployment des Targets. |
| `deploy` | Erforderliche Deployment-Aktion. |
| `verify` | Optionale Verifizierung; die Rückgabe von `false` lässt das Target fehlschlagen. |
| `afterDeploy` | Nach erfolgreicher Verifizierung. |
| `rollback` | Explizite Wiederherstellung nach dem Fehlschlagen eines Targets. |
| `onError` | Fehlerbehandlung nach Abschluss der Wiederherstellung. |

Der Kontext enthält `target`, `version`, `previousVersion`, `attempt`, `signal`, `exec`, `healthCheck()` und `log()`. Templates escapen eingesetzte Daten. Zeichenkettenbefehle bleiben als vertrauenswürdiger Shell-Quellcode unterstützt. Beide Formen geben ein Promise auf das Core-`ExecutionResult` zurück und werden bei unerwarteten Exit-Codes ungleich null zurückgewiesen.

Alle gestarteten `ctx.exec`-Befehle werden zusammengeführt (joined), bevor die Hook-Operation abgeschlossen wird. Verwenden Sie ein `Command` mit `throwOnNonZeroExit: false` für ein erwartetes Ergebnis ungleich null. `env` und `cwd` in der Deployment-Konfiguration gelten für lokale Hook-Befehle.

## Rollback {#rollback}

Ein Target-Fehler ruft den konfigurierten Rollback-Hook erst auf, nachdem die ursprüngliche Operation abgeschlossen wurde. Die Wiederherstellung erhält einen neuen, begrenzten Abbruchbereich. `rolledBack: true` bedeutet, dass dieser Hook erfolgreich abgeschlossen wurde; `rollbackError` und `handlerError` legen Fehler bei der Wiederherstellung oder im Fehler-Handler offen.

Die explizite Methode `deployer.rollback()` stellt die letzte als funktionierend bekannte Version über die Deployment-Hooks erneut bereit. Nach einem erfolgreichen Deployment ist dies die vorherige erfolgreiche Version; nach einem fehlgeschlagenen Deployment ist es die letzte erfolgreiche Version. Die Versionshistorie wird im Arbeitsspeicher gehalten, und bei einem fehlgeschlagenen ersten Deployment gibt es keine funktionierende Version zur Wiederherstellung.

## Ergebnis {#result}

`success` erfordert erfolgreiche Ergebnisse für jedes Target. `targets` behält die konfigurierte Reihenfolge bei und enthält Fehler-, Dauer- und Wiederherstellungsfelder. `summary` zählt die Gesamtzahl der Targets, erfolgreiche Targets, Fehlschläge und erfolgreiche Rollback-Hooks.

## Abbruch {#cancellation}

`deploy(version, { signal })` und `rollback({ signal })` akzeptieren ein `AbortSignal`. Core-Befehle erben den Abbruch sowie eine Frist pro Target (`timeout`, standardmäßig fünf Minuten). Benutzerdefinierte Hooks müssen `ctx.signal` an asynchrone Arbeiten weitergeben. Die Operation wartet auf die Hook-Bereinigung und den Abschluss nativer Befehle; sie meldet keinen Erfolg, solange diese noch laufen.
