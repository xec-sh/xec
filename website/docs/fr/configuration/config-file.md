---
title: "Structure du fichier de configuration"
description: "Champs de configuration, priorité des sources et limites d'exécution implémentées"
slug: "/fr/docs/configuration/config-file"
locale: "fr"
canonicalId: "configuration/config-file"
canonicalSha256: "609d5eb3fbf64b4f"
---

# Structure du fichier de configuration {#configuration-file-structure}

Le fichier de projet décrit les valeurs réutilisables, les cibles d'exécution et
les tâches. La version du format est `version: '1.0'` ; elle est indépendante
de la version du paquet Xec installé. `name` et `description` sont des
métadonnées facultatives.

## Emplacement du fichier {#file-location}

À partir du répertoire de travail, la découverte privilégie le parent le plus
proche contenant `.xec/config.yaml` ou `.xec/config.yml`, puis le `package.json`
le plus proche contenant `workspaces`, puis la racine `.git` la plus proche. En
dernier recours, elle utilise le répertoire de travail.

À l'intérieur de la racine choisie, `.xec/config.yaml` et `.xec/config.yml`
précèdent les fichiers `xec.yaml` et `xec.yml` à la racine. Si le répertoire de
travail diffère, ses candidats `.xec` sont également vérifiés avant les fichiers
à la racine. Le premier fichier de projet trouvé est utilisé ; ces candidats ne
sont pas tous fusionnés.

```bash
pnpm exec xec config validate
pnpm exec xec config --config .xec/preview.yaml validate
```

Une option `--config` explicite remplace la découverte de projet pour une
commande qui prend en charge cette option. `XEC_CONFIG` ajoute plutôt un
fichier de priorité supérieure à la configuration découverte. Aucune des deux ne
supprime les couches globale, d'environnement ou de profil.

## Structure racine {#root-structure}

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example
targets:
  local:
    type: local
tasks:
  runtime:
    command: node --version
profiles:
  staging:
    vars:
      app:
        name: example-staging
```

### Format du fichier {#file-format}

Utilisez du YAML en UTF-8 et mettez entre guillemets les valeurs qui doivent
rester des chaînes de caractères. Une indentation à deux espaces garde les
mappages lisibles. Évitez les clés de mappage en double : elles ne peuvent pas
représenter des couches de configuration distinctes.

## Variables {#variables-section}

Les variables sont des données de configuration réutilisables : chaînes,
nombres, booléens, tableaux et objets imbriqués.

### Interpolation {#variable-interpolation}

| Référence | Signification |
| --- | --- |
| `${vars.app.name}` ou `${app.name}` | Une variable de configuration |
| `${env.HOME}` | Une variable d'environnement du processus |
| `${env.DEPLOY_ENV:staging}` | Variable d'environnement avec une valeur de repli littérale |
| `${params.message}` | Un paramètre de tâche, résolu pour cette invocation |
| `${secrets.api_key}` ou `${secret:api_key}` | Une valeur provenant du fournisseur de secrets sélectionné |
| `${cmd:git rev-parse --short HEAD}` | Sortie standard tronquée des espaces d'une commande shell exécutée au chargement |

Le séparateur de valeur de repli est `:`, et non le `:-` de Bash. Une référence
non résolue échoue ; elle n'est pas silencieusement remplacée par une valeur
vide. Ne nommez pas une variable de configuration `env`, `params`, `cmd` ou
`secret`, qui sont des espaces de noms réservés.

### Substitution de commande {#command-substitution}

Une référence de commande est une configuration exécutable. Examinez et
approuvez le fichier exact avant de le charger avec la [confiance de configuration](../commands/built-in/config.md#configuration-trust).
Une commande qui échoue fait échouer le chargement. La sauvegarde via
`ConfigurationManager` conserve le gabarit d'origine au lieu d'écrire les
secrets résolus ou la sortie standard sur le disque.

La source actuelle traite les paramètres, les surcharges d'environnement, les
secrets et la sortie standard des commandes comme des données terminales ; elle
ne les réévalue pas récursivement comme de nouveaux gabarits. Ce correctif de
sécurité est plus récent que la version publiée 0.12.0. En attendant la mise à
niveau, n'injectez pas de valeurs non approuvées dans des définitions de
commandes shell interpolées.

## Cibles {#targets-section}

```yaml
targets:
  defaults:
    timeout: 30000
  local:
    type: local
  hosts:
    staging:
      host: staging.example.com
      user: deploy
      privateKey: ~/.ssh/id_ed25519
      hostKeyChecking: strict
  containers:
    worker:
      container: existing-worker
  pods:
    api:
      namespace: staging
      selector: app=api
