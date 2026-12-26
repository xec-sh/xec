---
title: "TypeScript-Einrichtung"
description: "TypeScript-Konfiguration, öffentliche Typen und Validierung für Xec-Skripte"
slug: "/de/docs/scripting/basics/typescript-setup"
locale: "de"
canonicalId: "scripting/basics/typescript-setup"
canonicalSha256: "a52807b6e2a2a272"
---

# TypeScript-Konfiguration für Xec-Skripte {#typescript-configuration-for-xec-scripts}

Xec lädt TypeScript-Skripte direkt. Die Transpilierung macht das Skript ausführbar;
`tsc --noEmit` validiert die Typen separat vor der Ausführung.

## TypeScript ohne Konfiguration {#zero-configuration-typescript}

```bash
xec run script.js
xec run script.ts
```

Der Script-Loader unterstützt `.ts`, `.mts` und JavaScript-Erweiterungen. Skripte
sind keine JSX-Rendering-Umgebung.

## Integrierte Typdefinitionen {#built-in-type-definitions}

Verwenden Sie die öffentlichen Typen des Pakets, statt Schnittstellen lokal
nachzubauen:

```typescript
import { $, type ProcessPromise, type ExecutionResult } from '@xec-sh/core';

const pending: ProcessPromise = $`node --version`;
const result: ExecutionResult = await pending;
console.log(result.stdout);
```

## Ein TypeScript-Projekt erstellen {#creating-a-typescript-project}

### Grundlegende Einrichtung {#basic-setup}

Deklarieren Sie direkt importierte Pakete im Skript-Projekt. Eine global
installierte CLI stellt einem fremden Projekt ihre TypeScript-Deklarationen
nicht zur Verfügung.

```bash
npm init -y
npm pkg set type=module
npm config set registry=https://registry.omnitron.dev/ --location=project
npm install --save-exact @xec-sh/core@0.13.10 @xec-sh/ops@0.13.10
npm install --save-exact --save-dev @xec-sh/cli@0.13.10 typescript @types/node
```

Verwenden Sie eine ESM-fähige Modulauflösung in `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["scripts/**/*.ts", "xec-env.d.ts"],
  "exclude": ["node_modules", "dist"]
}
```

Erstellen Sie `xec-env.d.ts` mit dem Import aus dem nächsten Abschnitt und
validieren sowie starten Sie anschließend:

```bash
npx tsc --noEmit
npx xec run scripts/inspect.ts
```

## Typdefinitionen für den globalen Kontext {#type-definitions-for-global-context}

```typescript
import '@xec-sh/cli/globals';
```

Dadurch werden dieselben Deklarationen geladen, die in Xecs Tests gegen die
echte CLI geprüft werden:

- `$`: die lokale aufrufbare Core-Engine.
- `$target`: die ausgewählte Engine für `xec run`, `xec on` oder `xec in`.
- `$targetInfo`: die `TargetInfo`-Metadaten des Loaders; `name` und `type` sind erforderlich.
- `args` und `argv`: Skriptargumente und Aufrufkontext.
- `use` und `x`: Hilfsfunktionen zum dynamischen Laden von Modulen.
- Ops-Hilfsfunktionen einschließlich `fs`, `path`, `glob`, `which`, `sleep`,
  `retry`, `within`, `parseArgs`, `log`, `prism` und `kit`.
- Der Type-Namespace `Xec` sowie seine öffentlichen Core-/Konfigurationstypen.

`__filename` und `__dirname` werden zur Laufzeit injiziert und durch Nodes
Typen deklariert. `fetch` wird von der Laufzeitumgebung bereitgestellt.
`$config`, `chalk`, `_` und `dayjs` sind keine Xec-Globals. Importieren Sie
Anwendungsabhängigkeiten explizit. Pflegen Sie keine zweite `declare global`-Liste
neben den Deklarationen des Pakets.

```typescript
import '@xec-sh/cli/globals';
import type { TargetInfo } from '@xec-sh/loader';

const target: TargetInfo = $targetInfo;
console.log(target.type, target.name);
await $target`node --version`;
```

