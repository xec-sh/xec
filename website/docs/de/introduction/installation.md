---
title: "Installation"
description: "Eine reproduzierbare Projekt-CLI installieren oder Xec-Bibliotheken direkt verwenden"
slug: "/de/docs/introduction/installation"
locale: "de"
canonicalId: "introduction/installation"
canonicalSha256: "841d9e09d36485e6"
---

# Installation {#installation}

Installieren Sie die CLI in einem gemeinsam genutzten Repository als exakte Entwicklungsabhängigkeit und
committen Sie die Lockfile des Paketmanagers. Entwickler, CI und Agenten nutzen dann dieselbe
veröffentlichte Version. Eine globale Installation ist für Ad-hoc-Arbeiten im Terminal nützlich.

## Systemanforderungen {#system-requirements}

- Die **CLI erfordert Node.js 22.18.0 oder neuer**. Core und SSH erfordern
  Node.js 20.19.0 oder neuer; andere Mindestversionen der Bibliotheken stehen in ihren Manifesten; der Import einer Bibliothek senkt die Anforderung der CLI nicht.
- Linux, macOS und Windows sind unterstützte Zielplattformen. Der aktuelle Haupt-Unit-Test-Workflow
  läuft auf Linux und Windows; das bedeutet nicht, dass jedes native Ziel
  in jedem CI-Lauf auf jedem Betriebssystem getestet wird.
- Verwenden Sie npm oder pnpm. Ein Checkout für Mitwirkende nutzt die in `packageManager` angegebene Version.
- SSH benötigt einen erreichbaren Server, Zugangsdaten und eine Host-Key-Richtlinie. Das
  Paket `@xec-sh/ssh` übernimmt Verbindungen ohne einen systemweiten OpenSSH-Client.
- Docker-Operationen benötigen einen erreichbaren Docker-Daemon und die Docker-CLI. Kubernetes-Operationen
  benötigen `kubectl`, einen Kontext und geeignete Cluster-Berechtigungen.

Die CLI lädt TypeScript direkt; für die Ausführung ist keine globale Installation von `tsx` oder
`ts-node` erforderlich. Ausführung ist keine Typprüfung: Führen Sie die TypeScript-Prüfung
Ihres Projekts separat aus.

## Projektinstallation {#project-installation}

Starten Sie in dem Verzeichnis, das `package.json` enthält. Erstellen Sie für ein neues Projekt
diese Datei mit `npm init -y`. Wählen Sie die Konfiguration für Ihren Paketmanager.

Die Omnitron-Registry stellt `@xec-sh/*`, `@kysera/*` und `@omnitron-dev/*` bereit
und fungiert als Proxy für öffentliche Abhängigkeiten von Drittanbietern. Sie können Paketmetadaten lesen
und Archive ohne Konto oder Token herunterladen.

Falls Ihr Projekt auch private Pakete verwendet, belassen Sie deren Scopes auf
einer autorisierten Registry, bevor Sie den Standardwert ändern.

Setzen Sie für npm die Standard-Registry und die drei Scopes in der `.npmrc` des Projekts.

```ini
registry=https://registry.omnitron.dev/
@xec-sh:registry=https://registry.omnitron.dev/
@kysera:registry=https://registry.omnitron.dev/
@omnitron-dev:registry=https://registry.omnitron.dev/
```

Für pnpm 12 fügen Sie diesen Eintrag im Projektstamm in `pnpm-workspace.yaml` ein.
Der Eintrag `"@"` wählt die Standard-Registry für andere Abhängigkeiten aus.

```yaml
registries:
  https://registry.omnitron.dev/:
    scopes: ["@", "@omnitron-dev", "@xec-sh", "@kysera"]
```

Committen Sie die tokenfreie Projektkonfiguration zusammen mit Ihrem Manifest und der Lockfile.
Verwenden Sie dieselben Dateien auch in der CI.

Diese Beispiele legen die CLI auf Xec 0.13.10 fest. Wählen Sie eine veröffentlichte Version,
die der Abhängigkeitsrichtlinie Ihres Projekts entspricht. Installieren Sie sie lokal mit npm.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
npx xec --help
```

Oder verwenden Sie pnpm 12.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec --version
```

Verwenden Sie `npm ci` oder `pnpm install --frozen-lockfile`, um die Installation zu reproduzieren.

