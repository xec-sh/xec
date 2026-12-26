---
title: "Übersicht über das Befehlssystem"
description: "Zwischen integrierten Befehlen, Skripten, Tasks oder nativen Projektbefehlen wählen"
slug: "/de/docs/commands/overview"
locale: "de"
canonicalId: "commands/overview"
canonicalSha256: "84c795c58d2bbd4b"
---

# Übersicht über das Befehlssystem {#command-system-overview}

Xec bietet Projekten eine einheitliche Bedienoberfläche für die lokale und entfernte Ausführung.
Beginnen Sie bei einem einzelnen Vorgang mit einem integrierten Befehl. Halten Sie wiederverwendbare Orchestrierung
in TypeScript oder in der Konfiguration und stellen Sie einen nativen Befehl bereit, wenn er eigene
Argumente, Optionen und eine eigene Hilfe benötigt.

## Schnittstelle wählen {#command-types}

| Bedarf | Schnittstelle | Beispiel |
| --- | --- | --- |
| Einen konfigurierten SSH-Host prüfen | Integrierter Befehl | `xec on hosts.staging node --version` |
| Eine benannte Sequenz wiederverwenden | Konfigurations-Task | `xec run check` |
| Auf typisierte Ergebnisse verzweigen oder Wiederherstellung umsetzen | TypeScript-Skript | `xec run .xec/scripts/check.ts` |
| Einen validierten Projektvorgang bereitstellen | Nativer Projektbefehl | `xec deploy --help`, nach Definition |
| Ausführung in eine andere Anwendung einbetten | Core/Ops-Bibliothek | Die API in dieser Anwendung importieren |

