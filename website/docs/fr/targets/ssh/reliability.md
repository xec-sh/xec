---
sidebar_position: 8
title: "Fiabilité et propriété SSH"
description: "Xec gère la politique de connexion, les opérations bornées et le signalement sans ambiguïté des échecs."
slug: "/fr/docs/targets/ssh/reliability"
locale: "fr"
canonicalId: "targets/ssh/reliability"
canonicalSha256: "bc489996c07a4235"
---

# Fiabilité et propriété SSH {#ssh-reliability-and-ownership}

Utilisez `@xec-sh/core` pour les opérations orientées cibles et `@xec-sh/ssh` lorsqu'une application a besoin de canaux interactifs ou du client SFTP complet. Les types publics, les adaptateurs d'authentification et les cycles de vie des opérations appartiennent à Xec. Les applications importent le paquet SSH possédé et ses contrats ; son protocole privé dérive de ssh2. Aucun exécutable SSH système ni type de transport séparé n'est requis. Cette page décrit l'API publiée 0.13.0.

## Commandes et issues incertaines {#commands-and-uncertain-outcomes}

Une commande réussie exige un code de sortie ou un signal ainsi que la livraison complète du canal. Un canal qui se ferme sans l'un ni l'autre échoue avec `EXECUTION_OUTCOME_UNKNOWN`, `kind: 'outcome-unknown'` et `recoverable: false`. Il en va de même lorsque la connexion ou l'accusé de réception est perdu après l'envoi de la commande. Ni l'adaptateur ni `.retry()` ne rejouent cette opération. Cela évite d'exécuter deux fois un déploiement ou une modification de base de données simplement parce que sa réponse a été perdue.

L'établissement de la connexion peut réessayer avant l'envoi. Un refus explicite d'ouverture de canal peut être réessayé dans un budget borné car la commande n'a pas démarré. Une fois que l'exécution a pu commencer, la reprise impose d'inspecter ses effets ou d'utiliser un identifiant d'opération applicatif et un reçu durable.

`SSHClient.exec` borne par défaut la sortie conservée à 10 Mio par flux. Configurez `maxBuffer`, ou utilisez `collectStdout: false` / `collectStderr: false` avec des consommateurs en streaming. La sortie UTF-8 est décodée après assemblage des paquets ; l'entrée `Buffer` conserve ses octets bruts. `AbortSignal` annule à la fois le travail en file d'attente et le travail en cours. Il ne certifie pas qu'un processus distant ou ses descendants se soient terminés.

