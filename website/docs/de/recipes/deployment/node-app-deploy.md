---
title: "Bereitstellung von Node.js-Anwendungen"
description: "Node.js-Dienste mit expliziten Release- und Abnahmeverträgen bereitstellen"
slug: "/de/docs/recipes/deployment/node-app-deploy"
locale: "de"
canonicalId: "recipes/deployment/node-app-deploy"
canonicalSha256: "e0c36e193119b77b"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Bereitstellung von Node.js-Anwendungen {#nodejs-application-deployment}

## Problem {#problem}

Eine Quellcode-Aktualisierung, die Installation von Abhängigkeiten, ein Prozesswechsel und eine gesunde Anwendung sind unterschiedliche Zustände. Ein Deployment muss diese Unterscheidung bewahren und einen bekannten Wiederherstellungspfad bereitstellen.

## Lösung {#solution}

Verwenden Sie den gemeinsamen `Deployer`, um Ziele zu koordinieren. Die Anwendung ist selbst für die Release-Installation, den Prozessmanager, die Datenbankkompatibilität und einen dauerhaften Datensatz des vorherigen Releases verantwortlich. Xec koordiniert Hooks und meldet das Ergebnis jedes Ziels; es leitet dieses Protokoll nicht aus `git pull` oder einem Prozessnamen ab.

## Schnelles Beispiel {#quick-example}

Das Ziel enthält bereits die geprüften Paket-Skripte `deploy:release` und `verify:release`. Übergeben Sie eine unveränderliche Release-Kennung statt `latest`.

```typescript
const version = args[0];
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`npm run deploy:release -- ${version}`;
await server`npm run verify:release -- ${version}`;
```

Diese beiden Paket-Skripte müssen dieses Release tatsächlich installieren/aktivieren und verifizieren. Xec stellt keine Befehle mit diesen anwendungsspezifischen Namen bereit.

## Vollständiges Bereitstellungsrezept {#complete-deployment-recipe}

### Konfiguration {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    staging:
      type: ssh
      host: staging.example.com
      user: deploy
      hostKeyChecking: strict
    production:
      type: ssh
      host: production.example.com
      user: deploy
      hostKeyChecking: strict
tasks:
  deploy:
    description: Deploy and verify a prepared release
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy.ts ${params.commit}
```

Stellen Sie den erwarteten Host-Schlüssel und die Zugangsdaten vor der Ausführung bereit. Der Deployment-Einstiegspunkt der Anwendung muss konkurrierende Aktualisierungen derselben Installation serialisieren.

### Bereitstellungsskript {#deployment-script}

```typescript
// scripts/deploy.ts
import { ConfigurationManager, TargetResolver, createTargetEngine, Deployer } from '@xec-sh/ops';
const version = args[0] ?? process.env.RELEASE_COMMIT;
const environment = process.env.DEPLOY_TARGET ?? 'staging';
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
if (!version || !/^[a-f0-9]{40}$/.test(version)) throw new Error('Pass a full release commit');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const server = (await createTargetEngine(target)).cd('/srv/app');
const result = await Deployer.create({
  name: 'node-service',
  targets: [target.id],
  strategy: 'rolling',
  maxConcurrent: 1,
  abortOnFirstFailure: true,
  timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await server`npm run deploy:prepare -- ${ctx.version}`.signal(ctx.signal); },
    deploy: async ctx => { await server`npm run deploy:activate -- ${ctx.version}`.signal(ctx.signal); },
    verify: async ctx => (await server`npm run verify:release -- ${ctx.version}`.signal(ctx.signal).nothrow()).ok,
    rollback: async ctx => { await server`npm run deploy:restore-reviewed`.signal(ctx.signal); }
  }
}).deploy(version);
console.log(result);
if (!result.success) throw new Error('Deployment failed; inspect target and rollback results');
```

`deploy:prepare` prüft das Archiv, die Kompatibilität und das verfügbare Wiederherstellungs-Release, ohne Prozesse umzuschalten. `deploy:activate` schaltet die Installation um. `verify:release` prüft sowohl Identität als auch Verhalten. `deploy:restore-reviewed` stellt den dauerhaften, zuvor abgenommenen Zustand wieder her und verifiziert ihn; es muss sicher sein, wenn die Vorbereitung vor der Aktivierung fehlgeschlagen ist. Definieren Sie diese Skripte im Zielprojekt. Das im Arbeitsspeicher gehaltene `Deployer`-Ergebnis ist kein dauerhaftes Release-Journal.

### Prüfungen vor der Bereitstellung {#pre-deployment-checks}

Prüfen Sie vor der ersten Änderung die Zielidentität, den verfügbaren Speicherplatz, den exakten Artefakt-Digest, die Schemakompatibilität und das Wiederherstellungsartefakt. Führen Sie die deklarierten Prüfungen des Projekts aus:

```typescript
const server = $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app');
await server`node --version`;
await server`npm run deploy:preflight`;
```

Installieren Sie Produktionsabhängigkeiten nicht im aktiven Verzeichnis neu, um eine Vorabprüfung durchzuführen.

### Validierung nach der Bereitstellung {#post-deployment-validation}

```typescript
import { HealthChecker } from '@xec-sh/ops';
const expected = args[0];
if (!expected) throw new Error('Pass the expected release identity');
await HealthChecker.create().http('https://staging.example.com/health', { status: 200, timeout: 3000 })
  .waitUntilHealthy({ timeout: 30_000, interval: 1000 });
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')
  `npm run verify:release -- ${expected}`;
