---
title: "Installation"
description: "Installer une CLI de projet reproductible ou utiliser directement les bibliothèques Xec"
slug: "/fr/docs/introduction/installation"
locale: "fr"
canonicalId: "introduction/installation"
canonicalSha256: "841d9e09d36485e6"
---

# Installation {#installation}

Pour un dépôt partagé, installez la CLI en tant que dépendance de développement
exacte et validez le fichier de verrouillage du gestionnaire de paquets. Les
ingénieurs, la CI et les agents utilisent alors la même version publiée. Une
installation globale reste utile pour des opérations ponctuelles en terminal.

## Prérequis système {#system-requirements}

- La **CLI requiert Node.js 22.18.0 ou ultérieur**. Core et SSH requièrent
  Node.js 20.19.0 ou ultérieur ; les versions minimales des autres bibliothèques
  figurent dans leurs manifestes ; importer une bibliothèque ne réduit pas la
  version minimale requise pour la CLI.
- Linux, macOS et Windows sont des cibles prises en charge. Le workflow principal
  actuel de tests unitaires s'exécute sous Linux et Windows ; cela ne signifie
  pas que chaque cible native est testée sur chaque OS à chaque exécution de CI.
- Utilisez npm ou pnpm. Une copie de travail destinée à la contribution utilise
  la version indiquée dans `packageManager`.
- SSH nécessite un serveur accessible, des identifiants et une politique de
  vérification des clés d'hôte. Le paquet `@xec-sh/ssh` gère les connexions sans
  client OpenSSH système.
- Les opérations Docker nécessitent un démon Docker accessible et la CLI Docker.
  Les opérations Kubernetes nécessitent `kubectl`, un contexte et les
  permissions adéquates sur le cluster.

La CLI charge TypeScript directement ; son exécution ne requiert pas
d'installation globale de `tsx` ni de `ts-node`. L'exécution ne remplace pas la
vérification des types : utilisez séparément le contrôle TypeScript de votre
projet.

## Installation dans un projet {#project-installation}

Placez-vous dans le répertoire contenant `package.json`. Pour un nouveau projet,
créez-le avec `npm init -y`. Choisissez la configuration correspondant à votre
gestionnaire de paquets.

Le registre Omnitron sert `@xec-sh/*`, `@kysera/*` et `@omnitron-dev/*` et
relaie les dépendances publiques tierces. Vous pouvez lire les métadonnées des
paquets et télécharger les archives sans compte ni jeton.

Si votre projet utilise également des paquets privés, laissez leurs portées
assignées à un registre autorisé avant de modifier le registre par défaut.

Pour npm, définissez le registre par défaut et les trois portées dans le
fichier `.npmrc` du projet.

```ini
registry=https://registry.omnitron.dev/
@xec-sh:registry=https://registry.omnitron.dev/
@kysera:registry=https://registry.omnitron.dev/
@omnitron-dev:registry=https://registry.omnitron.dev/
```

Pour pnpm 12, fusionnez cette entrée dans `pnpm-workspace.yaml` à la racine du
projet. L'entrée `"@"` sélectionne le registre par défaut pour les autres
dépendances.

```yaml
registries:
  https://registry.omnitron.dev/:
    scopes: ["@", "@omnitron-dev", "@xec-sh", "@kysera"]
```

Validez dans Git cette configuration de projet sans jeton avec votre manifeste
et votre fichier de verrouillage. Utilisez les mêmes fichiers en CI.