Diese Deklarationen beschreiben Skripte, die von Xec ausgeführt werden. Das
Importieren einer Deklarationsdatei injiziert keine Globals in eine normale
`node`-Ausführung.

## Erweiterte Typmuster {#advanced-type-patterns}

### Benutzerdefinierte Command-Builder {#custom-command-builders}

Verwenden Sie die vorhandene konfigurierte Engine, statt eine weitere
Command-Builder-Klasse einzuführen. Jeder Konfigurationsaufruf gibt einen
Ausführungskontext zurück:

```typescript
import { $, type CallableExecutionEngine } from '@xec-sh/core';

const build: CallableExecutionEngine = $.cd('/app')
  .env({ NODE_ENV: 'production' })
  .timeout(30_000);
await build`npm run build`;
```

### Type-Guards für Ergebnisse {#result-type-guards}

Das echte Ergebnis enthält bereits seinen Status. `ok` erfordert sowohl einen
erfolgreichen Exit-Code als auch kein beendendes Signal:

```typescript
import { $, type ExecutionResult } from '@xec-sh/core';

function report(result: ExecutionResult): void {
  if (result.ok) console.log(result.stdout);
  else console.error(result.exitCode, result.signal, result.cause, result.stderr);
}
report(await $`npm test`.nothrow());
```

### Generische Befehls-Wrapper {#generic-command-wrappers}

Der gemeinsame Retry-Helper nimmt eine Factory entgegen und behält deren
abgeleiteten Ergebnistyp bei. Ein wiederholtes `await` auf ein vorhandenes
ProcessPromise wiederholt die Ausführung nicht.

```typescript
import { $ } from '@xec-sh/core';
import { retry } from '@xec-sh/ops';

const result = await retry(
  () => $`curl --fail https://api.example.com/health`,
  { maxAttempts: 3, initialDelay: 1000 },
);
console.log(result.stdout);
```

Wiederholen Sie nur Operationen, deren mehrfache Wirkung akzeptabel ist. Ein
unbekannter Abschluss einer entfernten Mutation erfordert eine Abstimmung
(Reconciliation), keine automatische Wiederholung.

## Modul-Imports und NPM-Pakete {#module-imports-and-npm-packages}

### Dynamische Imports mit Typen {#dynamic-imports-with-types}

Ein normaler dynamischer Import behält die exportierten Typen des Pakets bei:

```typescript
const { join } = await import('node:path');
const output = join(process.cwd(), 'dist');
console.log(output);
```

`use()` kann lokale oder entfernte Module zur Laufzeit auflösen. Es kann keine
Compile-Zeit-Deklarationen für ein nicht deklariertes entferntes Paket erzeugen.
Installieren und pinnen Sie das Paket, wenn das Skript statische Typprüfung
benötigt; vermeiden Sie erfundene Ambient-Schnittstellen, die die entfernte API
lediglich annehmen.

In der veröffentlichten Quelle von 0.13.0 schlägt ein fehlender Bare-Import lokal
fehl. Der Loader gibt keinen internen Paketnamen an ein CDN preis und lädt auch
kein öffentliches Paket mit diesem Namen herunter. Eine entfernte Auflösung
erfordert eine explizite URL oder ein Remote-Präfix wie `npm:`. Diese Module
werden von der Anwendung gewählt und sind keine eigenen Laufzeitabhängigkeiten
von Xec.

### Integrität entfernter Module {#remote-module-integrity}

Geladene Module werden mit den Rechten des Prozesses ausgeführt. Der Loader
überprüft entfernte Bytes vor der Ausführung und protokolliert deren Digests in
seinem Modul-Lockfile. Diese Integritätsprüfung führt das Modulverhalten jedoch
nicht in einer Sandbox aus.

| Modus | Verhalten |
| --- | --- |
| `lockfile` | Zeichnet beim ersten Abruf einen Digest auf und verlangt bei späteren Abrufen exakt übereinstimmende Bytes. |
| `strict` | Verlangt eine zuvor aufgezeichnete URL/einen zuvor aufgezeichneten Digest. |
| `off` | Deaktiviert nur Digest-Prüfungen; Protokoll- und Host-Richtlinien gelten weiterhin. Ungeeignet für vertrauenswürdige Build- oder Deployment-Eingaben. |

```typescript
import { ModuleLoader } from '@xec-sh/loader';

