---
title: "Verifizierte Paket-Releases"
description: "Deklarieren Sie eine Release-Richtlinie einmalig. Bereiten Sie versiegelte Archive vor, bestätigen Sie Registry-Bytes und gleichen Sie GitHub mit demselben Git-Tag ab."
slug: "/de/docs/ops/release"
locale: "de"
canonicalId: "ops/release"
canonicalSha256: "4a767c56b197e928"
---

# Verifizierte Paket-Releases {#verified-package-releases}

Ein Workspace hat genau einen Release-Befehl. Seine Eingaben sind die beabsichtigte Version, ein sauberer Commit und eine Richtlinie. Ein abgeschlossenes Release besitzt zwei unabhängig geprüfte Ausgaben: das veröffentlichte Paket-Inventar und ein öffentliches GitHub-Release für dasselbe Tag. Ein gepushtes Tag allein beweist keines von beiden.

Registrieren Sie für ein neues Projekt zuerst den [Workspace-Befehl](#use-the-library-in-another-workspace). Führen Sie ihn vom Repository-Stammverzeichnis aus, direkt neben der Lockfile des Projekts.

## Xec veröffentlichen {#release-xec}

Verwenden Sie den festgeschriebenen veröffentlichten Treiber aus dem Workspace-Stammverzeichnis. Die CLI erkennt `.xec/commands/release.ts`. Belassen Sie den Paketgraphen in pnpm und den Build im bestehenden Task des Projekts. Git, npm, pnpm, tar und eine authentifizierte GitHub-CLI müssen verfügbar sein. Xec selbst wird außerdem mit Bun und Zig 0.15.2 gebaut.

### In der Omnitron-Registry veröffentlichen {#private-registry}

Ein Projekt legt sein Ziel im Rezept fest. Der Omnitron-Adapter verwendet öffentliche Lesezugriffe und einen lokalen Publisher für freigegebene Schreibvorgänge. Die Registry akzeptiert alle drei Projekt-Scopes für Lesezugriffe ohne Token. Nutzen Sie für Endanwender die [Installationsanleitung](../introduction/installation.md#project-installation).

Übergeben Sie für ein stabiles verwaltetes Release beim Veröffentlichungsschritt `--managed-registry`. Ein lokaler Controller stellt ein kurzlebiges Zugangs-Token nur für einen freigegebenen Upload bereit. Halten Sie den Publisher aus CI, dem Repository und dem Paket-Build heraus.

### Ein GitHub- und Registry-Release abschließen {#full-release}

Wählen Sie eine ungenutzte Version und prüfen Sie das Inventar sowie den Plan. Diese Befehle gehen davon aus, dass das Projekt die Omnitron-Registry verwendet. Ersetzen Sie VERSION durch die exakte Version ohne führendes v.

```sh
pnpm exec xec release --list-packages
pnpm exec xec release VERSION --prepare --dry-run
pnpm exec xec release VERSION --prepare --yes
pnpm exec xec release VERSION --push --dry-run
pnpm exec xec release VERSION --push --yes
```

Die Vorbereitung committet Versions- und Changelog-Aktualisierungen. Sie installiert einen eingefrorenen Snapshot mit deaktivierten Install-Skripten, führt den gewählten Build aus und prüft die Archive vor dem Taggen. Übergeben Sie `--offline` an die Vorbereitung, wenn der pnpm-Store bereits jede Abhängigkeit enthält. Prüfen Sie den entstandenen Commit und die Prüfsummen vor dem Push. Der Push sendet den Branch und das exakte Tag atomar. Warten Sie darauf, dass der konfigurierte Push-Workflow für diesen Commit erfolgreich durchläuft.

```sh
pnpm exec xec release VERSION --ship --managed-registry --dry-run
pnpm exec xec release VERSION --ship --managed-registry --yes
```

Ein Dry-Run meldet lokale Nachweise. Er kann weder Remote-Berechtigungen noch den CI-Status oder den Zustand einer Registry vorhersagen. Der Versand prüft diese separat, lädt fehlende Pakete hoch, verifiziert die Archive und gleicht das Release auf GitHub ab. Die abschließende Quittung protokolliert beide Quellen, die Version, den Commit, die Paketanzahl und die URL.

Bei Xec stößt das neueste stabile GitHub-Release zusätzlich ein separates Pages-Deployment an. Prüfen Sie den Job **verify** im Lauf **Deploy Website** auf `main`, um sicherzustellen, dass die Website live ist. Folgen Sie für einen erneuten Versuch oder eine Aktualisierung der Dokumentation dem [Leitfaden zum Website-Deployment](https://github.com/xec-sh/xec/blob/main/website/README.md#deploy).

## Changelog und Release-Hinweise {#changelog-and-release-notes}

Committen Sie Änderungen unter der ersten `## Unreleased`-Überschrift in jeder zutreffenden `CHANGELOG.md`. Wenn sich Versionen ändern, verschiebt die Vorbereitung diese Einträge in einen datierten Abschnitt. Prüfen Sie das Ergebnis im Versions-Commit.

GitHub-Hinweise stammen aus der Git-Historie und dem Paket-Inventar. Ohne Ausgangsbasis decken sie die gesamte committete Historie ab. Für ein Release-Delta übergeben Sie beim Versand oder bei der Wiederherstellung `--notes-from` mit der vollständigen Commit-ID des vorherigen veröffentlichten Releases. Behalten Sie bei Wiederholungsversuchen dieselbe Ausgangsbasis bei. Ein abweichender Textkörper bei einem bestehenden GitHub-Release stoppt die Operation.

## Veröffentlichter Treiber und Wiederverwendung des Producers {#published-driver}

Halten Sie den Treiber unabhängig von den zu bauenden Paketen festgeschrieben. Bewahren Sie `.release-artifacts/VERSION/COMMIT` und dessen Journal auf, bis die Verifizierung abgeschlossen ist. Die Wiederherstellung nutzt die ursprünglichen Archive. Projekte, die eine aufwendige Wiederverwendung des Producers über mehrere Abnahmeversuche hinweg benötigen, können die Low-Level-Option `retainProducer` von `prepareReleaseArtifacts` verwenden. Sie erfordert eine Prüfsumme aller externen Eingaben sowie eine separate Abnahmefunktion in einem reinen Quell-Snapshot.

## Fehler und Wiederherstellung {#failure-and-recovery}

| Nachweis | Maßnahme |
| --- | --- |
| Vorbereitung vor der Versiegelung fehlgeschlagen | Beheben Sie die Ursache, prüfen Sie den Versions-Commit und wiederholen Sie die Vorbereitung. |
| Ein gepushter Kandidat hat seine erforderliche CI nicht bestanden | Beheben Sie die Ursache. Verwenden Sie eine neue Version für geänderten Quelltext und lassen Sie das alte Tag unverändert. |
| Eine Antwort eines Uploads oder von GitHub ging verloren | Wiederholen Sie denselben Versandbefehl oder verwenden Sie `--resume` anstelle von `--ship`. Behalten Sie die Registry-Flags und den Notizen-Bereich bei. |
| Alle Registry-Pakete existieren bereits, aber GitHub fehlt | Verwenden Sie `--github-only --yes` mit dem ursprünglichen versiegelten Batch. Jedes Registry-Artefakt muss verifiziert sein, bevor GitHub beschrieben werden kann. |

Verwenden Sie `--github-only` nur, wenn alle Uploads bereits erfolgreich waren. Diese Operation prüft das exakte Tag und alle Registry-Bytes, bevor sie GitHub abgleicht. Sie überspringt die Prüfung des Push-Workflows und fordert niemals einen Registry-Publisher an. Lassen Sie `--managed-registry` selbst für die Omnitron-Registry weg.

Für eine historische Wiederherstellung führen Sie den installierten Treiber mit `--workspace` aus, der auf den sauberen, getaggten Checkout mit den ursprünglichen Release-Nachweisen verweist.

```sh
pnpm exec xec release VERSION --github-only --workspace ../original --dry-run
pnpm exec xec release VERSION --github-only --workspace ../original --yes
```

Eine erfolgreiche Vorschau benötigt bei Ihrer Bestätigung weiterhin die versiegelten Archive, das exakte Remote-Tag und das erneute Einlesen aus der Registry.

### Ein Upload wartet noch auf die Registry {#an-upload-is-still-awaiting-the-registry}

Bewahren Sie das Journal auf. Vergleichen Sie die Integrität der Registry und die heruntergeladenen Bytes mit dem versiegelten Archiv. Ein Netzwerk-Timeout hinterlässt ein unbekanntes Ergebnis. Gleichen Sie den Zustand ab, bevor Sie einen weiteren Schreibvorgang versuchen. Ersetzen Sie niemals eine bestehende Version durch abweichende Bytes.

Wenn ein übermitteltes Paket nach einem Timeout weiterhin fehlt, kann `--resume` mit `Upload outcome unknown` anhalten. Warten Sie, bis die Registry das Archiv bereitstellt, und wiederholen Sie denselben Befehl. Ein fehlendes Paket allein autorisiert keinen weiteren Upload. Erst eine passende Autorisierungsablehnung (`E401`, `ENEEDAUTH`, `E403` oder `EOTP`) erlaubt einen neuen Versuch. Wenn das Journal widersprüchliche Ergebnisse enthält, bewahren Sie es zusammen mit den ursprünglichen Archiven zur Untersuchung auf. Löschen Sie niemals Einträge, um einen erneuten Versuch zu erzwingen.

### Fortsetzen, wenn GitHub den SSH-Schlüssel ablehnt {#resume-when-github-rejects-the-ssh-key}

Prüfen Sie `git ls-remote --tags origin` und `gh auth status` getrennt voneinander. Git-Transport und GitHub-API-Zugriff sind unabhängig. Stellen Sie die freigegebene Identität wieder her und wiederholen Sie die unterbrochene Phase mit den ursprünglichen Eingaben.

## Die Bibliothek in einem anderen Workspace verwenden {#use-the-library-in-another-workspace}

Angenommen, ein pnpm-Workspace veröffentlicht `@example/catalog` auf npm. Markieren Sie das Stammverzeichnis als `private`, wenn es nur den Workspace verwaltet. Geben Sie jedem öffentlichen Paket eine Version und ein `build`-Skript. Halten Sie generierte Nachweise aus Git fern, indem Sie `node_modules/`, `.release-artifacts/`, `.xec/cache/` und `.xec/.tmp/` zu `.gitignore` hinzufügen. Halten Sie die akzeptierten Archive und das Journal für Wiederholungsversuche verfügbar.

[Konfigurieren Sie Paket-Lesezugriffe](../introduction/installation.md#project-installation) und schreiben Sie den Treiber im Workspace-Stammverzeichnis fest.

```sh
pnpm add --workspace-root --save-dev --save-exact @xec-sh/cli@0.13.10
```

Speichern Sie Folgendes als `.xec/commands/release.ts`. Ersetzen Sie den Scope, das erforderliche Paket und das GitHub-Repository zusammen. Wählen Sie einen Workflow, der bei Pushes auf den Release-Branch läuft. Ein Workflow, der nur durch Tags oder Pull-Requests ausgelöst wird, kann diese Prüfung nicht erfüllen.

```ts
import { fileURLToPath } from 'node:url';
import { workspaceRelease } from '@xec-sh/cli/release';

export const command = workspaceRelease({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  scope: '@example',
  requiredPackages: ['@example/catalog'],
  repository: 'example/sample',
  requiredCI: { workflow: 'ci.yml', branch: 'main' },
});
```

Der Standard-Build baut die öffentlichen Workspaces in Abhängigkeitsreihenfolge. Geben Sie `build` nur an, um diesen Build zu ersetzen. Um die tatsächlich gepackten Dateien vor der Versiegelung zu prüfen, verwenden Sie einen [typisierten Archiv-Prüfer](../scripting/basics/typescript-setup.md#complete-typescript-example) als `verifyArtifact`.

Das Release-Ziel ist standardmäßig npm, selbst wenn pnpm Abhängigkeiten über einen Mirror installiert. Für einen freigegebenen Omnitron-Scope setzen Sie `registry` auf `https://registry.omnitron.dev/` und folgen den Schritten für das [verwaltete Release](#full-release). Das verwaltete Veröffentlichen erfordert eine stabile Version und läuft außerhalb von CI.

## Das Rezept über Xec ausführen {#run-the-recipe-through-xec}

Committen Sie den Befehl, die Manifeste, die Lockfile und die Ignore-Regeln. Führen Sie die folgenden lokalen Prüfungen in einem sauberen Checkout aus. Ersetzen Sie `1.2.0` durch Ihre vorgeschlagene Version.

```sh
pnpm exec xec release --help
pnpm exec xec release --list-packages
pnpm exec xec release 1.2.0 --prepare --dry-run
```

Prüfen Sie das Inventar, das Repository, die Registry und den Workflow. Die Liste zeigt alle öffentlichen Workspaces. Der Plan prüft außerdem den Scope und die erforderlichen Pakete. Bestätigen Sie jeden Schritt einzeln. Für das npm-Ziel des Beispiels verwenden Sie diese Befehle mit einem konfigurierten npm-Publisher und einer authentifizierten GitHub-CLI.

```sh
pnpm exec xec release 1.2.0 --prepare --yes
pnpm exec xec release 1.2.0 --push --yes
# Wait for ci.yml to succeed on main at the exact pushed commit.
pnpm exec xec release 1.2.0 --ship --yes
```

## Öffentliche API wählen {#public-release-api}

| Bedarf | Öffentliche API |
| --- | --- |
| Den vollständigen pnpm-Workflow mit nativer Hilfe und Optionen registrieren | `workspaceRelease` aus `@xec-sh/cli/release` |
| Lokale Git- und Paketnachweise programmatisch prüfen | `planRelease(root, version)` aus `@xec-sh/ops/release`. Prüfen Sie `blockers` im Ergebnis. |
| Ein projektspezifisches Archiv abnehmen | `PrepareReleaseOptions['verifyArtifact']` aus `@xec-sh/ops/release` |
| Einen bestehenden Producer unter seinem eigenen Release-Lock einbinden | `shipRelease` aus `@xec-sh/ops/release` |

Für den letzten Fall übergeben Sie das akzeptierte Inventar, den exakten Commit, das Repository, die Hinweise und die CI-Richtlinie. Der `publish`-Callback des Aufrufers gleicht fehlende Uploads ab. Der separate `verifyRegistry`-Callback muss den gesamten Batch prüfen und bei jeder Abweichung einen Fehler werfen. Die Erstellung auf GitHub läuft erst, nachdem diese Verifizierung erfolgreich war.

### Ein Archiv prüfen oder einen Batch akzeptieren {#accept-a-batch}

Diese APIs sind ab Xec 0.13.10 verfügbar. Aktualisieren Sie den festgeschriebenen Treiber und die Ops-Bibliothek gemeinsam, bevor Sie sie verwenden.

Verwenden Sie `verifyArtifact`, wenn die Prüfung genau ein Paket betrifft. Dessen `manifest` und `files` stammen aus demselben Validierungsdurchlauf, der auch die gepackten Einstiegspunkte geprüft hat. Beispielsweise erkennt `files.has('binding.gyp')` eine implizite native Install-Eingabe, ohne einen weiteren tar-Prozess zu starten. Pfade sind relativ zum Paket-Stammverzeichnis und schließen Verzeichnisse aus. Ein unabhängiger Konsument kann `inspectPackedPackage(root, file, pkg, run)` aufrufen, um dasselbe Paar zu erhalten. Prüfen Sie die erwartete SHA-512-Prüfsumme mit `verifyReleaseArtifact(artifact)`, wenn Sie eine zuvor versiegelte Datei einlesen.

Verwenden Sie `verifyArtifacts({ workspace, artifacts, run, signal })` für eine Integrationsprüfung, die mehrere Pakete aus einem Build benötigt. Sie läuft einmal, nachdem alle Einzelprüfungen erfolgreich waren. Wählen Sie Archive anhand des Paketnamens aus der unveränderlichen Liste aus, führen Sie den Konsumenten über `run` aus und werfen Sie bei jedem Fehlschlag einen Fehler. Xec prüft vor der Aufbewahrung erneut das Inventar sowie die Integrität jedes Archivs. Eine abgebrochene oder fehlgeschlagene Prüfung verhindert die Versiegelung. Wenn Sie `retainProducer` verwenden, platzieren Sie die Abnahme stattdessen in dessen `verify`-Callback. Dieser Callback erhält einen frischen Quell-Snapshot und kann mit keinem der beiden Workspace-Prüfer kombiniert werden.

### Lokalen Fortschritt und CI-Nachweise prüfen {#release-evidence}

`publicationProgress(prepared, registry)` liest das lokale Journal für ein Ziel. Es liefert Anzahlen für `total`, `confirmed` und `unattempted`, Namen für `waiting` und `uncertain` sowie den Paketnamen und Ablehnungscode für jeden `rejected`-Eintrag. Es lädt niemals hoch und kontaktiert die Registry nicht. Verwenden Sie `verifyPublishedRelease` für ein unabhängiges erneutes Einlesen aus der Registry.

Wenn ein Workflow auch mit übersprungenen Jobs erfolgreich sein kann, geben Sie die exakten Job-Anzeigenamen in `requiredCI.jobs` an. Xec prüft genau ein erfolgreiches Ergebnis pro Name für den neuesten Push und prüft vor der Veröffentlichung, dass Lauf und Versuch unverändert sind. Für einen separat ausgewählten Workflow-Versuch rufen Sie `verifyReleaseJobs(root, { repository, id, attempt, jobs }, run)` auf, nachdem Sie dessen Quelle verifiziert haben. Doppelte Treffer, unvollständige Joblisten und Workflows mit mehr als 100 Jobs stoppen die Prüfung.

## Siehe auch {#see-also}

- [Ops-Module](./index.md)
- [Erste Automatisierung](../guides/automation/first-automation.md)
