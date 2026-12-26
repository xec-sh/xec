---
sidebar_position: 2
title: "Container-Orchestrierung"
description: "Docker-Dienste und Kubernetes-Workloads über Xec verwalten"
slug: "/de/docs/guides/infrastructure/container-orchestration"
locale: "de"
canonicalId: "guides/infrastructure/container-orchestration"
canonicalSha256: "8d6935488d524f93"
---

# Container-Orchestrierung {#container-orchestration}

## Problemstellung {#problem}

Ein Container-Deployment verbindet Artefaktauswahl, Dienstlebenszyklus und
Anwendungsbereitschaft. Xec stellt gemeinsame APIs für Befehle und
Docker-Dienste bereit, sodass Skripte diese Vorgänge explizit halten und ihre
Ergebnisse verifizieren können.

## Voraussetzungen {#prerequisites}

- Xec-CLI und ihre öffentlichen Pakete
- Ein laufender Docker-Daemon für die Docker-Beispiele
- `kubectl` und eine autorisierte `kubeconfig` für die Kubernetes-Beispiele
- Anwendungs-Images, Manifeste und Integritätsprüfungen passend zu den Beispielen

## Lösung {#solution}

### Schritt 1: Docker-Container-Verwaltung {#step-1-docker-container-management}

Deklarieren Sie den Kandidaten über die öffentliche Fluent-API. Geben Sie ihm
einen eindeutigen Namen und eine Anwendungs-Integritätsprüfung, bevor Sie ihn
starten. Dieses Beispiel setzt voraus, dass das Image HTTP auf Port 3000
bereitstellt und Node.js mit `fetch`-Unterstützung enthält.

```typescript
import { $ } from '@xec-sh/core';

const candidate = $.docker().ephemeral('registry.example.com/myapp:1.2.3')
  .name('myapp-candidate')
  .autoRemove(false)
  .ports(['127.0.0.1:8081:3000'])
  .env({ NODE_ENV: 'production' })
  .command(['node', 'dist/index.js'])
  .healthcheck(
    'node -e "fetch(\'http://127.0.0.1:3000/health\').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"',
    { interval: '5s', timeout: '3s', retries: 3 }
  );

await candidate.start();
await candidate.waitForReady(60_000);
const status = await candidate.status();
if (!status.running || status.healthy !== true) throw new Error('Candidate is not ready');
console.log(status.containers);
```

Behalten Sie den aktiven Dienst bei, bis der Kandidat die Bereitschaftsprüfung
besteht und die deklarierte Traffic-Umschaltung erfolgreich ist. Verwenden Sie
`$.docker().container(name)`, um einen bestehenden Dienst über dieselbe
Lebenszyklus-Schnittstelle zu prüfen oder zu steuern.

### Schritt 2: Docker-Compose-Workflows {#step-2-docker-compose-workflows}

Eine Compose-Datei besitzt ihre Dienstabhängigkeiten, Volumes und
Integritätsprüfungen. Wählen Sie für Build, Start, Befehlsausführung und Logs
durchgängig denselben Projektnamen.

```typescript
import { $, retry } from '@xec-sh/core';

const compose = $.docker().compose('compose.yaml').withProject('myproject');
await compose.build();
await compose.up();
await retry(() => compose.exec('database', 'pg_isready -U postgres'), {
  maxRetries: 15,
  initialDelay: 1000,
  maxDelay: 1000,
  isRetryable: result => result.exitCode === 1 || result.exitCode === 2,
});
await compose.exec('app', 'npm run migrate');
await compose.exec('app', 'curl --fail --silent --show-error --max-time 5 http://localhost:3000/health');
console.log(await compose.ps());
```

Der Bereitschaftsbefehl testet den Dienst selbst. Ein Name, der in `compose ps`
erscheint, beweist weder Bereitschaft noch die deployte Anwendungsversion.
Geben Sie für ein Blue-Green-Deployment jeder Seite ein eigenes
Compose-Projekt, verifizieren Sie den Kandidaten und schalten Sie den Traffic
über den konfigurierten Router der Anwendung um.

### Schritt 3: Kubernetes-Deployments {#step-3-kubernetes-deployments}

Führen Sie Cluster-Operationen über die gemeinsame Befehls-Engine mit
explizitem Kontext und Namespace aus. `$.k8s()` bietet Pod-Ausführung,
Dateiübertragung, Logs und Port-Forwarding.

```typescript
import { $ } from '@xec-sh/core';

const cluster = ['--context', 'staging', '--namespace', 'myapp'];
await $.exec('kubectl', {
  args: [...cluster, 'apply', '-f', 'k8s/staging/'],
  shell: false,
  timeout: '2m',
});
await $.exec('kubectl', {
  args: [...cluster, 'rollout', 'status', 'deployment/myapp', '--timeout=120s'],
  shell: false,
  timeout: '130s',
});
const pods = await $.exec('kubectl', {
  args: [...cluster, 'get', 'pods', '-l', 'app=myapp', '-o', 'json'],
  shell: false,
}).json<{ items: { metadata: { name: string } }[] }>();
if (pods.items.length === 0) throw new Error('Deployment has no matching pods');
for (const pod of pods.items) {
  const target = $.k8s({ pod: pod.metadata.name, namespace: 'myapp', context: 'staging' });
  await target`node --version`;
}
```

