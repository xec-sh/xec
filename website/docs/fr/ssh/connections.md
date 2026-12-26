---
title: "Connexions et défaillances"
description: "Maîtrisez les baux de connexion SSH, l'annulation et les résultats distants sans rejouer d'opérations incertaines."
slug: "/fr/docs/ssh/connections"
locale: "fr"
canonicalId: "ssh/connections"
canonicalSha256: "95d4e8940bfb879f"
---

# Connexions et défaillances {#connections-and-failures}

Une connexion réussie établit un transport authentifié. Elle ne rend pas les commandes suivantes transactionnelles. Distinguez l'échec de connexion, l'échec distant explicite et une réponse qui n'a jamais été reçue.

## Propriété des connexions {#connection-ownership}

Chaque `SSHClient` possède un transport unique. Les appels concurrents à `connect` et le remplacement d'une connexion active sont rejetés. Appelez `dispose()` une fois terminé ; cela lance une fermeture locale gracieuse accompagnée d'un nettoyage forcé borné. La libération ne prouve pas qu'un processus distant s'est arrêté.

Utilisez un pool lorsque des opérations indépendantes doivent réutiliser des connexions authentifiées :

```typescript
import { SSHConnectionPool } from '@xec-sh/ssh';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const pool = new SSHConnectionPool({ maxConnections: 4 });
try {
  const lease = await pool.acquire({
    host: 'build.example.net',
    username: 'builder',
    agent,
    hostKeyChecking: 'strict',
  }, { signal: AbortSignal.timeout(10_000) });
  try {
    const result = await lease.client.exec('uname -s');
    if (result.code !== 0) throw new Error('Remote inspection failed');
    process.stdout.write(result.stdout);
  } catch (error) {
    lease.markFailed();
    throw error;
  } finally {
    lease.release();
  }
} finally {
  await pool.dispose();
}
```

Un bail dispose d'une méthode `release()` idempotente : l'appeler deux fois ne peut pas libérer la propriété d'un autre emprunteur. La capacité inclut les connexions en cours d'établissement. Le retrait attend la fin des emprunteurs actifs ; le nettoyage pour inactivité n'interrompt pas leur travail. Lorsque toute la capacité est active ou réservée et qu'aucune connexion correspondante ne peut être réutilisée, `acquire` rejette avec `ENOBUFS` ; il n'évince pas de baux actifs et n'attend pas dans une file d'attente globale non bornée. Un appel explicite à `pool.dispose()` met fin aux connexions et tunnels restants du pool : attendez donc la fin des opérations actives avant de le libérer.

L'identité du pool couvre l'authentification et la politique de confiance, y compris l'identité des fonctions de rappel, les algorithmes et les octets de clé privée. La rotation d'un fichier de clé ne permet donc pas d'emprunter une connexion authentifiée avec son ancien contenu. Les sockets fournis sont exclusifs. Avant qu'une connexion mise en cache ne soit à nouveau prêtée, le pool revérifie la politique de confiance d'hôte en vigueur. Les opérations actives existantes ne sont pas révoquées rétroactivement.

## Échéances et annulation {#deadlines-and-cancellation}

| Limite | Contrôle | Signification |
| --- | --- | --- |
| Connexion et vérification d'hôte | `readyTimeout`, `signal` de connexion | Borner l'établissement et l'attente d'un vérificateur |
| Commande en file d'attente ou en cours | `exec(..., { signal })` | Annuler l'admission ou le canal détenu |
| Acquittement de requête de commande | `channelOpenTimeoutMs` | Borner l'acceptation de la requête par le serveur |
| Requête de shell, sous-système ou transfert | `timeoutMs`, `signal` | Borner l'ouverture et régler sans danger les réponses tardives |
| Activité SFTP | `operationTimeoutMs` | Borner l'inactivité ; toute progression renouvelle l'échéance |
| Admission SFTP | `maxPendingRequests` | Borner les requêtes et flux en attente |

Une échéance d'acquittement n'est pas un délai d'exécution de commande. Utilisez un `AbortSignal` avec l'échéance de commande souhaitée. L'annulation avant l'envoi de la commande signale `ABORT_ERR`. Après l'envoi, la perte de la preuve de complétion signale `SSHOutcomeUnknownError`. Fermer le canal local ne peut pas établir qu'une écriture ou un processus distant a été annulé.

## Gérer les résultats explicitement {#handle-outcomes-explicitly}

```typescript
import { SSHClient, SSHOutcomeUnknownError, SSHOutputLimitError } from '@xec-sh/ssh';

async function inspectHost(ssh: SSHClient): Promise<string> {
  try {
    const result = await ssh.exec('uname -s', {
      signal: AbortSignal.timeout(10_000),
      maxBuffer: 64 * 1024,
    });
    if (result.code !== 0) throw new Error('Remote inspection failed');
    return result.stdout;
  } catch (error) {
    if (error instanceof SSHOutcomeUnknownError || error instanceof SSHOutputLimitError) {
      // Reconcile the operation with its application before deciding to retry.
      console.error('Remote completion is unconfirmed', { code: error.code });
    }
    throw error;
  }
}
```

`SSHError.code` est lisible par machine. `SSHOutcomeUnknownError` porte `outcome: 'unknown'` et préserve sa cause. `SSHOutputLimitError` porte également un résultat inconnu, le flux et la limite d'octets, ainsi que des sorties partielles bornées stdout/stderr. Traitez la sortie partielle comme des données applicatives : elle peut contenir des secrets et n'a pas sa place dans des diagnostics non restreints.

Le pool peut réessayer les échecs d'établissement de connexion `ECONNRESET` et `EPIPE`. Sa valeur par défaut est de trois tentatives supplémentaires avec un délai d'une seconde ; utilisez `autoReconnect`, `maxReconnectAttempts` et `reconnectDelay` pour les configurer. Il ne rejoue jamais une commande déjà envoyée. Le rejet d'authentification, le rejet de clé d'hôte et l'annulation ne sont pas des défaillances transitoires d'autorité à réessayer automatiquement.

## Limites de ressources {#resource-limits}

Par défaut, un client admet huit canaux de commande concurrents et au plus 256 requêtes en attente. Ces limites d'admission de commandes sont fixes dans cette version ; d'autres types de canaux consomment également la capacité de session du serveur. La rétention des sorties de commande est par défaut de 10 MiB par flux. L'échéance d'ouverture de requête est par défaut de 15 secondes ; l'inactivité SFTP est par défaut de 30 secondes, avec au plus 256 requêtes et flux en attente par sous-système. Utilisez le streaming avec rétention désactivée pour les sorties volumineuses, et préservez la contre-pression en aval.

Les valeurs par défaut du pool sont de dix connexions, cinq minutes de durée de vie en inactivité et une heure de durée de vie maximale. Ce sont des politiques d'admission et de réutilisation, pas des échéances de processus distants. Une durée de vie nulle désactive cette expiration spécifique ; elle ne désactive pas les limites de capacité.

## Voir aussi {#see-also}

- [Confiance et cryptographie](./security.md)
- [Canaux et fichiers](./channels-and-files.md)
- [Gestion des erreurs Core](../core/execution-engine/features/error-handling.md)
- [Fiabilité de la cible SSH](../targets/ssh/reliability.md)
