---
sidebar_label: "Littéraux de gabarit"
title: "API des littéraux de gabarit"
description: "Séparer la syntaxe de commande de confiance des données d'arguments, avec des contrats explicites de shell et d'argv"
slug: "/fr/docs/core/execution-engine/template-literals"
locale: "fr"
canonicalId: "core/execution-engine/template-literals"
canonicalSha256: "d6e0c2ac207d8c37"
---

# API des littéraux de gabarit {#template-literals-api}

Un gabarit étiqueté (tagged template) sépare la commande que vous avez écrite
des valeurs reçues à l'exécution. Les parties littérales constituent une syntaxe
de programme de confiance ; les valeurs substituées sont des arguments. Maintenez
cette frontière lorsque les valeurs proviennent d'un utilisateur, d'une
configuration, d'un fichier, d'une API ou d'une autre commande.

```typescript
import { $ } from '@xec-sh/core';

const file = 'README.md';
const result = await $`wc -c -- ${file}`;
console.log(result.stdout);
```

Cet exemple utilise des outils POSIX. Choisissez des outils disponibles sur la
cible d'exécution ; une interpolation sûre ne rend ni la syntaxe shell ni les
programmes portables.

## Utilisation de base {#basic-usage}

Un gabarit est un programme shell. Les opérateurs présents dans son texte
littéral, tels que `|`, `&&` et `>`, sont interprétés par le shell sélectionné.
Les opérateurs à l'intérieur d'une valeur interpolée restent des données.

```typescript
import { $ } from '@xec-sh/core';

const value = 'text; with $(shell syntax)';
const result = await $`printf '%s\n' ${value}`;
console.log(result.stdout);
```

Utilisez un séparateur explicite `--` lorsque le programme appelé en prend un en
charge. L'échappement empêche une valeur de devenir du code source shell ; il ne
peut pas empêcher un programme de traiter un argument tel que `--delete` comme
une option.

## Échappement automatique {#automatic-escaping}

La mise entre guillemets suit le shell cible : mots entre apostrophes POSIX,
chaînes littérales PowerShell ou encodage `cmd.exe` pris en charge. Le shell
est sélectionné via la configuration du moteur ou de la cible, et non déduit de
l'argument lui-même.

**Limite de version :** la gestion des guillemets englobants et les règles de
refus strict (fail-closed) ci-dessous sont des correctifs dans **Xec 0.13.0**,
et non dans la version publiée 0.12.0. Sur 0.12.0, placez les substitutions
scalaires en dehors des guillemets littéraux ; utilisez des tableaux d'arguments
explicites avec `shell: false` lorsque des données arbitraires exactes sont
requises.

Dans Xec 0.13.0, les valeurs scalaires normales entre guillemets POSIX et
PowerShell sont également prises en charge. N'ajoutez pas de guillemets
uniquement pour échapper un argument ; Xec le fait déjà.

```typescript
import { $ } from '@xec-sh/core';

const name = 'Engineer';
await $`printf '%s\n' ${name}`;
```

Les expansions shell complexes, les documents en ligne (here-documents), les
littéraux entre guillemets ANSI-C ainsi que l'interpolation suivant un
échappement ou à l'intérieur d'un commentaire sont rejetés lorsqu'un gabarit
contient des valeurs. Les tableaux entre guillemets sont rejetés car un seul mot
entre guillemets ne peut pas représenter plusieurs arguments. Résolvez une
opération séparément ou utilisez un script avec des tableaux d'arguments
explicites ; ne contournez pas le refus avec `.raw` pour une entrée non
approuvée.

L'expansion de pourcentage de `cmd.exe`, l'expansion retardée et les sauts de
ligne ne peuvent pas être neutralisés de manière fiable par un échappement par
accent circonflexe selon les modes d'invocation. La branche `main` durcie
refuse ces valeurs interpolées, ainsi que l'interpolation à l'intérieur de
guillemets cmd littéraux. L'exécution directe par argv est la voie appropriée.
Les octets NUL sont rejetés car les chaînes d'arguments du système d'exploitation
ne peuvent pas en contenir.

## Arguments directs sans shell {#direct-arguments-without-a-shell}

Utilisez l'objet de commande public lorsque vous disposez d'un exécutable et
d'un tableau d'arguments :

```typescript
import { $ } from '@xec-sh/core';

const values = ['a b', '%PATH%', '$(not executed)', 'line1\nline2'];
const result = await $.execute({
  command: process.execPath,
  args: ['-e', 'console.log(JSON.stringify(process.argv.slice(1)))', '--', ...values],
  shell: false,
});
console.log(result.stdout);
```

Cela préserve les limites des arguments sans analyseur shell. Le programme
appelé interprète tout de même ses propres options et entrées ; validez cette
sémantique séparément. Un adaptateur distant peut devoir encoder `argv` pour son
transport ; consultez donc son contrat de cible plutôt que de supposer que
chaque protocole distant offre un `argv` natif.

