---
sidebar_position: 3
title: "Deployment-Automatisierung"
description: "Einen Xec-Canary lokal proben, das Artefakt verifizieren und das Rollback testen, bevor ein Deployment-Ziel verbunden wird."
slug: "/de/docs/guides/automation/deployment"
locale: "de"
canonicalId: "guides/automation/deployment"
canonicalSha256: "25c04a843814c157"
source_files:
  - packages/ops/src/deploy/index.ts
  - .xec/commands/verify.ts
---

# Deployment-Automatisierung {#deployment-automation}

Beginnen Sie mit einer reproduzierbaren [CI-Prüfung](./ci-cd-pipelines.md) und einem unveränderlichen
Artefakt. Nutzen Sie einen Projektbefehl, um festzulegen, welche Ziele geändert werden dürfen, wie
das Ergebnis verifiziert wird und wann gestoppt werden muss. Proben Sie den Fehlerpfad, bevor
Sie dem Befehl Zugriff auf eine gemeinsam genutzte Umgebung geben.

## Überblick {#overview}

Ein Task in `.xec/config.yaml` kann ein vorhandenes Deployment-Werkzeug direkt aufrufen.
Wenn das Projekt Optionen und eine zielspezifische Wiederherstellung benötigt, legen Sie die Implementierung
in `.xec/commands/` ab und verwenden Sie [`Deployer`](../../ops/deploy.md) aus
`@xec-sh/ops/deploy`. Rufen Sie den Befehl direkt aus der CI und dem Terminal auf.

`Deployer` plant Ziele ein und führt Ihre Hooks aus. Ein Ziel ist eine Zeichenkette, die an
diese Hooks übergeben wird. Das bloße Benennen eines Servers öffnet keine Verbindung zu ihm. Die Hooks
wählen den Transport, prüfen die Identität des Ziels und wenden die Änderung an.

## Grundlegende Deployment-Muster {#basic-deployment-patterns}

### Einfaches dateibasiertes Deployment {#simple-file-based-deployment}

Probieren Sie dies mit einer nicht-leeren `dist/index.html` aus einem lokalen Build aus. Das Beispiel
benötigt `@xec-sh/cli`, `@xec-sh/ops` und `commander` in Ihrem Projekt. Speichern Sie es
als `.xec/commands/rehearse.ts`. Beide Ziele sind Dateien in einem neuen temporären
Verzeichnis. Der Befehl verändert niemals Ihren Build und kontaktiert keinen Server.

```typescript
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Command } from 'commander';
import { Deployer } from '@xec-sh/ops/deploy';

const digest = (bytes: Uint8Array) =>
  createHash('sha256').update(bytes).digest('hex');

export function command(program: Command): void {
  program
    .command('rehearse')
    .description('Verify a static build in two temporary locations')
    .option('--fail-canary', 'Write an empty first copy to exercise recovery')
    .allowExcessArguments(false)
    .action(async (options: { failCanary?: boolean }) => {
      const bytes = await readFile('dist/index.html');
      if (!bytes.length) throw new Error('Empty build');
      const root = await mkdtemp(join(tmpdir(), 'xec-preview-'));
      try {
        const preview = Deployer.create({
          name: 'preview',
          targets: ['canary', 'second'],
          strategy: 'canary',
          maxConcurrent: 1,
          abortOnFirstFailure: true,
          timeout: 10_000,
          hooks: {
            deploy: async ({ target, signal }) => {
              const corrupt = target === 'canary' && options.failCanary;
              await writeFile(join(root, target), corrupt ? Buffer.alloc(0) : bytes,
                { flag: 'wx', signal });
            },
            verify: async ({ target, version, signal }) => {
              const copy = await readFile(join(root, target), { signal });
              return digest(copy) === version;
            },
            rollback: async ({ target }) => {
              await rm(join(root, target), { force: true });
            },
          },
        });
        const result = await preview.deploy(digest(bytes));
        console.log(JSON.stringify(result));
        if (!result.success) throw new Error('Preview failed');
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    });
}
```

Führen Sie jeden Fall vom Projektstammverzeichnis aus. Der zweite Aufruf schlägt absichtlich fehl.

```bash
pnpm exec xec rehearse
pnpm exec xec rehearse --fail-canary
```

| Fall | Erstes Ziel | Zweites Ziel | Prozess |
| --- | --- | --- | --- |
| Gültiger Build | Prüfsumme stimmt überein | Prüfsumme stimmt überein | Wird erfolgreich beendet |
| Beschädigte erste Kopie | Verifizierung schlägt fehl, `rolledBack: true` | `skipped: true` | Wird mit Fehler beendet |