const options: ConstructorParameters<typeof ModuleLoader>[0] = {
  cacheDir: '.xec/module-cache',
  integrity: {
    mode: 'strict',
    allowedHosts: ['esm.sh'],
    lockfilePath: './module-lock.json',
  },
};
const loader = new ModuleLoader(options);
```

Bewahren Sie sowohl `module-lock.json` als auch das zugehörige Verzeichnis
`module-lock.json.pins/` bei den geprüften Release-Eingaben auf. In Version
0.13.0 ist die JSON-Datei ein v2-Store-Deskriptor; jede Datei im Verzeichnis
pinnt eine kanonische URL auf exakte UTF-8-Bytes einschließlich eines
vorangestellten BOM. Gleichzeitige Schreibvorgänge dürfen verschiedene Pins
hinzufügen, können aber keinen bestehenden Digest ersetzen. Die URL-Identität
schließt die Query mit ein; gespeicherte Diagnose-URLs lassen Zugangsdaten und
Query-Werte weg.

Prüfen Sie nach einem Mismatch die vorgesehene Upstream-Quelle, bevor Sie die
Vertrauenseingaben ändern. Das Entfernen eines Pins zum Unterdrücken des
Fehlers würde bei der nächsten Verwendung neuen Code akzeptieren. Ältere
Transformed-Source-Locks und veränderbare v2-Snapshots werden unverändert
abgelehnt; prüfen Sie deren Quellen, bevor Sie explizit einen unveränderlichen
Store anlegen.

Der HTTP-Abruf hat ein gemeinsames Zeitlimit über Wiederholungen, Weiterleitungen
und Antwort-Bodies hinweg. Jeder Hop muss die Host-Richtlinie erfüllen;
benutzerdefinierte Header verbleiben bei ihrem ursprünglichen Origin und
umgehen den gemeinsamen Antwort-Cache. Jede Quelle ist auf 8 MiB begrenzt,
einschließlich Antworten ohne Content-Length. Die native Graph-Vorbereitung ist
standardmäßig auf 30 Sekunden, 128 URLs, 32 MiB Gesamtquelle und vier
gleichzeitige Abrufe begrenzt. Konfigurieren Sie die `graph`-Optionen des
Loaders, um andere Grenzen festzulegen.

### Native Modulgraphen {#native-module-graphs}

Der veröffentlichte 0.13.0-Loader bereitet jede literale entfernte Abhängigkeit
vor der Auswertung des Einstiegspunkts vor. Natives ESM bewahrt Zyklen,
Live-Bindings, Default-Exports und Top-Level-Await. Eine fehlerhafte
Abhängigkeit schlägt vor etwaigen Modul-Seiteneffekten fehl. Reines JavaScript
wird weder gebündelt noch umgeschrieben; TypeScript/JSX verwendet den
gemeinsamen Transformer.

Entfernte Graphen erfordern HTTP(S)-ESM-Abhängigkeiten oder explizite
`node:`-Builtins. Bare-Pakete, CommonJS, Import-Attribute und Assets werden
abgelehnt. Provider-Präfixe wählen URLs aus; sie konvertieren beliebige Pakete
nicht in unterstütztes ESM. Verwenden Sie einen geprüften ESM-Endpunkt. Die
Auflösung von JSR-Paketmetadaten bzw. Export-Maps ist nicht implementiert.

Verwenden Sie `ModuleLoader.prepare(specifier, { signal })`, um ein entferntes
Ziel zu verifizieren, ohne es auszuwerten. Bereiten Sie bei einem berechneten
dynamischen Import die möglichen Ziele vor dem Aufruf der exportierten Funktion
vor. Ein nicht vorbereitetes Ziel schlägt mit `MODULE_NOT_PREPARED` fehl, ohne
eine Netzwerkanfrage zu stellen. Eine Laufzeit-Fehlerverpackung behält
möglicherweise die Nachricht ohne den benutzerdefinierten Code bei.

`ModuleGraph` besitzt auch lokale Befehlsgraphen. Es erfordert natives
synchrones `module.registerHooks` (Node 22.15 oder neuer mit dieser
Fähigkeit). Native Tests decken Node 22/24 und Deno 2.9.8 ab. Node 20 und Bun
lehnen die Graph-Erstellung bereits vor dem Abruf ab; bestehende Skript-APIs
behalten ihre deklarierte Laufzeitunterstützung bei.

Halten Sie den Loader oder Graphen aktiv, bis dessen exportierte Callbacks
abgeschlossen sind, und rufen Sie dann `dispose()` auf. Die Freigabe verweigert
laufende Vorbereitungen/Auswertungen. Ein `AbortSignal` bricht die
Vorbereitung ab und leert Anfragen; bereits laufendes JavaScript oder ein
Top-Level-Await kann dadurch nicht unterbrochen werden. Nutzen Sie
Prozessisolation, wenn die Ausführung selbst ein hartes Zeitlimit benötigt.

Wiederholte Imports über denselben Eigentümer teilen sich denselben Namespace
und dieselben Seiteneffekte. `clearCache()` leert HTTP-Antworten, behält aber
Pins, Caller-Dateien und aktive Modulidentitäten bei; es verweigert aktive
Moduloperationen. `cache: false` deaktiviert die Speicherung von Antworten,
bewahrt aber diese native Identität. `dispose()` entlädt die ESM-Registry der
Laufzeitumgebung nicht; verwenden Sie für unbegrenzte Neuladevorgänge einen
frischen Prozess.

Der separate `ModuleExecutor` verwendet standardmäßig ESM und erfordert eine
explizite Auswahl von CommonJS/UMD. Ausführungsfehler werden niemals in einem
anderen Format erneut versucht. Inline-Auswertung benötigt ein beschreibbares
Arbeitsverzeichnis, damit Imports ihre projektrelative Bedeutung behalten.

### Typen für NPM-Pakete {#npm-package-types}

Verwenden Sie das `fetch` der Plattform und validieren Sie externe Daten zur
Laufzeit. Eine bloße Type-Assertion validiert kein JSON:

```typescript
interface ApiResponse { id: number; name: string }

