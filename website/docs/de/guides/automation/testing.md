---
sidebar_position: 4
title: "Testautomatisierung"
description: "Fokussierte Tests über Xec-Tasks ausführen und sicherstellen, dass fehlgeschlagene Voraussetzungen nachfolgende Aktionen blockieren."
slug: "/de/docs/guides/automation/testing"
locale: "de"
canonicalId: "guides/automation/testing"
canonicalSha256: "99284f8027e99fdd"
source_files:
  - apps/xec/src/commands/run.ts
  - packages/ops/src/pipeline/index.ts
  - website/tests/cli-examples.test.js
---

# Testautomatisierung {#test-automation}

Ein nützlicher Testbefehl lässt Sie einen Fehler lokal reproduzieren und teilt der CI mit,
wann sie anhalten muss. Testen Sie auch die Automatisierung selbst. Insbesondere muss
eine fehlgeschlagene Prüfung verhindern, dass die davon abhängige Aktion ausgeführt wird.

## Überblick {#overview}

Wählen Sie die kleinste Schnittstelle, die zur Suite passt.

| Bedarf | Zuständigkeit |
| --- | --- |
| Assertions, Fixtures, Snapshots und Testberichte | Der vorhandene Test-Runner |
| Ein benannter Befehl oder geordnete Prüfungen | Ein Task in `.xec/config.yaml` |
| Optionen, ein maschinenlesbarer Plan oder ein Abhängigkeitsgraph | Ein Projektbefehl in `.xec/commands/` mit Ops |
| Laufzeitversionen, Service-Container und Berichtsaufbewahrung | Der CI-Anbieter |

## Unit-Tests für Automatisierung {#unit-testing-automation}

### Einfacher Test-Runner {#basic-test-runner}

