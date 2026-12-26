---
title: "Docker-Container-Deployment"
description: "Unveränderliche Container-Images mit expliziter Bereitschaftsprüfung und Wiederherstellung bereitstellen"
slug: "/de/docs/recipes/deployment/docker-deploy"
locale: "de"
canonicalId: "recipes/deployment/docker-deploy"
canonicalSha256: "906d0396dcf29228"
source_files:
  - packages/core/src/core/execution-engine.ts
  - packages/ops/src/deploy/index.ts
  - packages/ops/src/config/target-resolver.ts
---

# Docker-Container-Deployment {#docker-container-deployment}

## Problem {#problem}

Ein exaktes Container-Image bereitstellen und dabei persistente Daten sowie ein nutzbares Wiederherstellungs-Image bewahren.

## Lösung {#solution}

Überlassen Sie Docker Compose die Service-Deklaration und Xec die Befehlsausführung und Abnahme. Verwenden Sie einen erfassten Image-Digest, ein benanntes Compose-Projekt und einen echten Anwendungs-Healthcheck. Ein laufender Container ist nicht automatisch gesund.

## Schnellbeispiel {#quick-example}

```typescript
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('APP_IMAGE must be a pinned image digest');
const docker = $.env({ APP_IMAGE: image });
await docker`docker compose --project-name myapp -f compose.production.yaml pull`;
await docker`docker compose --project-name myapp -f compose.production.yaml up -d --wait --wait-timeout 120`;
await docker`npm run verify:container-release -- ${image}`;
```

