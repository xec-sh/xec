---
title: "Publications de paquets vérifiées"
description: "Déclarez une politique de publication une fois. Préparez des archives scellées, confirmez les octets du registre et réconciliez GitHub à partir du même tag Git."
slug: "/fr/docs/ops/release"
locale: "fr"
canonicalId: "ops/release"
canonicalSha256: "4a767c56b197e928"
---

# Publications de paquets vérifiées {#verified-package-releases}

Un espace de travail dispose d'une seule commande de publication. Ses entrées sont la version visée, un commit propre et une politique. Une publication terminée possède deux sorties vérifiées indépendamment : l'inventaire des paquets publiés et une release GitHub publique pour le même tag. Un tag poussé seul ne prouve ni l'un ni l'autre.

Pour un nouveau projet, [enregistrez d'abord la commande de l'espace de travail](#use-the-library-in-another-workspace). Exécutez-la depuis la racine du dépôt, aux côtés du fichier verrou du projet.

## Publier Xec {#release-xec}

Utilisez le pilote publié et figé depuis la racine de l'espace de travail. La CLI découvre `.xec/commands/release.ts`. Conservez le graphe des paquets dans pnpm et le build dans la tâche existante du projet. Git, npm, pnpm, tar et une CLI GitHub authentifiée doivent être disponibles. Xec lui-même se compile également avec Bun et Zig 0.15.2.

### Publier sur le registre Omnitron {#private-registry}

Un projet définit sa destination dans la recette. L'adaptateur Omnitron utilise des lectures publiques et un éditeur local pour les écritures approuvées. Le registre accepte les trois portées du projet en lecture sans jeton. Utilisez les [instructions d'installation](../introduction/installation.md#project-installation) pour les consommateurs.

Pour une publication gérée stable, passez `--managed-registry` à l'étape de publication. Un contrôleur local fournit un identifiant à courte durée de vie uniquement pour un téléversement approuvé. Gardez l'éditeur hors de la CI, du dépôt et du build du paquet.

### Effectuer une publication complète sur GitHub et le registre {#full-release}

Choisissez une version inutilisée et passez en revue l'inventaire et le plan. Ces commandes supposent que le projet utilise le registre Omnitron. Remplacez VERSION par la version exacte, sans `v` initial.

```sh
pnpm exec xec release --list-packages
pnpm exec xec release VERSION --prepare --dry-run
pnpm exec xec release VERSION --prepare --yes
pnpm exec xec release VERSION --push --dry-run
pnpm exec xec release VERSION --push --yes
```

La préparation valide les mises à jour de version et du journal des modifications. Elle installe un instantané figé avec les scripts d'installation désactivés, exécute le build sélectionné et vérifie les archives avant de créer le tag. Passez `--offline` à la préparation si le store pnpm possède toutes les dépendances. Vérifiez le commit résultant et les empreintes avant de pousser. Le push envoie la branche et le tag exact de manière atomique. Attendez que le workflow de push configuré sur ce commit réussisse.

```sh
pnpm exec xec release VERSION --ship --managed-registry --dry-run
pnpm exec xec release VERSION --ship --managed-registry --yes
```

Une simulation (`dry-run`) rapporte des preuves locales. Elle ne peut pas prédire les permissions distantes, l'état de la CI ni l'état d'un registre. L'expédition vérifie ces éléments séparément, téléverse les paquets manquants, vérifie les archives et réconcilie la release sur GitHub. Le reçu final enregistre les deux sources, la version, le commit, le nombre de paquets et l'URL.

Pour Xec, la dernière release GitHub stable demande également un déploiement Pages distinct. Vérifiez le job **verify** dans l'exécution **Deploy Website** sur `main` pour confirmer que le site est en ligne. Pour une nouvelle tentative ou une mise à jour de documentation, suivez le [guide de déploiement du site web](https://github.com/xec-sh/xec/blob/main/website/README.md#deploy).

## Journal des modifications et notes de version {#changelog-and-release-notes}

Validez les modifications sous le premier titre `## Unreleased` dans chaque `CHANGELOG.md` applicable. Lorsque les versions changent, la préparation déplace ces entrées dans une section datée. Vérifiez le résultat dans le commit de version.

Les notes GitHub proviennent de l'historique Git et de l'inventaire des paquets. Sans référence de base, elles couvrent l'historique validé. Pour un différentiel de version, passez `--notes-from` avec l'identifiant de commit complet de la publication précédente lors de l'expédition ou de la reprise. Conservez la même base lors des nouvelles tentatives. Un corps différent sur une release GitHub existante arrête l'opération.

## Pilote publié et réutilisation du producteur {#published-driver}

Conservez le pilote figé indépendamment des paquets en cours de compilation. Conservez `.release-artifacts/VERSION/COMMIT` et son journal jusqu'à la fin de la vérification. La reprise consomme les archives d'origine. Les projets qui nécessitent une réutilisation coûteuse du producteur entre tentatives d'acceptation peuvent utiliser l'option bas niveau `retainProducer` de `prepareReleaseArtifacts`. Elle requiert une empreinte de toutes les entrées externes et une fonction d'acceptation distincte dans un instantané ne contenant que les sources.

## Échec et reprise {#failure-and-recovery}

| Preuve | Action |
| --- | --- |
| La préparation a échoué avant le scellement | Corrigez la cause, inspectez le commit de version et répétez la préparation. |
| Un candidat poussé a échoué à sa CI requise | Corrigez la cause. Utilisez une nouvelle version pour la source modifiée et gardez l'ancien tag immuable. |
| Une réponse de téléversement ou GitHub a été perdue | Répétez la commande d'expédition identique ou utilisez `--resume` à la place de `--ship`. Conservez les drapeaux du registre et la plage de notes. |
| Tous les paquets du registre existent déjà, mais GitHub est manquant | Utilisez `--github-only --yes` avec le lot scellé d'origine. Chaque artefact du registre doit être vérifié avant que GitHub puisse être écrit. |

N'utilisez `--github-only` que lorsque tous les téléversements ont déjà réussi. Cette opération vérifie le tag exact et tous les octets du registre avant de réconcilier GitHub. Elle ignore la vérification du workflow de push et ne sollicite jamais d'éditeur de registre. Omettez `--managed-registry`, même pour le registre Omnitron.

Pour une reprise historique, exécutez le pilote installé avec `--workspace` pointant vers la copie de travail propre et taguée contenant les preuves de publication d'origine.

```sh
pnpm exec xec release VERSION --github-only --workspace ../original --dry-run
pnpm exec xec release VERSION --github-only --workspace ../original --yes
```

Une prévisualisation réussie nécessite toujours les archives scellées, le tag distant exact et la relecture du registre lors de votre confirmation.

### Un téléversement attend encore le registre {#an-upload-is-still-awaiting-the-registry}

Conservez le journal. Comparez l'intégrité et les octets téléchargés depuis le registre avec l'archive scellée. Un délai d'expiration réseau laisse un résultat inconnu. Réconciliez avant de tenter une autre écriture. Ne remplacez jamais une version existante par des octets différents.

Si un paquet soumis reste manquant après un délai d'expiration, `--resume` peut s'arrêter avec `Upload outcome unknown`. Attendez que le registre expose l'archive et réessayez la même commande. L'absence d'un paquet ne suffit pas à autoriser un autre téléversement. Seul un refus d'autorisation correspondant (`E401`, `ENEEDAUTH`, `E403` ou `EOTP`) permet une nouvelle tentative. Si le journal contient des résultats contradictoires, conservez-le ainsi que les archives d'origine pour investigation. Ne supprimez jamais d'entrées pour forcer une nouvelle tentative.

### Reprendre lorsque GitHub rejette la clé SSH {#resume-when-github-rejects-the-ssh-key}

Vérifiez `git ls-remote --tags origin` et `gh auth status` séparément. Le transport Git et l'accès à l'API GitHub sont indépendants. Restaurez l'identité approuvée et répétez l'étape interrompue avec les entrées d'origine.

## Utiliser la bibliothèque dans un autre espace de travail {#use-the-library-in-another-workspace}

Supposons qu'un espace de travail pnpm publie `@example/catalog` sur npm. Marquez sa racine comme `private` s'il ne gère que l'espace de travail. Donnez à chaque paquet public une version et un script `build`. Gardez les preuves générées hors de Git en ajoutant `node_modules/`, `.release-artifacts/`, `.xec/cache/` et `.xec/.tmp/` à `.gitignore`. Conservez les archives acceptées et le journal disponibles pour les reprises.

[Configurez les lectures de paquets](../introduction/installation.md#project-installation) et figez le pilote à la racine de l'espace de travail.

```sh
pnpm add --workspace-root --save-dev --save-exact @xec-sh/cli@0.13.10
```

Enregistrez le code suivant sous `.xec/commands/release.ts`. Remplacez ensemble la portée, le paquet requis et le dépôt GitHub. Sélectionnez un workflow qui s'exécute lors des push sur la branche de publication. Un workflow déclenché uniquement par des tags ou des pull requests ne peut pas satisfaire cette vérification.

```ts
import { fileURLToPath } from 'node:url';
import { workspaceRelease } from '@xec-sh/cli/release';

export const command = workspaceRelease({
  root: fileURLToPath(new URL('../../', import.meta.url)),
  scope: '@example',
  requiredPackages: ['@example/catalog'],
  repository: 'example/sample',
  requiredCI: { workflow: 'ci.yml', branch: 'main' },
});
```

Le build par défaut exécute les espaces de travail publics dans l'ordre des dépendances. Ne fournissez `build` que pour remplacer ce build. Pour vérifier les véritables fichiers empaquetés avant le scellement, utilisez un [vérificateur d'archive typé](../scripting/basics/typescript-setup.md#complete-typescript-example) comme `verifyArtifact`.

La destination de publication par défaut est npm même lorsque pnpm installe les dépendances depuis un miroir. Pour une portée Omnitron approuvée, définissez `registry` sur `https://registry.omnitron.dev/` et suivez les étapes de [publication gérée](#full-release). La publication gérée requiert une version stable et s'exécute hors CI.

## Exécuter la recette via Xec {#run-the-recipe-through-xec}

Validez la commande, les manifestes, le fichier verrou et les règles d'exclusion. Exécutez les vérifications locales suivantes depuis une copie de travail propre. Remplacez `1.2.0` par votre version proposée.

```sh
pnpm exec xec release --help
pnpm exec xec release --list-packages
pnpm exec xec release 1.2.0 --prepare --dry-run
```

Vérifiez l'inventaire, le dépôt, le registre et le workflow. La liste affiche tous les espaces de travail publics. Le plan vérifie également la portée et les paquets requis. Confirmez chaque étape séparément. Pour la destination npm de l'exemple, utilisez ces commandes avec un éditeur npm configuré et une CLI GitHub authentifiée.

```sh
pnpm exec xec release 1.2.0 --prepare --yes
pnpm exec xec release 1.2.0 --push --yes
# Wait for ci.yml to succeed on main at the exact pushed commit.
pnpm exec xec release 1.2.0 --ship --yes
```

## Choisir une API publique {#public-release-api}

| Besoin | API publique |
| --- | --- |
| Enregistrer le workflow pnpm complet avec aide et options natives | `workspaceRelease` depuis `@xec-sh/cli/release` |
| Inspecter localement les preuves Git et de paquets par programmation | `planRelease(root, version)` depuis `@xec-sh/ops/release`. Vérifiez `blockers` dans son résultat. |
| Accepter une archive spécifique au projet | `PrepareReleaseOptions['verifyArtifact']` depuis `@xec-sh/ops/release` |
| Intégrer un producteur existant sous son propre verrou de publication | `shipRelease` depuis `@xec-sh/ops/release` |

Pour le dernier cas, fournissez l'inventaire accepté, le commit exact, le dépôt, les notes et la politique CI. Le rappel `publish` de l'appelant réconcilie les téléversements manquants. Le rappel distinct `verifyRegistry` doit vérifier l'ensemble du lot et lever une erreur à la moindre divergence. La création sur GitHub ne s'exécute qu'après la réussite de cette vérification.

### Inspecter une archive ou accepter un lot {#accept-a-batch}

Ces API sont disponibles dans Xec 0.13.10. Mettez à niveau ensemble le pilote figé et la bibliothèque Ops avant de les utiliser.

Utilisez `verifyArtifact` lorsque la vérification porte sur un seul paquet. Son `manifest` et son `files` proviennent de la même passe de validation qui a vérifié les points d'entrée empaquetés. Par exemple, `files.has('binding.gyp')` détecte une entrée d'installation native implicite sans lancer un autre processus tar. Les chemins sont relatifs à la racine du paquet et excluent les répertoires. Un consommateur indépendant peut appeler `inspectPackedPackage(root, file, pkg, run)` pour obtenir la même paire. Vérifiez le SHA-512 attendu avec `verifyReleaseArtifact(artifact)` lors de la lecture d'un fichier préalablement scellé.

Utilisez `verifyArtifacts({ workspace, artifacts, run, signal })` pour une vérification d'intégration qui nécessite plusieurs paquets issus d'un même build. Elle s'exécute une fois après la réussite de tous les vérificateurs individuels. Sélectionnez les archives par nom de paquet dans la liste immuable, exécutez le consommateur via `run` et levez une erreur au moindre échec. Xec vérifie à nouveau l'inventaire et l'intégrité de chaque archive avant la conservation. Une vérification annulée ou échouée empêche le scellement. Lorsque vous utilisez `retainProducer`, placez l'acceptation dans son rappel `verify` à la place. Ce rappel reçoit un nouvel instantané des sources et ne peut être combiné avec aucun des deux vérificateurs d'espace de travail.

### Vérifier la progression locale et les preuves CI {#release-evidence}

`publicationProgress(prepared, registry)` lit le journal local pour une destination. Elle retourne les comptes pour `total`, `confirmed` et `unattempted`, les noms pour `waiting` et `uncertain`, ainsi que le nom du paquet et le code de refus pour chaque entrée `rejected`. Elle ne téléverse jamais et ne contacte pas le registre. Utilisez `verifyPublishedRelease` pour une relecture indépendante du registre.

Lorsqu'un workflow peut réussir avec des jobs ignorés, fournissez les noms d'affichage exacts des jobs dans `requiredCI.jobs`. Xec vérifie un résultat réussi par nom sur le dernier push et contrôle que l'exécution et la tentative sont inchangées avant de publier. Pour une tentative de workflow sélectionnée séparément, appelez `verifyReleaseJobs(root, { repository, id, attempt, jobs }, run)` après avoir vérifié sa source. Les correspondances dupliquées, les listes de jobs incomplètes et les workflows comportant plus de 100 jobs arrêtent la vérification.

## Voir aussi {#see-also}

- [Modules Ops](./index.md)
- [Première automatisation](../guides/automation/first-automation.md)
