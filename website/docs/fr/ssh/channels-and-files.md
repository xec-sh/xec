---
title: "Canaux et fichiers"
description: "Utiliser des PTY typés, des flux SFTP et le transfert de ports avec une propriété explicite et un nettoyage borné."
slug: "/fr/docs/ssh/channels-and-files"
locale: "fr"
canonicalId: "ssh/channels-and-files"
canonicalSha256: "df41c98cd07f508a"
---

# Canaux et fichiers {#channels-and-files}

Les commandes, les terminaux interactifs, les transferts de fichiers et la redirection de ports partagent une même implémentation de connexion SSH. Maintenez la durée de vie de la ressource à l'intérieur de la fonction de rappel qui la possède, ou libérez explicitement le descripteur retourné.

## Canaux interactifs {#interactive-channels}

`withShell` possède un PTY pendant la durée de vie de la fonction de rappel. Attendez que le canal distant se
ferme avant de retourner. Le délai d'expiration de requête borne l'ouverture ; l'application
borne séparément l'utilisation du canal retourné :

```typescript
import { once } from 'node:events';
import { SSHClient } from '@xec-sh/ssh';

async function terminalProbe(ssh: SSHClient): Promise<void> {
  const signal = AbortSignal.timeout(10_000);
  await ssh.withShell(async channel => {
    channel.setWindow(40, 120, 0, 0);
    const closed = once(channel, 'close', { signal });
    channel.end('exit\n');
    await closed;
  }, { term: 'xterm-256color' }, { timeoutMs: 5_000, signal });
}
```

Utilisez `requestShell` lorsqu'un autre propriétaire a besoin du canal au-delà d'une fonction de rappel.
Le canal est un flux duplex typé doté d'opérations stdout, stderr, resize et signal.
L'envoi d'un signal demande une action distante ; il ne prouve ni la remise
ni la terminaison. Attachez les écouteurs d'erreur et de fin avant d'écrire. Un signal de requête interrompt
l'ouverture ; après passation, le propriétaire du canal doit gérer sa durée de vie continue. Dans
l'exemple, le même signal borne l'attente de fermeture, et `withShell` détruit
le canal lorsque la fonction de rappel se termine.

Pour un exemple complet de connexion et de clé épinglée pour une application terminal, voir
[SSH interactif](../targets/ssh/interactive-shell.md).

## Flux SFTP {#sftp-streams}

Utilisez la composition de flux Node afin que les erreurs de lecture, les erreurs d'écriture et la contre-pression atteignent
le même propriétaire :

```typescript
import { createWriteStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { SSHClient } from '@xec-sh/ssh';

async function download(ssh: SSHClient, destination: string): Promise<void> {
  await ssh.withSFTP(async sftp => {
    await pipeline(
      sftp.createReadStream('/srv/export/data.csv'),
      createWriteStream(destination, { flags: 'wx', mode: 0o600 }),
    );
  }, {
    signal: AbortSignal.timeout(60_000),
    operationTimeoutMs: 15_000,
    maxPendingRequests: 32,
  });
}
```

L'échéance borne la durée totale ; la limite d'inactivité SFTP borne les requêtes
bloquées. Une contre-pression normale en aval ne compte pas comme un blocage réseau.
Un téléchargement interrompu peut laisser un fichier local partiel. Pour la publication, écrivez
dans un fichier temporaire appartenant à l'application, vérifiez-le, puis effectuez
l'opération de validation prévue par l'application.

`requestSFTP` expose l'interface typée à rappel/flux lorsque la propriété par fonction de rappel
n'est pas pratique. L'appelant doit terminer ou détruire ce sous-système. La fermeture de session
règle les opérations en attente ; les rappels tardifs ne peuvent pas ressusciter la propriété.

Pour les petits fichiers, `sftp.readFile(path, options, callback)` collecte jusqu'à 64 Mio
par défaut. Son option `maxBytes` accepte des entiers de 0 à 1 Gio et est vérifiée
avant d'ouvrir le fichier ; un dépassement de limite fait échouer la lecture et ferme le descripteur
possédé. La limite s'applique aux octets reçus, et non à la taille de fichier annoncée par le serveur.
Utilisez des flux pour les fichiers plus volumineux. Le nombre de travailleurs de transfert et la taille des blocs sont bornés ;
une opération de descripteur échouée n'est pas silencieusement retentée sur le chemin.

