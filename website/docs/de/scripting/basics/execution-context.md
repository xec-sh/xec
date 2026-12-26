---
title: "Skript-Ausführungskontext"
description: "Wählen Sie aus, wo Befehle ausgeführt werden, lesen Sie Skriptargumente aus und halten Sie lokale und entfernte Effekte explizit."
slug: "/de/docs/scripting/basics/execution-context"
locale: "de"
canonicalId: "scripting/basics/execution-context"
canonicalSha256: "aa7257aba154e9da"
---

# Skript-Ausführungskontext {#script-execution-context}

Ein Skript läuft im lokalen Xec-Prozess. Seine Befehle können lokal oder auf dem über die CLI ausgewählten SSH-Host, Docker-Container oder Kubernetes-Pod ausgeführt werden. Diese Unterscheidung ist wichtig: Das Lesen einer lokalen Datei und das Ausführen eines Befehls auf einem Server sind getrennte Effekte.

## Verständnis von `$target` und `$` {#understanding-target-and-}

| Engine | Wo ihre Befehle ausgeführt werden |
| --- | --- |
| `$` | Die lokale Maschine, auf der Xec läuft |
| `$target` | Das durch `xec run`, `xec on` oder `xec in` ausgewählte Ziel |

`xec run inspect.ts`, `xec inspect.ts` und `xec -e` binden beide Engines an die lokale Maschine. `xec on hosts.staging inspect.ts` bindet `$target` an den konfigurierten SSH-Host; `$` bleibt lokal. Die Auswahl eines entfernten Ziels verlagert das Skript selbst nicht.

```typescript
// inspect.ts — Node must be installed on the selected target.
const local = await $`${process.execPath} --version`;
const selected = await $target`node --version`;
console.log({ local: local.stdout.trim(), target: selected.stdout.trim() });
```

Ein fehlgeschlagener entfernter Befehl darf nicht auf `$` zurückfallen: Das würde ändern, welche Maschine die Operation empfängt. Behandeln Sie den Fehlschlag oder stoppen Sie den Workflow.

## Globale Kontextvariablen {#global-context-variables}

Xec stellt diese Werte beim Laden eines Skripts bereit:

| Global | Bedeutung |
| --- | --- |
| `$` | Lokale aufrufbare Execution Engine |
| `$target` | Aufrufbare Execution Engine, die an das ausgewählte Ziel gebunden ist |
| `$targetInfo` | Zielidentität und -konfiguration |
| `args` | An das Skript übergebene Argumente ohne ausführbare Datei oder Skriptpfad |
| `argv` | Interpreter, Skriptpfad und anschließend die Skriptargumente |
| `__filename`, `__dirname` | Lokale Datei und lokales Verzeichnis des Skripts |

Diese Globals gehören zum Xec-Runner. Ein einfaches `node inspect.ts` stellt sie nicht bereit. Bibliotheken, die für beide Umgebungen vorgesehen sind, sollten eine Engine als Argument entgegennehmen, statt von umgebenden Globals abzuhängen.

### Zielinformationen {#target-information}

`$targetInfo.type` ist `local`, `ssh`, `docker` oder `kubernetes`. `name` identifiziert das ausgewählte Ziel; `host`, `container`, `pod` und `namespace` sind optionale Metadaten für den entsprechenden Zieltyp.

```typescript
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(`Inspecting ${target.type}: ${target.name}`);
if (target.type === 'ssh') console.log(target.host);
```

Verwenden Sie die Identität, um die Vorbedingungen eines Skripts zu prüfen. Protokollieren Sie nicht das vollständige `config`-Objekt: Es kann Authentifizierungseinstellungen enthalten.

## Hilfsfunktionen {#utility-functions}

Der Runner stellt außerdem Hilfsfunktionen aus `@xec-sh/ops` bereit, darunter `fs`, `path`, `os`, `glob`, `which`, `sleep`, `retry`, `within`, `parseArgs`, `yaml` und `csv`. Terminal-Hilfsmittel umfassen `log`, `echo`, `prism`, `kit` und `spinner`.

