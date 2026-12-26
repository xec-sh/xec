---
sidebar_position: 3
title: "Configuration des connexions SSH"
description: "Mise en pool de connexions, délais d'expiration et configuration SSH à l'échelle de l'adaptateur"
slug: "/fr/docs/targets/ssh/connection-config"
locale: "fr"
canonicalId: "targets/ssh/connection-config"
canonicalSha256: "b7b5df76bd0e91da"
---

# Configuration des connexions SSH {#ssh-connection-configuration}

## Vue d'ensemble {#overview}

Deux niveaux de configuration distincts existent. Les options par commande (`host`, `username`, `privateKey`, `hostKeyChecking`, ...) sont couvertes dans [Authentification](./authentication.md) et s'appliquent à chaque appel `$.ssh({...})`. Cette page couvre l'autre niveau : les paramètres à l'échelle de l'adaptateur — dimensionnement du pool de connexions, concurrence SFTP, valeurs par défaut pour sudo — qui s'appliquent à chaque connexion SSH établie par le processus et sont configurés une seule fois, et non par appel.

## Mise en pool des connexions {#connection-pooling}

La mise en pool est activée par défaut. Les appels vers le même hôte via le même contexte `$.ssh(...)` réutilisent une connexion sous-jacente unique :

```typescript
const web = $.ssh('deploy@web-1');
await web`uptime`;   // opens a connection
await web`df -h`;    // reuses it
```

Les connexions sont mises en pool par nom d'utilisateur, hôte, port, **et** une empreinte des identifiants (clé/phrase secrète/mot de passe, hachée — jamais stockée ni journalisée en clair). Deux appels avec des identifiants différents pour le même `user@host` obtiennent des connexions distinctes plutôt que d'en partager une silencieusement.

### Valeurs par défaut du pool {#pool-defaults}

| Paramètre | Valeur par défaut | Signification |
|---|---|---|
| `enabled` | `true` | Mise en pool activée/désactivée |
| `maxConnections` | `10` | Plafond par instance d'adaptateur |
| `idleTimeout` | `300000` (5 min) | Les connexions inactives sont fermées après ce délai |
| `maxLifetime` | `3600000` (1 heure) | Les connexions inactives deviennent éligibles au recyclage après ce délai ; les baux actifs sont conservés |
| `keepAlive` | `true` | Envoyer un signal de maintien en vie à intervalle régulier |
| `keepAliveInterval` | `30000` (30s) | À quelle fréquence |
| `autoReconnect` | `true` | Reconnecter une connexion du pool trouvée morte lors de l'extraction |
| `maxReconnectAttempts` | `3` | Avant d'abandonner et d'ouvrir une nouvelle connexion |
| `reconnectDelay` | `1000` | Délai de base entre les tentatives de reconnexion (multiplié par le numéro de tentative) |

Le maintien en vie utilise des requêtes de transport SSH. Il n'exécute pas de commandes shell sur l'hôte distant.

### Application de la configuration à l'échelle de l'adaptateur {#applying-adapter-wide-configuration}

Il n'existe pas de configuration de pool par cible dans `.xec/config.yaml` — le résolveur de cibles de la CLI (`apps/xec/src/utils/command-base.ts`) ne transmet que `host`, `username`, `port`, `privateKey`, `password`, `passphrase`, `hostKeyChecking`, `knownHostsPath` et `env` depuis une cible configurée vers `$.ssh(...)`. Les paramètres de pool, SFTP et sudo sont configurés dans le code, une seule fois, pour l'ensemble du processus :

```typescript
import { configure } from '@xec-sh/core';

configure({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 20,
        idleTimeout: 600_000,
      },
      sftp: { enabled: true, concurrency: 10 },
      hostKeyChecking: 'strict',
      sudo: { enabled: false, method: 'stdin' },
    },
  },
});
```

