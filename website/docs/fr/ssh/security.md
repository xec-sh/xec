---
title: "Confiance et cryptographie SSH"
description: "Comprendre l'authentification des hôtes, les algorithmes natifs, le décodage borné des clés et les limites du nettoyage local."
slug: "/fr/docs/ssh/security"
locale: "fr"
canonicalId: "ssh/security"
canonicalSha256: "86b0473980dfb158"
---

# Confiance et cryptographie SSH {#ssh-trust-and-cryptography}

Le chiffrement SSH n'authentifie un serveur que lorsque sa clé est vérifiée
par rapport à une source de confiance. Le client utilise par défaut la
vérification stricte des hôtes ; la connexion à un serveur inconnu provoque une
erreur.

Cette page décrit l'implémentation publiée dans la version 0.13.0. Il s'agit
d'un contrat technique et d'un guide de revue, et non d'une attestation de
certification de sécurité indépendante.

## Confiance envers l'hôte {#host-trust}

| Politique | Comportement |
| --- | --- |
| `strict`, par défaut | Exiger une clé de confiance existante correspondante |
| `accept-new` | Enregistrer une clé jusqu'alors inconnue ; refuser une clé modifiée ou révoquée |
| `off` | Désactiver explicitement l'authentification de l'hôte |
| `expectedHostFingerprint` | Exiger une empreinte SHA256 vérifiée indépendamment |
| `hostVerifier` | Déléguer la décision à un vérificateur explicite retournant un booléen ou une Promise |

Une empreinte épinglée et un vérificateur personnalisé ne peuvent pas être
combinés. L'un comme l'autre remplace la décision issue de `known_hosts` pour
cette connexion ; ce fichier n'est alors pas non plus consulté pour la
révocation. Un vérificateur personnalisé doit renvoyer exactement `true` pour
accepter la clé. Traitez `accept-new` comme une confiance à la première
utilisation, et non comme une vérification indépendante. Ni une connexion réussie
ni `SSHClient.probeHostKey` n'établissent l'authenticité d'une empreinte
observée. `off` ne convient qu'à une fixture jetable intentionnellement non
authentifiée.

Le fichier de confiance par défaut est `~/.ssh/known_hosts` ; définissez
`knownHostsPath` pour utiliser un fichier géré par l'application. Les entrées
d'hôtes OpenSSH en clair et hachées, les motifs de noms d'hôtes, la négation
et les entrées `@revoked` sont reconnus. La révocation l'emporte sur une entrée
d'autorisation correspondante. Les noms d'hôtes DNS sont comparés sans
distinction de casse. Les certificats d'hôte et `@cert-authority` ne sont pas
implicitement approuvés.

Chaque vérification lit le fichier actuel. Un pool revalide une connexion avant
chaque nouvelle attribution. Modifier les règles de confiance ne met pas fin à
distance aux opérations existantes ; l'application doit décider comment retirer
les sessions déjà actives.

### Écritures à la première utilisation {#first-use-writes}

Un rédacteur `accept-new` détient `<knownHostsPath>.xec-lock`, relit le fichier
de confiance, ajoute sa décision à la fin et synchronise le fichier. Les autres
vérificateurs refusent la confiance tant que cette mise à jour est active ou non
résolue. Un résultat d'écriture, de synchronisation ou de fermeture perdu
conserve le verrou et signale `EHOSTKEYSTORE` ; aucune heuristique basée sur un
TTL ou un PID ne le vole.

Conservez le fichier non résolu et le verrou comme preuve. Une voie de reprise
sûre consiste à préparer un fichier de confiance distinct avec des clés
vérifiées indépendamment, puis à le sélectionner explicitement via
`knownHostsPath`. Réutiliser le fichier d'origine nécessite d'établir que son
rédacteur s'est arrêté et de réconcilier l'entrée incertaine avant de libérer
ce verrou exact. La bibliothèque ne fournit aucune API de déverrouillage ou de
réconciliation automatique. Les autres logiciels écrivant dans le même fichier
doivent être coordonnés séparément ; le verrou de Xec ne constitue pas une
transaction à l'échelle du système de fichiers.

## Clés et signature {#keys-and-signing}

Les clés privées sont décodées, et non acceptées au motif que leur texte
ressemble à du PEM. L'analyse, la signature et la vérification asymétriques PEM
utilisent la cryptographie native `KeyObject`. Les entrées publiques acceptent
les formats PEM non chiffrés, les conteneurs de clés privées OpenSSH, les lignes
de clés publiques OpenSSH et les blobs binaires de clés publiques SSH ; une
entrée DER arbitraire n'est pas un format de clé pris en charge. Les conteneurs
OpenSSH ont des longueurs de champs bornées et contiennent une seule clé privée ;
leurs parties publique et privée doivent concorder.

Les formats PKCS8 chiffrés et PEM chiffrés hérités sont rejetés avant l'analyse
native des clés : le coût de leur KDF intégrée n'est pas borné par l'API
d'exécution. Utilisez un conteneur OpenSSH chiffré dans les limites ci-dessous,
ou un agent SSH chargé de déverrouiller la clé. Le format PEM accepte une
unique enveloppe de clé publique ou privée correspondante et ne transmet jamais
de phrase secrète à l'analyse native. Réétiqueter des données chiffrées ne
permet pas le déchiffrement natif. La même politique s'applique à la validation,
aux fichiers de clés et à l'authentification, y compris aux gestionnaires
d'authentification personnalisés.

