---
title: "Befehlstests"
description: "Dynamische Befehle mit Vitest, öffentlichen Xec-APIs und der echten CLI verifizieren"
slug: "/de/docs/commands/custom/command-testing"
locale: "de"
canonicalId: "commands/custom/command-testing"
canonicalSha256: "2109ad49e2d9b2d1"
source_files:
  - apps/xec/test/globals-parity.test.ts
  - packages/testing/src/index.ts
  - packages/testing/src/helpers/ssh-test-helpers.ts
---

# Befehlstests {#command-testing}

Testen Sie die Anwendungslogik mit Vitest und rufen Sie anschließend die installierte CLI auf, um Erkennung,
Argument-Parsing, Ausgabe und Exit-Status zu verifizieren. `@xec-sh/testing` stellt verwaltete Wegwerf-Fixtures für SSH
und Kubernetes sowie Binärdateierkennung bereit. Es exportiert keine Befehls-Mocks,
kein `createTestConfig`, kein `captureOutput` und keinen alternativen Test-Runner.

## Implementierungsreferenz {#implementation-reference}

Die öffentlichen Exporte befinden sich in `packages/testing/src/index.ts`. Das CLI-eigene
`apps/xec/test/globals-parity.test.ts` demonstriert das Testen des gebauten Einstiegspunkts.
Anwendungen sollten ihren öffentlichen `.xec/commands`-Vertrag testen, ohne
private CLI-Befehlsklassen zu importieren.

## Testarchitektur {#testing-architecture}

### Teststruktur {#test-structure}