```

HTTP 200 allein kann das neue Release nicht vom alten Prozess unterscheiden, der möglicherweise noch Anfragen bedient.

## Bereitstellung ohne Ausfallzeit {#zero-downtime-deployment}

Die Verfügbarkeit hängt vom Bereitschaftsvertrag der Anwendung, freien Kapazitäten, dem geordneten Abbau bestehender Verbindungen (Connection Draining) und kompatiblen Zustandsübergängen ab. Eine Rolling-Strategie steuert nur die Reihenfolge der Ziele; sie kann aus einem einzelnen Prozess oder einer inkompatiblen Migration kein Zero-Downtime-Update machen. Testen Sie den tatsächlichen Übergang und die Wiederherstellung, bevor Sie eine solche Zusicherung geben.

## Docker-basierte Bereitstellung {#docker-based-deployment}

Verwenden Sie das [Docker-Bereitstellungsrezept](docker-deploy.md) für ein unveränderliches Image und ein explizites Compose-Projekt. Vermeiden Sie es, auf jedem Produktions-Host zu bauen oder ein unbekanntes Image als vorheriges Release neu zu taggen.

## Anwendungsbeispiele {#usage-examples}

```bash
xec run scripts/deploy.ts 0123456789abcdef0123456789abcdef01234567
```

Die Beispielkennung muss durch ein reales, vorbereitetes Release ersetzt werden, das dem Ziel zur Verfügung steht.

## Bewährte Praktiken {#best-practices}

Halten Sie Vorbereitung, Aktivierung und Abnahme getrennt. Bewahren Sie das vorherige Artefakt und die Richtlinie zur Datenwiederherstellung auf. Verwenden Sie eine Sperre pro Installation, begrenzte Operationen und explizite Prüfungen der Anwendungsidentität. Wiederholen Sie eine teilweise abgeschlossene Änderung nicht, bevor ihr Ergebnis bekannt ist.

## Gängige Muster {#common-patterns}

### Umgebungsspezifische Konfiguration {#environment-specific-configuration}

Lösen Sie die deklarierte Konfiguration auf, statt den Umgebungsnamen als Hostnamen zu interpretieren:

```typescript
import { ConfigurationManager, TargetResolver, createTargetEngine } from '@xec-sh/ops';
const environment = args[0];
if (environment !== 'staging' && environment !== 'production') throw new Error('Select staging or production');
const config = new ConfigurationManager();
await config.load();
const target = await new TargetResolver(config.getConfig()).resolve(`hosts.${environment}`);
const engine = await createTargetEngine(target);
await engine`hostname`;
```

Ein fehlendes Produktionsziel schlägt fehl; es wählt niemals stillschweigend die lokale Maschine aus.

### Parallele Bereitstellung {#parallel-deployment}

Konfigurieren Sie für unabhängige Installationen `Deployer` mit `strategy: 'rolling'` und einem geprüften Limit für `maxConcurrent`. Die Hooks müssen `ctx.target` auf die Engine dieser Installation auflösen. Vermeiden Sie ein zweites unbegrenztes `Promise.all` rund um ein bereits verwaltetes Deployment.

### Sequenzielle Bereitstellung mit Validierung {#sequential-deployment-with-validation}

Verwenden Sie `maxConcurrent: 1` und `abortOnFirstFailure: true`. Das nächste Ziel startet erst, nachdem die Hooks und die Verifizierung des vorherigen Ziels abgeschlossen sind; ein fehlgeschlagenes Ziel und übersprungene Ziele bleiben im Ergebnis sichtbar.

## Fehlerbehebung {#troubleshooting}

### Bereitstellung schlägt fehl {#deployment-fails}

Prüfen Sie das Ergebnis und das benannte Ziel vor einem erneuten Versuch:

```typescript
await $.ssh({ host: 'staging.example.com', username: 'deploy' }).cd('/srv/app')`npm run deploy:status`;
```

Das `deploy:status` der Anwendung sollte das ausgewählte Release sowie jeden unvollständigen Übergang identifizieren.

### Rollback-Verfahren {#rollback-procedure}

Verwenden Sie das aufgezeichnete Wiederherstellungs-Release und dessen verifiziertes Artefakt, keine geratene Git-Revision. Der Rollback-Hook hat seinen eigenen begrenzten Wiederherstellungsbereich, und sein Fehlschlagen wird gesondert gemeldet. Das Wiederherstellen von Code macht Datenbankänderungen nicht rückgängig; inkompatible Datenmigrationen erfordern einen eigenen Wiederherstellungsplan.

## Verwandte Themen {#related-topics}

- [Docker-Bereitstellung](docker-deploy.md)
- [Zustandsprüfungen](../maintenance/health-checks.md)
- [Sicherung und Wiederherstellung](../maintenance/backup-restore.md)
- [Deployment-API](../../ops/deploy.md)