```

Il s'agit de déclarations ; cet exemple ne crée pas l'hôte, le conteneur ou le
pod. Utilisez des références qualifiées telles que `hosts.staging` lorsqu'une
autre cible pourrait porter le même nom court. Pour la configuration SSH, le
champ est `user` ; l'API Core programmatique utilise `username`. Vérifiez la clé
d'hôte avant de vous connecter.

Définissez un délai d'expiration d'exécution dans `targets.defaults.timeout` ou
dans la tâche spécifique. Il n'existe aucun paramètre d'exécution racine
`timeout` ou `XEC_TIMEOUT`. Les valeurs par défaut spécifiques aux adaptateurs
vont sous `targets.defaults.ssh`, `.docker` ou `.kubernetes` ; consultez la
[référence des cibles](./targets/overview.md) pour leurs champs pris en charge.

## Tâches {#tasks-section}

```yaml
tasks:
  runtime:
    command: node --version
  message:
    params:
      - name: text
        type: string
        default: Ready
    env:
      MESSAGE: ${params.text}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: message
        args:
          text: Checks completed
```

Une tâche utilise une commande, un script ou une liste d'étapes. Les étapes
peuvent exécuter des commandes, des scripts ou une autre tâche nommée. Aucune
capacité non prise en charge ne doit être déduite d'une clé YAML arbitraire :
la planification, la mise en cache des tâches, les hooks d'événements et le
retour arrière automatique ne sont pas implémentés par l'exécuteur de tâches de
configuration. La source actuelle rejette explicitement ces déclarations
auparavant acceptées.

Les valeurs par défaut des tâches et des étapes, la distribution en parallèle
(fan-out), l'annulation et les politiques d'échec sont détaillés dans le
[guide des tâches](./tasks/simple-tasks.md). Un script peut implémenter un
workflow plus riche via Ops. Une commande de reprise ne prouve pas que la
reprise a réussi ; vérifiez la postcondition avant de signaler un succès.

## Profils {#profiles-section}

```yaml
profiles:
  base:
    vars:
      environment: development
  staging:
    extends: base
    vars:
      environment: staging
    targets:
      local:
        type: local
        env:
          NODE_ENV: ${vars.environment}
```

Un profil surcharge `vars` et `targets`. Sélectionnez-en un avec
`XEC_PROFILE=staging`, avec l'option `profile` de la bibliothèque, ou avec
l'option `--profile` déclarée d'une commande CLI. Ce n'est pas un drapeau
racine universel ; `xec run` utilise `XEC_PROFILE`. Un fichier séparé
`.xec/profiles/staging.yaml` contient le corps du profil, sans enveloppe
`profiles:`. Les profils hérités doivent exister ; gardez leur relation
explicite.

## Valeurs par défaut des commandes {#commands-section}

```yaml
commands:
  on:
    parallel: true
    maxConcurrent: 4
  logs:
    tail: 100
  docker:
    service:
      redis:
        port: '16379'