Das Projekt stellt `verify:container-release` bereit, das Identität und Verhalten der ausgelieferten Anwendung prüft. [Die Wait-Option von Compose](https://docs.docker.com/reference/cli/docker/compose/up/) nutzt den für den Service deklarierten Health-Vertrag.

## Vollständige Rezepte für Docker-Deployments {#complete-docker-deployment-recipes}

### Konfiguration {#configuration}

```yaml
# compose.production.yaml — the Node application exposes /health.
services:
  app:
    image: ${APP_IMAGE:?Set the accepted image digest}
    ports:
      - 127.0.0.1:3000:3000
    restart: unless-stopped
    healthcheck:
      test:
        - CMD
        - node
        - --input-type=module
        - -e
        - "const r = await fetch('http://127.0.0.1:3000/health', {signal: AbortSignal.timeout(2000)}); if (!r.ok) process.exitCode = 1"
      interval: 5s
      timeout: 3s
      retries: 12
```

Fügen Sie geprüfte Volumes, Ressourcenlimits und Anwendungs-Secrets der Projektdeklaration hinzu. Hinterlegen Sie weder ein Datenbankpasswort noch ein veränderliches `latest`-Image in einem wiederverwendbaren Beispiel.

### Mehrstufiges Docker-Build und Deployment {#multi-stage-docker-build-and-deploy}

Bauen Sie einmalig mit dem mehrstufigen Dockerfile der Anwendung und veröffentlichen Sie anschließend dieses Artefakt. Der Quell-Commit dient als Tag zur Auffindbarkeit; lösen Sie den Registry-Digest vor dem Deployment auf und zeichnen Sie ihn auf.

```typescript
const repository = process.env.IMAGE_REPOSITORY;
const commit = (await $`git rev-parse HEAD`.text()).trim();
if (!repository || !/^[a-f0-9]{40}$/.test(commit)) throw new Error('Repository and full commit are required');
const image = `${repository}:${commit}`;
await $`docker build --tag ${image} .`;
await $`docker push ${image}`;
console.log(`Published ${image}; resolve its registry digest for APP_IMAGE`);
```

Das Dockerfile und das Lockfile verwalten die Installation von Abhängigkeiten und die Build-Eingaben. Xec erzeugt keinen zweiten Build-Prozess für die Anwendung.

### Blue-Green-Deployment {#blue-green-deployment}

Blue-Green erfordert zwei unabhängige Service-Slots, eine geprüfte Traffic-Umschaltung und kontrolliertes Draining. Belassen Sie diese Definitionen im Orchestrator der Anwendung. Die folgenden Deployer-Hooks koordinieren ein bestehendes Slot-Protokoll; der Strategiename in Xec allein erzeugt noch keinen Load Balancer.

```typescript
import { Deployer } from '@xec-sh/ops';
const image = process.env.APP_IMAGE;
if (!image || !/@sha256:[a-f0-9]{64}$/.test(image)) throw new Error('Pin APP_IMAGE');
const result = await Deployer.create({
  name: 'container-slots', targets: ['myapp'], strategy: 'blue-green', timeout: 300_000,
  hooks: {
    beforeDeploy: async ctx => { await ctx.exec`npm run slot:prepare -- ${ctx.version}`; },
    deploy: async ctx => { await ctx.exec`npm run slot:activate -- ${ctx.version}`; },
    verify: async ctx => (await ctx.exec`npm run slot:verify -- ${ctx.version}`).ok,
    rollback: async ctx => { await ctx.exec`npm run slot:restore-reviewed`; }
  }
}).deploy(image);
if (!result.success) throw new Error(JSON.stringify(result));
```

Die genannten Paket-Skripte müssen eine dauerhafte Slot-Identität, Bereitschaftsprüfung, Routing, Draining und Wiederherstellung umsetzen. Behalten Sie den vorherigen Slot bei, bis die Abnahme der Anwendung erfolgreich abgeschlossen ist.

### Verwaltung der Docker-Registry {#docker-registry-management}

Authentifizieren Sie sich über den Credential-Mechanismus des CI-Runners und verwenden Sie anschließend die fest gepinnte Repository-Referenz. Geben Sie Passwörter niemals per `echo` aus und betten Sie sie nicht in einen Shell-Befehl ein. Die Ausmusterung alter Images ist eine eigene Aufbewahrungsrichtlinie; bereinigen Sie im Rahmen eines Deployments weder pauschal alle Host-Images noch löschen Sie den zuvor akzeptierten Digest.

### Container-Monitoring und Protokollierung {#container-monitoring-and-logging}

```typescript
await $`docker compose --project-name myapp -f compose.production.yaml ps`;
await $`docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app`;
```

Verwenden Sie das [Healthcheck-Rezept](../maintenance/health-checks.md) für explizite Bereitschaftsprüfungen und das [Logging-Rezept](../maintenance/log-aggregation.md) für die Quellzuordnung.

## Anwendungsbeispiele {#usage-examples}

```bash
APP_IMAGE=registry.example.com/myapp@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef01234567 xec run scripts/deploy-container.ts
```

Speichern Sie das Schnellbeispiel unter diesem Pfad und ersetzen Sie den illustrativen Digest durch den akzeptierten Registry-Digest.

## Bewährte Praktiken {#best-practices}

Halten Sie Image-Identität, Compose-Projektnamen und Volume-Eigentümerschaft explizit. Prüfen Sie die Schemakompatibilität, bevor Sie die Anwendung ersetzen. Bewahren Sie den vorherigen Digest auf. `up` kann Container ersetzen; es ist nicht von Natur aus ein unterbrechungsfreier Vorgang.

## Fehlerbehebung {#troubleshooting}

### Container startet nicht {#container-wont-start}

```bash
docker compose --project-name myapp -f compose.production.yaml ps
docker compose --project-name myapp -f compose.production.yaml logs --tail 100 app
```

Prüfen Sie exakt Image-Digest, Befehl, Umgebung und deklarierten Healthcheck, bevor Sie die Restart-Policy ändern.

### Hoher Speicherverbrauch {#high-memory-usage}

Untersuchen Sie die Metriken des Ziel-Containers und die konfigurierten Limits. Beenden Sie niemals die Container eines anderen Projekts, um einen Test zum Bestehen zu bringen.

### Netzwerkprobleme {#network-issues}

Prüfen Sie die deklarierten Netzwerke, Loopback-Veröffentlichungen und den Ziel-Listener. Eine Docker-Netzwerkverbindung und eine HTTP-Health-Antwort belegen unterschiedliche Zustände.

## Verwandte Themen {#related-topics}

- [Node.js-Deployment](node-app-deploy.md)
- [Kubernetes-Deployment](k8s-deploy.md)
- [Backup und Wiederherstellung](../maintenance/backup-restore.md)