`configure()` remplace l'instance `$` par défaut : appelez-la donc une seule fois au démarrage avant toute utilisation de `$.ssh(...)`. Pour disposer de plusieurs configurations indépendantes dans le même processus, construisez et enregistrez plutôt les adaptateurs directement :

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const highTraffic = new SSHAdapter({
  connectionPool: { enabled: true, maxConnections: 50, idleTimeout: 600_000 },
});
$.registerAdapter('ssh', highTraffic);
```

### Comportement du pool {#pool-behavior}

1. Une connexion extraite du pool est testée avec `.isConnected()` ; si elle est morte et que `autoReconnect` est activé, l'adaptateur retente la connexion (jusqu'à `maxReconnectAttempts`, avec un délai croissant à chaque tentative) avant de se rabattre sur l'ouverture d'une nouvelle connexion.
2. Un échec de connexion avant l'envoi de la commande peut être retenté. Une fois qu'une commande a pu atteindre le serveur, une réponse interrompue est signalée à l'appelant afin qu'il puisse réconcilier les effets avant de réessayer.
3. Un balayage en arrière-plan s'exécute toutes les 60 secondes, fermant les connexions inactives au-delà de `idleTimeout`, plus anciennes que `maxLifetime` ou détectées mortes — les connexions ayant une commande en cours ne sont jamais évincées en pleine utilisation.
4. Si le pool atteint `maxConnections` lorsqu'une nouvelle connexion est nécessaire, la connexion inactive la moins récemment utilisée est évincée pour libérer une place.

### Métriques {#metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ connectionPool: { enabled: true } });
$.registerAdapter('ssh', adapter);

await $.ssh('deploy@web-1')`uptime`;

const metrics = adapter.getConnectionPoolMetrics();
// { activeConnections, idleConnections, totalConnections, connectionsCreated,
//   connectionsDestroyed, connectionsFailed, reuseCount, averageIdleTime,
//   averageUseCount, lastCleanup }
```

## Délais d'expiration {#timeouts}

Il existe deux délais d'expiration indépendants :

- **Délai d'expiration d'exécution de commande** — durée maximale pendant laquelle une commande individuelle peut s'exécuter avant d'être arrêtée. Se définit par appel avec `.timeout(ms)` sur le contexte SSH, ou globalement via `configure({ defaultTimeout: 30_000 })` (30s est la valeur par défaut intégrée, partagée par tous les adaptateurs et non spécifique à SSH).

  ```typescript
  await $.ssh('deploy@web-1').timeout(300_000)`long-running-backup.sh`;
  ```

- **Délai d'expiration de connexion / poignée de main** — durée maximale pour établir la poignée de main TCP+SSH. Définissez `readyTimeout` sur la cible SSH ou utilisez `defaultConnectOptions` sur l'adaptateur pour une valeur par défaut partagée.

  ```typescript
  import { SSHAdapter } from '@xec-sh/core';

  const adapter = new SSHAdapter({ defaultConnectOptions: { readyTimeout: 30_000 } });
  $.registerAdapter('ssh', adapter);
  ```

Une commande qui expire retire sa connexion du pool (elle peut être en cours d'écriture sur un canal que l'appelant ne possède plus) plutôt que de la remettre en service pour réutilisation.

## Concurrence SFTP {#sftp-concurrency}

Le transfert de fichiers (`uploadFile`, `downloadFile`, `uploadDirectory`) utilise SFTP, qui peut être désactivé ou ajusté :

```typescript
import { SSHAdapter } from '@xec-sh/core';

const adapter = new SSHAdapter({ sftp: { enabled: true, concurrency: 5 } }); // 5 is the default
$.registerAdapter('ssh', adapter);
```

Avec `sftp.enabled: false`, `uploadFile`/`downloadFile`/`uploadDirectory` lèvent une `AdapterError` au lieu de se connecter.

## Dépannage {#troubleshooting}

| Symptôme | Cause probable | Quoi modifier |
|---|---|---|
| La connexion se bloque puis expire | Pare-feu ou mauvais port | `defaultConnectOptions.readyTimeout`, vérifiez le port |
| `HOST KEY VERIFICATION FAILED` | L'hôte a été reconstruit, ou quelque chose intercepte la connexion | Vérifiez la nouvelle empreinte via un canal de confiance, puis remplacez la clé épinglée |
| Pool épuisé / les commandes s'accumulent en file | `maxConnections` trop bas pour le parallélisme | Augmentez `connectionPool.maxConnections` |
| Chaque commande ouvre une nouvelle connexion | Mise en pool désactivée, paramètres de connexion distincts ou connexion défectueuse | Inspectez les paramètres du pool et gardez les options d'authentification et de point de terminaison stables |

## Documentation associée {#related-documentation}

- [Vue d'ensemble SSH](./overview.md) - principes fondamentaux et exécution de commandes
- [Authentification](./authentication.md) - options de connexion et d'authentification par commande
- [Tunnels](./tunneling.md) - redirection de ports sur une connexion mise en pool
- [Opérations par lots](./batch-operations.md) - exécution sur plusieurs hôtes simultanément
