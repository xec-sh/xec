---
sidebar_position: 2
sidebar_label: "Was ist Xec?"
title: "Was ist Xec?"
description: "Ein TypeScript-Toolkit für Befehlsausführung, Projekt-CLIs und betriebliche Workflows"
slug: "/de/docs/introduction/what-is-xec"
locale: "de"
canonicalId: "introduction/what-is-xec"
canonicalSha256: "a8a1ccc1dfe7f6da"
---

# Was ist Xec? {#what-is-xec}

Xec ist ein TypeScript-Toolkit für die Aufgaben rund um eine Anwendung: Skripte, Projektbefehle,
Terminal-Schnittstellen, Orchestrierung und Releases. Seine Core-Bibliothek
führt Befehle lokal, über SSH, in Docker-Containern und in Kubernetes-Pods
über eine einzige API aus.

## Welches Problem es löst {#the-problem-xec-solves}

Ein betrieblicher Workflow beginnt oft mit ein paar Befehlen. Mit der Zeit kommen
Parameter, mehrere Ziele, Ausgabeparsing, Prüfungen und Wiederherstellungslogik hinzu. Getrennte
Shell-Fragmente, SSH-Clients und CI-Implementierungen zu pflegen, erschwert die
Überprüfung und Wiederverwendung des Verhaltens.

Mit Xec lebt ein solcher Workflow in gewöhnlichem Code und erhält eine öffentliche Projektschnittstelle.
Dieselbe Funktion kann eine Kommandozeilenaktion und einen automatisierten
Aufrufer bedienen – mit einem expliziten Ziel und Ergebnis statt einer rein agentenspezifischen Prozedur.

## Nutzen Sie so viel, wie das Projekt benötigt {#the-xec-solution}

| Schicht | Zuständigkeit |
| --- | --- |
| Core-Bibliothek | Befehle konstruieren und ausführen; Ausgaben und Fehler zugänglich machen. |
| CLI-Skripte | TypeScript-Automatisierung ohne separaten Kompilierungsschritt ausführen. |
| Konfiguration/Tasks | Umgebungen und wiederholbare Projektaktionen benennen. |
| Dynamische Befehle | Argumente, Hilfe und Bedienerentscheidungen bereitstellen. |
| Ops | Pipelines, Workflows, Deployment- und Release-Operationen zusammenstellen. |
| Kit | Eine konsistente Terminal-Benutzeroberfläche bereitstellen. |

Ein rein lokales Repository profitiert bereits von der Task-Schnittstelle und den TypeScript-Skripten
von Xec. Mehrere Remote-Ziele sind keine Voraussetzung. Umgekehrt kann eine
Anwendung Core nutzen, ohne die Konfiguration oder CLI von Xec zu übernehmen.

## Was die gemeinsame API garantiert – und was nicht {#core-concepts}

Getaggte Befehls-Templates maskieren interpolierte Werte für die gewählte Shell.
Ausführungsergebnisse liefern Exit-Status und erfasste Ausgaben. Ziel-Adapter halten
lokale, SSH-, Docker- und Kubernetes-Ausführung hinter einer gemeinsamen Schnittstelle.

Das Ziel bestimmt dennoch die verfügbaren Werkzeuge, die Shell-Syntax, die Pfade und die Zugriffsrechte.
Typen autorisieren keine Infrastrukturänderungen. Ein Exit-Code allein
belegt weder die Anwendungsbereitschaft noch die Wiederherstellbarkeit. Shell-Strings, die aus
YAML geladen werden, sind vertrauenswürdiger ausführbarer Text, nicht die getaggte Template-API.

## Wo andere Werkzeuge passen {#when-should-you-use-xec}

Nutzen Sie Xec, um die Werkzeuge zu orchestrieren, die bereits Zustand verwalten: ein Paket-Build-Tool
für den Build-Graphen, ein Provisioning-System für die gewünschte Infrastruktur und einen
Service-Manager wie Omnitron für langlebige Prozesse. Der Task-Runner von Xec
ist kein dauerhafter verteilter Scheduler und kein Anwendungs-Supervisor.

Der [Anwendungsfall-Leitfaden](./when-to-use.md) erklärt, welche Schicht zu welchem Szenario passt.
Der [Schnellstart](./quick-start.md) beginnt mit einem lokalen Skript und einer vollständigen Task-Konfiguration,
ohne Produktionsinfrastruktur vorauszusetzen.

## Siehe auch {#see-also}

- [Schnellstart](./quick-start.md).
- [Kernkonzepte](./core-concepts.md).
- [Paket-Ökosystem](./ecosystem.md).
- [Einen Projekt-Workflow entwerfen](../guides/automation/workflow-design.md).
