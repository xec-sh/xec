---
title: "Variables d'environnement"
description: "Entrées de configuration, environnements de processus enfants et secrets sans autorité implicite"
slug: "/fr/docs/configuration/variables/environment"
locale: "fr"
canonicalId: "configuration/variables/environment"
canonicalSha256: "5017ea94d93283dd"
---

# Variables d'environnement {#environment-variables}

Utilisez les variables d'environnement pour les valeurs fournies par un poste de travail, un exécuteur CI ou un gestionnaire de services. Conservez les définitions d'opérations, la sélection des cibles et la validation dans la configuration relue du projet. Une valeur ne vaut pas autorisation d'exécuter une commande.

Trois environnements sont distincts : le processus exécutant Xec, la configuration résolue par Xec et le processus enfant ou la cible distante. Définir une variable de configuration ne l'exporte pas automatiquement vers un processus enfant ni vers un hôte distant.

:::note Portée de version
Le traitement littéral des entrées à l'exécution, l'interpolation sûre des tâches, les aperçus sans commande et `envMode: 'replace'` décrivent l'implémentation de la version 0.13.0.
Ne présumez pas ces garanties dans la version publiée Xec 0.12.0. Gardez les valeurs non fiables hors de la configuration exécutable sur cette version ; mettez à niveau avant de vous reposer sur ces frontières. Les exemples qui se contentent de lire des valeurs d'environnement ordinaires n'ont pas besoin du mode de remplacement.
:::

## Types de variables d'environnement {#environment-variable-types}

### Paramètres Xec {#1-xec-system-variables}

| Variable | Rôle |
| --- | --- |
| `XEC_CONFIG` | Fichier de configuration supplémentaire, fusionné par-dessus la configuration du projet |
| `XEC_PROFILE` | Profil sélectionné lorsque l'appelant n'en a pas choisi explicitement |
| `XEC_HOME_DIR` | Répertoire de configuration global ; vaut `~/.xec` par défaut |
| `XEC_COMMANDS_PATH` | Répertoires supplémentaires de commandes de projet |
| `XEC_DEBUG` | Active la sortie de diagnostic ; désactivez-la en fonctionnement normal |
| `NO_COLOR` | Demande une sortie terminal sans couleur |

Les chemins de commandes utilisent le délimiteur de liste de chemins de la plateforme en développement : `:` sur POSIX, `;` sur Windows. Xec 0.12.0 découpe ce paramètre sur `:`, ce qui ne convient pas à un chemin avec lettre de lecteur sous Windows. Les répertoires de commandes contiennent du code exécutable ; n'ajoutez que des répertoires de confiance. `XEC_NO_INTERACTIVE` est consommé par la génération d'échafaudage ; ce n'est **pas** une garantie universelle que chaque commande évitera les invites interactives. Utilisez les options non interactives explicites et le comportement CI documenté de chaque commande.

### Variables de configuration {#2-configuration-variables}

Utilisez `XEC_VARS_` pour les données de configuration. Chaque tiret bas devient un séparateur de chemin et les valeurs restent des chaînes de caractères :

```bash
XEC_VARS_DATABASE_HOST=db.example.com pnpm exec xec config get vars.database.host
```

Cela surcharge `vars.database.host`, et non `vars.database_host`. Pour une clé contenant un tiret bas, déclarez-la en YAML et référencez une variable d'environnement ordinaire avec `${env.NAME}`. N'utilisez pas de noms `XEC_` arbitraires pour des paramètres applicatifs. Le chargeur associe les noms préfixés à des chemins de configuration ; les chemins non pris en charge peuvent faire échouer la validation. La version de développement rejette les tentatives de définir `tasks` ou `profiles` via des surcharges d'environnement.

### Secrets {#3-secret-variables}

Le fournisseur de secrets `env` lit `SECRET_` par défaut. Par exemple, `${secrets.api-key}` lit `SECRET_API_KEY` : la clé est passée en majuscules et les points/tirets deviennent des tirets bas. Fournissez la valeur via l'environnement du processus Xec, et non dans un fichier versionné ou un argument de ligne de commande. Consultez [gestion des secrets](#secret-management).

### Variables d'application {#4-user-environment-variables}

Les noms tels que `APP_API_URL`, `NODE_ENV` et `PATH` appartiennent à l'application ou à l'hôte. Xec les lit via `${env.NAME}` dans la configuration ou `process.env.NAME` dans un script local. Utilisez un préfixe applicatif plutôt que le préfixe réservé `XEC_`. Préservez les variables de l'hôte telles que `HOME` et `PATH`, sauf si l'opération exige explicitement une valeur différente.