Konfigurieren Sie die [Projekt-Registry](../../introduction/installation.md#project-installation)
und installieren Sie das Hilfspaket zusammen mit dem erforderlichen Vitest-Runner.

```bash
npm install --save-exact --save-dev @xec-sh/testing@0.13.10 vitest@^5.1.0
npx vitest run
```

Der Runner erfordert Node `^22.12.0 || ^24.0.0 || >=26.0.0`; die Ausführung der Xec-CLI
erfordert zudem Node 22.18 oder neuer. Legen Sie Beispiele in regulären `*.test.ts`-Dateien ab.

```typescript
import { describe, expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

describe('fixture names', () => {
  it('rejects shell syntax in a container name', () => {
    expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
  });
});
```

## Unit-Tests {#unit-testing}

### Befehlslogik testen {#testing-command-logic}

Halten Sie Parsing und Geschäftsregeln in Anwendungsfunktionen. Testen Sie deren beobachtbares
Ergebnis oder Fehler; vermeiden Sie es, die Implementierung in die Assertion zu kopieren.

### Abhängigkeiten mocken {#mocking-dependencies}

Injizieren Sie eine Anwendungsabhängigkeit, wenn Isolation erforderlich ist. Mocken Sie den tatsächlichen
aufrufbaren Vertrag, statt Methoden auf `$` oder einem gefälschten Xec-Target zu erfinden.

```typescript
import { expect, it, vi } from 'vitest';

async function readiness(read: () => Promise<string>) {
  return (await read()).trim() === 'ready';
}

it('reports an unavailable service', async () => {
  const read = vi.fn(async () => 'starting');
  expect(await readiness(read)).toBe(false);
  expect(read).toHaveBeenCalledOnce();
});
```

## Integrationstests {#integration-testing}

### Tests mit realer Ausführung {#testing-with-real-execution}

`describeSSH` wählt die benannte Fixture aus, startet sie bei Bedarf und registriert
Vitest-Lifecycle-Hooks. Das folgende Beispiel ist ein Integrationstest: Es erfordert
Docker und verwendet die `alpine-apk`-Fixture des Hilfspakets.

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH command', () => {
  it('preserves the remote command result', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    const result = await target`printf fixture-ready`;
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('fixture-ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### Tests mit Docker {#testing-with-docker}

`dockerManager` verwaltet die benannten SSH-Container-Fixtures des Pakets; es ist kein
generischer `DockerTestContainer`-Konstruktor. Für Anwendungscontainer rufen Sie die
reguläre Xec-Docker-API auf und übernehmen die Eigentümerschaft für die exakt von Ihrem Test erstellten Ressourcen.

Eine deaktivierte Suite oder ein nicht verfügbares Docker können von `describeSSH` übersprungen werden. Prüfen Sie
die Skip-Zähler des Runners: Ein übersprungener Integrationstest ist kein Nachweis für einen funktionierenden
Transport. `SKIP_SSH_DOCKER_TESTS=true` deaktiviert diese Fixtures explizit.
Standardmäßig bleiben sie zur Wiederverwendung erhalten; `STOP_CONTAINERS_AFTER_TESTS=true` fordert
die Bereinigung der von diesem Manager gestarteten Fixtures an.

## Testhilfsmittel {#test-utilities}

### Konfigurationshelfer {#configuration-helpers}

Verwenden Sie den öffentlichen Typ `Configuration` für Anwendungs-Fixtures. Schreiben Sie eine private
`.xec/config.yaml`, wenn Sie die echte CLI testen, und setzen Sie deren Arbeitsverzeichnis auf
dieses private Projekt. Richten Sie die Fixture-Bereinigung niemals auf ein aktives Projekt eines Entwicklers.

```typescript
import type { Configuration } from '@xec-sh/ops';

const fixture: Configuration = {
  version: '1.0',
  tasks: { inspect: { command: 'printf fixture-ready' } },
};
```

### Mock-Targets {#mock-targets}

Bevorzugen Sie den öffentlichen Core-Mock-Adapter für Tests von Ausführungsrichtlinien und echte isolierte
Targets für Transportverhalten. Ein Mock kann weder eine SSH-Host-Key-Verifizierung noch
einen entfernten Abbruch oder die Beibehaltung realer Dateien nachweisen.

### Ausgabeerfassung {#output-capture}

Erfassen Sie stdout/stderr eines Kindprozesses an der CLI-Grenze. Dieses Beispiel löst
die im Testprojekt installierte CLI auf und führt nur einen lokalen Ausdruck aus:

```typescript
import { expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, join } from 'node:path';

it('exposes the default local target through the real CLI', async () => {
  const require = createRequire(import.meta.url);
  const cli = join(dirname(require.resolve('@xec-sh/cli/package.json')), 'bin/xec');
  const result = await promisify(execFile)(process.execPath, [
    cli, 'run', '-e', 'console.log($targetInfo.type)',
  ]);
  expect(result.stdout.trim()).toBe('local');
  expect(result.stderr).toBe('');
});
```

## Fehlertests {#error-testing}

### Fehlerbedingungen testen {#testing-error-conditions}

Prüfen Sie sowohl die Zurückweisung (Rejection) als auch deren Grund. Bei Fehlern, die absichtlich ein
`ExecutionResult` zurückgeben, prüfen Sie `exitCode`, `stderr` und `cause`. `.nothrow()` bedeutet nicht,
dass der Befehl erfolgreich war.

### Exit-Code-Überprüfung {#exit-code-verification}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains a failed command status', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

## Flag-Tests {#flag-testing}

### Befehls-Flags testen {#testing-command-flags}

Testen Sie den öffentlichen Befehl mit akzeptierten, fehlenden und ungültigen Argumenten. Prüfen Sie,
dass `--help` die registrierten Optionen beschreibt. Stellen Sie bei `--dry-run` sicher, dass der
beabsichtigte Seiteneffekt der Anwendung nicht eingetreten ist; das bloße Ausgeben eines Plans ist kein
Nachweis für einen Trockenlauf.

## Leistungstests {#performance-testing}

### Befehlsleistung testen {#testing-command-performance}

Messen Sie wiederholte Ausführungen mit `performance.now()` in einem isolierten Benchmark.
Vermeiden Sie strenge Echtzeit-Schwellenwerte in einer nebenläufig ausgeführten Unit-Test-Suite.

### Speichernutzung testen {#memory-usage-testing}

Verfolgen Sie den Speicher über eine anhaltende Arbeitslast hinweg und warten Sie die Bereinigung ab, bevor Sie zurückbehaltene
Ressourcen vergleichen. Eine einzelne Differenz bei `process.memoryUsage()` beweist noch kein Speicherleck.

## Testabdeckung {#test-coverage}

### Abdeckungsanforderungen {#coverage-requirements}

Decken Sie Erfolg, abgelehnte Eingaben, Befehlsfehler und Abbrüche ab. Transporttests
erfordern außerdem eine exakte Target-Auswahl, den Abschluss von Streams und die Bereinigung eigener Ressourcen.

### Abdeckungsberichte {#coverage-reports}

```bash
npm install --save-dev @vitest/coverage-v8
npx vitest run --coverage
```

### Abdeckungskonfiguration {#coverage-configuration}

Verwenden Sie eine Coverage-Provider-Version, die mit Ihrer installierten Vitest-Version kompatibel ist. Halten Sie Unit-
Coverage getrennt von Nachweisen für echtes SSH-, Docker- oder Kubernetes-Verhalten.

## Best Practices {#best-practices}

### Testorganisation {#test-organization}

Halten Sie Fixtures privat für einen Testlauf und stellen Sie sicher, dass alle Prozesseigentümer das Beenden abwarten.
Testen Sie den regulären öffentlichen Pfad mindestens einmal, statt nur internen Code aufzurufen.

### Testdaten {#test-data}

Verwenden Sie synthetische Zugangsdaten und kleine Fixtures. Verwenden Sie niemals Produktionsdatenbanken,
Secrets oder Containernamen in einem Bereinigungstest.

### Asynchrones Testen {#async-testing}

Warten Sie jede Operation und jedes Bereinigungs-Promise mit `await` ab. Hängen Sie eine Fehlerbehandlung für Rejections
sofort an Streams und langlaufende Prozesse an, nicht erst nach Abschluss einer unzusammenhängenden Operation.

## Häufige Testmuster {#common-testing-patterns}

### Parametrisierte Tests {#parameterized-tests}

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it.each(['fixture-one', 'fixture_two'])('accepts fixture %s', name => {
  expect(() => validateShellName(name, 'container')).not.toThrow();
});
```

### Snapshot-Tests {#snapshot-testing}

Erstellen Sie Snapshots von stabilen, für Benutzer sichtbaren Plänen oder Hilfetexten. Schließen Sie zufällige IDs, Zeitstempel und
Secrets aus; prüfen Sie wichtige Status- und Target-Felder direkt.

### Spy- und Mock-Muster {#spy-and-mock-patterns}

Stellen Sie Vitest-Spies nach jedem Test wieder her. Verwenden Sie Mocks, um Ihre Integrationsgrenze zu prüfen,
und behalten Sie einen echten CLI- oder Transporttest für das zugrunde liegende Verhalten bei.

## Fehlerbehebung {#troubleshooting}

### Häufige Probleme {#common-issues}

- Undefiniertes `describe` oder `it`: Importieren Sie diese in der Testdatei aus `vitest`.
- Fehlende Fixture: Prüfen Sie die Docker-Verfügbarkeit und den Skip-Grund des Runners.
- Hängende Suite: Prüfen Sie nicht abgewartete Streams, Kindprozesse und Bereinigungs-Promises.
- `@xec-sh/testing` außerhalb eines Runners importiert: Führen Sie die Datei mit Vitest aus.

### Debug-Strategien {#debug-strategies}

```bash
npx vitest run test/command.test.ts --reporter=verbose
```

## Verwandte Themen {#related-topics}

- [Befehle erstellen](./creating-commands.md)
- [Befehlsstruktur](./command-structure.md)
- [CLI-Referenz](../cli-reference.md)
