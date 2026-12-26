---
title: "Projekt-Workflow entwerfen"
description: "Task oder Befehl auswählen, eine generierte Website mit Ops prüfen und den Workspace-Build-Graphen wiederverwenden."
slug: "/de/docs/guides/automation/workflow-design"
locale: "de"
canonicalId: "guides/automation/workflow-design"
canonicalSha256: "3848dddc093ddd44"
source_files:
  - packages/ops/src/site.ts
  - .xec/commands/docs.ts
  - .xec/tests/first-automation.test.js
---

# Projekt-Workflow entwerfen {#design-a-project-workflow}

Beginnen Sie mit dem Ergebnis, das ein Entwickler benötigt. Für die [Katalogprüfung](./first-automation.md) genügen ein Test und ein Task. Wenn ein Shop zu einem Workspace heranwächst, behalten Sie `xec run check` als Einstiegspunkt bei und überlassen Sie den Workspace-Tools die Entscheidung, welche Pakete getestet werden müssen.

## Einstiegspunkt wählen {#choose-an-entry-point}

| Was das Projekt benötigt | Wohin es gehört |
| --- | --- |
| Ein benannter Befehl mit Frist (Deadline) | Ein Task in [`.xec/config.yaml`](../../configuration/overview.md) |
| Ein Kindprozess innerhalb einer bestehenden Anwendung oder eines Tests | [`@xec-sh/core`](../../core/execution-engine/overview.md) |
| TypeScript, das die nächste Aktion aus einem Ergebnis berechnet | Ein Skript, ausgeführt mit [`xec run`](../../commands/built-in/run.md) |
| Projektspezifische Optionen und Hilfe | Ein [benutzerdefinierter Befehl](../../commands/custom/creating-commands.md) in `.xec/commands/` |
| Mehrere Operationen mit expliziten Abhängigkeiten | Eine [Pipeline](../../ops/pipeline.md) oder ein [Workflow](../../ops/workflow.md) |
| Terminaleingaben und Fortschrittsanzeigen | [`@xec-sh/kit`](../../kit/index.md) |
| Paketveröffentlichung und Wiederherstellung | Der [Release-Workflow](../../ops/release.md) |

Wählen Sie für jede Aufgabe genau einen Einstiegspunkt. Wenn ein Task das Werkzeug direkt aufrufen kann, schafft ein Skript, das lediglich Argumente durchreicht, nur eine weitere Stelle, die gewartet werden muss.

## Einer bestehenden Operation einen Projektbefehl geben {#give-an-existing-operation-a-project-command}

