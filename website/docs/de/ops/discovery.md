---
sidebar_position: 6
sidebar_label: "Erkennung"
title: "Infrastruktur-Erkennung"
description: "Begrenzte asynchrone Erkennung von Docker-Containern, Kubernetes-Pods und TCP-Zielen"
slug: "/de/docs/ops/discovery"
locale: "de"
canonicalId: "ops/discovery"
canonicalSha256: "c6dcf5c0891e3233"
---

# Infrastruktur-Erkennung {#infrastructure-discovery}

`Discovery` liest konfigurierte Quellen aus und gibt typisierte Zielbeschreibungen zurück. Es führt lokale Docker- und kubectl-Befehle über die gemeinsame Xec-Execution-Engine mit wörtlichen Argumentvektoren aus. Es stellt keine Ressourcen bereit und wählt Ziele nicht automatisch für spätere Befehle aus.

## Verwendung {#usage}

```typescript
import { Discovery } from '@xec-sh/ops';

const targets = await Discovery.create()
  .docker({ label: 'env=prod', status: 'running' })
  .kubernetes({ namespace: 'production', label: 'app=web', context: 'production' })
  .scan({ timeout: 30_000 });
console.log(targets);
```

## Quellen {#sources}

### Docker {#docker}

Optionen sind `label`, `name`, `status` (`running`, `exited` oder `all`) und `network`. Sie werden zu einzelnen Docker-Filterargumenten. Die Abfrage von beendeten oder allen Containern schließt gestoppte Container in die Suche ein.

```typescript
import { Discovery } from '@xec-sh/ops';

const containers = await Discovery.create()
  .docker({ status: 'exited', label: 'managed-by=xec' })
  .scan();
console.log(containers.map(target => target.container));
```

### Kubernetes {#kubernetes}

Optionen sind `namespace`, `label`, `fieldSelector` und `context`. Discovery parst die Pod-Listen-Antwort und bewahrt Namespace, Pod-Identität, Labels, Phase, Node und Containernamen. Eine fehlerhaft formatierte Antwort ist ein Fehler, kein leerer Cluster.

```typescript
import { Discovery } from '@xec-sh/ops';

const pods = await Discovery.create().kubernetes({
  namespace: 'production', context: 'prod-cluster',
  label: 'app=api', fieldSelector: 'status.phase=Running',
}).scan();
console.log(pods);
```

### SSH {#ssh}

`ssh({ hosts, port, timeout })` prüft die TCP-Konnektivität zu jedem explizit angegebenen Host. Der Standardport ist 22 und das Zeitlimit pro Host beträgt zwei Sekunden. Es expandiert keine CIDR-Bereiche, führt keinen SSH-Handshake durch, authentifiziert nicht und verifiziert keinen Host-Schlüssel. Eine erfolgreiche Erkennung beweist daher nicht, dass ein SSH-Befehl autorisiert sein wird.

```typescript
import { Discovery } from '@xec-sh/ops';

const hosts = await Discovery.create()
  .ssh({ hosts: ['10.0.1.1', '10.0.1.2'], port: 22, timeout: 2000 })
  .scan({ timeout: 10_000 });
console.log(hosts);
```

### Benutzerdefiniert {#custom}

Eine benutzerdefinierte Quelle erhält das Abbruchsignal der Operation und gibt `DiscoveredTarget[]` zurück. Sie muss ihre Arbeit und Bereinigung abschließen, bevor sie zurückkehrt.

```typescript
import { Discovery, type DiscoveredTarget } from '@xec-sh/ops';

const discovery = Discovery.create().custom('inventory', async signal => {
  const response = await fetch('https://inventory.example.com/targets', { signal });
  if (!response.ok) { await response.body?.cancel(); throw new Error(`Inventory HTTP ${response.status}`); }
  const records = await response.json() as Array<{ id: string; host: string }>;
  return records.map((record): DiscoveredTarget => ({ id: record.id, type: 'custom', host: record.host }));
});
console.log(await discovery.scan());
```

## Gruppierte Ergebnisse {#grouped-results}

```typescript
import { Discovery } from '@xec-sh/ops';

const grouped = await Discovery.create().docker({ status: 'running' }).scanGrouped();
console.log(grouped.docker ?? []);
```

## Abbruch und Fehler {#cancellation-and-failures}

`scan` und `scanGrouped` akzeptieren `timeout` (Standard 30 Sekunden), `signal`, `env` und `cwd`. Über die Umgebung kann eine bestimmte Werkzeug-Installation ausgewählt werden; das Kubernetes-Feld `context` wählt den Cluster explizit aus. Befehle und Sockets schließen ab, bevor die Operation zurückkehrt.

Quellen laufen nebenläufig. Schlägt eine Quelle fehl, wartet Discovery auf alle gestarteten Quellen und weist das Promise zurück; prüfen Sie die Ursachen des Fehlers. Ein leeres erfolgreiches Ergebnis bedeutet, dass die abgefragten Quellen keine passenden Ziele zurückgegeben haben. Fehlende Binärdateien, Berechtigungsfehler, Exit-Codes ungleich null oder fehlerhaftes JSON werden nicht mehr verborgen. Benutzerdefinierte Quellen müssen mit dem übergebenen Signal kooperieren.

## Zielstruktur {#target-structure}

Jedes Ziel enthält `id` und `type` (`docker`, `kubernetes`, `ssh` oder `custom`). Je nach Quelle kann es außerdem `host`, `port`, `container`, `pod`, `namespace`, `labels` und `meta` enthalten. Protokollwerte einschließlich Labels werden exakt beibehalten; Fehler und Diagnoseereignisse werden separat bereinigt.