## Utilisation des variables d'environnement {#using-environment-variables}

### Valeurs de configuration {#in-configuration-files}

```yaml
version: '1.0'
vars:
  apiUrl: ${env.APP_API_URL:http://localhost:3000}
  mode: ${env.NODE_ENV:development}
```

Une valeur non définie sans valeur par défaut provoque une erreur. Une chaîne vide est une valeur fournie ; elle n'active pas la valeur par défaut. L'interpolateur de développement accepte à la fois `${env.NAME:default}` et `${env.NAME:-default}` avec la même sémantique **si non défini uniquement** ; il ne s'agit pas de l'opérateur `:-` (vide ou non défini) du shell.

Les valeurs d'environnement, les paramètres de tâches, les résultats de secrets et les sorties de commandes restent littéraux en développement, même lorsque leur texte contient `${cmd:...}`. Les modèles de configuration relus peuvent référencer d'autres variables ; les données d'exécution ne peuvent pas devenir récursivement du texte de modèle exécutable. Cela ne transforme pas un fichier de configuration en bac à sable : les expressions `${cmd:...}` écrites dans le fichier sont du code exécutable et exigent la [confiance de configuration](../../commands/built-in/config.md).

### Tâches de commande {#in-tasks}

```yaml
version: '1.0'
tasks:
  show-mode:
    command: node -e 'console.log(process.env.NODE_ENV)'
    env:
      NODE_ENV: ${env.APP_MODE:development}
```

Exécutez `pnpm exec xec run show-mode`. Le champ `env` de la tâche fournit des valeurs au processus enfant ; il ne remplace pas l'environnement local hérité. Pour une tâche multi-étapes, les valeurs d'étape surchargent celles de la tâche, et les options d'exécution explicites surchargent les deux. Les valeurs par défaut de la cible sont appliquées avant celles de la tâche et de l'exécution. Une cible distante reçoit ses valeurs déclarées ; ne présumez pas que l'ensemble de votre environnement local est transmis.

Pour les arguments de commande interpolés, laissez Xec gérer l'échappement. En développement, `${params.name}` est traité comme donnée, y compris à l'intérieur de mots quotés POSIX/PowerShell ordinaires. Les références après des échappements shell, dans des commentaires ou dans des programmes shell imbriqués ambigus sont rejetées ; les tableaux d'arguments ne peuvent pas figurer à l'intérieur de guillemets. Privilégiez l'interpolation sans guillemets et l'`argv` explicite autant que possible. Ne construisez pas de texte de commande shell à partir de chaînes non fiables.

### Scripts {#in-scripts}

Le champ `script` d'une tâche est un chemin de fichier, et non un corps JavaScript en ligne. Ce script vérifie la présence de variables sans afficher les identifiants :

```ts
// verify-environment.ts
const required = ['APP_API_URL', 'SECRET_API_KEY'];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  throw new Error(`Missing environment variables: ${missing.join(', ')}`);
}
console.log('Required environment variables are present');
```

Exécutez `pnpm exec xec run ./verify-environment.ts`. Les scripts s'exécutent localement dans le processus Xec. Les valeurs d'environnement par défaut de la tâche et de la cible s'appliquent à leur moteur de commande `$target` ; elles ne réécrivent pas `process.env`, ne déplacent pas le script sur une machine distante et n'isolent pas ses imports. Utilisez une tâche de commande pour un processus enfant détenu séparément.

## Priorité des variables d'environnement {#environment-variable-precedence}

Les sources de configuration fusionnent de la priorité la plus faible à la plus élevée :

1. Valeurs par défaut intégrées.
2. Configuration globale dans `XEC_HOME_DIR` (normalement `~/.xec`).
3. Configuration du projet.
4. Le fichier sélectionné par `XEC_CONFIG`.
5. Surcharges d'environnement préfixées telles que `XEC_VARS_PORT`.
6. Les surcharges de variables et de cibles du profil actif.

Les valeurs du profil peuvent donc surcharger `XEC_VARS_PORT`. Il s'agit de la priorité de configuration, distincte de la fusion d'environnement du processus enfant. Pour une valeur non secrète, inspectez le résultat avec `pnpm exec xec config get vars.port` ; ne déversez pas la configuration résolue contenant des identifiants dans les journaux CI.

## Définition des variables d'environnement {#setting-environment-variables}

### Invocation courante ou shell {#shell-export}

Dans les shells POSIX, préfixez une invocation :