Readiness- und Liveness-Probes gehören in das versionierte Manifest. Ein Rollout
muss außerdem die Akzeptanzprüfungen der Anwendung bestehen, bevor die
vorherige Version abgeschaltet wird.

### Schritt 4: Hybride Orchestrierung {#step-4-hybrid-orchestration}

Eine gemeinsame Probe kann auf lokalen Docker- und Kubernetes-Zielen arbeiten.
Behalten Sie die Zielkennung im Ergebnis bei, damit der Operator einen
fehlschlagenden Workload lokalisieren kann.

```typescript
import { $, parallel } from '@xec-sh/core';

const targets = [
  { name: 'local/myapp', exec: $.docker('myapp') },
  { name: 'staging/myapp-0', exec: $.k8s({ pod: 'myapp-0', namespace: 'myapp', context: 'staging' }) },
];
const result = await parallel(
  targets.map(target => target.exec`curl --fail --silent --show-error --max-time 5 http://localhost:3000/health`.nothrow()),
  { maxConcurrent: 2 }
);
for (const [index, observation] of result.results.entries()) {
  console.log(targets[index]?.name, observation instanceof Error ? observation.message : observation.exitCode);
}
if (result.failed.length) throw new AggregateError(result.failed, 'Workload checks failed');
```

Verwenden Sie Xec-Tasks für den umgebenden Build-Graphen und Deployment-Hooks
für anwendungsspezifische Aktivierung und Rollbacks:
[Tasks](../../configuration/tasks/overview.md),
[Deployment-Operationen](../../ops/deploy.md).

### Schritt 5: Container-Registry-Verwaltung {#step-5-container-registry-management}

Übergeben Sie bereichsbezogene Registry-Zugangsdaten über die Standardeingabe.
Verifizieren Sie das Image vor der Veröffentlichung und bewahren Sie seinen
Digest zusammen mit dem Release-Datensatz auf.

```typescript
import { $, registerSecret } from '@xec-sh/core';
import { SecretManager } from '@xec-sh/ops';

const registry = 'registry.example.com';
const image = `${registry}/myapp:1.2.3`;
const secrets = new SecretManager({ type: 'env' });
const token = await secrets.getRequired('registry-token');
if (!registerSecret(token)) throw new Error('Registry token is too short to register');
await $.exec('docker', {
  args: ['login', registry, '--username', 'automation', '--password-stdin'],
  shell: false,
  stdin: token,
});
await $.docker().build('.', image).execute();
await $`trivy image --exit-code 1 --severity CRITICAL ${image}`;
await $.docker().run`push ${image}`;
console.log(await $.docker().run`image inspect ${image} --format '{{json .RepoDigests}}'`.text());
```

Konfigurieren Sie die Registry-Aufbewahrung anhand aktiver und
Rollback-Referenzen. Das Ausmustern von Images ist ein vom Veröffentlichen eines
neuen Images getrennter Vorgang.

## Bewährte Praktiken {#best-practices}

- Pinnen Sie Image-Versionen und protokollieren Sie Registry-Digests.
- Deklarieren Sie Ressourcenlimits und Bereitschaftsprüfungen für jeden Workload.
- Binden Sie lokale Test-Ports an Loopback, wenn kein externer Zugriff nötig ist.
- Halten Sie Kubernetes-Kontext und Namespace explizit.
- Bewahren Sie das vorherige Release auf, bis die Abnahme abgeschlossen ist.
- Prüfen Sie Befehlsfehler und Teilergebnisse, bevor Sie Mutationen erneut versuchen.

## Häufige Fallstricke {#common-pitfalls}

Der Zustand `unhealthy` enthält den Text `healthy`. Vergleichen Sie strukturierte
Statuswerte exakt oder nutzen Sie `status()` und `waitForReady()` des
Fluent-Dienstes. Trennen Sie die Anwendungsbereitschaft von der reinen
Prozessexistenz.

## Fehlerbehebung {#troubleshooting}

### Problem: Container startet nicht {#issue-container-fails-to-start}

```typescript
import { $ } from '@xec-sh/core';

const container = $.docker().container('myapp-candidate');
console.log(await container.logs({ tail: 50 }));
console.log(await container.status());
```

### Problem: Pod hängt im Status Pending fest {#issue-pod-stuck-in-pending}

```bash
kubectl --context staging -n myapp describe pod myapp-0
kubectl --context staging -n myapp get events --sort-by=.lastTimestamp
kubectl --context staging -n myapp get pvc
```

### Problem: Fehler beim Image-Pull {#issue-image-pull-errors}

```typescript
import { $ } from '@xec-sh/core';

const image = 'registry.example.com/myapp:1.2.3';
await $.docker().pull(image);
await $`kubectl --context staging -n myapp describe pod myapp-0`;
```

Prüfen Sie die Pod-Ereignisse und die konfigurierte Image-Pull-Secret-Referenz.
Halten Sie Inhalte von Zugangsdaten aus der Diagnoseausgabe heraus.

### Problem: Service Discovery schlägt fehl {#issue-service-discovery-failing}

```bash
kubectl --context staging -n myapp get services
kubectl --context staging -n myapp get endpointslices
kubectl --context staging -n myapp get networkpolicies
```

## Verwandte Anleitungen {#related-guides}

- [Serververwaltung](./server-management.md)
- [Umgebungsübergreifendes Arbeiten](./multi-environment.md)
- [Fehlerbehandlung](../advanced/error-handling.md)