```typescript
const files = await glob('src/**/*.ts');
console.log(`${files.length} local source files`);
```

Dateisystem-Hilfsfunktionen arbeiten auch dann auf der lokalen Maschine, wenn `$target` entfernt ist. `glob` gibt Pfade relativ zu seinem Arbeitsverzeichnis mit `/`-Trennzeichen auf jeder Plattform zurück; `{ absolute: true }` liefert native absolute Pfade. `*` sucht innerhalb eines Verzeichnisses und `**` kann Verzeichnisgrenzen überschreiten. Siehe [TypeScript-Einrichtung](./typescript-setup.md#type-definitions-for-global-context) für die vollständigen globalen Deklarationen und die Editor-Konfiguration.

## Arbeiten mit mehreren Zielen {#working-with-multiple-targets}

Führen Sie dasselbe Skript gegen ein deklariertes Ziel aus:

```bash
xec run inspect.ts
xec on hosts.staging inspect.ts
xec in containers.app inspect.ts
xec in pods.app inspect.ts
```

Verwenden Sie innerhalb des Skripts `$target` für Befehle, die für diese Auswahl bestimmt sind. Wenn ein Skript einen bestimmten Zieltyp erfordert, weisen Sie eine inkompatible Auswahl zurück, bevor Sie Änderungen vornehmen:

```typescript
if ($targetInfo.type !== 'ssh') {
  throw new Error('Select an SSH target with xec on hosts.<name> inspect.ts');
}
const version = await $target`node --version`;
console.log(version.stdout.trim());
```

Für mehrere unabhängig konfigurierte Ziele in einem Workflow nutzen Sie die [Core-Adapter](../../core/execution-engine/adapters/concept.md) oder eine [Pipeline](../../ops/pipeline.md). Verwenden Sie deren Verbindungs- und Abbruchverträge wieder, anstatt einen weiteren CLI-Prozess zur Rekonstruktion eines Ziels aufzurufen.

## Parameter-Parsing {#parameter-parsing}

Ein Skript erhält rohe `args`. Das bereitgestellte `parseArgs` verarbeitet einfache Flags, `--key=value`-Paare und positionale Argumente:

```typescript
// xec inspect.ts --label=staging --verbose
const options = parseArgs(args);
console.log(options.label);   // 'staging'
console.log(options.verbose); // true
console.log(options._);       // positional arguments
```

Werte bleiben Strings oder Booleans. Validieren Sie erforderliche Werte vor jeglichen Effekten. Wenn ein Workflow typisierte Optionen, Hilfetexte oder Vervollständigung benötigt, definieren Sie einen [Projektbefehl](../../commands/custom/creating-commands.md) mit dem Befehlsschema von Xec, statt einen weiteren Argument-Parser zu bauen.

CLI-eigene Flags wie `--watch` und `--dry-run` werden vom Runner verarbeitet. Platzieren Sie sie nach `--`, um sie an das Skript weiterzugeben: `xec run inspect.ts -- --dry-run`. Ein Skript, das dieses Argument empfängt, muss sein eigenes Dry-Run-Verhalten implementieren.

## Kontextisolation {#context-isolation}

Ein CLI-Aufruf besitzt seinen eigenen Prozess. Xec stellt die injizierten Globals wieder her, wenn das Skript endet. Es führt das Skript nicht in einer Sandbox aus und verfolgt keine beliebigen Werte, die `globalThis` zugewiesen wurden.

Der Watch-Modus führt den Code erneut im selben Prozess aus. Modulbezogene Hilfsfunktionen und explizite Bereinigung verhindern das Leaken von Zustand, Timern oder Ressourcen zwischen Ausführungen. Führen Sie nur Skripte und Importe aus, denen Sie vertrauen.

## REPL-Kontext {#repl-context}

Starten Sie den interaktiven Runner mit `xec run --repl`. Er stellt dieselben lokalen Engines und Hilfs-Globals bereit. Node-REPL-Befehle wie `.help` und `.clear` sind Punkt-Befehle, keine JavaScript-Funktionen.

```text
> await $`node --version`
> .help
> .clear
```

## Benutzerdefinierte Kontexterweiterung {#custom-context-extension}

Bevorzugen Sie eine normale Funktion mit einem expliziten Engine-Argument. Sie lässt sich importieren, testen und lokal wie entfernt nutzen, ohne Globals zu verändern:

```typescript
import type { CallableExecutionEngine } from '@xec-sh/core';

async function nodeVersion(engine: CallableExecutionEngine): Promise<string> {
  const result = await engine`node --version`;
  return result.stdout.trim();
}

console.log(await nodeVersion($target));
```

## Umgebungsvariablen {#environment-variables}

Lokale Befehle erben die Umgebung des lokalen Prozesses. Deklarieren Sie die Umgebung entfernter Befehle explizit mit `.env()`; gehen Sie nicht davon aus, dass das Ziel über Ihre lokalen Variablen oder Werkzeuge verfügt.

```typescript
const version = await $target`node --version`.env({ NODE_ENV: 'production' });
console.log(version.stdout.trim());
```

Xec liest `XEC_CONFIG` zur Auswahl einer Konfigurationsdatei, `XEC_PROFILE` zur Auswahl eines Profils und `XEC_DEBUG` für Debug-Ausgaben. Konfigurationsüberschreibungen sind auf unterstützte Datenpfade wie `XEC_VARS_APP_NAME` beschränkt; eine Umgebungsvariable kann keinen Task-Befehl ersetzen. Siehe [Umgebungsvariablen](../../configuration/variables/environment.md) für den genauen Konfigurationsvertrag. Übergeben Sie Secrets über die vorgesehene Umgebung oder den Secret-Provider und halten Sie deren Werte aus Befehlsstrings und Logs heraus.

## Best Practices {#best-practices}

- Prüfen Sie Ziel und Argumente, bevor Sie Änderungen vornehmen.
- Belassen Sie lokale Vorbereitungen auf `$` und Operationen für das ausgewählte Ziel auf `$target`.
- Verwenden Sie Tagged-Template-Interpolation für Daten; nutzen Sie `exec` mit `args` und `shell: false`, wenn keine Shell erforderlich ist.
- Bewahren Sie Fehlschläge und Abbrüche. `.nothrow()` erlaubt die Prüfung des Exit-Codes eines abgeschlossenen Befehls; es beweist nicht, dass eine verloren gegangene entfernte Operation wirkungslos blieb.
- Übernehmen Sie die Eigentümerschaft für Ressourcen, die Sie erstellen, und warten Sie auf deren Bereinigung in `finally`.

## Vollständiges Beispiel {#complete-example}

Diese schreibgeschützte Prüfung erfordert Node auf dem ausgewählten Ziel. Ein Fehlschlag auf dem Ziel beendet das Skript; der Befehl wird niemals lokal wiederholt.

```typescript
// inspect.ts
if (typeof $target === 'undefined' || typeof $targetInfo === 'undefined') {
  throw new Error('Run with xec run, xec on, or xec in');
}
const options = parseArgs(args);
const label = typeof options.label === 'string' ? options.label : $targetInfo.name;
const result = await $target`node --version`;
console.log(`${label}: ${result.stdout.trim()}`);
```

```bash
xec on hosts.staging inspect.ts --label=staging
```

## Zugehörige Anleitungen {#related-guides}

- [Portable Skripte](../../introduction/portable-scripts.md)
- [TypeScript-Einrichtung](./typescript-setup.md)
- [Projektbefehle](../../commands/custom/creating-commands.md)
- [Fehlerbehandlung](../../core/execution-engine/features/error-handling.md)