```bash
APP_MODE=development pnpm exec xec run show-mode
```

Dans PowerShell, définissez l'environnement du processus avant d'invoquer la même commande :

```powershell
$env:APP_MODE = 'development'
pnpm exec xec run show-mode
```

Ces exemples supposent la présence de la tâche `show-mode` ci-dessus. Ils ne créent pas de paramètre persistant sur l'hôte et ne déploient pas d'application.

### Fichiers `.env` {#env-files}

Xec ne charge pas automatiquement les fichiers `.env`, et `dotenv` n'est pas un fournisseur de secrets implémenté. Utilisez l'injection d'environnement de votre système CI/gestionnaire de services ou un chargeur explicite et de confiance avant de démarrer Xec. La commande shell `source` exécute un fichier comme du code ; ce n'est pas un analyseur dotenv sûr. Évitez `export $(cat .env | xargs)`, qui perd le quotage et peut exposer des valeurs. Gardez les vrais fichiers `.env` hors du contrôle de version ; un fichier `.env.example` ne doit contenir que des noms et des valeurs par défaut inoffensives.

### Tâches CI {#cicd-systems}

Fournissez les secrets via l'environnement protégé du système CI, limité à l'étape qui en a besoin. Installez les dépendances verrouillées du projet avant `pnpm exec xec run <task>`. Passez en revue quelles révisions de workflow et contributions non fiables peuvent accéder à ces valeurs. Xec ne configure pas les permissions CI, ne provisionne pas de secrets et ne rend pas un déploiement répété sûr simplement parce qu'il s'agit d'une tâche.

### GitHub Actions {#github-actions}

Définissez les entrées non secrètes dans le bloc `env` du job ou de l'étape et injectez les identifiants depuis le magasin de secrets du dépôt ou de l'environnement. Restreignez les environnements de déploiement et les permissions indépendamment de Xec. Un checkout, l'installation des dépendances et une étape `run` explicite sont requis ; un bloc `env` seul ne constitue pas un workflow.

### GitLab CI {#gitlab-ci}

Utilisez des variables CI protégées, limitées à l'environnement et au job prévus. Masquer les journaux n'empêche pas un job de lire son environnement ; vérifiez le code du job et la confiance accordée à l'exécuteur avant de fournir des identifiants.

### Jenkins {#jenkins}

Liez les identifiants à l'intérieur de l'étape de pipeline concernée. Invoquez-y la même commande projet Xec verrouillée ; ne placez pas de valeurs d'identifiants dans des chaînes de commandes shell et ne les persistez pas dans une configuration projet générée.

## Sélection du profil via l'environnement {#profile-selection-via-environment}

### Valeur par défaut de la session {#default-profile}

`XEC_PROFILE` sélectionne un profil déclaré pour les commandes qui chargent la configuration du projet. Il n'affecte pas un script indépendant par sa seule présence. Utilisez un environnement explicite ou un job CI relu plutôt que de deviner un profil de production à partir du nom d'utilisateur, du nom de branche ou de la présence de `CI`.

### Une seule invocation {#override-profile}

```bash
XEC_PROFILE=staging pnpm exec xec run show-mode
```

Cela suppose qu'un profil `staging` existe. Un profil explicite passé par un appelant d'API prévaut sur `XEC_PROFILE`. Consultez [les profils](../profiles/overview.md) pour les déclarations et l'héritage.

### Sélection explicite en automatisation {#dynamic-profile-selection}

Un job CI peut choisir un profil relu à partir de son entrée d'environnement déclarée. Validez ce choix avant d'invoquer Xec et rejetez les valeurs inconnues ; n'utilisez pas la production comme solution de repli pour une branche ou un utilisateur non reconnu.

## Gestion des secrets {#secret-management}

### Fournisseur d'environnement {#environment-based-secrets}

```yaml
version: '1.0'
secrets:
  provider: env
  config:
    prefix: SECRET_
vars:
  apiKey: ${secrets.api-key}
```

Fournissez `SECRET_API_KEY` avant de charger cette configuration. Une valeur vide du fournisseur est traitée comme manquante ; n'utilisez pas un secret vide comme valeur sentinelle. Les fournisseurs implémentés sont `local`, `env` et `git` ; Vault, AWS Secrets Manager, 1Password et dotenv ne sont pas implémentés. La recherche de secrets dispose également d'un repli sur l'environnement `SECRET_` ; un préfixe de fournisseur personnalisé ne constitue pas une frontière d'isolation.

