---
title: "Validation de la configuration"
description: "Vérifier la configuration, interpréter le résultat et ajouter des contrôles préalables explicites sans exécuter de déploiement."
slug: "/fr/docs/configuration/advanced/validation"
locale: "fr"
canonicalId: "configuration/advanced/validation"
canonicalSha256: "2ffc2465c3fd1ac8"
---

# Validation de la configuration {#configuration-validation}

Vérifiez la configuration avant d'exécuter une opération. Distinguez trois questions :
le document est-il chargeable, sa configuration est-elle prise en charge et la cible
prévue peut-elle effectuer l'opération ? Une vérification de configuration réussie
ne répond qu'aux contrôles qu'elle a réellement effectués ; ce n'est pas un reçu de
déploiement.

:::warning Limitation de Xec 0.13.0
La CLI peut signaler une configuration par défaut valide après qu'un fichier YAML
mal formé a été ignoré par le chargeur non strict. N'utilisez pas `xec config validate`
seul comme contrôle d'admission bloquant pour un fichier non fiable ou nouvellement
modifié. La vérification stricte explicite par bibliothèque ci-dessous rejette les
échecs de chargement. Cette limitation demeure en 0.13.0. La version suivante
rejette les fichiers de configuration mal formés ou illisibles dans tous les modes
de chargement et rejette un fichier explicitement sélectionné manquant. Les chemins
de découverte facultatifs peuvent toujours être absents. Tant que cette version n'est
pas installée, utilisez la vérification stricte ci-dessous.
:::

## Ce qui est vérifié {#validation-levels}

| Couche | Vérifie | N'établit pas |
| --- | --- | --- |
| Chargement | Analyse YAML, sélection de la source, résolution de profil et interpolation des valeurs | Que chaque fichier attendu a été chargé par un appelant non strict |
| Configuration | Syntaxe de version, champs de cible, définitions de tâches, héritage de profil, fournisseurs de secrets pris en charge et valeurs par défaut des commandes CLI | La connectivité distante ou la disponibilité de l'application |
| Préflight d'opération | Contrôles explicitement implémentés par votre tâche ou application | Restauration automatique, exécution exactement une fois ou autorisation de modifier une cible |

La validation peut charger la configuration. Un `${cmd:...}` déclaré est du code
exécutable, et les fournisseurs de secrets peuvent lire un état externe. Utilisez
`evaluateCommands: false` pour une vérification par bibliothèque qui doit refuser ces
évaluations. Un refus signifie que la valeur n'a pas pu être établie selon cette
politique.

### Validation de schéma {#1-schema-validation}
Le validateur vérifie les champs de configuration pris en charge. Il ne garantit pas
une vérification JSON Schema complète de toute valeur arbitraire sous `vars`.

### Validation sémantique {#2-semantic-validation}
L'analyse des tâches, l'héritage de profil et les schémas de valeurs par défaut des
commandes fournissent des contrôles distincts. Des valeurs d'exécution manquantes ou
la résolution de cible peuvent échouer plus tard à l'exécution.

### Validation à l'exécution {#3-runtime-validation}
Exécutez des sondes explicites et bornées contre la cible prévue. La validation de
configuration elle-même n'exécute pas de test de disponibilité distant.

## Forme de la configuration {#configuration-schema}

### Structure {#schema-structure}
Une configuration comporte une `version` et les sections facultatives `vars`,
`targets`, `tasks`, `profiles`, `scripts`, `commands` et `secrets`. Consultez la
[référence de configuration](../config-file.md) pour chaque contrat pris en charge.

### Types {#type-validation}
Conservez les nombres et les booléens typés en YAML. Les surcharges d'environnement
sont des chaînes ; validez les conversions propres à l'application plutôt que de
supposer une coercition implicite.

## Inspecter une configuration {#validation-commands}

### Validation de base {#basic-validation}

Exécutez ces commandes dans un projet disposant d'une configuration relue :

```bash
pnpm exec xec config validate
pnpm exec xec config --output json validate
pnpm exec xec config --config .xec/config.yaml --profile staging validate
pnpm exec xec config tasks validate
```

`--config` sélectionne le fichier et `--profile` sélectionne l'environnement.
`tasks validate` vérifie les définitions de tâches ; il ne les exécute pas.
`config validate` n'a pas d'option `--runtime`, `--strict`, `--targets`,
`--errors-only` ni `--report`. Utilisez `xec config --help` et l'aide des
sous-commandes pour le schéma de commande installé.

### Validation détaillée {#detailed-validation}
Le résultat JSON sépare les erreurs et les avertissements. Il emprunte le même
chemin de validation que la sortie lisible par l'humain, avec les mêmes limites.

