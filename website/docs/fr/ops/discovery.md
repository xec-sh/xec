---
sidebar_position: 6
sidebar_label: "Découverte"
title: "Découverte d'infrastructure"
description: "Découverte asynchrone bornée de conteneurs Docker, de pods Kubernetes et de cibles TCP"
slug: "/fr/docs/ops/discovery"
locale: "fr"
canonicalId: "ops/discovery"
canonicalSha256: "c6dcf5c0891e3233"
---

# Découverte d'infrastructure {#infrastructure-discovery}

`Discovery` lit les sources configurées et renvoie des descriptions de cibles typées. Il exécute des commandes locales Docker et kubectl via le moteur d'exécution commun de Xec, à l'aide de vecteurs d'arguments littéraux. Il ne déploie pas de ressources et ne sélectionne pas automatiquement les cibles pour les commandes ultérieures.

## Utilisation {#usage}

```typescript
import { Discovery } from '@xec-sh/ops';

const targets = await Discovery.create()
  .docker({ label: 'env=prod', status: 'running' })
  .kubernetes({ namespace: 'production', label: 'app=web', context: 'production' })
  .scan({ timeout: 30_000 });
console.log(targets);
```

## Sources {#sources}

### Docker {#docker}

Les options sont `label`, `name`, `status` (`running`, `exited` ou `all`) et `network`. Elles deviennent des arguments de filtre Docker distincts. Demander les conteneurs arrêtés ou tous les conteneurs inclut les conteneurs arrêtés dans la requête.

```typescript
import { Discovery } from '@xec-sh/ops';

const containers = await Discovery.create()
  .docker({ status: 'exited', label: 'managed-by=xec' })
  .scan();
console.log(containers.map(target => target.container));
```

### Kubernetes {#kubernetes}

Les options sont `namespace`, `label`, `fieldSelector` et `context`. Discovery analyse la réponse de la liste des pods et préserve l'espace de noms, l'identité du pod, les étiquettes, la phase, le nœud et les noms de conteneurs. Une réponse mal formée constitue un échec, et non un cluster vide.

```typescript
import { Discovery } from '@xec-sh/ops';

const pods = await Discovery.create().kubernetes({
  namespace: 'production', context: 'prod-cluster',
  label: 'app=api', fieldSelector: 'status.phase=Running',
}).scan();
console.log(pods);
```

### SSH {#ssh}

`ssh({ hosts, port, timeout })` sonde la connectivité TCP vers chaque hôte explicite. Le port par défaut est 22 et le délai maximal par hôte est de deux secondes. Il ne développe pas les plages CIDR, n'effectue pas de poignée de main SSH, ne s'authentifie pas et ne vérifie pas la clé d'hôte. Une découverte réussie ne prouve donc pas qu'une commande SSH sera autorisée.

```typescript
import { Discovery } from '@xec-sh/ops';

const hosts = await Discovery.create()
  .ssh({ hosts: ['10.0.1.1', '10.0.1.2'], port: 22, timeout: 2000 })
  .scan({ timeout: 10_000 });
console.log(hosts);
```

### Personnalisée {#custom}

Une source personnalisée reçoit le signal d'annulation de l'opération et renvoie `DiscoveredTarget[]`. Elle doit terminer son travail et son nettoyage avant de rendre la main.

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

## Résultats groupés {#grouped-results}

```typescript
import { Discovery } from '@xec-sh/ops';

const grouped = await Discovery.create().docker({ status: 'running' }).scanGrouped();
console.log(grouped.docker ?? []);
```

## Annulation et échecs {#cancellation-and-failures}

`scan` et `scanGrouped` acceptent `timeout` (30 secondes par défaut), `signal`, `env` et `cwd`. L'environnement peut sélectionner une installation d'outil particulière ; le paramètre Kubernetes `context` sélectionne explicitement le cluster. Les commandes et les sockets se terminent avant le retour de l'opération.

Les sources s'exécutent de manière concurrente. Si une source échoue, la découverte attend toutes les sources démarrées puis rejette ; inspectez les causes de l'erreur. Un résultat réussi vide signifie que les sources interrogées n'ont renvoyé aucune cible correspondante. Cela ne masque plus les binaires manquants, les erreurs de permission, les codes de sortie non nuls ou le JSON mal formé. Les sources personnalisées doivent coopérer avec le signal fourni.

## Structure des cibles {#target-structure}

Chaque cible contient `id` et `type` (`docker`, `kubernetes`, `ssh` ou `custom`). Selon la source, elle peut également contenir `host`, `port`, `container`, `pod`, `namespace`, `labels` et `meta`. Les valeurs de protocole sont préservées exactement, y compris les étiquettes ; les erreurs et les événements de diagnostic sont assainis séparément.