Les écritures du fournisseur vers `env` ne modifient que le processus courant. Elles ne persistent pas entre invocations et ne mettent pas à jour un magasin de secrets CI. Ne placez pas de secrets dans `vars` à moins qu'un consommateur n'ait besoin de cette valeur résolue, et n'affichez jamais le résultat complet.

## Débogage des variables d'environnement {#debugging-environment-variables}

### Tracer une entrée non secrète {#trace-variable-resolution}

Suivez l'entrée nommée à travers son environnement hôte, sa référence de configuration et son affectation `env` au processus enfant. Inspectez sa présence à chaque frontière plutôt que d'afficher toutes les valeurs d'environnement ou de configuration. La [liste de priorité](#environment-variable-precedence) explique quel profil rédigé peut la surcharger.

### Tester une surcharge {#test-variable-override}

```bash
XEC_VARS_PORT=3000 pnpm exec xec config get vars.port
```

Utilisez une valeur inoffensive et le profil prévu par le projet. Cela vérifie la résolution, et non si l'application accepte ce port ni si un processus distant l'a reçu.

## Modèles courants {#common-patterns}

### Développement {#development-environment}

Conservez les adresses d'API locales et les modes dans un profil de développement ou des valeurs par défaut non secrètes. Exigez les identifiants explicitement. Évitez un `DEBUG=*` généralisé dans les exemples susceptibles d'être copiés dans des environnements partagés.

### Production {#production-environment}

Laissez le gestionnaire de services ou l'environnement CI protégé fournir les secrets d'exécution. Sélectionnez explicitement la cible de déploiement et le profil. N'enregistrez pas une configuration résolue contenant des identifiants comme artefact de publication réutilisable.

### Docker {#docker-environment}

Déclarez l'environnement du conteneur via la cible Docker ou sa configuration de déploiement propriétaire. N'intégrez pas de secrets dans les instructions `ENV` d'un Dockerfile ni dans les couches d'image. Le `process.env` local n'est pas l'environnement du conteneur.

### Kubernetes {#kubernetes-environment}

Utilisez les références d'environnement/Secret relues de la charge de travail et les contrôles d'accès Kubernetes. Passer des valeurs à une commande `kubectl exec` ne met pas à jour un Deployment et ne fait pas tourner ses pods. Xec ne fournit pas ces effets de cycle de vie implicitement.

## Bonnes pratiques de sécurité {#security-best-practices}

### Garder les identifiants hors du code source {#1-never-commit-secrets}