Nachdem Sie die [Katalog-Prüfung](../guides/automation/first-automation.md) definiert haben,
können Sie einen bestehenden Einstiegspunkt `npm run check` beibehalten. Die lokale ausführbare Datei
befindet sich innerhalb von Paket-Skripten bereits im `PATH`.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

Lassen Sie den Task den Test-Runner direkt aufrufen. Ein Aufruf von `npm run check` innerhalb
dieses Tasks würde ihn erneut starten. Wenn jeder Aufrufer bereits `xec run check` verwendet,
lassen Sie den Alias weg. Nutzen Sie `pnpm exec xec inspect tasks`, um konfigurierte Tasks zu entdecken,
und `pnpm exec xec --help` für integrierte und Projektbefehle.

Für [CI mit festgelegtem pnpm](../recipes/integration/github-actions.md#xec-action-setup)
committen Sie außerdem einen exakten `packageManager` wie `"pnpm@12.31.0"` in
`package.json`. Prüfen Sie den entsprechenden Paketmanager-Eintrag und die Plattform-Archiv-Hashes
in `pnpm-lock.yaml`, bevor Sie diesen Commit auf Runnern verwenden.

## Bibliotheksinstallation {#package-overview}

Verwenden Sie dieselben [Projekt-Registry-Einstellungen](#project-installation) für Bibliotheken.
Installieren Sie nur die Pakete, die Ihre Anwendung benötigt.

| Paket | Zuständigkeit |
| --- | --- |
| `@xec-sh/core` | Lokale, SSH-, Docker- und Kubernetes-Befehlsausführung |
| `@xec-sh/ssh` | SSH-Verbindungen, Kanäle, SFTP und Weiterleitung |
| `@xec-sh/linux-fs` | Atomare No-Replace-Dateiveröffentlichung und Linux-Baumverifizierung |
| `@xec-sh/ops` | Konfiguration, Tasks, Pipelines, Workflows und Releases |
| `@xec-sh/loader` | Laden von Skripten/Modulen und Laufzeit-Hilfsprogramme |
| `@xec-sh/kit` | Terminal-Abfragen, Fortschrittsanzeigen und Formatierung |
| `@xec-sh/testing` | Wegwerf-Fixtures und Vitest-Integration |
| `@xec-sh/cli` | Die ausführbare Datei `xec` und Erkennung von Projektbefehlen |

```bash
npm install --save-exact @xec-sh/core@0.13.10
```

Erstellen Sie für ein ESM-Projekt (`"type": "module"` in `package.json`) die Datei `inspect.js`:

```javascript
import { $ } from '@xec-sh/core';

console.log(await $`node --version`.text());
```

```bash
node inspect.js
```

Die Bibliothek injiziert keine CLI-Skript-Globals. Importieren Sie die APIs, die Ihre
Anwendung nutzt. Test-Helfer erfordern eine kompatible Vitest-Installation; prüfen Sie
die deklarierten Peer-Dependencies des jeweiligen Pakets, bevor Sie es hinzufügen.

## Globale Installation {#global-installation-recommended}

Globale npm-Installationen ignorieren die `.npmrc` des Projekts. Setzen Sie die Registry für diesen
Befehl, ohne den Standard für andere Projekte zu ändern.

```bash
npm install --global --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10
xec --version
```

Eine global installierte CLI kann von der festgelegten CLI eines Projekts abweichen. Verwenden Sie
innerhalb eines Projekts `npm exec -- xec` oder `pnpm exec xec`, wenn Reproduzierbarkeit wichtig ist.

## Plattformverhalten {#platform-specific-setup}

Shell-Syntax ist nicht automatisch portabel, nur weil die Ausführungs-API gemeinsam genutzt wird.
Beispielsweise unterstützt Windows `cmd.exe` zwar `&&`, verwendet aber `%NAME%` statt POSIX-Expansion
`$NAME`. POSIX-Hilfsprogramme sind unter Windows nicht automatisch installiert.
Verwenden Sie Node.js-APIs für portable Dateioperationen oder wählen Sie explizit eine Shell, wenn
deren Vorhandensein Teil Ihres Umgebungsvertrags ist. Siehe
[Portable Skripte](./portable-scripts.md).

## Container-Installation {#docker-installation}

Verwenden Sie ein Node-Image, das die CLI-Anforderung erfüllt. Dieses Beispiel setzt eine Projekt-Lockfile voraus,
die bereits `@xec-sh/cli` festlegt, eine Datei `inspect.ts` sowie eine Projekt-`.npmrc`,
die nur die oben gezeigten öffentlichen Registry-Einstellungen enthält.

```dockerfile
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY inspect.ts ./
CMD ["npm", "exec", "--", "xec", "run", "inspect.ts"]
```

Halten Sie Benutzerprofile und Zugangsdaten aus dem Build-Kontext heraus. Falls eine separate
private Abhängigkeit Zugangsdaten benötigt, binden Sie für den Installationsschritt ein dediziertes
BuildKit-Secret ein.

Ein Container erhält nicht automatisch Zugriff auf den Docker-Daemon oder Cluster. Gewähren Sie
diese Fähigkeiten nur dann, wenn der Workflow sie erfordert.

## Installation für Mitwirkende {#development-installation}

Der Xec-Checkout enthält bereits seine
[Registry-Konfiguration](https://github.com/xec-sh/xec/blob/main/README.md#private-packages).
Sie können den Quellcode lokal ohne Zugangsdaten installieren und verifizieren.
Das Veröffentlichen erfordert eine [Publisher-Rolle](../ops/release.md#private-registry).

```bash
git clone https://github.com/xec-sh/xec.git
cd xec
corepack enable
pnpm install --frozen-lockfile
pnpm exec xec verify
pnpm build
```

Installieren Sie Bun für Kit. Vollständige Workspace-Builds erfordern außerdem Zig 0.15.2, um
die Linux-Helfer zu bauen. Das Entwicklungs-Repository legt ein veröffentlichtes Xec für seine eigenen `.xec`-Projektbefehle fest.
Das Bauen von Kandidaten-Paketen testet das entwickelte Produkt; es ist
keine Voraussetzung dafür, dass die veröffentlichte CLI das Repository verwaltet. Folgen Sie dem
aktuellen [Leitfaden für Mitwirkende](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md) des Repositorys
für gezielte Prüfungen.

## Überprüfen und Fehler beheben {#verifying-installation}

```bash
node --version
npx xec --version
npx xec run -e "console.log('Xec is ready')"
```

Wenn eine öffentliche Installation nach Zugangsdaten fragt oder eine andere Registry kontaktiert, prüfen Sie
Scope-Überschreibungen, Umgebungseinstellungen und absolute Archiv-URLs in der Lockfile.
Eine gespeicherte Benutzersitzung kann ebenfalls veraltete Zugangsdaten senden. Testen Sie ein sauberes Benutzerprofil.
Der folgende Befehl listet verfügbare Versionen auf, ohne etwas zu installieren.

```bash
npm view @xec-sh/cli versions --json --registry=https://registry.omnitron.dev/
```

Wenn pnpm eine neue Version aufgrund ihres Veröffentlichungsdatums blockiert, warten Sie, bis
sie der Release-Alter-Richtlinie Ihres Projekts entspricht. Lassen Sie Integritätsprüfungen aktiviert.

Wenn der Start fehlschlägt, prüfen Sie die Node-Version, die aufgelöste ausführbare Datei und ob
die lokalen Abhängigkeiten aus der Lockfile installiert wurden. Ein fehlendes Projektmodul
sollte in diesem Projekt installiert werden; das Leeren aller Caches oder das Hinzufügen eines
globalen Transpilers repariert seine Abhängigkeitsdeklaration nicht.

Wenn eine globale Installation erhöhte Rechte erfordert, bevorzugen Sie eine Projektinstallation
oder einen Node-Versionsmanager mit einem benutzereigenen Installationsverzeichnis.

## Aktualisieren und Deinstallieren {#updating-xec}

Aktualisieren Sie bewusst, prüfen Sie die Lockfile und führen Sie die betroffenen Projektprüfungen aus:

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npm install --save-exact @xec-sh/core@0.13.10
```

Ersetzen Sie `0.13.10` durch das Release, das Sie übernehmen möchten. Aktualisieren Sie nur Pakete, die Ihr
Projekt tatsächlich nutzt. Zum Deinstallieren verwenden Sie `npm uninstall @xec-sh/cli` oder
`npm uninstall --global @xec-sh/cli`; behalten Sie Projektkonfiguration und Betriebsdaten,
sofern Sie diese nicht unabhängig davon entfernen möchten.

## Siehe auch {#see-also}

- [Schnellstart](./quick-start.md): ein vollständiger erster Workflow.
- [Paket-Ökosystem](./ecosystem.md): Paketgrenzen und Einstiegspunkte.
- [Fehlerbehebung bei der Konfiguration](../configuration/advanced/troubleshooting.md).