Der Beleg zählt übersprungene Ziele unter `summary.failed`. Prüfen Sie `targets`, um
eine fehlgeschlagene Prüfung von einem Ziel zu unterscheiden, das nie berührt wurde. Der Projektbefehl
wandelt ein fehlgeschlagenes Ergebnis in einen fehlerhaften Prozess-Exit-Code für die CI um.

### Git-basiertes Deployment {#git-based-deployment}

Halten Sie den Quell-Commit zusammen mit dem Build-Digest fest. Vergleichen Sie in der Produktion
die Bytes vor jedem Schreibvorgang mit dem Digest des freigegebenen Builds. Die
lokale Probe berechnet ihren eigenen Digest und kann nur Kopierfehler erkennen.
Verwenden Sie für Paketveröffentlichungen die [Release-API](../../ops/release.md).

## Deployments ohne Ausfallzeit {#zero-downtime-deployments}

Halten Sie das aktuelle Release verfügbar, bis ein Kandidat eine echte Bereitschaftsprüfung
besteht. Prüfen Sie Kapazität, Datenbankkompatibilität und Verbindungsabbau, bevor
Sie Datenverkehr umleiten. Messen Sie Fehler und Latenz auch von außerhalb des Ziels.

### Blue-Green-Deployment {#blue-green-deployment}

`blue-green` und `all-at-once` starten Ziele gleichzeitig. Die Anwendung
muss dennoch die inaktive Umgebung vorbereiten, verifizieren und den
Router nur dann umschalten, wenn die aktive Revision der erwarteten entspricht. Behalten Sie die vorherige
Route und ihre Assets bei, bis das Rollback-Zeitfenster abgelaufen ist.

### Rolling-Deployment {#rolling-deployment}

Verwenden Sie `rolling` mit `maxConcurrent: 1` und `abortOnFirstFailure: true`, wenn
jeweils nur ein Replikat nicht verfügbar sein darf. Ein höheres Limit erlaubt es bereits laufenden
Vorgängen, nach dem Fehlschlag eines anderen Ziels abzuschließen.

## Container-Deployments {#container-deployments}

Verwenden Sie im Deployment-Datensatz einen Image-Digest. Überlassen Sie der Plattform die Planung
innerhalb eines Dienstes und nutzen Sie Xec, um unabhängige Umgebungen nacheinander auszuführen.

### Docker-Deployment {#docker-deployment}

Prüfen Sie die Image-Identität und den Zustand des laufenden Containers. Überprüfen Sie persistente
Mounts, bevor Sie einen Container ersetzen, der Zustand hält.

### Docker-Compose-Deployment {#docker-compose-deployment}

Prüfen Sie das aufgelöste Projekt und die betroffenen Dienste. Halten Sie Datenbank-Volumes und
gemeinsame Netzwerke aus einem routinemäßigen Anwendungs-Rollback heraus.

### Kubernetes-Deployment {#kubernetes-deployment}

Warten Sie, bis die vorgesehene Workload-Generation bereit ist. Ein gesunder Pod aus
einer älteren Revision beweist nicht, dass der Kandidat Anfragen bedient.

## Cloud-Plattform-Deployments {#cloud-platform-deployments}

Übergeben Sie die Revisions-ID des Anbieters aus der Deployment-Operation an die Verifizierung.
Wenn eine Antwort verloren geht, schlagen Sie diese Operation nach, bevor Sie einen weiteren Schreibvorgang versuchen.

### AWS-ECS-Deployment {#aws-ecs-deployment}

Identifizieren Sie die Kandidaten-Task-Definition und verifizieren Sie deren gesunde aktive Tasks
getrennt vom vorherigen Deployment.

### Google-Cloud-Run-Deployment {#google-cloud-run-deployment}

Prüfen Sie die Kandidaten-Revision und zeichnen Sie Traffic-Zuweisungen auf, bevor Sie sie
ändern. Stellen Sie die aufgezeichnete Zuweisung wieder her, wenn die neue Route fehlschlägt.

### Azure-App-Service-Deployment {#azure-app-service-deployment}

Verifizieren Sie den Staging-Slot und seine slot-spezifischen Einstellungen vor einem Swap. Prüfen Sie
anschließend den öffentlichen Endpunkt und bestätigen Sie, welchen Build er ausliefert.

## Deployment-Strategien {#deployment-strategies}

### Canary-Deployment {#canary-deployment}

`canary` führt zunächst nur den ersten Eintrag von `targets` aus. Erst ein erfolgreiches Ergebnis
startet ein Rolling-Deployment der übrigen Ziele. Wählen Sie den ersten Eintrag bewusst aus.
Wenn Sie einen Traffic-Anteil oder ein Beobachtungsfenster benötigen, implementieren Sie diese
Richtlinie in Ihren Routing- und Verifizierungs-Hooks.