## Transferts de fichiers gérés {#managed-file-transfers}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'storage.example.com', username: 'deploy', hostKeyChecking: 'strict' });
const controller = new AbortController();
await remote.downloadDirectory('/srv/assets', './assets', {
  signal: controller.signal,
  timeoutMs: 15_000,
  operationTimeoutMs: 30_000,
  maxPendingRequests: 64,
  concurrency: 4,
  validate: path => !path.endsWith('.tmp'),
});
```

Les mêmes options de requête s'appliquent à `uploadFile`, `downloadFile` et `uploadDirectory`. `timeoutMs` borne l'ouverture du sous-système ; `operationTimeoutMs` mesure l'inactivité des requêtes. La progression du transfert renouvelle l'échéance d'inactivité. L'annulation ou une requête bloquée ferme ce sous-système SFTP et règle toutes ses opérations en cours, sans fermer les canaux SSH non liés. Les flux respectent la contre-pression du consommateur ; un flux d'écriture ouvert et inactif n'expire pas simplement parce que l'appelant n'a pas encore fourni davantage de données.

Les valeurs par défaut sont de 15 secondes pour ouvrir un sous-système, 30 secondes sans progression de requête, et 256 requêtes ou flux en attente par sous-système. Une opération sur fichier conserve la connexion du pool jusqu'au nettoyage ; l'éviction du pool inactif ne peut pas l'interrompre. Un lot en échec cesse d'envoyer de nouveaux travaux et draine les travaux déjà envoyés avant de libérer son sous-système. Les transferts de répertoires de haut niveau rejettent sur les transferts incomplets au lieu de traiter silencieusement une copie partielle comme un succès.

Les écritures interrompues signalent une issue inconnue : des octets peuvent déjà exister à destination. Les transferts ne sont ni des remplacements atomiques, ni des instantanés, ni des transactions reprenables, ni une réplication inter-serveurs automatique. Vérifiez ou supprimez les destinations partielles selon la politique de l'application avant de réessayer. Les fichiers cachés et les répertoires vides sont inclus ; les liens symboliques et fichiers spéciaux ne sont pas copiés. Les noms de répertoires téléchargés contenant des séparateurs de chemin sont rejetés. L'appelant doit toujours choisir une destination locale de confiance : ces utilitaires ne constituent pas un bac à sable du système de fichiers et ne protègent pas un répertoire local modifié simultanément contre une substitution par lien symbolique.

## Connexions et écouteurs inverses {#connections-and-reverse-listeners}

`connectionPool.maxConnections` borne les connexions prêtes **et les handshakes en cours** (10 par défaut). Les commandes, transferts et tunnels locaux acquièrent un bail avant que la connexion puisse être évincée. À pleine capacité, Xec peut remplacer une connexion inactive ; si tous les emplacements sont occupés, la nouvelle opération échoue avec `ENOBUFS`. Annulez ou terminez des travaux, ou augmentez explicitement le budget. La désactivation de la réutilisation suit tout de même les connexions, applique le budget et les ferme après leur dernière opération. `dispose()` est terminal et annule les handshakes en attente ; créez un nouvel adaptateur pour un nouveau cycle de vie.

Les diagnostics du pool comptabilisent les connexions ayant des baux actifs comme actives et les connexions sans bail comme inactives. Les keepalives du protocole SSH vérifient la vivacité sans exécuter de commandes sur la cible. Les connexions inactives expirées et leur état de verrouillage par cible sont récupérés ; le nettoyage ne peut pas détacher une file de verrous active.

Un tunnel inverse possède une **connexion dédiée**, utilisant la même cible, les mêmes identifiants, la même vérification d'hôte et le même budget de connexions que les autres opérations. Cela isole les requêtes SSH globales incertaines des commandes et transferts. `reverseTunnel({ remotePort: 0, localPort: 3000, timeoutMs: 15_000, signal })` attend un port confirmé par le serveur. `timeoutMs` borne l'accusé de réception d'allocation après l'authentification ; le `readyTimeout` de la connexion borne l'authentification. L'annulation s'applique à l'établissement de la connexion et à l'allocation, pas à un tunnel déjà retourné ; fermez ce tunnel explicitement.

`SSHClient.forwardIn(address, port, onConnection, request)` et `forwardInStreamLocal(path, onConnection, request)` utilisent la même échéance par défaut de 15 secondes pour l'accusé de réception. Un refus explicite du serveur laisse la connexion bas niveau réutilisable. Une expiration, une déconnexion ou une annulation après l'envoi signale `SSH_OUTCOME_UNKNOWN` (converti en `EXECUTION_OUTCOME_UNKNOWN` par Core) et invalide cette connexion, car l'écouteur peut déjà exister à distance et les réponses globales SSH n'ont pas d'identifiants de requête. Une réponse tardive ne peut pas ranimer l'écouteur. Les appelants bas niveau partageant un client doivent tenir compte de cette défaillance à l'échelle de la connexion ; utilisez un client dédié pour les écouteurs inverses.

Un `close()` réussi attend l'accusé de réception de déliaison. Si la déliaison est refusée ou expire, le handle reste possédé et la fermeture peut être réessayée. `closed` se résout également lorsque le transport disparaît ; cela libère la **propriété locale**, et non la preuve d'un nettoyage distant immédiat lors d'une partition réseau. Ne répétez pas aveuglément une allocation dont l'issue est inconnue.

## Clients interactifs et avancés {#interactive-and-advanced-clients}

```typescript
import { SSHClient, type SFTPClient, type SSHChannel } from '@xec-sh/ssh';

