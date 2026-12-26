---
title: "Konfigurationsübersicht"
description: "Entscheiden, was in Konfiguration, Skripte und native Projektbefehle gehört"
slug: "/de/docs/configuration/overview"
locale: "de"
canonicalId: "configuration/overview"
canonicalSha256: "2e91938c2dfdb1e8"
---

# Konfigurationsübersicht {#configuration-overview}

Verwenden Sie `.xec/config.yaml`, um Ausführungsziele zu benennen, wiederholbare Tasks zusammenzustellen und umgebungsspezifische Werte auszuwählen. Halten Sie verzweigte Anwendungslogik in TypeScript-Skripten. Geben Sie einer Operation einen eigenen nativen Projektbefehl, wenn sie validierte Optionen, generierte Hilfe und eine klare Bedienerschnittstelle benötigt.

Konfiguration beschreibt auszuführende Befehle. Sie gleicht keine Infrastruktur kontinuierlich ab, ermittelt kein Rollback-Verfahren und beweist nicht, dass eine entfernte Bereitstellung abgeschlossen wurde. Ein Deployment-Workflow muss diese Operationen selbst definieren und ihre Ergebnisse verifizieren. Omnitron besitzt den Lebenszyklus von Anwendungen, die von Omnitron verwaltet werden.

## Mit einem ausführbaren Task starten {#quick-start-example}

Erstellen Sie `.xec/config.yaml` in einem Projekt mit der [gepinnten CLI](../introduction/installation.md):

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example

tasks:
  runtime:
    description: Inspect the local Node runtime
    command: node --version
  hello:
    params:
      - name: message
        type: string
        default: Hello from Xec
    env:
      MESSAGE: ${params.message}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: hello
```

```bash
pnpm exec xec config validate
pnpm exec xec run check
pnpm exec xec run hello --message 'A message with spaces'
```

Die ersten beiden Tasks sind unabhängige Operationen. `check` setzt sie der Reihe nach zusammen; ein Fehler stoppt die Sequenz, sofern der Task nicht ausdrücklich eine andere Richtlinie deklariert. Die Nachricht sind Prozessdaten, kein Fragment von Shell-Programmtext.

## Den Verantwortlichen für jeden Bereich wählen {#key-concepts}

| Bereich | Konfiguration oder API |
| --- | --- |
| Wo ein Befehl ausgeführt wird | `targets` und das `target` eines Tasks |
| Wiederholter Befehl oder geordnete Schritte | `tasks` |
| Von Tasks gemeinsam genutzte Werte | `vars` |
| Benannte Umgebungsüberschreibungen | `profiles` |
| Zugangsdaten | Implementierter Secret-Provider und Secret-Referenzen |
| Standardwerte für einen bestehenden CLI-Befehl | `commands.<canonical-name>` |
| Verzweigung, typisierte Daten, eigene Wiederherstellung | `.xec/scripts/*.ts` und Core/Ops-APIs |
| Eine projektspezifische Bedienerschnittstelle | `.xec/commands/*.ts` oder `.js` |

Ein Skript läuft lokal; seine `$`-Aufrufe wählen lokale oder entfernte Ausführungs-Engines aus. Das Laden eines Skripts bedeutet nicht, dass seine gesamte JavaScript-Laufzeit auf ein Target hochgeladen wird. Xec kann Turbo aufrufen, um einen vorhandenen Paket-Abhängigkeitsgraphen und Build-Cache zu nutzen; YAML-Tasks ersetzen nicht den Paketgraphen von Turbo.

## Konfigurationshierarchie {#configuration-hierarchy}

Der Manager führt diese Quellen von der niedrigsten zur höchsten Priorität zusammen:

1. Gemeinsame eingebaute Basislinie.
2. Globales `~/.xec/config.yaml` oder `$XEC_HOME_DIR/config.yaml`.
3. Die erkannte Projektdatei oder eine explizit über eine unterstützte `--config`-Option ausgewählte Datei.
4. Eine zusätzliche Datei, die durch `XEC_CONFIG` benannt wird.
5. Pfadbasierte `XEC_*`-Umgebungsüberschreibungen.
6. Das ausgewählte Profil einschließlich seiner geerbten Werte.

Objekte werden rekursiv zusammengeführt; Arrays werden ersetzt. Task-Parameter werden für einen einzelnen Aufruf übergeben und besitzen ihren eigenen Namensraum `${params.name}`. Sie sind keine siebte Konfigurationsebene.

Jeder Unterstrich in einer Umgebungsüberschreibung trennt ein Pfadsegment: `XEC_VARS_APP_NAME=service` setzt `vars.app.name`, nicht `vars.app_name`. Werte aus dieser Quelle sind Zeichenketten. Ein Profil hat eine höhere Priorität als diese Umgebungsebene und kann den Wert daher erneut ersetzen.

## Ein Projekt strukturieren {#file-structure}

:::filetree{title="Projektautomatisierung"}
- `.xec/`
  - `config.yaml` — Targets, Tasks und wiederverwendbare Werte
  - `profiles/`
    - `staging.yaml` — Ein optionales separates Profil
  - `scripts/`
    - `check.ts` — Typisierte Orchestrierung
  - `commands/`
    - `deploy.ts` — Native Befehlsregistrierung und -implementierung
- `package.json` — Gepinnte Xec-Abhängigkeit und gewohnte Task-Aliase
- `pnpm-lock.yaml` — Exakte Abhängigkeitsauflösung
:::

Committen Sie die Konfiguration und das Lockfile. Bewahren Sie Zugangsdaten im Secret-Provider oder in der Prozessumgebung auf, nicht in Beispielen, Task-Argumenten oder der Versionskontrolle.

## Vor der Ausführung validieren {#configuration-validation}

```bash
pnpm exec xec config validate
pnpm exec xec config tasks validate
pnpm exec xec inspect tasks
```

Die Validierung erkennt Fehler in der Konfiguration und in Task-Definitionen. Sie verbindet sich nicht mit jedem deklarierten Host, überprüft keine entfernten Berechtigungen und führt nicht jedes Skript aus. Eine erfolgreiche Schemaprüfung ist ein Vorbereitungsnachweis, kein Bereitstellungsnachweis.

`${cmd:...}` führt Code beim Laden der Konfiguration aus und setzt daher Vertrauen in die exakt geprüfte Datei voraus. Bevorzugen Sie literale Konfiguration plus einen expliziten Task, wenn eine Abfrage langsam sein, fehlschlagen oder eine Wirkung haben kann.

:::note Versionshinweis
Diese Anleitungen beschreiben Xec 0.13.0. Befehlsstandards verwenden das registrierte CLI-Schema, `doctor` validiert vorgeschlagene Änderungen, und das Scaffolding erzeugt unterstützte Tasks und Profile. Siehe [Konfigurationsvalidierung](./advanced/validation.md) für die verbleibende Loader-Einschränkung und die explizite strikte Prüfung.
:::

## Siehe auch {#see-also}

- [Referenz zur Konfigurationsdatei](./config-file.md)
- [Targets](./targets/overview.md)
- [Tasks](./tasks/simple-tasks.md)
- [Profile](./profiles/overview.md)
- [Native Projektbefehle](../commands/custom/creating-commands.md)