```

La source actuelle valide ces entrées par rapport au même arbre d'options
Commander que celui qui analyse la CLI. Utilisez les noms de commandes
canoniques (`copy`, pas `cp`), les noms d'options en camelCase et de véritables
noms de sous-commandes imbriquées. Les valeurs configurées remplacent les valeurs
par défaut de l'analyseur ; les valeurs explicites de la CLI, y compris `false`,
`0` et une chaîne vide, l'emportent. Les clés inconnues échouent avant que
l'opération propriétaire ne démarre.

Les commandes qui utilisent cette section sont `on`, `in`, `copy`, `forward`,
`watch`, `logs` et `docker`. Les contrôles d'invocation tels que `config`,
`profile`, `dryRun` et `output` doivent être sélectionnés sur la ligne de
commande. Il n'existe pas de section fourre-tout `commands.defaults`. Ces
correctifs de priorité et de validation ne sont pas dans la version npm 0.12.0 ;
avec cette version, passez explicitement les options critiques et vérifiez le
comportement effectif.

## Scripts {#scripts-section}

Le schéma existant contient `scripts.env`, `scripts.globals` et
`scripts.sandbox`, mais le chargeur de scripts n'implémente pas ces contrôles.
`profile.env` alimente également `scripts.env` et ne constitue pas un moyen
fiable de configurer des processus. N'utilisez aucun d'eux comme frontière de
sécurité.

Définissez explicitement les valeurs de processus dans le script ou dans un
mappage `env` de tâche/cible. Importez les modules explicitement. Pour
l'isolation, utilisez un véritable conteneur ou une autre frontière d'exécution
et vérifiez ses restrictions.

## Secrets {#secrets-section}

```yaml
secrets:
  provider: env
```

Les fournisseurs implémentés sont `local`, `env` et `git`. Le fournisseur
d'environnement lit les variables `SECRET_*` par défaut. Le fournisseur local
stocke des secrets chiffrés ; configurez son stockage via la
[commande secrets](../commands/built-in/secrets.md). Les noms déclarés tels que
`vault`, `aws-secrets`, `1password` et `dotenv` n'ont aucune implémentation et
sont rejetés.

La configuration du fournisseur est sélectionnée avant l'interpolation générale
des variables ; ne présumez pas qu'une expression `${...}` à l'intérieur de la
configuration du fournisseur a déjà été résolue. Passez au fournisseur la
configuration concrète requise par son API.

## Extensions non prises en charge {#extensions-section}

La version publiée 0.12.0 acceptait un tableau `extensions`, mais n'en chargeait
rien. La source actuelle supprime ce schéma et refuse la clé avant
l'initialisation ou la substitution de commande. Placez une commande native dans
`.xec/commands/`, importez un paquet normal depuis un script ou déclarez les
tâches directement. Il n'existe ni manifeste d'extension ni cycle de vie
d'installation d'extensions.

## Priorité de configuration {#configuration-precedence}

| Priorité, du plus bas au plus élevé | Source |
| --- | --- |
| 1 | Base intégrée |
| 2 | Configuration globale |
| 3 | Fichier de projet ou fichier `--config` explicite |
| 4 | Fichier `XEC_CONFIG` supplémentaire |
| 5 | Surcharges basées sur le chemin `XEC_*` |
| 6 | Profil actif |

Par exemple, `XEC_VARS_APP_NAME=web` écrit la chaîne `web` à `vars.app.name`.
Tous les traits de soulignement séparent des composants de chemin ; ce mécanisme
ne peut pas orthographier un trait de soulignement littéral dans une clé. Les
paramètres de tâche sont des données d'invocation distinctes. La source actuelle
refuse également les définitions de tâches ou de profils exécutables fournies
via des chemins d'environnement plutôt que par des fichiers de configuration
examinés.

## Validation {#schema-validation}

```bash
pnpm exec xec config --output json validate
pnpm exec xec config doctor --dry-run
```

La CLI vérifie la configuration et le schéma natif des valeurs par défaut des
commandes. Elle ne prouve pas l'accès distant, l'exactitude des scripts ou
l'état de santé du déploiement. `doctor` est une modification explicite :
examinez les changements proposés avant de les appliquer. Il n'existe aucune
migration automatique promise depuis un ancien format de configuration inventé.

## Voir aussi {#see-also}

- [Présentation de la configuration](./overview.md)
- [CLI de configuration](../commands/built-in/config.md)
- [Variables](./variables/overview.md)
- [Tâches](./tasks/simple-tasks.md)
- [Cibles](./targets/overview.md)