## Transferts de commodité {#convenience-transfers}

```typescript
import { SSHClient } from '@xec-sh/ssh';

async function transferAssets(ssh: SSHClient): Promise<void> {
  await ssh.putFile('./dist/app.js', '/srv/assets/app.js');
  await ssh.getFile('./downloaded.log', '/srv/log/app.log');
  await ssh.putFiles([
    { local: './dist/index.html', remote: '/srv/assets/index.html' },
    { local: './dist/app.css', remote: '/srv/assets/app.css' },
  ], { concurrency: 2 });
}
```

`putFile` et `getFile` prennent tous deux le **chemin local en premier**. Pour contrôler
l'échéance d'un transfert individuel ou les limites d'admission SFTP, appelez-le dans
`withSFTP` et passez ce sous-système en troisième argument. Le quatrième argument
contient les options de transfert, et non les options du cycle de vie du sous-système. Les transferts
n'offrent ni transactions de déploiement, ni vérification de contenu, ni retour arrière. Un accusé de réception
d'écriture réussi ne constitue pas une garantie de durabilité pour le système de fichiers distant.
Utilisez l'extension fsync SFTP prise en charge lorsque le serveur et l'application l'exigent,
et inspectez son résultat réel.

Les méthodes de transfert de répertoires préservent les répertoires vides, ne traversent pas les liens symboliques
ni les fichiers spéciaux, et rejettent les noms d'entrées distantes dangereux avant de joindre les chemins.
Le parcours utilise par défaut une profondeur maximale de 64 et 10 000 entrées, en comptant aussi les entrées
filtrées ; configurez ces limites via les options de répertoire. Les téléchargements préparent chaque
fichier de manière privée avant remplacement, rejettent les destinations de liens symboliques existantes et
vérifient les identités de répertoires observées. La destination doit être détenue exclusivement
par l'appelant pendant l'opération. Les API de système de fichiers portables ne rendent pas cela
sûr face au remplacement concurrent arbitraire d'un ancêtre par un autre écrivain local ;
le répertoire entier ne constitue pas une transaction atomique.
`mkdir` utilise SFTP ; il ne construit pas de commande shell en solution de repli.

## Redirection de ports {#forwarding}

| API | Propriété |
| --- | --- |
| `forwardOut` | Un canal TCP sortant, détenu par son appelant |
| `forwardOutStreamLocal` | Un canal socket Unix sortant |
| `forwardIn` / `forwardInStreamLocal` | Un écouteur distant acquitté avec `dispose()` et `closed` |
| `SSHConnectionPool.tunnel` | Un écouteur local et son bail de connexion |
| `SSHConnectionPool.reverseTunnel` | Une connexion dédiée et la propriété de l'écouteur distant |

Les deux méthodes StreamLocal nécessitent un pair compatible OpenSSH. Avec la vérification de fournisseur
par défaut, le pair doit annoncer OpenSSH 5 ou ultérieur. Le pair doit également
prendre en charge la redirection de socket Unix et l'autoriser dans sa configuration serveur.

Privilégiez l'[API de tunneling liée à la cible de Core](../targets/ssh/tunneling.md) pour
l'automatisation de commandes. Les méthodes directes de redirection d'un pool nécessitent une
configuration de connexion explicite.

Les requêtes d'écouteur distant n'ont pas d'ID de requête applicatif dans la FIFO de réponse SSH.
La perte d'un accusé de réception d'allocation invalide cette connexion et
signale un résultat inconnu ; elle ne doit pas émettre silencieusement une seconde allocation.
La fermeture d'un écouteur distant attend l'accusé de réception de dissociation. Une dissociation refusée ou expirée
conserve la propriété en vue d'une réconciliation ou d'une nouvelle tentative délibérée.

## Voir aussi {#see-also}

- [Connexions et défaillances](./connections.md)
- [Confiance et cryptographie](./security.md)
- [Opérations sur les fichiers dans Core](../core/execution-engine/features/file-operations.md)