Gardez les identifiants, les vrais fichiers d'environnement et la configuration résolue hors de Git. Ignorer un fichier après l'avoir commité ne supprime pas son historique ; renouvelez les identifiants exposés via leur propriétaire. Utilisez les [fournisseurs de secrets](#secret-management) pour fournir des données sans les intégrer dans le texte des commandes.

### Choisir le propriétaire du secret {#2-use-secret-management}

Utilisez le fournisseur propriétaire de l'identifiant, avec un accès limité à l'opération. Une variable d'environnement est un moyen de transport pour une valeur, pas un stockage chiffré ni un service persistant de gestion des secrets.

### Valider avant les effets {#3-validate-required-variables}

Vérifiez les noms requis, les formats de valeurs et la cible sélectionnée avant de démarrer une mutation. Une dépendance de tâche ou une vérification explicite par script peut porter cette validation ; il n'existe pas de contrat de tâche `hooks.before`. Une simulation à blanc (`dry-run`) est un aperçu, pas une autorisation d'ignorer la validation ni une preuve qu'un déploiement réussira.

### Limiter les sorties {#4-sanitize-output}

Signalez les noms des variables manquantes, pas leurs valeurs. La censure dans les diagnostics est un filet de sécurité, pas une garantie que tout secret spécifique à une application sera reconnu. Les flux bruts stdout/stderr de l'API sont intentionnellement accessibles à l'appelant ; assainissez ce que vous publiez dans les journaux ou les rapports.

### Limiter les entrées des processus enfants {#5-use-minimal-exposure}

Une table `env` est normalement **fusionnée** avec les variables locales héritées. Ce n'est pas une liste d'autorisation. Le Core en développement prend en charge explicitement `envMode: 'replace'` en local, également transmis par Pipeline et les opérations de publication. Ce mode ne transmet que la table fournie, y compris un `PATH` explicite lorsque nécessaire ; une table omise signifie un environnement vide. Les adaptateurs distants rejettent le mode de remplacement avant l'exécution. Consultez [les environnements Pipeline](../../ops/pipeline.md) et [les entrées de publication](../../ops/release.md).

Le mode de remplacement limite les entrées du processus ; il ne confine pas le système de fichiers, le réseau ni l'accès noyau. Le champ `env` des tâches YAML ne l'active pas. Choisissez l'API d'exécution appropriée et l'identité de processus/conteneur à moindre privilège adaptée à l'opération.

## Dépannage {#troubleshooting}

### Valeurs manquantes {#variable-not-found}

Vérifiez la présence sans exposer de valeur :

```bash
pnpm exec xec -e 'console.log("APP_API_URL present:", process.env.APP_API_URL !== undefined)'
```

Si le chargement de la configuration échoue, vérifiez que la variable est exportée vers le processus Xec et que la casse correspond. Une valeur dans un fichier de shell parent ou un service distant n'est pas automatiquement disponible localement. N'inspectez que des clés de configuration non secrètes connues.

### Priorité inattendue {#variable-not-overriding}

Vérifiez le profil actif et l'ordre des sources de configuration ci-dessus. `XEC_VARS_APP_NAME` signifie `vars.app.name`, et non `vars.app_name`. Les surcharges d'environnement sont des chaînes de caractères ; validez et convertissez les entrées numériques ou booléennes applicatives à leur frontière propriétaire. Désactivez `XEC_DEBUG` après le diagnostic et relisez tout journal de débogage avant de le partager.

### Caractères spéciaux {#special-characters}

Protégez les valeurs selon le shell hôte avant le démarrage de Xec. Par exemple, les guillemets simples POSIX préservent littéralement `$`, les accents graves et les espaces :

```bash
APP_LABEL='release $candidate with spaces' pnpm exec xec -e 'console.log(process.env.APP_LABEL)'
```

L'interpolation Xec et l'analyse du shell sont deux étapes distinctes. Évitez une seconde analyse shell des données d'exécution ; utilisez des arguments de modèle ou un `argv` explicite via Core.

## Notes spécifiques aux plateformes {#platform-specific-notes}

### Linux et macOS {#linuxmacos}

Les exports affectent le shell courant et ses descendants. Un gestionnaire de services peut utiliser un environnement différent de celui d'un shell interactif. Ne supposez pas que la modification d'un fichier de démarrage de shell met à jour un service déjà en cours d'exécution.

### Windows {#windows}

PowerShell `$env:NAME` et CMD `set NAME=value` affectent l'arborescence de processus courante. Les paramètres persistants utilisateur/machine affectent les processus futurs, pas une instance Xec en cours d'exécution. Utilisez `;` pour les listes de répertoires de commandes avec la CLI de développement.

### WSL {#wsl}

Les processus Windows et WSL ont des conventions d'environnement et de chemins distinctes. Ne transmettez que les valeurs nommées dont vous avez besoin ; ne partagez pas tout un environnement contenant des secrets et ne mélangez pas des chemins de commandes Windows avec des chemins Linux.

## Configuration maintenable {#best-practices}

### Documenter les noms requis {#1-document-required-variables}

Pour chaque entrée, documentez son propriétaire, son format attendu, si elle est requise et si elle peut apparaître dans les journaux. Une liste dans un README est une documentation, pas une validation exécutable ; la tâche ou l'application doit effectuer le contrôle.

### Fournir des exemples inoffensifs {#2-provide-example-configuration}

Un fichier `.env.example` peut lister des valeurs par défaut locales non secrètes et des emplacements vides pour les identifiants requis. Expliquez comment le runtime choisi le charge ; Xec ne charge pas implicitement des fichiers simplement parce qu'ils portent ce nom.

### Garder des espaces de noms clairs {#4-use-consistent-naming}

Réservez `XEC_` aux paramètres et surcharges Xec. Utilisez un préfixe applicatif stable pour les valeurs ordinaires et le préfixe configuré du fournisseur de secrets pour les identifiants.

### Regrouper la configuration délibérément {#5-group-related-variables}

Utilisez des objets `vars` imbriqués pour les paramètres liés et validez-les ensemble. N'oubliez pas que `XEC_VARS_DATABASE_HOST` adresse un chemin imbriqué ; les tirets bas sont des séparateurs, et non des caractères littéraux dans cette syntaxe de surcharge.

## Voir aussi {#see-also}

- [Variables](./overview.md) : références et interpolation.
- [Profils](../profiles/overview.md) : configuration relue spécifique à un environnement.
- [Commandes de configuration](../../commands/built-in/config.md) : inspection et confiance.
- [Tâches](../tasks/overview.md) : opérations exécutables et dépendances.