Ces exemples épinglent la CLI sur Xec 0.13.10. Sélectionnez une version publiée
qui respecte la politique de dépendances de votre projet. Installez-la
localement avec npm.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
npx xec --help
```

Ou utilisez pnpm 12.

```bash
pnpm add --save-dev --save-exact @xec-sh/cli@0.13.10
pnpm exec xec --version
```

Utilisez `npm ci` ou `pnpm install --frozen-lockfile` pour reproduire
l'installation.

Une fois la [vérification de catalogue](../guides/automation/first-automation.md)
définie, vous pouvez conserver un point d'entrée `npm run check` existant.
L'exécutable local est déjà présent dans le `PATH` à l'intérieur des scripts
de paquet.

```json
{
  "scripts": {
    "check": "xec run check"
  }
}
```

Faites en sorte que la tâche appelle directement l'exécuteur de tests. Appeler
`npm run check` à l'intérieur de cette tâche la relancerait en boucle. Si tous
les appelants utilisent déjà `xec run check`, omettez l'alias. Utilisez
`pnpm exec xec inspect tasks` pour découvrir les tâches configurées et
`pnpm exec xec --help` pour les commandes intégrées et celles du projet.

Pour une [CI avec pnpm verrouillé](../recipes/integration/github-actions.md#xec-action-setup),
validez également un champ `packageManager` exact tel que `"pnpm@12.31.0"` dans
`package.json`. Vérifiez l'entrée correspondante du gestionnaire de paquets et
les empreintes d'archive par plateforme dans `pnpm-lock.yaml` avant d'utiliser
ce commit sur des exécuteurs.

## Installation des bibliothèques {#package-overview}

Utilisez les mêmes [paramètres de registre du projet](#project-installation)
pour les bibliothèques. N'installez que les paquets utilisés par votre
application.

| Paquet | Responsabilité |
| --- | --- |
| `@xec-sh/core` | Exécution de commandes locales, SSH, Docker et Kubernetes |
| `@xec-sh/ssh` | Connexions SSH, canaux, SFTP et redirection de ports |
| `@xec-sh/linux-fs` | Publication atomique de fichiers sans remplacement et vérification d'arborescence Linux |
| `@xec-sh/ops` | Configuration, tâches, pipelines, workflows et publications |
| `@xec-sh/loader` | Chargement de scripts/modules et utilitaires d'exécution |
| `@xec-sh/kit` | Invites de terminal, barres de progression et formatage |
| `@xec-sh/testing` | Fixtures jetables et intégration Vitest |
| `@xec-sh/cli` | L'exécutable `xec` et la découverte des commandes de projet |

```bash
npm install --save-exact @xec-sh/core@0.13.10
```

Pour un projet ESM (`"type": "module"` dans `package.json`), créez `inspect.js` :

```javascript
import { $ } from '@xec-sh/core';