const ssh = await new SSHClient().connect({
  host: 'storage.example.com', username: 'deploy',
  agent: process.env['SSH_AUTH_SOCK'], hostKeyChecking: 'strict',
});
try {
  ssh.connection?.once('close', () => console.error('SSH connection closed'));
  await ssh.withSFTP(async (sftp: SFTPClient) => {
    await new Promise<void>((resolve, reject) => sftp.stat('/srv/assets', error => error ? reject(error) : resolve()));
  }, { operationTimeoutMs: 10_000 });
  await ssh.withShell(async (channel: SSHChannel) => {
    channel.setWindow(40, 120, 0, 0);
    await new Promise<void>((resolve, reject) => {
      channel.once('close', () => resolve()); channel.once('error', reject);
      channel.end('exit\n');
    });
  }, { term: 'xterm-256color' });
} finally { ssh.dispose(); }
```

Le client fournit shell, exec, sous-système, redirection TCP et socket Unix, redirection inverse, flux/handles/métadonnées/extensions SFTP, authentification keyboard-interactive, épinglage de clés d'hôte et agents personnalisés. Importez `SSHAgent` pour implémenter un signataire matériel ou contrôlé par l'application ; Xec l'adapte à son transport. `connection` expose uniquement les événements du cycle de vie. Remplacez les appels directs au transport par `requestSubsystem`, `setNoDelay`, `denyNewSessions`, `requestSFTP`, les méthodes de redirection ou de commande. Libérez un client existant avant de le connecter à un autre hôte. Les appels directs à `SSHAdapter.tunnel` et `reverseTunnel` exigent un argument cible explicite ; utilisez `$.ssh(target).tunnel(...)` pour une liaison automatique à la cible. Exécuter une commande au préalable ne sélectionne plus de destination de redirection.

Utilisez `stat` pour distinguer un fichier absent d'une erreur de connexion. Le callback de compatibilité `exists` fournit également une erreur optionnelle comme second argument. Un booléen négatif seul ne peut pas établir qu'un fichier est absent.

## Un seul contrat de connexion {#one-connection-contract}

`$.ssh(...)`, les cibles `SSHAdapter` et `SSHClient.connect(...)` partagent le type `SSHConnectionConfig` de Xec. Les sockets d'agent et objets simples `SSHAgent`, les gestionnaires keyboard-interactive, les empreintes d'hôte explicites, les algorithmes et l'annulation du handshake ne nécessitent aucun import de bibliothèque de transport. Les valeurs par défaut de l'adaptateur définissent une politique commune ; les options définies sur la cible les remplacent.

```typescript
import { $ } from '@xec-sh/core';

const agent = process.env.SSH_AUTH_SOCK;
if (!agent) throw new Error('An SSH agent socket is required');

const host = $.ssh({
  host: 'build.example.net',
  username: 'builder',
  agent,
  expectedHostFingerprint: 'SHA256:replace-with-an-independently-verified-pin',
  readyTimeout: 10_000,
});
await host`uname -s`;
```

Les identités du pool couvrent la politique de connexion effective, y compris l'identité d'agent ou de callback et les contraintes d'algorithmes. Les fichiers de clés sont lus avant l'acquisition, de sorte que des octets de clé renouvelés ne peuvent pas emprunter la connexion précédente. Les sockets fournis restent exclusifs. Un emprunt annulé ne peut pas acquérir un socket déjà authentifié. Les délais d'expiration de commande annulent leur canal ; des échecs répétés retirent une connexion une fois que ses autres utilisateurs ont terminé. La confiance d'hôte actuelle est revalidée avant chaque réutilisation ; révoquer un agent ou une autorité n'arrête pas rétroactivement les opérations actives. Libérez ces sessions selon la politique de l'application.

## Transport possédé et artefacts de publication {#transport-patches-and-release-artifacts}

Le protocole et le cycle de vie bas niveau appartiennent à @xec-sh/ssh. Core délègue à ce paquet ; les correctifs de dépendances uniquement à la racine, l'empaquetage du transport et les copies spéciales avant publication sont supprimés. Consultez [la comparaison](../../ssh/comparison.md) pour la provenance des sources, les correctifs spécifiques et les changements de compatibilité intentionnels.

La porte de publication SSH installe les archives exactes de Core et SSH acceptées pour publication et vérifie leur API publique, leurs déclarations strictes et leur comportement face à un pair hostile. Dans un dépôt de développement, la même commande peut empaqueter une fois les builds existants. La préparation de publication fournit ses fichiers déjà empaquetés ; l'acceptation ne les reconstruit ni ne les réempaquette. Les vérifications réseau synthétiques utilisent le bouclage local et des échéances externes, sans Docker ni identifiants d'application fonctionnels.

## Vérification et limites {#verification-and-limits}

Les tests de protocole natifs exercent la cryptographie, les clés, le cadrage d'agent, le rekeying, le crédit de canal et les accusés de réception SFTP. Les tests de cycle de vie couvrent les callbacks manquants, l'annulation, les réponses perdues, les files bornées et les chemins du système de fichiers. Les fixtures d'interopérabilité OpenSSH forment une suite séparée ; une fixture requise indisponible constitue un échec de mise en place, pas un test réussi.

Il s'agit de vérifications propres à des scénarios donnés, et non d'une affirmation selon laquelle tous les défauts possibles de protocole sont éliminés. La publication et l'activation en flotte possèdent des limites de preuve et d'autorisation distinctes.

## Voir aussi {#see-also}

- [Bibliothèque SSH](../../ssh/overview.md)
- [Confiance et cryptographie](../../ssh/security.md)
- [Comparaison avec ssh2](../../ssh/comparison.md)