Das [CI-Beispiel](./ci-cd-pipelines.md#simple-build-pipeline) definiert
`ci:unit` und den umfassenden Task `ci`. Führen Sie in einem Projekt mit installierter
veröffentlichter CLI zuerst die kleinste fehlschlagende Suite aus und durchlaufen Sie dann den vollständigen Pfad.

```bash
pnpm exec xec run ci:unit
pnpm exec xec run ci
```

Wenn ein Paket bereits einen eigenen Unit-Test-Befehl definiert, verweisen Sie den Task auf
diesen Befehl. Halten Sie Test-Runner-Konfiguration und Dateiauswahl an einem Ort.

### Test-Suite-Manager {#test-suite-manager}

Testen Sie bei einem Abhängigkeitsgraphen das beobachtbare Ergebnis eines Fehlers. Mit
`@xec-sh/ops` in den Entwicklungsabhängigkeiten des Projekts speichern Sie dies als
`.xec/tests/gate.test.mjs`. Es startet einen echten Node-Prozess, der mit
Code 7 endet, und prüft, dass die abhängige Funktion niemals ausgeführt wird.

```javascript
import assert from 'node:assert/strict';
import test from 'node:test';
import { Pipeline } from '@xec-sh/ops/pipeline';

test('a failed check blocks acceptance', async () => {
  let accepted = false;
  const result = await Pipeline.create('candidate')
    .step('check', {
      run: { command: process.execPath, args: ['-e', 'process.exitCode = 7'], shell: false },
      timeout: 10_000,
    })
    .step('accept', {
      dependsOn: ['check'],
      run: async () => { accepted = true; },
    })
    .run();

  assert.equal(result.status, 'failed');
  assert.equal(result.steps.find(step => step.name === 'check')?.exitCode, 7);
  assert.equal(result.steps.find(step => step.name === 'accept')?.skipped, true);
  assert.equal(accepted, false);
});
```

Fügen Sie einen Task zur vorhandenen `tasks`-Zuordnung in `.xec/config.yaml` hinzu.

```yaml
version: '1.0'
tasks:
  test:automation:
    command: node --test .xec/tests/gate.test.mjs
    timeout: 1m
```

```bash
pnpm exec xec run test:automation
```

Der Test ist bestanden, wenn die innere Pipeline auf die erwartete Weise fehlschlägt. Entfernen Sie
`dependsOn` in einer Wegwerfkopie und prüfen Sie, ob der Test den Fehler erkennt.
Stellen Sie es wieder her, bevor Sie `- task: test:automation` zu den `ci`-Schritten hinzufügen.
Geben Sie bei Produktionsprüfungen ein fehlgeschlagenes Pipeline-Ergebnis an den Aufrufer weiter.
Die [Pipeline-API](../../ops/pipeline.md) dokumentiert zudem Abbruch und Observer.

## Integrationstests {#integration-testing}

### API-Tests {#api-testing}

Starten Sie eine Wegwerfinstanz auf einem eindeutigen Port. Warten Sie mit einer Frist (Deadline) auf die
erwartete Service-Identität und Bereitschaft. Senden Sie eine öffentliche Anfrage, prüfen Sie deren
Antwort und überprüfen Sie persistierte Effekte über eine zweite Anfrage. Ein Port, der
Verbindungen annimmt, beweist lediglich, dass etwas lauscht.

### Datenbanktests {#database-testing}

Geben Sie jedem Worker eine eigene Datenbank oder ein eigenes Schema. Führen Sie die echten Migrationen aus und
testen Sie eine Transaktion über denselben Treiber, den die Anwendung nutzt.
Prüfen Sie bei einem wiederholten Schreibvorgang die endgültige Zeilenanzahl und die Werte. Erfassen Sie eine fehlende
Datenbank als unerfüllte Anforderung, wenn der Job Integrationsabdeckung zusagt.

## End-to-End-Tests {#end-to-end-testing}

### Browser-Tests mit Playwright {#browser-testing-with-playwright}

Bauen Sie einmal, prüfen Sie die generierten Routen und stellen Sie genau diese Ausgabe für den
Browser bereit. Testen Sie eine direkte URL, Neuladen, Client-Navigation und Tastaturfokus.
Nehmen Sie eine Prüfung vor der Hydration auf, wenn das Produkt serverseitig gerenderte Inhalte zusagt.

Der Task `docs:build` des Xec-Repositorys führt Lumen und die Routenprüfung aus.
Sein Website-Workflow führt anschließend die dokumentierten CLI-Beispiele und die Browser-Suite aus.
Der Browser-Job stellt Chromium explizit bereit. Bewahren Sie einen Trace für einen
Fehler auf und entfernen Sie Zugangsdaten sowie personenbezogene Daten vor dem Teilen.

### Mobile-Tests {#mobile-testing}

Testen Sie den kleinen Viewport mit Touch-Eingabe und Tastaturnavigation. Prüfen Sie ein
geöffnetes Menü, einen Routenwechsel und die Rückkehr zur vorherigen Seite. Erfassen Sie die Abdeckung auf physischen
Geräten getrennt von der Browser-Emulation.

## Leistungstests {#performance-testing}

### Lasttests {#load-testing}

Halten Sie Artefakt, Maschine, Datensatz und Anfragemix konstant. Messen Sie eine Baseline,
wärmen Sie den Service auf und führen Sie dann dieselbe Arbeitslast auf dem Kandidaten aus. Trennen Sie
kalte und warme Stichproben. Berichten Sie Stichprobenanzahl, Fehlerrate, Durchsatz und
Latenzperzentile gemeinsam.

### Stresstests {#stress-testing}

Verwenden Sie eine isolierte Umgebung und definieren Sie eine Abbruchbedingung, bevor Sie die
Nebenläufigkeit erhöhen. Prüfen Sie, wie sich der Service erholt, wenn die Last auf das Normalmaß zurückgeht.
Erfassen Sie Ressourcennutzung und unvollständige Anfragen, damit ein geringerer Durchsatz nicht
wie eine Verbesserung der Latenz aussieht.

## Sicherheitstests {#security-testing}

### Schwachstellen-Scanning {#vulnerability-scanning}

Führen Sie das Abhängigkeits-Audit des Projekts gegen den gesperrten Graphen aus. Halten Sie den Audit-Bericht
an den Digest des Lockfiles gebunden. Erfassen Sie nicht verfügbare Advisory-Daten als
unvollständige Prüfung. Ein Test für verweigerten Zugriff sollte sowohl prüfen, dass der geschützte
Datensatz unverändert blieb, als auch die Antwort überprüfen.

## Testdatenverwaltung {#test-data-management}

### Testdatengenerator {#test-data-generator}

Halten Sie synthetische Daten in Runner-Fixtures vor. Erfassen Sie den Seed und die Worker-Kennung
bei jedem Fehler. Wenn ein Test das Voranschreiten der Zeit benötigt, injizieren Sie eine Uhr oder nutzen Sie die
Zeitsteuerung des Runners. Behalten Sie reale Uhren für Frist- und Abbruchtests bei.

## Kontinuierliches Testen {#continuous-testing}

### Tests im Watch-Modus {#watch-mode-testing}

Stellen Sie einen separaten lokalen Task für den Watch-Befehl des Test-Runners bereit. CI benötigt einen
endlichen Aufruf mit einer Frist. Ein Watch-Prozess, der ein bestandenes Ergebnis ausgegeben hat,
besitzt weiterhin Ressourcen, bis er beendet wird.

### Test-Auswirkungsanalyse {#test-impact-analysis}

Nutzen Sie den Abhängigkeitsgraphen des Workspace-Tools für betroffene Pakete. Schließen Sie
abhängige Pakete geänderter öffentlicher Schnittstellen ein. Eine Änderung am Lockfile, an der gemeinsamen Konfiguration
oder der Automatisierung kann mehrere Pakete betreffen; führen Sie daher die breitere Suite aus,
wenn die betroffene Menge unsicher ist.

## Testberichterstattung {#test-reporting}

### Umfassender Test-Reporter {#comprehensive-test-reporter}

Behalten Sie den Bericht des Test-Runners für Assertion-Details und nutzen Sie das Pipeline-Ergebnis,
um zu erklären, welche Stufen ausgeführt wurden.

| Feld | Interpretation |
| --- | --- |
| `status` | Gesamtstatus `success`, `failed` oder `cancelled`. |
| `steps[].skipped` | Prüfen Sie die Bedingung oder die fehlgeschlagene Voraussetzung. Ein Überspringen liefert keinen Nachweis für einen bestandenen Test. |
| `steps[].continued` | Ein fehlgeschlagener Schritt durfte fortfahren. Prüfen Sie ihn, bevor Sie das Ergebnis akzeptieren. |
| `steps[].outputTruncated` | Die gespeicherte Ausgabe ist unvollständig. Bewahren Sie einen geeigneten Runner-Bericht auf. |

## Best Practices {#best-practices}

### 1. Testisolation {#1-test-isolation}

Erstellen Sie Ressourcen pro Durchlauf und registrieren Sie die Bereinigung, sobald die Eigentümerschaft bekannt ist.
Schließen Sie Clients, bevor Sie deren Services stoppen. Melden Sie Bereinigungsfehler zusammen mit
dem ursprünglichen Testfehler.

### 2. Umgang mit instabilen (Flaky) Tests {#2-flaky-test-management}

Bewahren Sie den ersten Fehler, seinen Seed und die exakten Eingaben auf. Wiederholen Sie eine schreibgeschützte
Bereitschaftsprüfung innerhalb ihrer Frist. Bei einem Schreibvorgang mit verlorener Antwort
gleichen Sie die ursprüngliche Operation ab, bevor Sie eine weitere Anfrage senden.

### 3. Test-Parallelisierung {#3-test-parallelization}

Planen Sie Worker über alle Ebenen hinweg ein. Zwei CI-Jobs, die jeweils drei Suites mit vier
Workern ausführen, können 24 Worker beanspruchen. Setzen Sie Limits dort, wo die Arbeit geplant wird, und
messen Sie Datenbankverbindungen, Speicher- und Festplattenkonkurrenz.

## Fehlerbehebung {#troubleshooting}

### Häufige Probleme {#common-issues}

| Symptom | Diagnose |
| --- | --- |
| Eine abhängige Aktion lief nach einem Fehler | Prüfen Sie die Namen in `dependsOn` und jede Einstellung für `continueOnError`. |
| Der Task hängt nach bestandenen Tests | Prüfen Sie Watch-Modus, offene Sockets und Teardown-Hooks. |
| Eine zeitlich begrenzte Funktion läuft weiter | Übergeben Sie `ctx.signal` an die erwartete Operation und warten Sie auf die Bereinigung. Funktionsschritte erfordern Kooperation. |
| Browser besteht gegen alte Ausgabe | Prüfen Sie das ausgelieferte Verzeichnis und die Revision aus dem Build-Schritt. |

## Nächste Schritte {#next-steps}

- [Projektbefehle testen](../../commands/custom/command-testing.md)
- [GitHub Actions-Integration](../../recipes/integration/github-actions.md)
- [Einen Deployment-Fehler durchspielen](./deployment.md#simple-file-based-deployment)

## Zusammenfassung {#summary}

Ein nützlicher Testbericht benennt die fehlgeschlagene Assertion, die übersprungene Arbeit
und die Ressourcen, die noch bereinigt werden müssen. Testen Sie diesen Berichtspfad,
bevor Sie ihm die Freigabe eines Deployments anvertrauen.