Inspectez les valeurs résolues séparément :

```bash
pnpm exec xec config list --path targets
pnpm exec xec config get vars.region
pnpm exec xec config --profile staging view
pnpm exec xec inspect tasks check --explain
```

La configuration résolue peut contenir des valeurs sensibles. Évitez de collecter
une configuration entière dans un journal CI partagé ; ne sélectionnez que les
champs nécessaires au diagnostic.

### Validation sélective {#selective-validation}
`config tasks validate` vérifie les définitions de tâches. Pour une autre section,
sélectionnez-la avec `config list --path` et ajoutez la vérification typée de
l'application propriétaire ; il n'existe pas de commutateur générique `--targets`
ou `--variables`.

## Rejeter explicitement les échecs de chargement {#custom-validation}

### Scripts de validation {#validation-scripts}

Installez `@xec-sh/ops` comme dépendance de projet épinglée. Enregistrez ceci sous
`.xec/check-config.ts` et exécutez `pnpm exec xec run .xec/check-config.ts` :

```typescript
import { ConfigurationManager } from '@xec-sh/ops';

const manager = new ConfigurationManager({
  projectRoot: process.cwd(),
  configFilePath: '.xec/config.yaml',
  strict: true,
  evaluateCommands: false,
});

await manager.load();
const diagnostics = await manager.validate();
if (diagnostics.length > 0) {
  throw new Error(diagnostics.map(item => `${item.path}: ${item.message}`).join('\n'));
}
console.log('Configuration loaded and validated');
```

Un fichier sélectionné manquant ou mal formé est rejeté. Le chargement strict rejette
les avertissements de validation aussi bien que les erreurs. Cette vérification Ops
ne remplace pas la validation par la CLI des options de commandes intégrées ; utilisez
les deux lorsque la configuration déclare `commands`. Si la validation nécessite un
secret ou un fournisseur exécutable, décidez explicitement de son périmètre autorisé
au lieu de substituer une valeur vide.

### Validation pré-exécution {#pre-execution-validation}

Une tâche de script YAML référence ce fichier ; elle ne contient pas de JavaScript en ligne :

```yaml
version: "1.0"
tasks:
  check-config:
    script: .xec/check-config.ts
  check:
    steps:
      - task: check-config
      - command: pnpm typecheck
```

### Règles applicatives {#validation-rules}

Utilisez une première étape explicite pour le contrôle préalable. Les champs de tâche
`hooks`, `dependsOn`, `schedule` et les règles `validation` arbitraires ne sont pas
implémentés. Pour les graphes de dépendances, utilisez l'[API Pipeline](../../ops/pipeline.md) ;
pour les règles propres à l'application, écrivez une fonction typée appelée par la tâche.

## Diagnostiquer une configuration rejetée {#common-validation-errors}

| Diagnostic | Vérification |
| --- | --- |
| Échec de chargement YAML | Syntaxe et fichier exact sélectionné par `--config` ou `configFilePath` |
| Version manquante ou invalide | Une `version` de configuration telle que `"1.0"` ; elle est distincte de la version du paquet Xec |
| Port SSH invalide | Un nombre compris entre 1 et 65535 |
| Référence de conteneur ou de pod manquante | Les champs de cible `container`/`image` ou `pod`/`selector` |
| Tâche invalide | Exactement un parmi `command`, `script` ou `steps`, plus les champs de tâche pris en charge |
| Erreur d'héritage de profil | Le profil de base nommé existe et l'héritage est acyclique |
| Fournisseur de secrets non pris en charge | Un fournisseur implémenté : `local`, `env` ou `git` |
| Valeur par défaut de commande invalide | Le nom et le type de l'option dans le schéma CLI réel de cette commande |

### Champs obligatoires manquants {#missing-required-fields}
Validez la configuration effective et confirmez que la source prévue a été chargée.
Les valeurs par défaut peuvent fournir des valeurs ; leur présence ne prouve pas que
le fichier les ait déclarées.

### Références invalides {#invalid-references}
Vérifiez l'identifiant de cible ou de tâche imbriquée par rapport à la configuration
prévue. Une forme valide ne prouve pas à elle seule qu'une ressource distante existe.

### Dépendances circulaires {#circular-dependencies}
Supprimez les cycles dans l'héritage de profil et les appels de tâches imbriqués.
Pour un DAG de dépendances, utilisez l'API Pipeline plutôt que des champs d'étape de
tâche `dependsOn` non pris en charge.

### Incompatibilités de types {#type-mismatches}
Utilisez le type de paramètre de tâche déclaré et convertissez explicitement les
entrées externes. Une chaîne telle que `"8080"` n'est pas automatiquement une valeur
de port au niveau applicatif.

