---
title: "Deployment statischer Websites"
description: "Eine vorbereitete statische Website veröffentlichen und ihren tatsächlichen Auslieferungs-Origin verifizieren"
slug: "/de/docs/recipes/deployment/static-site-deploy"
locale: "de"
canonicalId: "recipes/deployment/static-site-deploy"
canonicalSha256: "cec61910572a5768"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Deployment statischer Websites {#static-site-deployment}

## Problem {#problem}

Ein bekanntes statisches Artefakt soll veröffentlicht werden, ohne das vorherige Release zu verlieren oder einen erfolgreichen Upload mit der tatsächlichen Auslieferung des neuen Inhalts zu verwechseln.

## Lösung {#solution}

Erstellen Sie das Artefakt einmal, behalten Sie Ausgabe und Release-Identität bei und nutzen Sie anschließend den Deployment-Pfad des Hosting-Anbieters. Xec orchestriert diesen Pfad und prüft sein Ergebnis. Cache-Invalidierung und Origin-Aktivierung sind getrennte Operationen.

## Schnelles Beispiel {#quick-example}

Dies stellt einen vorbereiteten Build unter einem unveränderlichen S3-Präfix bereit. Die aktuelle Website wird dabei bewusst nicht gelöscht und ihr Origin nicht geändert:

```typescript
const bucket = process.env.SITE_BUCKET;
const commit = args[0];
if (!bucket || !/^[a-z0-9][a-z0-9.-]+$/.test(bucket)) throw new Error('Select SITE_BUCKET');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass the prepared source commit');
await $`npm run verify:site-artifact -- ${commit}`;
const destination = `s3://${bucket}/releases/${commit}/`;
await $`aws s3 cp dist/ ${destination} --recursive`;
console.log(`Staged ${destination}; origin activation and acceptance are still required`);
```

`verify:site-artifact` ist die Projektprüfung, ob `dist/` zu diesem Commit gehört. Konfigurieren Sie AWS-Zugangsdaten außerhalb des Skripts.

## Vollständige Deployment-Rezepte {#complete-deployment-recipes}

### Konfiguration {#configuration}

```yaml
version: '1.0'
tasks:
  site:build:
    command: npm run build
  site:stage:
    params:
      - name: commit
        required: true
    command: xec run scripts/stage-site.ts ${params.commit}
  site:deploy:
    params:
      - name: commit
        required: true
    command: xec run scripts/deploy-site.ts ${params.commit}
```

Halten Sie Build und Upload getrennt, damit Wiederholungsversuche nicht stillschweigend ein anderes Artefakt erzeugen.

### Plattformübergreifendes Deployment-Skript {#multi-platform-deployment-script}

Verwenden Sie einen geprüften Einstiegspunkt des Anbieters, statt eine universelle Origin-Umschalt-Implementierung zu erfinden. Diese Projektskripte implementieren die Deployment- und Wiederherstellungsverträge des angegebenen Hosts:

```typescript
// scripts/deploy-site.ts
import { Deployer } from '@xec-sh/ops';
const provider = process.env.SITE_PROVIDER;
const commit = args[0];
if (provider !== 's3' && provider !== 'nginx') throw new Error('Select s3 or nginx');
if (!commit || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Pass a full commit');
const result = await Deployer.create({
  name: 'static-site', targets: [provider], strategy: 'all-at-once', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run site:prepare -- ${ctx.target} ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run site:activate -- ${ctx.target} ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run site:verify -- ${ctx.target} ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run site:restore-reviewed -- ${ctx.target}`; }
  }
}).deploy(commit);
console.log(result);
if (!result.success) throw new Error('Site activation or acceptance failed');
```

Bei S3 steuert das Projekt das Bucket-Präfix und den CDN-Origin. Bei Nginx steuert es das unveränderliche Verzeichnis und den Auslieferungs-Selektor. `site:verify` muss den öffentlichen Origin abrufen und die erwartete Release-Markierung vergleichen. Behalten Sie den vorherigen Selektor und das vorherige Artefakt bei; ein Code-Rollback setzt keine externen Daten zurück.

### CDN-Deployment mit Optimierung {#cdn-deployment-with-optimization}

Nachdem der Origin erfolgreich umgeschaltet wurde, invalidieren Sie nur die Pfade, die von der gewählten Cache-Richtlinie benötigt werden, und warten auf diese Invalidierung:

```typescript
const distribution = process.env.CLOUDFRONT_DISTRIBUTION;
if (!distribution) throw new Error('CLOUDFRONT_DISTRIBUTION is required');
const id = (await $`aws cloudfront create-invalidation --distribution-id ${distribution} --paths ${'/*'} --query Invalidation.Id --output text`.text()).trim();
if (!id || id === 'None') throw new Error('CloudFront did not return an invalidation ID');
await $`aws cloudfront wait invalidation-completed --distribution-id ${distribution} --id ${id}`.timeout(660_000);
```

Der [AWS-Invalidierungs-Waiter](https://docs.aws.amazon.com/cli/latest/reference/cloudfront/wait/invalidation-completed.html) bestätigt den Abschluss der Invalidierung, nicht die Korrektheit der Anwendung. Rufen Sie das öffentliche Release anschließend ab und verifizieren Sie es.

## Verwaltung von SSL-Zertifikaten {#ssl-certificate-management}

Nutzen Sie den Zertifikatslebenszyklus des Hosting-Anbieters oder das [Rezept zur Zertifikatserneuerung](../maintenance/certificate-renewal.md) für einen explizit verwalteten Host. Generieren Sie keine Nginx-Konfiguration, die stillschweigend die Zertifikatsvalidierung deaktiviert oder den Listener einer anderen Website ersetzt.

## Leistungsoptimierung {#performance-optimization}

Überlassen Sie Komprimierung, Content-Hashes und Source Maps dem Bundler der Website. Laden Sie unveränderliche Assets mit ihrer geprüften Cache-Richtlinie hoch und halten Sie HTML sowie Release-Metadaten revalidierbar. Benennen Sie Dateien nicht um und komprimieren Sie sie nicht mit gzip nach der Generierung von Referenzen, es sei denn, das Build-Tool aktualisiert diese Referenzen ebenfalls.

## Anwendungsbeispiele {#usage-examples}

```bash
xec run scripts/stage-site.ts 0123456789abcdef0123456789abcdef01234567
SITE_PROVIDER=s3 xec run scripts/deploy-site.ts 0123456789abcdef0123456789abcdef01234567
```

Verwenden Sie einen tatsächlich vorbereiteten Commit und implementieren Sie die benannten Provider-Hooks vor der Aktivierung.

## Best Practices {#best-practices}

Prüfen Sie relative Asset-Pfade, Weiterleitungen, Fragment-Anker und die Produktions-Basis-URL. Behalten Sie ein zuvor akzeptiertes Artefakt bei. Verifizieren Sie sowohl HTML als auch repräsentative Assets über den realen öffentlichen Origin einschließlich Cache-Headern.

## Fehlerbehebung {#troubleshooting}

### Cache-Probleme {#cache-issues}

```typescript
const origin = process.env.SITE_URL;
if (!origin || new URL(origin).protocol !== 'https:') throw new Error('Select an HTTPS SITE_URL');
const response = await fetch(origin, { signal: AbortSignal.timeout(5000) });
console.log({ status: response.status, cacheControl: response.headers.get('cache-control'), age: response.headers.get('age') });
if (!response.ok) throw new Error('Published site is not reachable');
```

Überprüfen Sie die Origin-Auswahl, bevor Sie Caches erneut invalidieren.

### CORS-Fehler {#cors-errors}

Konfigurieren Sie nur die Origins, Methoden und Header, die die Anwendung benötigt. CORS ist eine Browser-Richtlinie; es authentifiziert keinen Zugriff auf ein privates Bucket und ersetzt keine Dateizugriffsprüfung.

## Verwandte Themen {#related-topics}

- [Docker-Deployment](docker-deploy.md)
- [GitHub Actions](../integration/github-actions.md)
- [Zertifikatserneuerung](../maintenance/certificate-renewal.md)
