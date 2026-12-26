---
title: "Comparaison avec ssh2"
description: "Comparaison factuelle entre @xec-sh/ssh et ssh2 1.17.0, incluant correctifs de sécurité, évolutions d'API et limites intentionnelles."
slug: "/fr/docs/ssh/comparison"
locale: "fr"
canonicalId: "ssh/comparison"
canonicalSha256: "9d5d07f6483f149a"
---

# Comparaison avec ssh2 {#compared-with-ssh2}

`@xec-sh/ssh` dérive son implémentation filaire privée de
[ssh2 1.17.0](https://github.com/mscdex/ssh2/tree/v1.17.0).
Il associe cette lignée protocolaire aux mécanismes de connexion, de confiance, de flux et de propriété précédemment maintenus dans Xec Core. Le client haut niveau conserve également l'attribution MIT pour sa [lignée node-ssh](https://github.com/steelbrain/node-ssh).

La comparaison ci-dessous porte sur cette version amont figée et sur la source 0.13.0 en cours de développement de Xec. Elle n'affirme pas que le projet amont est abandonné, que tout commit amont ultérieur présente les mêmes défauts, ni que Xec constitue un remplacement direct à l'identique.
[PROVENANCE.json](https://github.com/xec-sh/xec/blob/main/packages/ssh/PROVENANCE.json)
consigne la source et l'historique des correctifs revus ; les mentions amont restent présentes dans le paquet.

## Différences architecturales {#architectural-differences}

| Aspect | ssh2 1.17.0 | @xec-sh/ssh |
| --- | --- | --- |
| Périmètre | Client, serveur et agents auxiliaires | Connexions client, canaux, SFTP, mise en pool et redirection |
| API publique | API de transport par événements/callbacks ; déclarations TypeScript externes | ESM, contrats TypeScript détenus en propre, opérations par promesses et flux typés |
| Confiance d'hôte | L'appelant fournit la politique de vérification | `known_hosts` strict par défaut ; empreinte explicite ou vérificateur personnalisé |
| Connexions | L'appelant gère la réutilisation et le retrait | Baux, réservations de capacité, confiance courante et identité de clé |
| Effets distants | L'application interprète les événements de transport | Résultats inconnus explicites ; aucune relance automatique des commandes |
| Distribution cryptographique | Liaisons natives optionnelles et chemins JavaScript | Cryptographie du runtime ; dérivation de clé OpenSSH interne ; aucun addon ni compilation à l'installation |
| Algorithmes | Inclut des algorithmes de compatibilité et la compression | Politique restreinte vérifiée par capacité ; voir [négociation](./security.md#negotiation) |
| Intégration | Les consommateurs construisent leur propre couche de propriété | Core délègue la mécanique SSH à ce même paquet autonome |

Le projet amont fournit déjà un véritable multiplexage SSH, les PTY, SFTP, la redirection et la contre-pression. Ces capacités sont héritées et adaptées, non inventées par ce fork. Le changement porte sur leur propriété, la politique prise en charge, le contrat public et la qualification. Voir l'[API](https://github.com/mscdex/ssh2/tree/v1.17.0#api) et l'[implémentation cryptographique](https://github.com/mscdex/ssh2/blob/v1.17.0/lib/protocol/crypto.js) en amont.

## Correctifs concrets et vérifications {#concrete-fixes-and-checks}

Les cas suivants disposent d'oracles de régression spécifiques. Un ticket amont sert de contexte ; une vérification réussie doit exercer l'implémentation réelle du candidat.

| Frontière | Défaillance traitée | Comportement requis |
| --- | --- | --- |
| Ouverture de canal | Une taille de paquet nulle peut bloquer la progression d'envoi ([1504](https://github.com/mscdex/ssh2/issues/1504)) | Rejeter les paramètres de canal invalides du pair |
| Crédit de réception | Un excès de données peut rendre une fenêtre négative ([1505](https://github.com/mscdex/ssh2/issues/1505)) | Refuser les octets excédentaires avant livraison ; préserver le crédit valide |
| Crédit d'envoi | L'ajustement de fenêtre peut dépasser la plage du protocole | Rejeter le débordement ; ne pas gonfler le crédit utilisable |
| Écritures en attente | La fermeture d'un canal peut laisser un écrivain en file d'attente non résolu ([1509](https://github.com/mscdex/ssh2/pull/1509)) | Régler les écritures détenues lors de la fermeture terminale |
| Chiffrement de paquets | Des écritures imbriquées peuvent réutiliser un état de nonce mutable ([1523](https://github.com/mscdex/ssh2/pull/1523)) | Réserver l'état de nonce/compteur avant les callbacks |
| Fermeture SFTP | Une fermeture initiée par le serveur peut manquer d'acquittement ([1522](https://github.com/mscdex/ssh2/issues/1522)) | Répondre une seule fois et régler les opérations en attente |
| Flux SFTP | Les OPEN/CLOSE en attente et l'annulation peuvent laisser des descripteurs non résolus | Préserver l'acquittement et la propriété du nettoyage |
| Confiance d'hôte | Décisions en cache, entrées révoquées et conditions de concurrence à la première utilisation | Observer la révocation courante ; sérialiser et confirmer les écritures de première utilisation |
| Motifs d'hôte | Les expressions régulières à retour arrière peuvent monopoliser le CPU | Correspondance par jokers bornée |
| Décodage de clés | Du texte au format PEM peut être pris à tort pour une clé valide | Décoder et valider le matériau de clé réel |
| Signature par agent | Trames surdimensionnées ou algorithme retourné incohérent | Borner l'entrée et valider le contrat de signature |
| Répartition | Une complétion perdue peut être prise pour un échec sûr | Signaler un résultat inconnu et interdire la relance aveugle |

Toutes les lignes ne correspondent pas à des défauts amont. La confiance d'hôte, les baux de connexion, l'accès aux fichiers de clés et la classification des résultats corrigent ou consolident également l'ancien adaptateur de Xec. Cette distinction importe lorsqu'on évalue à la fois la provenance et l'impact.

## Changements de compatibilité intentionnels {#intentional-compatibility-changes}

Le paquet ne propose aucun `Server`, `HTTPAgent`, `HTTPSAgent`, pont Pageant ni pont Cygwin public. Il ne conserve pas d'anciennes branches de compatibilité Node, PuTTY PPK, les signatures SHA1, DSA, CBC/RC4 ou la compression. Il n'existe aucun chemin d'importation public vers le moteur filaire.

Certains fichiers privés du protocole amont restent en JavaScript ; les déclarations d'API publique sont maintenues en TypeScript. Le paquet n'est pas présenté comme une réécriture complète en TypeScript. Il ne comporte aucune dépendance npm externe à l'exécution. Les signatures IEEE-P1363 natives suppriment la dépendance ASN.1 ; l'implémentation bcrypt OpenSSH restreinte et attribuée utilise SHA512 natif au lieu de TweetNaCl. Le code source hérité reste documenté dans les fichiers de licence et de provenance.

Un serveur qui exige un algorithme supprimé échoue lors de la négociation. Corrigez la politique de ce serveur ou sélectionnez un autre client explicitement approuvé ; il n'existe pas de repli silencieux de compatibilité.

## Migrer une application {#migrating-an-application}

| Usage précédent | API actuelle |
| --- | --- |
| `new ssh2.Client()` et callback `ready` | `await new SSHClient().connect(config)` |
| `NodeSSH` de Xec depuis `@xec-sh/core/ssh` | `SSHClient` depuis `@xec-sh/ssh` |
| `execCommand(command)` | `exec(command, options)` |
| `cwd` bas niveau ou concaténation d'argv | `$.ssh(target).cd(path)` de Core et modèles étiquetés |
| Descripteur de transport brut | Méthodes typées de canal/sous-système/redirection |
| Carte de connexions par application | `SSHConnectionPool` et baux explicites |
| Correctif pnpm uniquement à la racine | Source détenue en propre et archive SSH publiée normalement |
| Succès déduit après déconnexion | Inspecter le résultat, réconcilier l'état distant, puis décider |

Les vérificateurs d'hôte personnalisés reçoivent les octets bruts de la clé et retournent un booléen ou une `Promise`. La sélection de hachage et les surcharges de callback de transport ont été supprimées. Ne portez pas `hostVerifier: () => true` par commodité : provisionnez les hôtes connus ou une empreinte vérifiée indépendamment.

Aucune supériorité en débit ou en temps de démarrage n'est affirmée sans mesures comparables. Moins de couches de propriété et l'absence de compilation native à l'installation sont des changements structurels ; la latence réelle dépend du runtime, du serveur et de la charge de travail.

## Limites de vérification {#verification-boundaries}

Le code source inclut des tests natifs de cryptographie, de clés, d'agent et de protocole, une fixture de serveur ssh2 indépendante, des tests de régression de connexion et d'annulation, ainsi qu'un contrôle sur consommateur empaqueté. Ce dernier doit installer exactement les archives Core et SSH en cours de publication plutôt que de réempaqueter une variante non qualifiée.

Les vérifications d'interopérabilité à l'exécution et les tests sur les sources ne remplacent pas l'intégration continue Linux/Windows ni l'acceptation des artefacts installés. Une porte de publication réussie qualifie ces octets et scénarios précis, et non tous les pairs possibles ni un parc de production.

## Voir aussi {#see-also}

- [Bibliothèque SSH](./overview.md)
- [Confiance et cryptographie](./security.md)
- [Canaux et fichiers](./channels-and-files.md)
- [Publications vérifiées](../ops/release.md)
