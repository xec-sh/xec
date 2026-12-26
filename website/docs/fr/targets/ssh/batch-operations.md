---
sidebar_position: 5
title: "Opérations par lots SSH"
description: "Exécuter des commandes sur plusieurs hôtes SSH"
slug: "/fr/docs/targets/ssh/batch-operations"
locale: "fr"
canonicalId: "targets/ssh/batch-operations"
canonicalSha256: "5a3da9f5184f7339"
---

# Opérations par lots SSH {#ssh-batch-operations}

## Aperçu {#overview}

Il n'existe pas d'API dédiée « exécuter ceci sur N hôtes ». L'exécution multi-hôtes s'effectue simplement avec `Promise.all`/`Promise.allSettled` sur une liste de contextes `$.ssh(host)`, ou via `xec on` en CLI avec un motif de cible. (`$.batch()` existe mais n'a aucun rapport : elle parallélise un tableau de chaînes de commande ou d'objets `Command` sur une cible unique, et retourne directement une `Promise` plutôt que d'être appelable comme modèle étiqueté — `$.batch(hosts)\`cmd\`` ne fonctionne pas.)

## Exécuter sur chaque hôte {#running-on-every-host}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com', 'web3.example.com'];

// Fails fast: rejects as soon as any host fails
const uptimes = await Promise.all(
  hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.text())
);
uptimes.forEach((up, i) => console.log(`${hosts[i]}: ${up}`));
```

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

// Resilient: every host runs regardless of others failing
const settled = await Promise.allSettled(
  hosts.map(host => $.ssh(`deploy@${host}`)`systemctl status nginx`.text())
);

for (const [i, result] of settled.entries()) {
  if (result.status === 'fulfilled') {
    console.log(`${hosts[i]}: ${result.value}`);
  } else {
    console.error(`${hosts[i]} failed:`, result.reason.message);
  }
}
```

`.nothrow()` convient généralement mieux que `Promise.allSettled` lorsque vous souhaitez simplement obtenir le résultat de chaque hôte sans avoir à déballer une promesse rejetée :

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

const results = await Promise.all(hosts.map(host => $.ssh(`deploy@${host}`)`uptime`.nothrow()));
const failed = results.filter(r => !r.ok);
```

## Limiter la concurrence {#limiting-concurrency}

Exécuter `Promise.all` sur des centaines d'hôtes ouvre autant de connexions SSH simultanément. Découpez plutôt le travail par lots :

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

async function runWithConcurrency<T>(items: string[], limit: number, fn: (item: string) => Promise<T>): Promise<T[]> {
  const results: T[] = [];
  for (let i = 0; i < items.length; i += limit) {
    const chunk = items.slice(i, i + limit);
    results.push(...await Promise.all(chunk.map(fn)));
  }
  return results;
}

await runWithConcurrency(hosts, 5, host => $.ssh(`deploy@${host}`)`apt-get update`);
```

## Réessayer les hôtes en échec {#retrying-failed-hosts}

`$.ssh(target).retry({ maxRetries, initialDelay, maxDelay })` réessaie la commande d'un seul hôte en cas d'échec (voir [Vue d'ensemble SSH](./overview.md)). Utilisez les tentatives répétées pour des opérations dont les effets peuvent être rejoués sans danger. Ici, `command` est un script shell appartenant à l'application. Pour ne réessayer que les hôtes ayant échoué dans un lot, inspectez chaque résultat réglé.

```typescript
async function withHostRetry(hosts: string[], command: string, maxAttempts = 3) {
  let remaining = hosts;
  const succeeded: string[] = [];

  for (let attempt = 1; attempt <= maxAttempts && remaining.length > 0; attempt++) {
    const results = await Promise.allSettled(
      remaining.map(host => $.ssh(`deploy@${host}`)`sh -c ${command}`)
    );

    const stillFailing: string[] = [];
    results.forEach((r, i) => {
      if (r.status === 'fulfilled') succeeded.push(remaining[i]!);
      else stillFailing.push(remaining[i]!);
    });

    remaining = stillFailing;
    if (remaining.length > 0 && attempt < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }

  return { succeeded, failed: remaining };
}
```

## Exécution progressive / séquentielle {#rolling--sequential-execution}

Pour les modifications qui ne doivent pas atteindre tous les hôtes en même temps, exécutez-les dans l'ordre et arrêtez-vous au premier échec :

```typescript
const hosts = ['web1.example.com', 'web2.example.com'];

for (const host of hosts) {
  console.log(`Deploying to ${host}...`);
  await $.ssh(`deploy@${host}`)`
    cd /app &&
    git pull &&
    npm ci &&
    npm run build &&
    pm2 reload app
  `;
}
```

Enveloppez le corps de la boucle dans un bloc `try`/`catch` si les hôtes suivants doivent tout de même s'exécuter après l'échec de l'un d'eux.

## Depuis la CLI {#from-the-cli}

`xec on` exécute une commande sur un ou plusieurs hôtes configurés. Un motif de cible contenant `*` ou `{...}` est développé par rapport à `targets.hosts` de `.xec/config.yaml` :

```bash
xec on hosts.web-1 "uptime"
xec on "hosts.web-*" "systemctl status nginx" --parallel
xec on "hosts.*" --task deploy --parallel --max-concurrent 5 --fail-fast
```

`--parallel` exécute simultanément sur les hôtes correspondants (10 en parallèle maximum par défaut, configurable avec `--max-concurrent`) ; sans cette option, les hôtes s'exécutent un par un. `--fail-fast` arrête le lancement de nouveaux hôtes dès qu'un échec survient (les hôtes déjà en cours ne sont pas annulés). Les motifs de cible portent sur les noms d'hôtes — il n'existe pas de sélection par étiquette.

## Documentation connexe {#related-documentation}

- [Vue d'ensemble SSH](./overview.md) - `.retry()` et autres méthodes chaînées par commande
- [Configuration de connexion](./connection-config.md) - dimensionnement du pool lors d'une diffusion vers de nombreux hôtes
- [Authentification](./authentication.md) - identifiants par hôte
