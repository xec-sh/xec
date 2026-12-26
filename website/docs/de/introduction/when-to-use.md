---
sidebar_position: 4
sidebar_label: "Wann Xec einsetzen"
title: "Wann Xec einsetzen"
description: "Zwischen Befehlsausführung, Skripten, Projektaufgaben und operativer Orchestrierung wählen"
slug: "/de/docs/introduction/when-to-use"
locale: "de"
canonicalId: "introduction/when-to-use"
canonicalSha256: "de015752e06da9f2"
---

# Wann Xec einsetzen {#when-to-use-xec}

Wählen Sie Xec, wenn operative Befehle eine wiederverwendbare, inspizierbare Schnittstelle benötigen: lokale Entwicklerwerkzeuge, Remote-Diagnosen, Container-Prüfungen, Release-Auslieferung oder eine Kombination daraus. Beginnen Sie auf der kleinsten Ebene, die Ihre Anforderung abdeckt.

## Einstiegspunkt wählen {#choose-your-entry-point}

| Bedarf | Hier starten | Grenze |
| --- | --- | --- |
| Eine einzelne Remote-Beobachtung ausführen | [`xec on` / `xec in`](../commands/overview.md) | Ziel und Befehl müssen bereits aussagekräftig sein. |
| Ausgaben parsen und Entscheidungen treffen | [TypeScript-Skript](./quick-start.md) | Eingaben validieren und Bereinigung explizit selbst übernehmen. |
| Befehle innerhalb eines Dienstes/Tools ausführen | [`@xec-sh/core`](../core/execution-engine/overview.md) | Keine CLI-Globals oder Aufgabenkonfiguration erforderlich. |
| Wiederholbare Projektaktionen benennen | [YAML-Aufgaben](../configuration/tasks/overview.md) | Einfache Ausführung, keine dauerhafte Zeitplanung oder automatisches Rollback. |
| Menschen und Agenten strukturierte Optionen/Hilfe bieten | [Dynamische Befehle](../commands/custom/creating-commands.md) | Der Befehlscode übernimmt Richtlinie und Validierung. |
| Abhängigkeiten oder Matrixläufe koordinieren | [Pipeline](../ops/pipeline.md) / [Workflow](../ops/workflow.md) | Caching-, Abbruch- und Wiederholungsvertrag der gewählten API prüfen. |
| Bereits akzeptierte npm-Artefakte veröffentlichen | [Release-Workflow](../ops/release.md) | Vorbereitung, Abnahme und Veröffentlichung bleiben getrennt. |
| Eine Terminal-Oberfläche erstellen | [Kit](../kit/index.md) | Die UI ergänzt dieselbe zugrunde liegende Operations-API. |

## Lokale Projektautomatisierung {#development-tooling}

Verwenden Sie eine im Projekt fixierte CLI, um allen Entwicklern und der CI dieselben Befehle bereitzustellen. Aufgaben können einen Build oder eine Prüfung benennen; TypeScript kann Pfade verarbeiten, JSON parsen oder Ergebnisse kombinieren. Sie benötigen keine Remote-Infrastruktur, um davon zu profitieren.

Wenn Turbo bereits einen Paketgraphen und Cache verwaltet, belassen Sie ihn dort. Eine Xec-Aufgabe kann Turbo aufrufen; das Hinzufügen eines alternativen Paketabhängigkeits-Schedulers würde konkurrierende Informationsquellen einführen.

## Remote-Diagnose und -Wartung {#system-administration}

Verwenden Sie explizite Ziele, Konten mit minimalen Rechten und begrenzte Nebenläufigkeit. Eine schreibgeschützte Inspektion ist ein sinnvoller erster Workflow, bevor Sie Mutationen hinzufügen.

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

async function inspectServer(host: string) {
  const engine = createCallableEngine(new ExecutionEngine());
  const server = engine.ssh({ host, username: 'deploy' });
  try {
    return {
      host,
      node: await server`node --version`.text(),
      disk: await server`df -h`.text(),
    };
  } finally {
    await engine.dispose();
  }
}