### Feature-Flag-Deployment {#feature-flag-deployment}

Verfolgen Sie das Release und den Flag-Status getrennt. Testen Sie, ob die Wiederherstellung des
vorherigen Flag-Werts für Daten sicher ist, die bereits vom neuen Code geschrieben wurden.

## Rollback-Strategien {#rollback-strategies}

### Automatisiertes Rollback {#automated-rollback}

Wenn der Hook eines Ziels fehlschlägt, ruft Xec das konfigurierte `rollback` und anschließend
`onError` mit getrennten Wiederherstellungsbereichen auf. Ein Rollback kann nach einem Fehlschlag
in `beforeDeploy` laufen – prüfen Sie also, ob sich etwas geändert hat. Machen Sie niemals ein späteres
Deployment eines anderen Operators rückgängig. Ein fehlgeschlagenes Ziel macht frühere
Erfolge auf anderen Zielen nicht automatisch rückgängig.

`deployer.rollback()` stellt über dieselbe Instanz eine bekannte funktionierende Version wieder her
und erfordert einen Rollback-Hook. Die Versionshistorie liegt im Arbeitsspeicher.
Für einen späteren CI-Job speichern Sie die vorherige Version, Zielidentitäten und das Deployment-Ergebnis
in einem zugriffsgeschützten Speicher. Proben Sie die Wiederherstellung mit echten
Datenkompatibilitätsprüfungen, bevor Sie automatisches Rollback aktivieren.

## Deployment-Konfiguration {#deployment-configuration}

### Umgebungsbasierte Konfiguration {#environment-based-config}

Lösen Sie einen geprüften Umgebungsnamen in eine zulässige Zielliste auf. Bewahren Sie Geheimnisse
in der Deployment-Umgebung auf. Setzen Sie ein zielspezifisches `timeout` in Millisekunden
und übergeben Sie das `signal` des Hooks an Operationen, die Abbruch unterstützen.

## Bewährte Verfahren {#best-practices}

### 1. Prüfungen vor dem Deployment {#1-pre-deployment-checks}

Prüfen Sie vor der ersten Änderung die beabsichtigte Identität, den Artefakt-Digest, die aktuelle Revision,
Kapazität und den Wiederherstellungspfad. Brechen Sie bei einem unbekannten Ziel ab.

### 2. Deployment-Benachrichtigungen {#2-deployment-notifications}

Benachrichtigen Sie die verantwortliche Person anhand des protokollierten Ergebnisses. Melden Sie
Deployment-Fehler, Rollback-Fehler und Benachrichtigungsfehler getrennt.

### 3. Deployment-Protokollierung {#3-deployment-logging}

Halten Sie Version, Ziel, Dauer und Ergebnis fest. Die Probe gibt das
gesamte lokale Ergebnis aus. Redigieren Sie für die Produktion Fehler und Anmeldeinformationen, bevor
Sie einen Bericht veröffentlichen.

## Fehlerbehebung {#troubleshooting}

### Häufige Probleme {#common-issues}

| Beobachtung | Prüfung |
| --- | --- |
| Jedes Ziel ist sofort erfolgreich | Ohne `verify` oder `healthCheck` ist die Standard-Integritätsprüfung erfolgreich. |
| Der konfigurierte Probe-Check läuft nie | Ein eigenes `verify` ersetzt die integrierte Prüfung. Rufen Sie `await ctx.healthCheck()` in diesem Hook auf, um sie einzubeziehen. |
| Ein verteiltes Rollout ist teilweise fehlgeschlagen | Prüfen Sie jedes Ziel einschließlich `skipped`, `rollbackError` und `handlerError`. Gleichen Sie den Live-Zustand ab, bevor Sie erneut versuchen. |
| Eine Anfrage mit Zeitüberschreitung könnte das Ziel verändert haben | Lesen Sie die aktive Revision und den Operationsstatus aus. Vermeiden Sie blinde Wiederholungen. |

## Nächste Schritte {#next-steps}

Siehe [Benutzerdefinierte Befehle](../../commands/custom/creating-commands.md) für die
Befehlsregistrierung und [Testautomatisierung](./testing.md) für das Testen von Fehlerpfaden.

## Zusammenfassung {#summary}

Verwenden Sie denselben Befehl, um sowohl Erfolg als auch Fehlschlag zu proben. Ersetzen Sie vor der Produktion
die Operationen auf temporären Dateien durch einen verifizierten Deployment-Mechanismus
und weisen Sie nach, dass ein fehlgeschlagener Kandidat ein funktionierendes Release verfügbar lässt.