Les variables sont des données, pas une déclaration de schéma : définir `vars.port`
n'établit ni minimum, ni maximum, ni règle métier. Déclarez les types de paramètres
de tâche le cas échéant et validez les contraintes métier dans le code. Pour les
valeurs non définies, n'utilisez une valeur par défaut délibérée que lorsqu'elle
possède une signification opérationnelle valide.

## Variables {#variable-validation}

### Variables non définies {#undefined-variables}
Fournissez explicitement les valeurs requises. Une valeur par défaut doit représenter
un choix valide, et non masquer un identifiant d'accès, une cible ou une identité de
version manquante.

### Résolution {#variable-resolution}
Utilisez `config get vars.NAME` pour une valeur sélectionnée. Les paramètres de tâche
sont résolus dans le contexte d'invocation ; inspecter une définition ne fournit pas
ses entrées d'exécution.

### Références circulaires {#circular-references}
Gardez les références de variables déclarées acycliques. La vérification d'autoréférence
directe du validateur ne prouve pas que tout graphe d'interpolation possible se résoudra.

## Cibles {#target-validation}

### Connectivité {#connectivity-testing}
Choisissez explicitement une sonde en lecture seule et une échéance. Une sonde réussie
ne prouve que la capacité et la cible observées à cet instant.

### SSH {#ssh-target-validation}
Le schéma vérifie l'hôte et le port. L'authentification, la confiance des clés d'hôte
et les permissions de commande sont établies par l'opération SSH, et non par la
validation YAML.

### Docker {#docker-target-validation}
Déclarez un conteneur ou une image et des listes de volumes/ports correctement typées.
L'adaptateur Docker est propriétaire de l'inventaire, des erreurs du démon et de la
disponibilité ; la validation ne télécharge pas d'images.

### Kubernetes {#kubernetes-target-validation}
Déclarez un pod ou un sélecteur ainsi que l'espace de noms/contexte prévu. L'opération
Kubernetes établit l'accès au cluster, la sélection des ressources et les permissions.

## Tâches {#task-validation}

### Forme d'exécution {#task-structure}
Chaque tâche sélectionne une forme : une commande, un chemin de script ou une liste
d'étapes. Les champs exécutables non pris en charge sont rejetés au lieu d'être
traités comme des capacités.

### Dépendances d'étapes {#step-dependencies}
Utilisez des étapes ordonnées ou le mode parallèle borné de la tâche. Une étape YAML
n'a pas de contrat DAG `dependsOn` ; l'API Pipeline distincte en dispose.

### Paramètres {#parameter-validation}
Déclarez `required`, `type` et les contraintes applicables telles que les `values`
d'énumération ou les bornes numériques `min`/`max`. Vérifiez les règles métier
inter-champs dans la fonction propriétaire.

## Profils {#profile-validation}

### Chaîne d'héritage {#inheritance-chain}
Gardez le profil de base défini et la chaîne `extends` acyclique. Validez le profil
réellement sélectionné par l'opérateur, y compris les fichiers de profil séparés.

### Fusion {#profile-merging}
Utilisez `config --profile staging view` pour inspecter la vue effective sélectionnée.
Les profils remplacent la configuration issue du projet et de l'environnement dans ce
chargeur ; consultez l'[ordre de priorité des sources](../../ops/config.md#config-sources-priority-order).

## Vérifier l'environnement prévu {#environment-validation}

### Contrôles d'environnement {#environment-checks}

La validation de configuration ne se connecte pas aux serveurs SSH, ne télécharge pas
d'images Docker, n'interroge pas Kubernetes et n'inspecte pas l'état de santé des
applications. Ajoutez des contrôles en lecture seule en utilisant la même cible explicite
qui exécutera l'opération. Par exemple, après avoir vérifié et enregistré la clé d'hôte SSH :

```typescript
import { $, dispose } from '@xec-sh/core';

try {
  const server = $.ssh({ host: 'build.example.com', username: 'deploy' });
  const result = await server`node --version`.timeout('10s');
  console.log(result.stdout.trim());
} finally {
  await dispose();
}
```

Ce script autonome libère son moteur par défaut dans `finally`. Dans une application
partagée, le propriétaire de ce moteur contrôle sa libération. Ne sondez que les
capacités dont l'opération a besoin. Un serveur joignable n'implique ni espace disque
disponible, ni permissions suffisantes, ni service sain ; établissez ces éléments via
l'API applicative propriétaire. Une sonde en échec ne doit jamais basculer sur une
exécution locale.

