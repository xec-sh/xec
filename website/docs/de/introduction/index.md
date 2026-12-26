---
sidebar_position: 1
title: "Einführung"
description: "Wählen Sie die Xec-CLI, die TypeScript-Ausführungs-API, Tasks oder die Orchestrierung für Ihren Workflow"
slug: "/de/docs/introduction"
locale: "de"
canonicalId: "introduction/index"
canonicalSha256: "64b1c64f01a4ff86"
---

# Xec {#universal-command-execution-for-the-modern-stack}

Xec macht operative Befehle zu wiederverwendbaren TypeScript-Workflows. Führen Sie eine lokale Prüfung aus, inspizieren Sie mehrere SSH-Hosts, führen Sie Befehle in einem Container aus oder geben Sie einem Projekt eine eigene CLI. Dieselbe Ausführungs-API transportiert Ausgabe, Exit-Status und Fehler über all diese Ziele hinweg; die Shell, die Berechtigungen und die installierten Werkzeuge des jeweiligen Ziels bleiben dabei weiterhin maßgeblich.

## Einstiegspunkt wählen {#choose-an-entry-point}

| Ihre Aufgabe | Verwendung | Warum |
| --- | --- | --- |
| Einen Befehl auf einem Host, Container oder Pod ausführen | [Eingebaute CLI-Befehle](../commands/overview.md) | Wählen Sie ein Ziel, ohne ein Programm zu schreiben. |
| Befehle mit Parsing, Bedingungen oder Bereinigung kombinieren | [TypeScript-Skripte](./quick-start.md) | Nutzen Sie normalen Kontrollfluss und typisierte Ausführungsergebnisse. |
| Befehle innerhalb einer bestehenden Anwendung ausführen | [`@xec-sh/core`](../core/execution-engine/overview.md) | Importieren Sie die Bibliothek, ohne die CLI übernehmen zu müssen. |
| Einem Repository benannte, wiederholbare Aktionen geben | [YAML-Tasks](../configuration/tasks/overview.md) | Halten Sie Befehle und ihre Parameter in der Projektkonfiguration. |
| Optionen, Hilfe und eine gezielte Bedienoberfläche anbieten | [Dynamische Projektbefehle](../commands/custom/creating-commands.md) | Registrieren Sie Befehle in `.xec/commands/`. |
| Einen Abhängigkeitsgraphen, eine Matrix oder ein Release koordinieren | [Ops](./ecosystem.md) | Setzen Sie die Ausführungs-Engine über die zuständige Orchestrierungs-API zusammen. |
| Eine Terminalanwendung bauen | [Kit](../kit/index.md) | Nutzen Sie Eingabeaufforderungen, Fortschrittsanzeigen, Formatierung und Tastaturinteraktion wieder. |

Dies sind zusammensetzbare Schichten. Ein Projektbefehl kann eine Ops-Pipeline aufrufen, deren Schritte Core verwenden. Ein Task kann ein bestehendes Paket-Build-Werkzeug aufrufen. Sie benötigen keine separate Implementierung für Terminal, CI und einen KI-Agenten.

## Mit einer beobachtbaren Operation beginnen {#your-first-script}

In einem Projekt mit installiertem `@xec-sh/core` meldet dieses ESM-Skript die aktuelle Git-Revision und nicht committete Änderungen:

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
const changes = await $`git status --short`.text();
console.log({ revision, changes });
```

Führen Sie eine TypeScript-Datei über `xec run inspect.ts` aus oder importieren Sie Core in einer bestehenden TypeScript-Anwendung. Der [Schnellstart](./quick-start.md) liefert die vollständige Abfolge aus Installation, Datei und Befehl.

## Auswählen, wo ein Befehl ausgeführt wird {#execution-engine}

```typescript
import { $ } from '@xec-sh/core';

const localVersion = await $`node --version`.text();
console.log(localVersion);

// Requires an existing SSH host with a configured credential and trusted key.
const host = $.ssh({ host: 'build.example.com', username: 'deploy' });
try {
  console.log(await host`node --version`.text());
} finally {
  await $.dispose();
}
```

Die Docker-Ausführung läuft innerhalb eines Containers; die Kubernetes-Ausführung läuft innerhalb eines Pods. Befehle wie `kubectl rollout` laufen normalerweise auf der Maschine des Operators mit dessen Cluster-Zugangsdaten, nicht innerhalb eines Anwendungs-Pods. Informationen zu diesen Abgrenzungen finden Sie unter [Ziele](../configuration/targets/overview.md).

## Wofür Xec verantwortlich ist {#-architecture}

Xec verantwortet die Befehlszusammenstellung, Zieladapter und die von Ihnen gewählten Workflow-Mechanismen. Es leitet keine Deployment-Richtlinie einer Anwendung aus Shell-Befehlen ab. Ein erfolgreicher Befehl beweist für sich allein noch nicht, dass ein Dienst bereit ist, ein Backup wiederhergestellt werden kann oder ein Rollout umkehrbar ist.

Belassen Sie die Verantwortung bei der richtigen Komponente:

- Turbo oder ein anderes Build-Werkzeug kann den Paket-Abhängigkeitsgraphen und den Build-Cache verantworten.
- Omnitron oder ein Service-Manager kann den Lebenszyklus langlebiger Anwendungen verantworten.
- Ein Provisionierungssystem kann den gewünschten Infrastrukturzustand verantworten.
- Xec kann diese Werkzeuge orchestrieren und ihre Ergebnisse über eine gemeinsame Projektschnittstelle sichtbar machen.

Definieren Sie für eine kritische Änderung im Workflow das Ziel, den erwarteten Vorzustand, die Abnahmeprüfung und das Wiederherstellungsverhalten. Gleichen Sie ein unsicheres Remote-Ergebnis ab, bevor Sie die Wirkung wiederholen. TypeScript-Typen und maskierte Argumente helfen, ersetzen aber weder Autorisierung noch Zustandsprüfung.

## Dokumentation nach Ziel lesen {#-next-steps}

- [Installation](./installation.md) und [Schnellstart](./quick-start.md): ein erstes Projekt ausführen.
- [Kernkonzepte](./core-concepts.md): Ausführung, Ziele und Ergebnisse verstehen.
- [Wann Sie Xec einsetzen sollten](./when-to-use.md): die passende Schicht und Abgrenzungen wählen.
- [Einen Projekt-Workflow entwerfen](../guides/automation/workflow-design.md): vom Skript zu einer Projektschnittstelle wachsen.
- [Paket-Ökosystem](./ecosystem.md): die APIs auswählen, die Ihre Anwendung benötigt.
