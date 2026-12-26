---
title: "Mise en pool des connexions"
description: "Réutilisation bornée des connexions SSH, baux concurrents et récupération"
slug: "/fr/docs/core/execution-engine/features/connection-pooling"
locale: "fr"
canonicalId: "core/execution-engine/features/connection-pooling"
canonicalSha256: "1aab4f03ead03eef"
---

# Mise en pool des connexions {#connection-pooling}

L'authentification SSH est coûteuse. Réutilisez une connexion authentifiée pour les commandes qui partagent les mêmes identifiants et la même politique de confiance, tout en conservant séparément l'annulation et la durée de vie de chaque opération.

> Les contrats de propriété et de confiance stricte ci-dessous décrivent l'implémentation à venir dans la version 0.13. La version publiée 0.12 ne fournit pas le paquet autonome `@xec-sh/ssh` et ne revérifie pas `known_hosts` avant chaque emprunt dans le pool.

## Aperçu {#overview}

`@xec-sh/ssh` gère les connexions, l'admission bornée, les baux et les écouteurs de tunnels. L'adaptateur SSH de Core utilise ce pool pour l'exécution des commandes et les transferts de fichiers. Il gère l'échappement shell, `sudo` et les résultats d'exécution ; il ne maintient pas un second pool.

Un pool appartient à un seul adaptateur. La création d'un autre contexte cible sur le même moteur est peu coûteuse et peut réutiliser ce pool. Des moteurs différents ne partagent pas leurs connexions.

## Mise en pool des connexions SSH {#ssh-connection-pooling}

### Utilisation de base {#basic-usage}

```typescript
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from '@xec-sh/core';

const remote = $.ssh({
  host: 'server.example.com',
  username: 'deploy',
  privateKeyPath: join(homedir(), '.ssh', 'id_ed25519'),
  hostKeyChecking: 'strict',
});

try {
  await remote`uptime`;
  await remote`df -h`;
} finally {
  await $.dispose();
}
```

Approuvez d'abord la clé vérifiée du serveur dans le fichier `known_hosts` sélectionné. Une cible doit déclarer une méthode d'authentification ; la création d'un contexte ne déclenche pas d'authentification.

### Configuration du pool {#pool-configuration}

Configurez la gestion des connexions sur l'adaptateur plutôt que sur chaque cible :

```typescript
import { ExecutionEngine, createCallableEngine } from '@xec-sh/core';

const run = createCallableEngine(new ExecutionEngine({
  adapters: {
    ssh: {
      connectionPool: {
        enabled: true,
        maxConnections: 10,
        idleTimeout: 300_000,
        maxLifetime: 3_600_000,
        keepAlive: true,
        keepAliveInterval: 30_000,
        autoReconnect: true,
        maxReconnectAttempts: 3,
        reconnectDelay: 1_000,
      },
    },
  },
}));

try {
  // Use run.ssh(...) for this operation's remote work.
} finally {
  await run.dispose();
}
```

Voici les valeurs par défaut. Les durées sont exprimées en millisecondes. `maxConnections` doit être un entier positif et inclut les négociations (`handshakes`) en cours, les connexions actives et les connexions inactives. À pleine capacité, le pool peut retirer une connexion inactive ; il rejette l'admission avec `ENOBUFS` s'il ne reste que des connexions actives. Il n'interrompt pas une commande active pour libérer de la place et ne maintient pas une file d'attente illimitée.

`idleTimeout: 0` désactive l'éviction par inactivité. `maxLifetime: 0` désactive la rotation par ancienneté. Le nettoyage périodique s'exécute chaque minute et n'évince jamais un bail actif. Une connexion expirée se ferme lorsque son dernier bail est libéré. `enabled: false` crée une connexion distincte par opération et la ferme lors de la libération ; la limite de capacité s'applique toujours.

### Métriques du pool {#pool-metrics}

```typescript
import { $, SSHAdapter } from '@xec-sh/core';

const adapter = $.getAdapter('ssh') as SSHAdapter;
const metrics = adapter.getConnectionPoolMetrics();
console.log(metrics.activeConnections, metrics.idleConnections, metrics.reuseCount);
```

`activeConnections` compte les connexions ayant un ou plusieurs baux, plutôt que le nombre de commandes. `totalConnections` compte les entrées établies dans le pool ; les négociations en cours consomment de la capacité mais ne sont pas encore des entrées établies. L'instantané contient également `connectionsCreated`, `connectionsDestroyed`, `connectionsFailed`, `averageIdleTime`, `averageUseCount` et `lastCleanup`.

Libérez (`dispose`) le moteur propriétaire pour fermer toutes les ressources. Un contexte cible ne dispose pas d'opération distincte `disconnect`, `warmPool` ou `drainPool`.

## Événements du cycle de vie des connexions {#connection-lifecycle-events}

```typescript
import { $ } from '@xec-sh/core';

$.on('ssh:connect', ({ host, port }) => console.log('connected', host, port));
$.on('ssh:disconnect', ({ host, reason }) => console.log('disconnected', host, reason));
$.on('ssh:reconnect', ({ host, attempts }) => console.log('retrying handshake', host, attempts));
$.on('ssh:pool-metrics', ({ metrics }) => console.log(metrics));
$.on('ssh:pool-cleanup', ({ cleaned, remaining }) => console.log('cleanup', cleaned, remaining));
```