function isApiResponse(value: unknown): value is ApiResponse {
  if (typeof value !== 'object' || value === null) return false;
  return 'id' in value && typeof value.id === 'number'
    && 'name' in value && typeof value.name === 'string';
}

async function fetchData(): Promise<ApiResponse> {
  const response = await fetch('https://api.example.com/data');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const value: unknown = await response.json();
  if (!isApiResponse(value)) throw new Error('Invalid API response');
  return value;
}
```

## Konfigurationstypen {#configuration-types}

### Typisierter Konfigurationszugriff {#typed-configuration-access}

Laden Sie die öffentliche Konfigurations-API explizit und verwenden Sie ihren
tatsächlichen Konfigurationstyp:

```typescript
import { config, type Configuration } from '@xec-sh/ops';

await config.load();
const targets = config.get<Configuration['targets']>('targets');
const production = targets?.hosts?.production;
if (production) console.log(production.host);
```

Benannte Ziele sind unter `hosts`, `containers` und `pods` gruppiert. Sie sind
keine flache Map, und `$targetInfo.config` enthält nur die Konfiguration des
ausgewählten Ziels.

## Fehlerbehandlung mit Typen {#error-handling-with-types}

### Benutzerdefinierte Fehlertypen {#custom-error-types}

Bewahren Sie die ursprüngliche Ursache (`cause`), wenn Sie Anwendungskontext
hinzufügen:

```typescript
import { $, CommandError } from '@xec-sh/core';

class DeploymentError extends Error {
  constructor(readonly stage: string, cause: unknown) {
    super(`Deployment failed during ${stage}`, { cause });
    this.name = 'DeploymentError';
  }
}

async function build(): Promise<void> {
  try { await $`npm run build`; }
  catch (error) { throw new DeploymentError('build', error); }
}