Angenommen, der Shop veröffentlicht ein Produkthandbuch. Redakteure sehen sich eine lokale Vorschau eines Builds an, und CI prüft ein anderes Ausgabeverzeichnis. Das Projekt liefert seine Domain, erforderliche Dateien und dokumentierte Abschnitte. Der gemeinsame [Ops-Site-Verifier](../../ops/index.md#modules) weiß bereits, wie man HTML parst und lokalen Links folgt.

Fügen Sie bei konfigurierter [Projekt-Registry](../../introduction/installation.md#project-installation) `@xec-sh/ops@0.13.10` als exakte Entwicklungsabhängigkeit hinzu. Halten Sie `@xec-sh/cli` auf derselben Version. Deklarieren Sie `commander` für den Typ-Import, falls Sie Projektbefehle typprüfen. Speichern Sie dies als `.xec/commands/check-site.ts`.

```typescript
import type { Command } from 'commander';
import { verifyStaticSite } from '@xec-sh/ops/site';

export function command(program: Command) {
  program
    .command('check-site')
    .description('Verify links and sections in the published guide')
    .requiredOption('--output <directory>', 'Directory containing the generated HTML')
    .allowExcessArguments(false)
    .action(({ output }: { output: string }) => {
      const { routes, anchors, links } = verifyStaticSite({
        output,
        origin: 'https://shop.example',
        baseline: [{ route: '/', anchors: ['prices'] }],
        requiredFiles: ['/guide.css'],
      });
      console.log(JSON.stringify({ pages: routes.length, anchors, links }));
    });
}
```

Erstellen Sie für einen kleinen Probelauf eine leere Datei `preview/guide.css` und speichern Sie Folgendes als `preview/index.html`.

```html
<!doctype html>
<link rel="stylesheet" href="/guide.css">
<h1 id="prices">Prices</h1>
<a href="#prices">Price guide</a>
```

```bash
pnpm exec xec check-site --help
pnpm exec xec check-site --output preview
```

Erwarten Sie `{"pages":1,"anchors":1,"links":2}`. Ändern Sie nur den Link auf `#missing`. Der Befehl muss fehlschlagen und genau diese Referenz benennen. Stellen Sie den Link wieder her und richten Sie `--output` dann auf den echten Build. Die Baseline zählt erhaltene Abschnitte. Die Linkprüfung deckt jede gerenderte Seite ab, einschließlich neuer Seiten. Absolute URLs auf einem anderen Origin werden übersprungen. Belassen Sie das Origin und die erforderlichen Routen im Befehl, sodass in der CI dieselbe Richtlinie gilt.

Die Registrierung eines Befehls sollte außer der Deklaration seiner Schnittstelle keine weiteren Auswirkungen haben. Lesen Sie Eingaben ein und führen Sie Prüfungen innerhalb der Aktion durch. So funktioniert `--help` auch in einem frischen Checkout. Wenn ein Job mehrere feste Prüfungen benötigt, rufen Sie den Befehl aus einem [Task](./ci-cd-pipelines.md#simple-build-pipeline) nach dem Build-Schritt mit `command: xec check-site --output build` auf.

## Ausführung vom Zielort trennen {#separate-execution-from-destination}

Die CLI führt ein TypeScript-Skript lokal aus. Das Target legt fest, wo ein Xec-Befehl ausgeführt wird. Ein lokaler Dateilesevorgang nutzt weiterhin das Dateisystem des CLI-Hosts.

| Ziel | Vor der Ausführung prüfen |
| --- | --- |
| Lokal | Arbeitsverzeichnis, Berechtigungen und verfügbare ausführbare Dateien |
| SSH | Host-Identität, Zugangsdaten und Pfad zu den entfernten Eingaben |
| Docker | Daemon-Zugriff, Image-Inhalte und eingehängte (gemountete) Dateien |
| Kubernetes | Kontext, Namespace, Pod, Container und Berechtigungen |

Beispielsweise benötigt ein Test in einem Container eine Kopie oder ein Mount desselben Katalogs, den auch die lokale Prüfung nutzt. Vergleichen Sie den Eingabestand, bevor Sie unterschiedliche Testergebnisse untersuchen.

## Den Build-Graphen dort belassen, wo er hingehört {#keep-the-build-graph-where-it-belongs}

Angenommen, der Shop verwendet bereits Turbo. Dessen `turbo.json` definiert `build` und `test`, einschließlich der Angabe, welche Tests kompilierte Abhängigkeiten benötigen. Ersetzen Sie den Einzelprojekt-Task in `.xec/config.yaml` durch diesen Workspace-Task.

```yaml
version: '1.0'
tasks:
  check:
    description: Build and test the workspace
    command: pnpm exec turbo run build test
```

Installieren Sie zuerst aus dem Lockfile. Entwickler und CI führen anschließend `pnpm exec xec run check` aus. Turbo plant die Paketarbeiten und verwendet Ausgaben basierend auf den deklarierten Eingaben wieder. Halten Sie Paketskripte wie `test` auf das einzelne Paket fokussiert. Würde der Root-Check aus dem Test eines Pakets aufgerufen, würde der Graph erneut gestartet.

## Matrizen und Caches haben unterschiedliche Aufgaben {#matrices-and-caches-have-different-jobs}

Eine Matrix benennt die zu testenden Kombinationen. Eine mit `node: 24` beschriftete Zeile benötigt einen Runner oder ein Image, das Node 24 tatsächlich bereitstellt. Lassen Sie die CI jede Laufzeitumgebung auswählen und `node --version` zusammen mit dem Ergebnis protokollieren.

Ein Build-Cache stellt Artefakte wieder her. Nehmen Sie Eingaben auf, die die Ausgabe verändern, wie etwa die Compiler-Version. Ein zwischengespeichertes Prozessergebnis allein kann ein fehlendes `dist/`-Verzeichnis nicht wiederherstellen.

## Fehler vor dem Deployment einplanen {#design-failure-before-deployment}

1. Lassen Sie einen Test fehlschlagen und stellen Sie sicher, dass das Deployment niemals startet.
2. Begrenzen Sie nebenläufige Arbeiten. Warten Sie, bis gestartete Jobs abgeschlossen oder gestoppt sind, bevor Sie ihr gemeinsames Verzeichnis bereinigen.
3. Läuft ein entfernter Befehl in ein Timeout, prüfen Sie das Ziel. Die Operation könnte nach dem Schließen der Verbindung abgeschlossen worden sein.
4. Ordnen Sie das bereitgestellte Artefakt der geprüften Revision zu, bevor Sie einen erneuten Versuch oder ein Rollback starten. Wenn Sie nicht feststellen können, welche Revision aktiv ist, stoppen Sie und melden Sie das unsichere Ergebnis.