## Types de données et leur traitement {#data-types-and-their-handling}

| Valeur | Représentation |
| --- | --- |
| Chaîne de caractères | Un argument échappé |
| Nombre ou booléen | Sa valeur textuelle |
| Tableau | Arguments échappés séparés ; un tableau vide n'en fournit aucun |
| Objet simple | Texte JSON en un seul argument |
| `null` ou `undefined` | Un argument vide, en préservant sa position |
| Promise/thenable | Attendue avant le rendu |
| Résultat d'exécution | Sa sortie texte tronquée des espaces |

Appelez une fonction pour utiliser sa valeur de retour ; l'interpolation d'une
référence de fonction ne l'invoque pas. Évitez les objets non sérialisables
comme entrées de commande : les objets circulaires peuvent se replier sur leur
représentation en chaîne, ce qui ne constitue pas un contrat de données utile.

```typescript
import { $ } from '@xec-sh/core';

const files = ['README.md', 'package.json'];
await $`wc -c -- ${files}`;

const flags = process.env['VERBOSE'] === '1' ? ['--verbose'] : [];
await $`git status ${flags}`;
```

N'utilisez pas `undefined` pour omettre un drapeau : cela ajoute un argument
vide. Construisez un tableau contenant uniquement les arguments réellement
nécessaires.

## Promesses et valeurs asynchrones {#promises-and-async-values}

Un résultat de commande renvoyé reste une donnée dans l'opération suivante :

```typescript
import { $ } from '@xec-sh/core';

const revision = await $`git rev-parse --short HEAD`.text();
await $`printf 'Revision: %s\n' ${revision}`;
```

Les valeurs de promesses sont attendues avant le démarrage de la commande. La
création d'une `Promise` en entrée peut elle-même lancer un travail ; la
paresse d'un gabarit ne constitue donc pas un aperçu sans effet de tout le code
utilisé pour construire ses entrées.

## Mode brut - sans échappement {#raw-mode---without-escaping}

`$.exec(command)` accepte une chaîne de commande complète de confiance. `$.raw`
est un gabarit étiqueté qui insère les valeurs mot pour mot. Les deux confèrent
délibérément à leur entrée l'autorité d'un programme shell.

```typescript
import { $ } from '@xec-sh/core';

// Static program source owned by this script.
const command = 'git status --short';
const result = await $.exec(command);
console.log(result.stdout);
```

Ne construisez pas ces chaînes avec des paramètres utilisateur, des réponses
d'API, des secrets ou la sortie standard d'une commande. Un fichier de
configuration local n'est pas automatiquement digne de confiance du simple fait
qu'il se trouve sur le disque. Dans la branche `main` durcie, les commandes de
tâches YAML utilisent la même frontière littéral/données du Core ; elles ne
transforment pas chaque valeur résolue en code source `.raw`.

## Travailler avec l'environnement {#working-with-environment}

Transmettez un environnement explicite via l'API de commande :

```typescript
import { $ } from '@xec-sh/core';

const result = await $`node --version`.env({ NODE_ENV: 'test' });
console.log(result.stdout);
```

Utilisez le contrat d'environnement/stdin de la cible pour les identifiants et
enregistrez les secrets pour le masquage dans les diagnostics. L'échappement
n'est pas un masquage : placer un secret dans un argument peut l'exposer via
les métadonnées du processus même si le shell ne peut pas l'exécuter comme code.

## Gestion des erreurs dans les littéraux de gabarit {#error-handling-in-template-literals}

Les commandes rejettent par défaut en cas d'échec. `.nothrow()` permet
d'inspecter le résultat d'une commande terminée ; vérifiez `ok` ou `exitCode`.
Cela ne transforme pas une perte de transport ou une annulation non confirmée
en succès.

```typescript
import { $ } from '@xec-sh/core';

const result = await $`git diff --quiet`.nothrow();
if (result.exitCode === 1) console.log('Working tree has changes');
else if (!result.ok) throw new Error(`git diff failed: ${result.exitCode}`);
```

Attendez la commande dont l'achèvement importe. Un accusé de réception perdu ne
prouve pas qu'une opération distante n'a rien fait, et répéter une commande
exige une décision propre à l'opération.

## Débogage des littéraux de gabarit {#debugging-template-literals}

Le mode verbeux et les événements `command:start` décrivent l'exécution. Ce ne
sont pas des API de simulation (dry-run). `ProcessPromise.toString()` n'expose
pas un plan de commande résolu. Pour une automatisation vérifiable, séparez la
validation pure des entrées/du plan de l'exécution et maintenez les fournisseurs
à effets de bord hors des chemins d'aperçu.

## Voir aussi {#see-also}

- [Configuration du shell local](../../targets/local/shell-config.md)
- [Scripts portables](../../introduction/portable-scripts.md)
- [Contrat de valeur et d'aperçu des tâches](../../configuration/tasks/overview.md)
- [Erreurs d'exécution](./features/error-handling.md)
