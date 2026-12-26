---
title: "Vue d'ensemble de la configuration"
description: "Choisir ce qui relève de la configuration, des scripts et des commandes de projet natives"
slug: "/fr/docs/configuration/overview"
locale: "fr"
canonicalId: "configuration/overview"
canonicalSha256: "2e91938c2dfdb1e8"
---

# Vue d'ensemble de la configuration {#configuration-overview}

Utilisez `.xec/config.yaml` pour nommer des cibles d'exécution, composer des tâches
répétables et sélectionner des valeurs propres à chaque environnement. Conservez la
logique applicative conditionnelle dans des scripts TypeScript. Donnez à une opération
sa propre commande de projet native lorsqu'elle nécessite des options validées, une
aide générée et une interface opérateur claire.

La configuration décrit des commandes à exécuter. Elle ne réconcilie pas en continu
l'infrastructure, ne découvre pas de procédure de restauration et ne prouve pas qu'un
déploiement distant s'est terminé. Un workflow de déploiement doit définir ces
opérations et vérifier leurs résultats. Omnitron est propriétaire du cycle de vie des
applications gérées par Omnitron.

## Commencer par une tâche exécutable {#quick-start-example}

Créez `.xec/config.yaml` dans un projet avec la [CLI épinglée](../introduction/installation.md) :

```yaml
version: '1.0'
name: example
vars:
  app:
    name: example

tasks:
  runtime:
    description: Inspect the local Node runtime
    command: node --version
  hello:
    params:
      - name: message
        type: string
        default: Hello from Xec
    env:
      MESSAGE: ${params.message}
    command: node -e "console.log(process.env.MESSAGE)"
  check:
    steps:
      - task: runtime
      - task: hello
```

```bash
pnpm exec xec config validate
pnpm exec xec run check
pnpm exec xec run hello --message 'A message with spaces'
```

Les deux premières tâches sont des opérations indépendantes. `check` les compose dans
l'ordre ; un échec arrête la séquence à moins que la tâche ne déclare explicitement une
autre politique. Le message est une donnée de processus, pas un fragment de texte de
programme shell.

## Choisir le propriétaire de chaque préoccupation {#key-concepts}

| Préoccupation | Configuration ou API |
| --- | --- |
| Où une commande s'exécute | `targets` et le champ `target` d'une tâche |
| Commande répétée ou étapes ordonnées | `tasks` |
| Valeurs partagées par les tâches | `vars` |
| Surcharges d'environnement nommées | `profiles` |
| Identifiants d'accès | Fournisseur de secrets implémenté et références de secrets |
| Valeurs par défaut d'une commande CLI existante | `commands.<canonical-name>` |
| Branchements, données typées, reprise personnalisée | `.xec/scripts/*.ts` et API Core/Ops |
| Une interface opérateur propre au projet | `.xec/commands/*.ts` ou `.js` |

Un script s'exécute localement ; ses appels à `$` sélectionnent des moteurs d'exécution
locaux ou distants. Charger un script ne revient pas à téléverser l'intégralité de son
runtime JavaScript sur une cible. Xec peut invoquer Turbo pour utiliser un graphe de
dépendances de paquets et un cache de build existants ; les tâches YAML ne remplacent
pas le graphe de paquets de Turbo.

## Hiérarchie de configuration {#configuration-hierarchy}

Le gestionnaire fusionne ces sources, de la priorité la plus basse à la plus haute :

1. Base intégrée partagée.
2. Fichier global `~/.xec/config.yaml`, ou `$XEC_HOME_DIR/config.yaml`.
3. Le fichier de projet découvert, ou un fichier explicitement sélectionné via une option `--config` prise en charge.
4. Un fichier supplémentaire désigné par `XEC_CONFIG`.
5. Surcharges d'environnement basées sur le chemin `XEC_*`.
6. Le profil sélectionné, y compris ses valeurs héritées.

Les objets fusionnent récursivement ; les tableaux sont remplacés. Les paramètres de
tâche sont fournis pour une invocation unique et disposent de leur propre espace de
noms `${params.name}`. Ils ne constituent pas une septième couche de configuration.

Chaque trait de soulignement dans une surcharge d'environnement sépare un segment de
chemin : `XEC_VARS_APP_NAME=service` définit `vars.app.name`, et non `vars.app_name`.
Les valeurs issues de cette source sont des chaînes. Un profil a une priorité supérieure
à cette couche d'environnement et peut donc à nouveau remplacer la valeur.

## Organiser un projet {#file-structure}

:::filetree{title="Automatisation du projet"}
- `.xec/`
  - `config.yaml` — Cibles, tâches et valeurs réutilisables
  - `profiles/`
    - `staging.yaml` — Un profil séparé facultatif
  - `scripts/`
    - `check.ts` — Orchestration typée
  - `commands/`
    - `deploy.ts` — Enregistrement et implémentation de commande native
- `package.json` — Dépendance Xec épinglée et alias de tâches familiers
- `pnpm-lock.yaml` — Résolution exacte des dépendances
:::

Validez dans Git la configuration et le fichier de verrouillage. Conservez les
identifiants d'accès dans le fournisseur de secrets ou l'environnement de processus,
jamais dans des exemples, des arguments de tâche ou le contrôle de source.

## Valider avant l'exécution {#configuration-validation}

```bash
pnpm exec xec config validate
pnpm exec xec config tasks validate
pnpm exec xec inspect tasks
```

La validation détecte les erreurs de configuration et de définition de tâche. Elle ne se
connecte pas à chaque hôte déclaré, ne vérifie pas les permissions distantes et
n'exécute pas chaque script. Une vérification de schéma réussie est une preuve de
préparation, pas un reçu de déploiement.

`${cmd:...}` exécute du code lors du chargement de la configuration et exige donc la
confiance dans le fichier exact relu. Préférez une configuration littérale accompagnée
d'une tâche explicite lorsqu'une observation peut être lente, échouer ou produire un effet.

:::note Périmètre de version
Ces guides décrivent Xec 0.13.0. Les valeurs par défaut des commandes utilisent le schéma
CLI enregistré, `doctor` valide les modifications proposées et le générateur produit
des tâches et profils pris en charge. Consultez la [validation de la configuration](./advanced/validation.md)
pour connaître la limitation restante du chargeur et la vérification stricte explicite.
:::

## Voir aussi {#see-also}

- [Référence du fichier de configuration](./config-file.md)
- [Cibles](./targets/overview.md)
- [Tâches](./tasks/simple-tasks.md)
- [Profils](./profiles/overview.md)
- [Commandes de projet natives](../commands/custom/creating-commands.md)
