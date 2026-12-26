---
title: "doctor"
description: "Umgebung prüfen, in der xec ausgeführt wird"
slug: "/de/docs/commands/built-in/doctor"
locale: "de"
canonicalId: "commands/built-in/doctor"
canonicalSha256: "07f9e1d93c9c7ca7"
---

# doctor {#doctor}

Erstellt einen Bericht über den Rechner und das Projekt, in dem xec ausgeführt werden soll.

## Übersicht {#synopsis}

```bash
xec doctor [options]
```

## Beschreibung {#description}

Alles, was dieser Befehl meldet, hat an anderer Stelle bereits zu verwirrenden
Fehlern geführt: ein nicht laufender Docker-Daemon, eine zu alte Node-Version
für das Type-Stripping, auf das `.ts`-Tasks angewiesen sind, ein Verzeichnis
ohne Projekt oder ein Secret-Store, den das umgebende Repository gleich
committen würde. Jeder dieser Fälle erzeugt im Moment der Verwendung einen
Fehler, der in den Begriffen der Operation formuliert ist, die zuerst darauf
gestoßen ist — ein Timeout, ein fehlgeschlagener Spawn oder ein Parse-Fehler
weit entfernt von der eigentlichen Ursache.

Direkt nachzufragen ist günstiger, als sich von einem Stacktrace rückwärts
vorzuarbeiten. Für einen Agenten, der den Rechner nicht selbst inspizieren
kann, ist es die einzige Möglichkeit herauszufinden, was verfügbar ist, bevor
er entscheidet, wie eine Aufgabe ausgeführt werden soll.

## Optionen {#options}

- `--deep` – Kontaktiert zusätzlich den Docker-Daemon und liest den aktuellen
  Kubernetes-Kontext aus. Standardmäßig deaktiviert, da beides bei einer
  fehlerhaften Konfiguration hängen bleiben kann, während das Auffinden einer
  Binärdatei und die Abfrage ihrer Version nicht blockieren können.
- `-o, --output <format>` – `text` (Standard), `json`, `yaml`, `csv`

## Beispiele {#examples}

```bash
# Report on this machine and project
xec doctor

# The same report as data
xec doctor -o json

# Use as a precondition
xec doctor && ./deploy.sh
```

## Ausgabe {#output}

```console
$ xec doctor
✓ Node: 22.18.0 on darwin/arm64
✓ Output: interactive
✓ docker: Docker version 27.4.0, build bde2b89
! kubectl: not found
  Install it if you need it — needed for kubernetes targets.
✓ ssh: OpenSSH_9.8p1, LibreSSL 3.3.6
✓ git: git version 2.49.0
✓ Project: /srv/app/.xec/config.yaml (48 lines)
✓ Secrets: /srv/app/.xec/secrets, excluded from git
```

Jede Prüfung trägt eine **stabile ID** — `runtime.node`, `tool.docker`,
`project`, `secrets` —, auf die ein Skript prüfen sollte. Die Namen
sind für Menschen gedacht und können umformuliert werden.

```json
{
  "ok": true,
  "failed": 0,
  "warnings": 1,
  "checks": [
    { "id": "runtime.node", "name": "Node", "status": "ok", "detail": "22.18.0 on darwin/arm64" },
    { "id": "tool.kubectl", "name": "kubectl", "status": "warn", "detail": "not found",
      "fix": "Install it if you need it — needed for kubernetes targets." }
  ]
}
```

Der Bericht ist die eigentliche Antwort und geht daher nach stdout; die
abschließende Zusammenfassung geht zusammen mit den übrigen Statusmeldungen
nach stderr.

Hier wird kein Secret benannt oder ausgegeben. Eine Diagnose, die Sie vor dem
Einfügen in ein Issue schwärzen müssen, ist keine gute Diagnose.

## Exit-Codes {#exit-codes}

- `0` – Keine Prüfung fehlgeschlagen. Warnungen führen nicht zu einem Fehlschlag:
  Sie beschreiben etwas Fehlendes, das nicht immer benötigt wird, sodass ein
  fehlendes `kubectl` auf einem Rechner ohne Cluster `xec doctor && ./deploy.sh`
  nicht blockiert.
- `1` – Mindestens eine Prüfung ist fehlgeschlagen.

## Verwandte Befehle {#related-commands}

- [new](new.md) – Das Projekt erstellen, das `doctor` als fehlend meldet
- [secrets](secrets.md) – Der Store, für den `doctor` prüft, ob er von Git ausgeschlossen ist