try { await build(); }
catch (error) {
  if (error instanceof DeploymentError && error.cause instanceof CommandError) {
    console.error(error.stage, error.cause.exitCode);
  }
  throw error;
}
```

## IDE-Integration {#ide-integration}

### VS-Code-Einrichtung {#vs-code-setup}

Verwenden Sie das im Projekt installierte TypeScript und dieselbe `tsconfig.json`
wie in CI. Beim Standard-TypeScript-Paket ist das Workspace-SDK
`node_modules/typescript/lib`. Wenn Sie einen Compiler-Alias oder den nativen
Compiler verwenden, konfigurieren Sie das von Ihrem Editor unterstützte SDK,
statt vorauszusetzen, dass dieser Pfad existiert.

Eine lokale CLI-Installation kann ohne Shell-Wrapper-Indirektion debuggt werden:

```json
{
  "version": "0.2.0",
  "configurations": [{
    "type": "node",
    "request": "launch",
    "name": "Debug Xec Script",
    "program": "${workspaceFolder}/node_modules/@xec-sh/cli/bin/xec",
    "args": ["run", "${file}"],
    "skipFiles": ["<node_internals>/**"],
    "console": "integratedTerminal"
  }]
}
```

## TypeScript-Skripte testen {#testing-typescript-scripts}

### Unit-Tests {#unit-testing-with-jest}

Dieselben Anwendungsfunktionen können in einem gewählten Test-Runner getestet
werden. Xecs veröffentlichte Fixture-Hilfsfunktionen erfordern **Vitest**, daher
verwenden die Beispiele hier diesen Runner:

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it('rejects unsafe fixture names', () => {
  expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
});
```

### Integrationstests {#integration-testing}

Testen Sie die echte Ausführungs-API, ohne ein ProcessPromise nachzubilden:

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('reports a real child exit code', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

Siehe [Befehlstests](../../commands/custom/command-testing.md) für Tests an der
CLI-Grenze und isolierte SSH-Tests. Halten Sie die Gründe für übersprungene
Integrationstests sichtbar.

## Best Practices {#best-practices}

1. Validieren Sie Typen, bevor Sie Skripte mit Seiteneffekten ausführen.
2. Importieren Sie öffentliche Typen, statt Kopien oder breite `any`-Deklarationen zu pflegen.
3. Validieren Sie Benutzereingaben und externes JSON, bevor Sie deren Typen eingrenzen.
4. Warten Sie Operationen sowie Ressourcenbereinigung ab (`await`) und bewahren Sie Abbrüche sowie Fehlerursachen.
5. Belassen Sie Deployment-, Release- und Retry-Logik in den bestehenden gemeinsamen APIs.

## Vollständiges TypeScript-Beispiel {#complete-typescript-example}

Verwenden Sie `pnpm exec xec release VERSION --prepare --dry-run` mit dem
[Workspace-Release-Befehl](../../ops/release.md#use-the-library-in-another-workspace),
um ein Release zu inspizieren. Eine nützliche TypeScript-Erweiterung ist eine
projektspezifische Prüfung des tatsächlichen Archivs. Angenommen, das
Katalogpaket muss ein Schema ausliefern, obwohl es in `exports` fehlt.

Speichern Sie dies als `.xec/lib/verify-catalog.ts`. Dieses Beispiel nutzt die
validierte paketrelative Dateiliste, die ab Xec 0.13.10 verfügbar ist. Pinnen
Sie `@xec-sh/ops` zusammen mit der CLI als exakte Workspace-Entwicklungsabhängigkeit.

```typescript
import type { PrepareReleaseOptions } from '@xec-sh/ops/release';

export const verifyCatalog: NonNullable<PrepareReleaseOptions['verifyArtifact']> =
  async ({ artifact, files }) => {
    if (artifact.name === '@example/catalog' && !files.has('schema.json')) {
      throw new Error('Missing schema.json in ' + artifact.name);
    }
  };
```

Importieren Sie `verifyCatalog` aus `../lib/verify-catalog.ts` im Befehl und
setzen Sie `verifyArtifact: verifyCatalog` in `workspaceRelease`. Xec hat das
Manifest bereits geprüft und den Archivinhalt aufgelistet. Pfade lassen das
Präfix `package/` weg.

Testen Sie dies, indem Sie `schema.json` in einem Wegwerf-Workspace aus der
`files`-Liste des Pakets ausschließen. Die Vorbereitung sollte das Archiv
ablehnen, selbst wenn die Quelldatei existiert.