Projekte definieren `deploy`, `build`, `test` und `release`. Verwenden Sie
[`workspaceRelease`](../ops/release.md#use-the-library-in-another-workspace)
für ein pnpm-Release mit nativen Optionen und Wiederherstellung wieder. Bestehende Build-Tools können
ihren Paketgraphen und Cache behalten.

## Integrierte Befehle {#1-built-in-commands}

| Befehl | Zweck |
| --- | --- |
| [run](built-in/run.md) | Ein Skript, einen Task, ein Inline-Programm oder eine REPL ausführen |
| [on](built-in/on.md) | Auf SSH-Hosts ausführen |
| [in](built-in/in.md) | In einem Container oder Kubernetes-Pod ausführen |
| [copy](built-in/copy.md) | Zwischen Quell- und Zielpfaden übertragen |
| [forward](built-in/forward.md) | Einen Port weiterleiten |
| [logs](built-in/logs.md) | Ziel-Logs lesen oder verfolgen |
| [watch](built-in/watch.md) | Eine deklarierte Aktion nach Dateiänderungen ausführen |
| `docker` | Docker-Ressourcen über die gemeinsame Docker-API verwalten |
| [config](built-in/config.md) | Konfiguration prüfen und bearbeiten |
| [inspect](built-in/inspect.md) | Ziele, Tasks und Projektmetadaten inspizieren |
| [secrets](built-in/secrets.md) | Werte über einen Secret-Provider verwalten |
| [new](built-in/new.md) | Ein Projekt, ein Skript, einen Befehl, einen Task oder ein Profil erstellen |
| [doctor](built-in/doctor.md) | Die lokale Ausführungsumgebung prüfen |
| [completion](built-in/completion.md) | Shell-Vervollständigung generieren |

Verwenden Sie die festgelegte Installation, zum Beispiel `pnpm exec xec`, damit lokales Terminal,
CI und KI-Agenten dieselbe Version nutzen. Das `--help` des installierten Befehls ist die
Optionsreferenz für diese Version.

## Befehlsstruktur {#command-structure}

```bash
pnpm exec xec [global-options] <command> [command-options] [arguments]
pnpm exec xec --cwd ./project config validate
pnpm exec xec run .xec/scripts/check.ts -- --format json
```

Root-Flags stehen vor dem Befehl. `--config`, `--profile` und `--dry-run` sind
befehlsspezifisch und keine universellen Root-Steuerungen. `--` trennt die eigenen Argumente
eines Skripts von den Optionen von Xec.

### Befehlsauflösung {#command-resolution}

Ein Task kann auch direkt über seinen Namen (`xec check`) aufgerufen werden, wenn kein registrierter Befehl
diesen Namen belegt. `xec run check` macht die Task-Absicht explizit. Integrierte und dynamische
Befehle haben Vorrang vor der Task-Kurzform. Um eine lokale ausführbare Datei
eindeutig auszuführen, verwenden Sie `xec -- <executable> [arguments]`. Der aktuelle Quellcode bewahrt
bei dieser Form das wörtliche argv und umgeht die Projekterkennung; eine entfernte Ausführung
erfordert ein explizites `on`-, `in`- oder Task-Ziel.

## Native Projektbefehle {#command-development}

Legen Sie JavaScript- oder TypeScript-Dateien unter `.xec/commands/` ab. Exportieren Sie
`command(program)`, `setup(program)` oder eine Standard-Registrierungsfunktion. Registrieren Sie
Argumente, Optionen, Unterbefehle und Aktionen beim übergebenen Commander-Programm.
Dieses Schema liefert das Parsing und die generierte Hilfe; fügen Sie keinen Weiterleitungsbefehl
mit einem zweiten Parser dahinter hinzu.

Projektcode kann Xec-Scripting-Globals und öffentliche Core/Ops-APIs verwenden. Importieren Sie
keine privaten CLI-Basisklassen von Xec. Weitere Informationen zu Registrierung und Erkennung finden Sie unter [Benutzerdefinierte Befehle](custom/creating-commands.md).

## Ziele und Nebenläufigkeit {#target-selection}

```bash
pnpm exec xec on "hosts.*" node --version
pnpm exec xec on "hosts.*" node --version --parallel --max-concurrent 4
pnpm exec xec copy --recursive ./assets/ hosts.staging:/srv/example/assets/
```

### Parallele Ausführung {#parallel-execution}

`on` arbeitet standardmäßig sequenziell; fordern Sie für unabhängige Vorgänge eine begrenzte Parallelität an.
Setzen Sie Zielmuster in Anführungszeichen, damit die aufrufende Shell sie nicht expandiert.
Qualifizierte Namen wie `hosts.staging`, `containers.worker` und `pods.api` vermeiden
Mehrdeutigkeiten. Ein Kopierbefehl erwartet zwei Endpunkte, nicht Quelle, Zielhost und Zielpfad
als drei separate Argumente.

## Pläne, Ausgabe und Fehler {#error-handling}

### Vorschau {#dry-run-mode}

Verwenden Sie vor einem Effekt bei Bedarf das unterstützte `--dry-run` eines Befehls. Es ist ein
Vorschauvertrag, der diesem Befehl gehört, keine Sandbox für beliebigen Code.
Der aktuelle Quellcode verweigert die Befehlsauswertung zur Ladezeit während unterstützter Dry-Runs;
die veröffentlichte Version 0.12.0 enthält noch nicht alle diese Schutzmechanismen.

### Ausgabe und Exit-Status {#exit-codes}

Auch die maschinenlesbare Ausgabe ist befehlsspezifisch. Beispielsweise gibt
`xec config --output json validate` ein einzelnes Validierungsdokument zurück. Ein generisches
Ausgabe-Flag kann die beliebige stdout-Ausgabe eines Skripts nicht in eine strukturierte Quittung umwandeln.

Eine verlorene SSH-Antwort oder ein lokales Timeout beweist nicht, dass ein entfernter Effekt nie
eingetreten ist. Prüfen Sie denselben Vorgang und den Zielzustand vor einem erneuten Versuch.
Informationen zu behandelten Fehlern und Abbrüchen finden Sie unter [Exit-Codes](cli-reference.md#exit-codes).

## Siehe auch {#see-also}

- [CLI-Referenz](./cli-reference.md)
- [Konfiguration](../configuration/overview.md)
- [Benutzerdefinierte Befehle erstellen](./custom/creating-commands.md)
- [Portable Skripte](../introduction/portable-scripts.md)