Un événement de reconnexion annonce la prochaine tentative de négociation ; il ne constitue pas un accusé de connexion réussie. Veillez à ce que les observateurs ne lèvent pas d'exception. Une défaillance d'un observateur d'admission libère cette admission et signale `SSH_OBSERVER_ERROR`. Les défaillances d'observation en arrière-plan sont signalées lors de la libération des ressources sans interrompre les tâches actives non liées.

### Vérifications d'intégrité {#health-checks}

Les paquets de maintien de connexion (`keepalives`) du protocole détectent les transports rompus. Avant de réutiliser une connexion active, le client vérifie sa clé d'hôte enregistrée par rapport au fichier `known_hosts` courant, à l'empreinte épinglée explicite ou au vérificateur. Une clé révoquée ou rejetée arrête l'admission sans reconnexion et retire la connexion une fois les baux existants terminés. Le travail distant actif n'est pas silencieusement interrompu par une modification ultérieure du fichier de confiance.

## Mise en pool multi-hôtes {#multi-host-pooling}

L'identité couvre la configuration effective de connexion : hôte, port, compte, matériel d'authentification, identité d'agent, algorithmes et politique de vérification. Les identifiants sont hachés dans la clé interne et ne sont pas exposés dans les métriques. Des mots de passe, octets de clé ou politiques de confiance différents ne peuvent pas partager une connexion. Un fichier de clé privée est lu avec une limite de taille à chaque acquisition ; ces mêmes octets sont utilisés à la fois pour l'identité et l'authentification, de sorte que la rotation du fichier modifie l'identité de connexion. Les signaux d'annulation appartiennent à une opération, et non à l'identité.

Les opérations concurrentes vers une même cible partagent sa connexion via des baux indépendants. Les cibles non liées acquièrent des connexions indépendamment dans la limite de capacité du pool.

## Optimisation des performances {#performance-optimization}

### Modèles de réutilisation des connexions {#connection-reuse-patterns}

Conservez un moteur actif pour une séquence d'opérations liées. Recréer le moteur pour chaque commande annule les gains sur le coût d'authentification. À l'inverse, limitez la portée du moteur à un propriétaire avec un nettoyage fiable dans un bloc `finally` ; ne laissez pas de sockets globaux ouverts après la fin d'une tâche.

Dimensionnez la capacité selon le nombre d'identités de connexion simultanées distinctes, et pas seulement selon le nombre de commandes. Une seule connexion SSH peut transporter plusieurs canaux de commande. Les limites de canaux du serveur SSH continuent toutefois de s'appliquer.

## Multiplexage des connexions {#connection-multiplexing}

Les canaux SSH multiplexent les commandes et les transferts sur les connexions mises en pool. Cela n'utilise pas les sockets `ControlMaster` d'OpenSSH. L'ancienne configuration `multiplexing` n'avait aucune implémentation à l'exécution ; la version 0.13 la supprime et rejette les valeurs fournies. Configurez `connectionPool` pour obtenir une véritable réutilisation des connexions.

## Gestion des erreurs {#error-handling}

`autoReconnect` ne réessaie qu'une négociation qui a échoué avec une erreur formelle `ECONNRESET` ou `EPIPE` avant qu'aucune commande n'ait été transmise. `maxReconnectAttempts` correspond au nombre de tentatives supplémentaires ; `3` autorise au plus quatre négociations. L'abandon, le rejet d'authentification et le rejet de clé d'hôte ne sont jamais réessayés.

Le pool ne rejoue jamais une commande déjà transmise. La perte d'un accusé de réception, l'annulation d'une commande en cours d'exécution ou l'atteinte de son délai d'expiration peuvent laisser l'état distant inconnu. Core signale `ExecutionOutcomeUnknownError` ; `.nothrow()` ne transforme pas cette incertitude en un résultat de commande terminé. Réconciliez les effets distants avant d'envisager une nouvelle tentative. Voir [Fiabilité SSH](/fr/docs/targets/ssh/reliability).

## Bonnes pratiques {#best-practices}

### À faire ✅ {#dos-}

- Déclarez explicitement l'authentification et la confiance vérifiée.
- Réutilisez un seul moteur propriétaire pour les opérations liées et attendez sa libération (`await`).
- Dimensionnez la capacité pour les identités concurrentes distinctes et les tunnels de longue durée.
- Utilisez les métriques et les résultats réels pour distinguer la pression sur les ressources d'une défaillance.

### À éviter ❌ {#donts-}

- Ne traitez pas un délai d'expiration ou une réponse perdue comme la preuve qu'une mutation distante a échoué.
- Ne désactivez pas la vérification d'hôte pour rendre une connexion du pool réutilisable.
- N'augmentez pas la capacité pour masquer des baux non libérés ou des descripteurs de tunnels non fermés.
- Ne quittez pas le processus avant que le moteur propriétaire n'ait terminé le nettoyage.

## Détails d'implémentation {#implementation-details}

- `packages/ssh/src/connection-pool.ts` : admission, baux, retrait et tunnels.
- `packages/ssh/src/connection-identity.ts` : identité effective d'authentification et de confiance.
- `packages/ssh/src/connection-pool-metrics.ts` : instantanés du pool.
- `packages/core/src/adapters/ssh/index.ts` : adaptation des commandes et des résultats.

## Voir aussi {#see-also}

- [Adaptateur SSH](/fr/docs/core/execution-engine/adapters/ssh-adapter)
- [Réutilisation des connexions](/fr/docs/core/execution-engine/performance/connection-reuse)
- [Tunnels SSH](/fr/docs/targets/ssh/tunneling)
- [Gestion des erreurs](/fr/docs/core/execution-engine/features/error-handling)