console.log(await inspectServer('build.example.com'));
```

Dies setzt Node und das POSIX-Dienstprogramm `df` auf diesem Host voraus. Die Auswahl von SSH ändert den Ausführungsort; sie macht lokale Pfade oder Programme dort nicht verfügbar.

## Container und Testumgebungen {#container-management}

Core ist nützlich, wenn ein Test einen kurzlebigen Container besitzt oder in einem bestehenden Container ausgeführt werden muss. Nutzen Sie [Testing](../guides/automation/testing.md) für Wegwerf-Fixtures, sofern dessen Hilfsfunktionen passen. Unterscheiden Sie das Dateisystem des Containers von dem des Hosts und verwechseln Sie Anwendungsbefehle nicht mit der Verwaltung des Docker-Daemons.

Ein produktives Anwendungs-Deployment benötigt weiterhin einen Lebenszyklus-Eigentümer, Bereitschaftskriterien und eine Wiederherstellungsrichtlinie. Ein erfolgreiches `docker exec` ist nur eine einzelne Beobachtung.

## CI, Releases und Agenten-Workflows {#cicd-pipelines}

Stellen Sie Menschen, CI und Agenten denselben Projektbefehl zur Verfügung. Halten Sie Validierung und Zustandsprüfungen in der Operation selbst, mit strukturierten Eingaben und inspizierbaren Ergebnissen. Ein Agent sollte keine unveröffentlichte Abfolge von Shell-Befehlen rekonstruieren müssen, um ein normales Release durchzuführen.

Ein Produktions-Workflow sollte Vorbereitung von Aktivierung unterscheiden, exakte Artefakte identifizieren, Rollback-Eingaben aufbewahren und ungewisse Remote-Auswirkungen vor einem erneuten Versuch abgleichen. Diese Garantien stammen aus der Implementierung des Workflows, nicht daraus, beliebige Befehle in eine Aufgabe namens `deploy` zu packen.

## Wann ein anderer Eigentümer erforderlich ist {#when-not-to-use-xec}

- **Soll-Zustand der Infrastruktur:** Verwenden Sie ein Provisioning-/Konfigurationssystem; orchestrieren Sie bei Bedarf dessen öffentliche Schnittstelle aus Xec heraus.
- **Überwachung langlebiger Anwendungen:** Nutzen Sie Omnitron oder den Service-Manager der Plattform für Neustartrichtlinien und dauerhafte Lebenszyklusverwaltung.
- **Dauerhafte verteilte Jobs:** Verwenden Sie einen Scheduler, der Jobs über Prozess- und Maschinenausfälle hinweg speichert und wiederherstellt. YAML `schedule:` bietet dies in 0.12.0 nicht.
- **Harte Echtzeit- oder In-Process-Berechnungen:** Belassen Sie zeitkritische oder datenintensive Arbeit in der dafür vorgesehenen Laufzeitumgebung. Xec kann sie an der Prozessgrenze koordinieren.
- **Ein trivialer einmaliger Shell-Befehl:** Dafür sind möglicherweise keine zusätzlichen Werkzeuge nötig.

Diese Grenzen schließen Xec nicht aus lokalen Skripten oder aus dem Backend einer Anwendung aus. Der Import von Core ist unabhängig von der Wahl eines UI-Frameworks oder eines Supervisors.

## Leistung und Sicherheit {#performance-considerations}

Messen Sie Startzeit, Verbindungsaufbau, Befehlsdauer und Bereinigung getrennt. Verwenden Sie Verbindungen innerhalb ihres Eigentümers wieder, begrenzen Sie die Nebenläufigkeit und vermeiden Sie wiederholte Builds, deren akzeptierte Eingaben und Ausgaben sich nicht geändert haben. Es gibt keinen universellen Latenz- oder Speicherwert, der für jeden Host und jedes Ziel gilt.

Maskierung in Tagged Templates schützt die Argumentkonstruktion, nicht die Autorisierung. Behandeln Sie Projektbefehlsmodule und YAML-Shell-Text als Code. Halten Sie Anmeldedaten aus Argumenten und Diagnosen fern, verifizieren Sie SSH-Host-Schlüssel und schränken Sie das Zielkonto ein. Nutzen Sie Skriptausführung oder `--dry-run` nicht als Sicherheits-Sandbox.

## Siehe auch {#see-also}

- [Einen Projekt-Workflow entwerfen](../guides/automation/workflow-design.md).
- [Kernkonzepte](./core-concepts.md).
- [Vergleich mit anderen Werkzeugen](./comparison.md).
- [Fähigkeiten von Aufgaben und veröffentlichte Einschränkungen](../configuration/tasks/overview.md).
