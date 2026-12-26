---
title: "Sécurité et confidentialité"
description: "Responsabilité de Xec concernant l'exécution, les données, les dépendances et la gestion des échecs."
slug: "/fr/docs/introduction/security-and-privacy"
locale: "fr"
canonicalId: "introduction/security-and-privacy"
canonicalSha256: "f18e06d9ec4e3acc"
---

# Sécurité et confidentialité {#security-and-privacy}

Xec est conçu pour les ingénieurs et les agents qui exploitent des systèmes où une
mauvaise cible, un identifiant d'accès divulgué ou une nouvelle tentative ambiguë peut
avoir de réelles conséquences. La sécurité et la confidentialité font partie intégrante
de son contrat d'exécution, de l'architecture de ses paquets et de son processus de
publication.

Xec est responsable de son propre code, des artefacts distribués et de son comportement.
Cela inclut les destinations réseau qu'il sélectionne, le code qu'il charge, les données
qu'il écrit ou émet, l'autorité qu'il exerce et les résultats qu'il rapporte. Appeler un
programme externe ne dispense pas de préserver son résultat ni de représenter fidèlement
ses effets.

## Contrôle de l'exécution et des données {#control-over-execution-and-data}

| Frontière | Responsabilité de Xec |
| --- | --- |
| Cibles | Exécuter sur l'adaptateur et la cible sélectionnés ; ne jamais substituer une exécution locale après un échec distant. |
| Identité des hôtes | Vérifier les hôtes SSH par défaut et signaler les identités modifiées ou inconnues. |
| Chargement de modules | Garder locale la résolution locale. Xec 0.13.0 vérifie les graphes de dépendances distants avant l'exécution et préserve des épingles de confiance immuables sous écritures concurrentes. |
| Opérations réseau | Rendre explicites les cibles distantes, les sources de modules, les registres et les destinations de publication dans l'opération invoquée. |
| Identifiants d'accès | Séparer le masquage dans les diagnostics des charges utiles applicatives ; préserver la charge utile exacte lorsque l'API le promet. |
| Résultats | Distinguer les résultats terminés des accusés de réception perdus, des nettoyages échoués et des effets distants inconnus. |
| Publications | Publier les octets de l'archive acceptée ; reprendre la publication ne doit pas les reconstruire. |

Le code source ne comporte aucun collecteur de télémétrie exploité par Xec ni service
automatique de remontée d'usage. Les événements du moteur sont des points d'extension
destinés à l'application : les abonnés, scripts, plugins et outils invoqués peuvent
transmettre des données, et s'exécutent avec l'autorité de l'appelant. Le site web de
documentation et les propres commandes d'un utilisateur possèdent des frontières de
déploiement et de données distinctes.

## Les dépendances font partie du produit {#dependencies-are-part-of-the-product}

L'objectif architectural est **zéro dépendance d'exécution npm tierce dans les paquets
Xec distribués**. Déplacer une dépendance dans un bundle ne répond pas à cet objectif.
Les outils de développement et de qualification sont suivis séparément ; ils ne doivent
pas être omis de l'examen de la chaîne d'approvisionnement de la publication.

Cet objectif n'est pas encore totalement atteint. Le code source en cours de développement
déclare encore des paquets d'exécution externes :

| Propriétaire | Paquets d'exécution externes restants |
| --- | --- |
| Loader | Transformation TypeScript/JavaScript |
| Ops | Analyse d'environnement, utilitaires de système de fichiers, globbing, YAML, versions sémantiques et validation de schéma |
| CLI | Analyse de commandes, utilitaires de système de fichiers, globbing, YAML et validation de schéma |

Kit et SSH n'ont désormais plus aucune dépendance d'exécution externe. Kit est propriétaire
de ses contrôles de terminal ; SSH utilise la cryptographie native et est propriétaire de
son décodage borné des clés OpenSSH. Core dépend du paquet SSH propriétaire. Testing
déclare également sa dépendance paire d'exécuteur de tests ; ce n'est pas un composant
d'exécution en production. Les manifestes de paquets et le graphe de dépendances de
l'archive préparée font foi. Ce tableau décrit des chantiers en cours, et non une exemption
ni l'affirmation que le retrait des dépendances est déjà achevé.

Utilisez les primitives du runtime lorsqu'elles fournissent le contrat requis. Lorsqu'une
implémentation propriétaire est nécessaire, conservez la provenance du code source et les
licences, restreignez sa portée et qualifiez ses limites d'échec. Copier ou renommer une
bibliothèque ne suffit pas à établir une qualité propriétaire. Les formats cryptographiques
doivent rester interopérables et ne doivent pas introduire d'algorithmes de repli plus
faibles.

## Garanties pour les agents et les opérateurs {#agent-and-operator-guarantees}

Une commande générée par un agent est une entrée non fiable tant que l'application n'a pas
autorisé l'opération. Une valeur typée, une connexion SSH réussie ou une instruction de
dépôt n'accordent aucune autorité supplémentaire. Contrôlez et contraignez la cible, les
arguments, les artefacts et les identifiants d'accès avant l'envoi.

Une échéance dépassée ou un socket déconnecté ne prouve pas qu'une écriture distante a été
annulée. Xec doit préserver cette incertitude. Dans la version publiée 0.13.0, `.nothrow()`
permet d'inspecter le résultat réel d'une commande terminée ; il ne fabrique pas de code
de sortie pour les échecs de transport ou de propriété. Réconciliez les effets incertains
avant de décider si une nouvelle tentative est sûre.

Les scripts et plugins Xec s'exécutent avec les privilèges du processus hôte. Ils ne
constituent pas une frontière d'isolation pour du code hostile. Les déploiements exigeant
un confinement doivent fournir un compte, un conteneur ou une politique système dotée de
l'autorité prévue.

## Preuves et limites {#evidence-and-limits}

Une garantie applicable identifie sa portée, son comportement par défaut, son comportement
en cas d'échec et son test. Pour SSH, cela inclut les tests contre des pairs hostiles, les
changements de confiance, l'analyse bornée, l'annulation et les vérifications de la paire
d'archives Core/SSH exactement installée. Les affirmations publiées doivent décrire la
version qualifiée, et non une modification source inachevée.

Le runtime, le système d'exploitation et les programmes choisis par l'opérateur se situent
hors de l'implémentation de Xec. Leurs capacités requises constituent des préconditions
explicites. Dans sa propre frontière, Xec reste responsable de valider ces capacités et
de signaler les échecs sans les masquer.

## Voir aussi {#see-also}

- [Pratiques de sécurité et gestion des identifiants d'accès](../guides/advanced/security.md)
- [Confiance SSH et cryptographie](../ssh/security.md)
- [SSH comparé à ssh2](../ssh/comparison.md)
- [Intégrité des modules distants](../scripting/basics/typescript-setup.md#remote-module-integrity)
- [Publications vérifiées](../ops/release.md)