### Contrôles de ressources {#resource-validation}
Mesurez l'espace disque, la mémoire ou la capacité de service requis via l'API
ordinaire de la cible. N'utilisez pas la capacité de la machine locale comme preuve
pour une cible distante.

## Automatisation et rapports {#continuous-validation}

### Retour pré-commit {#pre-commit-hooks}
Une vérification pré-commit peut raccourcir la boucle de retour après une modification.
Limitez sa portée aux entrées modifiées ; sa réussite n'autorise pas un déploiement
ultérieur.

### Intégration CI {#cicd-integration}

Exécutez la vérification stricte explicite et les vérifications de projet affectées avant
toute mutation. Épinglez la CLI et les bibliothèques dans le fichier de verrouillage,
installez les dépendances figées et ne réutilisez les résultats réussis que pour les
entrées exactes qu'ils ont vérifiées. Une vérification pré-commit est un retour utile ;
le chemin de déploiement reste propriétaire de sa décision d'admission.

### Acceptation d'opération {#automated-testing}
Vérifiez les chemins d'échec autant que le succès : fichiers manquants, YAML mal formé,
champs de tâche non pris en charge, confiance refusée et cibles indisponibles. Utilisez
des fixtures jetables ; les tests de configuration ne doivent pas déployer en production
comme effet de bord.

### Résultat CLI structuré {#validation-reports}

#### Enregistrer un rapport {#generate-reports}

```bash
pnpm exec xec config --output json validate > validation.json
```

#### Champs du rapport {#report-format}

Le résultat a cette forme :

```json
{
  "valid": true,
  "errors": [],
  "warnings": []
}
```

La CLI définit un code de sortie non nul pour les erreurs signalées. Les avertissements
sont séparés des erreurs. Préservez le code de sortie et les diagnostics ; ne déduisez
jamais le succès de la simple existence du fichier de sortie. La limitation du chargeur
0.13.0 ci-dessus s'applique également à ce résultat JSON. Il n'existe ni rapport HTML
intégré ni test de connectivité implicite.

## Politique de validation {#best-practices}

### Valider à la frontière d'entrée {#1-validate-early-and-often}
Rejetez les entrées invalides avant de démarrer un effet, puis transmettez les valeurs
validées à l'opération au lieu de réanalyser d'autres données plus tard.

### Utiliser un chargeur strict explicite {#2-use-strict-mode}
Pour la version 0.13.0, utilisez la vérification par bibliothèque ci-dessus lorsqu'un
fichier ignoré doit constituer un échec bloquant. Il n'existe pas d'équivalent CLI
`config validate --strict`.

### Garder les vérifications reproductibles {#3-automate-validation}
Épinglez la chaîne d'outils et les dépendances. Liez les résultats d'acceptation
réutilisables aux identités réelles de la configuration et des artefacts, pas seulement
à un horodatage.

### Expliquer chaque règle {#4-document-validation-rules}
Décrivez l'échec et l'action corrective à côté de la tâche ou de l'API propriétaire.
Ne déclarez pas de données arbitraires `vars.validation` comme politique exécutable.

### Séparer contrôles statiques et contrôles en direct {#5-progressive-validation}
Exécutez les vérifications statiques pendant la préparation. Vérifiez l'état changeant
de la cible au plus près de l'opération qui en dépend, sans répéter les builds ou tests
inchangés.

## Dépannage {#troubleshooting}

### Localiser l'échec {#validation-failures}

Confirmez d'abord la version installée, le fichier sélectionné et le profil actif. Réduisez
un échec à la couche propriétaire : chargement YAML, validation de configuration,
résolution de cible, puis exécution de l'opération. Un aperçu n'exécute pas l'opération
et ne peut pas prouver son résultat à l'exécution. Gardez les secrets hors des pièces
jointes de diagnostic.

### Corriger l'entrée propriétaire {#common-solutions}
Corrigez le document, la cible ou le paramètre sélectionné. Ne relancez pas une mutation
pour tester si une erreur de configuration a disparu, et ne faites pas taire les
avertissements de chargement.

## Appliquer le résultat {#next-steps}
Ne poursuivez que lorsque les entrées requises et les observations de la cible sont
établies. Conservez une décision de reprise explicite pour les résultats d'opération
inconnus ; une validation réussie ne peut pas transformer un déploiement non confirmé en
échec connu.

## Voir aussi {#see-also}

- [Sources et champs de configuration](../config-file.md)
- [Commandes CLI de configuration](../../commands/built-in/config.md)
- [Tâches et leurs limites d'exécution](../tasks/overview.md)
- [Valeurs d'environnement](../variables/environment.md)
- [Dépannage de la configuration](./troubleshooting.md)
