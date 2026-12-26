---
title: "Agrégation des journaux"
description: "Inspecter et corréler les journaux via les cibles configurées dans Xec"
slug: "/fr/docs/recipes/maintenance/log-aggregation"
locale: "fr"
canonicalId: "recipes/maintenance/log-aggregation"
canonicalSha256: "4000ad360e6f2b9f"
source_files:
  - apps/xec/src/commands/logs.ts
  - packages/ops/src/config/target-resolver.ts
---

# Agrégation des journaux {#log-aggregation}

## Problème {#problem}

Un incident peut s'étendre à des fichiers locaux, des hôtes SSH, des conteneurs Docker et des pods Kubernetes. Les opérateurs ont besoin d'une sélection explicite des sources et d'horodatages exploitables sans reconstruire le système de journalisation de l'application dans un script de déploiement.

## Solution {#solution}

Utilisez la commande `logs` de Xec pour l'inspection. Un collecteur et un service de stockage configurés séparément gèrent la livraison durable, la rétention et les alertes. Consulter un flux ne prouve pas que chaque enregistrement a atteint le stockage durable.

## Exemple rapide {#quick-example}

```bash
xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps
xec logs containers.app --tail 100 --timestamps
xec logs pods.api --tail 100 --timestamps
```

## Recettes complètes d'agrégation des journaux {#complete-log-aggregation-recipes}

### Configuration {#configuration}

```yaml
version: '1.0'
targets:
  hosts:
    web-1:
      type: ssh
      host: web-1.example.com
      user: observer
    web-2:
      type: ssh
      host: web-2.example.com
      user: observer
  containers:
    app:
      type: docker
      container: app-container
  pods:
    api:
      type: kubernetes
      pod: api-server
      namespace: production
      context: production-cluster
tasks:
  follow-logs:
    command: xec run scripts/follow-logs.ts
  setup-logging:
    command: xec run scripts/setup-logging.ts
```

Provisionnez séparément les identifiants des cibles et les permissions de lecture. Les commandes de journaux Docker et Kubernetes s'exécutent sur le contrôleur disposant du client correspondant ; elles ne sont pas exécutées à l'intérieur du conteneur cible.

### Agrégation de journaux multi-sources {#multi-source-log-aggregation}

Pour une vue bornée d'un incident, utilisez un motif de cible entre guillemets :

```bash
xec logs 'hosts.web-*' /var/log/app.log --tail 100 --aggregate --prefix
```

L'agrégation trie les horodatages reconnus ; elle n'invente pas de synchronisation d'horloge. Les lignes sans horodatage reconnu restent associées à leur source. L'inspection multi-cibles préserve les sorties réussies et fait échouer la commande si l'une des sources sélectionnées échoue. Examinez les diagnostics de chaque source avant d'affirmer une couverture complète.

Pour un script strict, attendez (`await`) une commande par source déclarée. L'échec d'une seule cible rejette la commande :

```typescript
// scripts/collect-logs.ts
await $`xec logs hosts.web-1 /var/log/app.log --tail 100 --timestamps`;
await $`xec logs containers.app --tail 100 --timestamps`;
await $`xec logs pods.api --tail 100 --timestamps`;
```

Pour suivre ces mêmes sources, laissez le cycle de vie d'exécution partagé gérer les trois processus CLI :

```typescript
// scripts/follow-logs.ts
await $.parallel.all([
  $`xec logs hosts.web-1 /var/log/app.log --follow --prefix`,
  $`xec logs containers.app --follow --prefix`,
  $`xec logs pods.api --follow --prefix`
], { maxConcurrency: 3 });
```

### Mise en place d'une pile de journalisation centralisée {#setup-centralized-logging-stack}

Conservez une déclaration de déploiement validée dans l'application. Épinglez les images du collecteur et du stockage, restreignez les adresses d'écoute, configurez l'authentification et définissez-y les vérifications de santé ainsi que les volumes persistants. Xec démarre et vérifie cette déclaration :

```typescript
// scripts/setup-logging.ts
await $`docker compose -f observability/compose.yaml config --quiet`;
await $`docker compose -f observability/compose.yaml up -d --wait --wait-timeout 120`;
// This project-owned command sends a unique probe and verifies it in the store.
await $`npm run verify:log-delivery`;
```

`up --wait` vérifie les vérifications de santé déclarées des conteneurs. Seule la sonde de livraison de l'application peut établir l'ingestion de bout en bout ; aucune configuration ELK ou Loki n'est générée implicitement par Xec.

### Analyse des journaux et alertes {#log-analysis-and-alerting}

Pour un fichier NDJSON applicatif déjà capturé, validez chaque enregistrement avant de le compter. Cet exemple ne rapporte que des décomptes ; il ne transfère pas de messages de journaux potentiellement sensibles vers un autre service.

```typescript
// scripts/analyze-logs.ts
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

const file = args[0];
if (!file) throw new Error('Pass an application NDJSON log file');
const input = createReadStream(file, { encoding: 'utf8' });
const lines = createInterface({ input, crlfDelay: Infinity });
const counts = new Map<string, number>();
let records = 0;
try {
  for await (const line of lines) {
    if (!line.trim()) continue;
    const record: unknown = JSON.parse(line);
    if (!record || typeof record !== 'object' || !('level' in record) || typeof record.level !== 'string') {
      throw new Error(`Invalid structured record after ${records} accepted records`);
    }
    counts.set(record.level, (counts.get(record.level) ?? 0) + 1);
    records++;
  }
} finally {
  lines.close();
  input.destroy();
}
console.log(JSON.stringify({ records, counts: Object.fromEntries(counts) }));
```

Les seuils d'alerte, les identifiants de notification et la déduplication relèvent du système de supervision. Un fichier malformé fait échouer cette analyse au lieu de réduire silencieusement le nombre d'erreurs observé.

## Exemples d'utilisation {#usage-examples}

```bash
xec logs hosts.web-1 /var/log/app.log --grep ERROR --context 3
xec logs pods.api --previous --tail 100
xec follow-logs
xec run scripts/analyze-logs.ts .observations/app.ndjson
```

## Bonnes pratiques {#best-practices}

- Utilisez des enregistrements applicatifs structurés incluant source, horodatage et identifiant de corrélation.
- Distinguez l'horodatage de l'événement du moment de l'ingestion et consignez l'incertitude d'horloge.
- Conservez les politiques de rétention et de masquage dans le collecteur/stockage, et non dans des nettoyages shell ad hoc.
- Vérifiez la livraison à l'aide d'une sonde unique avant d'accepter un déploiement de journalisation.
- Bornez les requêtes d'incident et restreignez l'accès en lecture aux journaux.

## Dépannage {#troubleshooting}

### Volume élevé de journaux {#high-log-volume}

Inspectez la contre-pression du collecteur, le retard d'ingestion et l'utilisation du disque. Modifiez le niveau de journalisation de l'application via sa configuration prise en charge. Ne compressez ni ne supprimez de fichiers encore détenus par un processus actif en écriture.

```bash
docker compose -f observability/compose.yaml ps
docker compose -f observability/compose.yaml logs --tail 100
```

### Journaux manquants {#missing-logs}

Vérifiez d'abord une source nommée, puis le collecteur et enfin la requête de stockage. Une source en échec, un horodatage invalide et une requête réussie vide constituent des observations distinctes. Préservez cette distinction dans les rapports d'incident.

## Sujets connexes {#related-topics}

- [Vérifications de santé](health-checks.md)
- [Sauvegarde et restauration](backup-restore.md)
- [Intégration GitHub Actions](../integration/github-actions.md)
