---
sidebar_position: 2
sidebar_label: "Schnellstart"
title: "Schnellstart"
description: "Skript ausführen, Task definieren, Konfiguration prüfen und ein Ziel auswählen"
slug: "/de/docs/introduction/quick-start"
locale: "de"
canonicalId: "introduction/quick-start"
canonicalSha256: "1afbd2f5f3c82993"
---

# Schnellstart {#quick-start}

Verwenden Sie Node.js 22.18.0 oder neuer. Für einen einzelnen bestehenden Befehl installieren Sie Xec und gehen direkt zum [Task-Beispiel](#project-configuration). Das folgende Skript zeigt, wie Sie ein Argument einlesen und die Ausgabe eines Befehls verarbeiten.

## Im Projekt installieren {#installation}

Richten Sie die [Projekt-Registry](./installation.md#project-installation) für npm oder pnpm 12 ein. Öffentliche Installationen benötigen kein Token. Führen Sie die npm-Befehle in dem Verzeichnis aus, das `package.json` enthält.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
```

Committen Sie die Projekt-Registry-Einstellungen, das Manifest und das Lockfile. Die folgenden Beispiele verwenden `npx xec`, um die lokale CLI auszuführen. Bei pnpm verwenden Sie `pnpm exec xec`.

## Skript ausführen {#execute-a-script}

Erstellen Sie `inspect.ts`:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const label = args[0] ?? 'local';
const version = await $`node --version`.text();
console.log({ label, version });
```

```bash
npx xec run inspect.ts workstation
```

Xec stellt `$`, `args` und weitere dokumentierte Skript-Globals bereit. Die Typreferenz hilft dem Editor, sie zu verstehen; sie startet Xec nicht. Wenn Sie Code stattdessen in einer bestehenden Anwendung ausführen, importieren Sie `$` explizit aus `@xec-sh/core`.

Verwenden Sie TypeScript, wenn ein Workflow Daten-Parsing, typisierte Eingaben, Verzweigungen oder `try`/`finally` benötigt. Eine von Xec geladene Datei läuft mit den Berechtigungen des CLI-Prozesses; sie befindet sich in keiner Sandbox.

## Wiederkehrenden Arbeiten einen Namen geben {#project-configuration}

Erstellen Sie `.xec/config.yaml`:

```yaml
version: "1.0"
name: first-xec-project

tasks:
  check-node:
    description: Report the local Node.js version
    command: node --version

  greet:
    description: Greet a named operator
    params:
      - name: name
        type: string
        default: engineer
    env:
      GREETING: "Hello, ${params.name}"
    command: node -e "console.log(process.env.GREETING)"

  check:
    description: Run the project checks in order
    steps:
      - name: Node version
        task: check-node
      - name: Greeting
        task: greet
```

```bash
npx xec inspect tasks
npx xec inspect tasks check --explain
npx xec run check
npx xec run greet -p name=Ada
```

`check-node`, `greet` und `check` gehören zu diesem Projekt. `xec run` ist der eingebaute Befehl, der sie ausführt. Die Begrüßung wird über eine Umgebungsvariable übergeben, anstatt Teil eines Shell-Befehls zu werden. Xec 0.13.10 leitet unterstützte YAML-Befehlssubstitutionen ebenfalls durch das Argument-Escaping von Core. Halten Sie die erstellte Konfiguration vertrauenswürdig: Ihre literalen Befehle und Skripte sind ausführbarer Code.

## Ein Ziel auswählen {#working-with-different-environments}

Für einen bestehenden SSH-Server erweitern Sie dieselbe Konfiguration um:

```yaml
targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      hostKeyChecking: strict
```

Überprüfen und hinterlegen Sie den Host-Key des Servers über Ihr SSH-Vertrauensverfahren, bevor Sie den Strict-Modus verwenden. Führen Sie dann aus:

```bash
npx xec inspect targets
npx xec on hosts.build "node --version"
```

Für einen bestehenden Docker-Container oder Kubernetes-Pod lauten die entsprechenden eingebauten Befehle:

```bash
npx xec in containers.app "node --version"
npx xec in pods.api "node --version"
```

Diese letzten beiden Befehle erfordern passende Zieldefinitionen und laufende Ressourcen. Xec erstellt keine Anwendung und installiert kein Node auf einem Ziel, nur weil dessen Name auf der Befehlszeile erscheint.

## Ergebnisse explizit behandeln {#error-handling}

In einem Xec-Skript:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const result = await $`node -e "process.exit(3)"`.nothrow();
if (!result.ok) {
  console.error(`The check exited with ${result.exitCode}`);
}
```

Befehle lehnen normalerweise bei einem Exit-Code ungleich null ab. Mit `.nothrow()` können Sie das Ergebnis eines abgeschlossenen Befehls untersuchen; Transportfehler und unsichere entfernte Abschlüsse erfordern weiterhin eine eigene Behandlung. Wiederholen Sie einen zustandsändernden Befehl nicht einfach deshalb, weil der Aufrufer dessen Antwort verloren hat.

## Die Projektschnittstelle erweitern {#creating-custom-commands}

Wählen Sie [dynamische Befehle](../commands/custom/creating-commands.md), wenn Bediener strukturierte Optionen, kontextbezogene Hilfe oder Bestätigungen benötigen. Belassen Sie die Implementierung in wiederverwendbaren Funktionen und nutzen Sie [Ops-Pipelines](../ops/pipeline.md), wenn Schritte einen expliziten Abhängigkeitsgraphen benötigen. Beides erfordert keinen alternativen Shell-Runner.

`--dry-run` ist spezifisch für den gewählten Befehl. In 0.13.10 führen Skript- und Task-Vorschauen das Programm nicht aus. Konfigurationen, die ausführbare Werte erfordern, werden während der Vorschau abgelehnt. Eine Vorschau kann weder Konnektivität noch Dienstzustand oder das spätere Ergebnis beweisen; siehe den [`run`-Vertrag](../commands/built-in/run.md).

## Siehe auch {#see-also}

- [Ihre erste Automatisierung](../guides/automation/first-automation.md) führt einen unbeaufsichtigten Katalogtest aus.
- [Projekt-Workflow entwerfen](../guides/automation/workflow-design.md) fügt eine Ops-Prüfung mit einer typisierten Option hinzu.
- [Kernkonzepte](./core-concepts.md): Ausführung, Ziele und Ownership.
- [Konfiguration](../configuration/overview.md): Dateien, Profile und Variablen.
- [Tasks](../configuration/tasks/overview.md): unterstütztes Task-Verhalten und Grenzen.
- [`run`-Referenz](../commands/built-in/run.md): Argumente und Ausführungsmodi.
