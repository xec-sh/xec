---
sidebar_position: 4
sidebar_label: "Workflow"
title: "DAG-Workflow-Engine"
description: "Asynchrone Tasks mit validierten Abhängigkeiten, Datenweitergabe und Abbruchsteuerung"
slug: "/de/docs/ops/workflow"
locale: "de"
canonicalId: "ops/workflow"
canonicalSha256: "af01201b244c79c0"
---

# Workflow-Engine {#workflow-engine}

`Workflow` führt asynchrone Tasks aus, gibt deren Rückgabewerte an abhängige Tasks weiter und meldet das Ergebnis jedes Tasks. Vor dem Aufruf eines Tasks validiert es doppelte Namen, unbekannte Abhängigkeiten, Zyklen, Timeouts und Wiederholungsrichtlinien.

## Grundlegender Workflow {#basic-workflow}

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => {
    await ctx.exec`pnpm build`;
    return { artifact: 'dist/' };
  })
  .task('test', async ctx => {
    await ctx.exec('pnpm test');
  }, { dependsOn: ['build'] })
  .task('deliver', async ctx => {
    const { artifact } = ctx.taskOutput('build') as { artifact: string };
    await ctx.exec`rsync -az -- ${artifact} deploy@example.com:/srv/app/`;
  }, { dependsOn: ['test'] })
  .run({ env: { NODE_ENV: 'production' } });

console.log(result.success, result.tasks);
```

`ctx.exec` nutzt die Core-Ausführungs-Engine. Ein Template maskiert eingesetzte Werte; eine Zeichenkette ist vertrauenswürdiger Shell-Quelltext. Beides arbeitet asynchron. Ein Exit-Code ungleich null lässt den Task fehlschlagen. Ersetzen Sie in 0.12.0 synchrone Lesezugriffe wie `ctx.exec(command).stdout` durch `(await ctx.exec(command)).stdout`.

Um einen erwarteten Exit-Code ungleich null zu prüfen, übergeben Sie einen regulären Core-`Command` mit `throwOnNonZeroExit: false`:

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('check')
  .task('revision', async ctx => {
    const answer = await ctx.exec({
      command: 'git', args: ['rev-parse', '--verify', 'HEAD'], shell: false,
      throwOnNonZeroExit: false,
    });
    return { initialized: answer.exitCode === 0 };
  }).run();
console.log(result.tasks);
```

Alle mit `ctx.exec` gestarteten Befehle gehören zum jeweiligen Task-Versuch. Der Abschluss wartet auf sie, einschließlich eines Befehls, dessen Promise versehentlich nicht mit `await` erwartet wurde. Ein unerwarteter Befehlsfehler macht diesen Versuch ungültig; verwenden Sie einen expliziten nicht-werfenden Befehl, wenn ein Fehlschlag ein erwartetes Ergebnis ist.

## Datenweitergabe {#data-passing}

`ctx.taskOutput(name)` gibt den Wert eines erfolgreichen Tasks als `unknown` zurück. Schränken Sie ihn auf den von diesen Tasks geteilten Vertrag ein. `ctx.vars` ist der gemeinsame Anwendungszustand des Laufs; `ctx.env` stellt die Umgebung und deklarierte Überschreibungen bereit. Diese ersetzen keine Abhängigkeitsdeklarationen.

Ein fehlgeschlagener Task blockiert seine Nachfolger. Ein unabhängiger Zweig kann dennoch abgeschlossen werden. Eine falsche `when`-Bedingung führt zu einem übersprungenen Task, ohne dies als Fehler zu behandeln.

## Parallele Ausführung {#parallel-execution}

Bereite Tasks mit `parallel: true` laufen gleichzeitig; andere bereite Tasks laufen sequenziell. Das Deklarieren einer Abhängigkeit verhindert, dass ein Task startet, bevor seine Eingaben feststehen.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('checks')
  .task('install', async ctx => { await ctx.exec`pnpm install --frozen-lockfile`; })
  .task('tests', async ctx => { await ctx.exec`pnpm test`; }, { dependsOn: ['install'], parallel: true })
  .task('types', async ctx => { await ctx.exec`pnpm typecheck`; }, { dependsOn: ['install'], parallel: true })
  .task('build', async ctx => { await ctx.exec`pnpm build`; }, { dependsOn: ['tests', 'types'] })
  .run();
console.log(result.summary);
```

## Bedingte Ausführung {#conditional-execution}

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('preview')
  .task('inspect', async ctx => { await ctx.exec`git status --short`; }, {
    when: ctx => ctx.env['INSPECT'] === 'true',
  }).run({ env: { INSPECT: 'true' } });
```

## Fehlerbehandlung {#error-handling}

### Globaler Fehler-Handler {#global-failure-handler}

Ein konfigurierter `onFailure`-Handler läuft einmalig, nachdem alle Tasks abgeschlossen oder abgebrochen sind. Er verfügt über einen eigenen begrenzten Bereinigungsbereich, sodass ein Abbruch des ursprünglichen Laufs die angeforderte Bereinigung nicht verhindert. Ein Fehler dieses Handlers wird als `failureHandlerError` protokolliert; er ersetzt nicht den ursprünglichen Task-Fehler.

```typescript
import { Workflow } from '@xec-sh/ops';

const result = await Workflow.create('release')
  .task('build', async ctx => { await ctx.exec`pnpm build`; })
  .onFailure(async (ctx, error) => {
    ctx.log(`Build failed: ${error.message}`);
  }).run();
console.log(result.failureHandlerError);
```

### Bei Fehler fortfahren {#continue-on-error}

`continueOnError: true` erlaubt es abhängigen Tasks, nach einem fehlgeschlagenen Task fortzufahren. Dessen Ergebnis bleibt `status: 'failed'` mit `continued: true`; die Zusammenfassung zählt den Fehlschlag weiterhin mit. Ein Lauf kann mit diesen ausdrücklich tolerierten Fehlschlägen erfolgreich sein. Ein Abbruch wird niemals als tolerierter Fehlschlag behandelt.

### Wiederholung {#retry}

`retry` ist die maximale Anzahl an Versuchen einschließlich des ersten. Eine Wiederholung startet erst, nachdem der vorhergehende Callback und seine Befehle abgeschlossen sind. Setzen Sie dies nur für Vorgänge ein, die sich sicher wiederholen lassen.

```typescript
import { Workflow } from '@xec-sh/ops';

await Workflow.create('network-check')
  .task('probe', async ctx => {
    const response = await fetch('https://example.com/health', { signal: ctx.signal });
    await response.body?.cancel();
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  }, { timeout: 5000, retry: 3 })
  .run();
```

## Abbruch {#cancellation}

Übergeben Sie `signal` an `run`. Core-Befehle erben dieses Signal sowie die Frist des Versuchs. Funktions-Tasks müssen `ctx.signal` an ihre eigene asynchrone Arbeit weitergeben und ihre Bereinigung vor der Rückkehr abschließen. Ein Timeout lässt unvollendetes JavaScript nicht verschwinden: Der Runner wartet auf den Callback und startet keine Wiederholung, solange dieser noch läuft.