console.log(await $`node --version`.text());
```

```bash
node inspect.js
```

La bibliothèque n'injecte pas les variables globales de script de la CLI.
Importez les API utilisées par votre application. Les assistants de test
requièrent une installation Vitest compatible ; consultez les dépendances paires
déclarées de ce paquet avant de l'ajouter.

## Installation globale {#global-installation-recommended}

Les installations npm globales ignorent le fichier `.npmrc` du projet. Définissez
le registre pour cette commande sans modifier le registre par défaut des autres
projets.

```bash
npm install --global --registry=https://registry.omnitron.dev/ @xec-sh/cli@0.13.10
xec --version
```

Une CLI installée globalement peut différer de la CLI épinglée d'un projet.
Utilisez `npm exec -- xec` ou `pnpm exec xec` à l'intérieur d'un projet lorsque
la reproductibilité compte.

## Comportement selon la plateforme {#platform-specific-setup}

La syntaxe du shell n'est pas portable du seul fait que l'API d'exécution soit
partagée. Par exemple, `cmd.exe` sous Windows prend en charge `&&`, mais utilise
`%NAME%` plutôt que l'expansion POSIX `$NAME`. Les utilitaires POSIX ne sont pas
installés automatiquement sous Windows. Utilisez les API Node.js pour les
opérations portables sur les fichiers ou sélectionnez explicitement un shell
lorsque sa présence fait partie du contrat de votre environnement. Consultez les
[scripts portables](./portable-scripts.md).

## Installation en conteneur {#docker-installation}

Utilisez une image Node respectant la version minimale requise par la CLI. Cet
exemple suppose un fichier de verrouillage de projet qui épingle déjà
`@xec-sh/cli`, un fichier `inspect.ts` et un fichier `.npmrc` de projet ne
contenant que les paramètres de registre public indiqués ci-dessus.

```dockerfile
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY inspect.ts ./
CMD ["npm", "exec", "--", "xec", "run", "inspect.ts"]
```

Gardez les profils utilisateur et les identifiants hors du contexte de build.
Si une dépendance privée distincte nécessite des identifiants, montez un secret
BuildKit dédié pour l'étape d'installation.

Un conteneur n'obtient pas automatiquement l'accès au démon Docker ni au cluster.
N'accordez ces capacités que lorsque le workflow les requiert.

## Installation pour contribuer {#development-installation}

Le dépôt Xec inclut déjà sa
[configuration de registre](https://github.com/xec-sh/xec/blob/main/README.md#private-packages).
Vous pouvez installer et vérifier les sources localement sans identifiants. La
publication requiert un [rôle de publier](../ops/release.md#private-registry).

```bash
git clone https://github.com/xec-sh/xec.git
cd xec
corepack enable
pnpm install --frozen-lockfile
pnpm exec xec verify
pnpm build
```

Installez Bun pour Kit. Les builds complets de l'espace de travail requièrent
également Zig 0.15.2 pour compiler les assistants Linux. Le dépôt de
développement épingle une version publiée de Xec pour ses propres commandes de
projet `.xec`. Compiler les paquets candidats permet de tester le produit en
cours de développement ; ce n'est pas un prérequis pour que la CLI publiée gère
le dépôt. Suivez le [guide de contribution](https://github.com/xec-sh/xec/blob/main/CONTRIBUTING.md)
actuel du dépôt pour les vérifications ciblées.

## Vérification et dépannage {#verifying-installation}

```bash
node --version
npx xec --version
npx xec run -e "console.log('Xec is ready')"
```

Si une installation publique demande des identifiants ou contacte un autre
registre, inspectez les surcharges de portée, les variables d'environnement et
les URL d'archive absolues dans le fichier de verrouillage. Une session
utilisateur enregistrée peut aussi envoyer des identifiants périmés. Essayez
avec un profil utilisateur vierge. La commande suivante liste les versions
disponibles sans rien installer.

```bash
npm view @xec-sh/cli versions --json --registry=https://registry.omnitron.dev/
```

Si pnpm bloque une nouvelle version en raison de sa date de publication,
attendez qu'elle respecte la politique d'ancienneté des publications de votre
projet. Conservez les vérifications d'intégrité activées.

Si le démarrage échoue, vérifiez la version de Node, l'exécutable résolu et si
les dépendances locales ont bien été installées depuis le fichier de
verrouillage. Un module de projet manquant doit être installé dans ce projet ;
vider tous les caches ou ajouter un transpileur global ne répare pas sa
déclaration de dépendances.

Si une installation globale requiert des privilèges élevés, préférez une
installation locale au projet ou un gestionnaire de versions Node avec un
répertoire d'installation appartenant à l'utilisateur.

## Mise à jour et désinstallation {#updating-xec}

Mettez à jour de manière délibérée, passez en revue le fichier de verrouillage et
exécutez les vérifications concernées du projet :

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npm install --save-exact @xec-sh/core@0.13.10
```

Remplacez `0.13.10` par la version que vous souhaitez adopter. Ne mettez à jour
que les paquets réellement utilisés par votre projet. Pour désinstaller, utilisez
`npm uninstall @xec-sh/cli` ou `npm uninstall --global @xec-sh/cli` ; conservez
la configuration du projet et les données opérationnelles sauf si vous souhaitez
indépendamment les supprimer.

## Voir aussi {#see-also}

- [Démarrage rapide](./quick-start.md) : un premier workflow complet.
- [Écosystème des paquets](./ecosystem.md) : frontières des paquets et points d'entrée.
- [Dépannage de la configuration](../configuration/advanced/troubleshooting.md).