Les clés prises en charge sont Ed25519, RSA de 2048 à 8192 bits, et ECDSA
P-256/P-384/P-521. La taille d'entrée d'une clé est limitée à 1 Mio. Les
conteneurs OpenSSH chiffrés bornent en outre les phrases secrètes, le sel et le
travail bcrypt respectivement à 1024 octets, 16–64 octets et au plus 64 tours.
Les clés hors de ces limites échouent explicitement. La dérivation de clé
OpenSSH bcrypt utilise une implémentation interne attribuée reposant sur le
SHA512 natif et des vecteurs de test publiés : la cryptographie native de
l'environnement d'exécution n'expose pas cette primitive de conteneur. Aucun
paquet cryptographique externe ni aucune implémentation JavaScript de SHA n'est
chargé.

La signature et la vérification ECDSA utilisent les signatures IEEE-P1363
natives. Les méthodes `sign`/`verify` d'une clé analysée utilisent une
représentation `r || s` de largeur fixe : 64, 96 ou 132 octets pour P-256,
P-384 ou P-521. Le protocole convertit cela une seule fois depuis ou vers des
entiers SSH canoniques. Les réponses d'agent utilisent le format filaire SSH
déclaré ; le client ne devine pas le format à partir du premier octet de la
signature.

Les sockets d'agent et le contrat typé `SSHAgent` prennent en charge la
signature externe. Le client socket intégré limite les trames à 1 Mio, les
identités à 256 et chaque requête socket à dix secondes ; l'algorithme de
signature renvoyé doit correspondre à la requête. `SSHAgent` est une interface de
rappel implémentée par l'application, et non un constructeur public. Les
signataires personnalisés gèrent leurs rappels et la politique de hachage
demandée ; le transfert d'agent requiert en plus leur implémentation optionnelle
de `getStream`. Les ponts Pageant/Cygwin et l'analyse PPK PuTTY ne font pas
partie de ce client. Une vérification de mode POSIX sous Windows ne peut pas
prouver la sûreté des ACL ; `checkKeyFilePermissions` signale cette limitation.

## Négociation {#negotiation}

| Couche | Politique |
| --- | --- |
| Échange de clés | Curve25519-SHA256 ; ECDH P-256/P-384/P-521 ; DH fixe group14-SHA256/group16-SHA512 lorsque disponible |
| Signatures d'hôte | Ed25519, ECDSA et RSA-SHA256/SHA512 |
| Chiffrement des paquets | AES-128-GCM et AES-256-GCM |
| Chiffrement optionnel des paquets | ChaCha20-Poly1305 OpenSSH uniquement après vérification de capacité native et test à réponse connue |
| Compression | `none` |

Le client ne propose ni signatures SHA1, ni DSA, ni CBC, ni RC4, ni AES-CTR
négocié, ni compression zlib. AES-CTR peut encore être utilisé pour décoder un
conteneur de clé chiffré ; il n'est pas proposé comme chiffrement de transport.
Les entrées `known_hosts` OpenSSH hachées utilisent leur format HMAC-SHA1
spécifié pour la recherche locale de nom d'hôte, et non comme signature réseau.

ChaCha20-Poly1305 d'OpenSSH possède des règles de tramage et de nonce
différentes de ChaCha20-Poly1305 de l'IETF. L'implémentation requiert ChaCha20
et Poly1305 bruts natifs ; elle ne leur substitue ni l'API AEAD de l'IETF ni
une solution de repli cryptographique en JavaScript. La disponibilité varie donc
selon l'environnement d'exécution. AES-GCM reste le chemin courant.

Les paquets sont authentifiés avant d'être livrés. Les compteurs sont réservés
avant que des rappels puissent provoquer des écritures imbriquées. Les fenêtres
de réception, les tailles de paquets de canal et les files de renouvellement de
clés sont bornées. Le client effectue un renouvellement de clés basé sur la
durée de vie et interrompt un renouvellement non acquitté avant l'expiration de
son délai.

## Portée des garanties {#scope-of-the-guarantees}

Le chiffrement ne rend pas une sortie distante digne de confiance et n'autorise
pas son utilisation en tant que commande, chemin ou décision de déploiement.
Appliquez les contrôles d'autorisation dans l'application consommatrice. Les
accusés de réception SFTP ne fournissent pas de transaction multi-fichiers. Une
perte de transport ne prouve pas qu'une commande ou une écriture a été annulée.

Les tests natifs de non-régression du protocole et les tests avec des pairs
indépendants exercent les chemins pris en charge. Ils ne prouvent pas que
chaque pair, fournisseur FIPS, système d'exploitation ou entrée hostile soit sûr.
La [comparaison](./comparison.md) distingue les fonctionnalités héritées, les
nouvelles politiques, la compatibilité retirée et les vérifications concrètes de
non-régression.

## Voir aussi {#see-also}

- [Connexions et défaillances](./connections.md)
- [Comparaison avec ssh2](./comparison.md)
- [Cryptographie Node.js](https://nodejs.org/api/crypto.html)
- [Extensions du protocole OpenSSH](https://www.openssh.com/specs.html)
