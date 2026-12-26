---
title: "Tests des commandes"
description: "Vérifiez les commandes dynamiques avec Vitest, les API publiques de Xec et la véritable CLI"
slug: "/fr/docs/commands/custom/command-testing"
locale: "fr"
canonicalId: "commands/custom/command-testing"
canonicalSha256: "2109ad49e2d9b2d1"
source_files:
  - apps/xec/test/globals-parity.test.ts
  - packages/testing/src/index.ts
  - packages/testing/src/helpers/ssh-test-helpers.ts
---

# Tests des commandes {#command-testing}

Testez la logique applicative avec Vitest, puis invoquez la CLI installée pour vérifier la découverte,
l'analyse des arguments, la sortie et le code de sortie. `@xec-sh/testing` fournit des fixtures
jetables pour SSH et Kubernetes ainsi que la détection de binaires. Il n'exporte ni simulacres de
commandes, ni `createTestConfig`, ni `captureOutput`, ni un exécuteur de tests de remplacement.

## Référence d'implémentation {#implementation-reference}

Les exports publics se trouvent dans `packages/testing/src/index.ts`. Le propre fichier
`apps/xec/test/globals-parity.test.ts` de la CLI montre comment tester le point d'entrée compilé.
Les applications doivent tester leur contrat public `.xec/commands` sans importer de classes de
commandes CLI privées.

## Architecture des tests {#testing-architecture}

### Structure des tests {#test-structure}

Configurez le [registre du projet](../../introduction/installation.md#project-installation)
et installez le paquet d'assistance avec son exécuteur Vitest requis.

```bash
npm install --save-exact --save-dev @xec-sh/testing@0.13.10 vitest@^5.1.0
npx vitest run
```

L'exécuteur requiert Node `^22.12.0 || ^24.0.0 || >=26.0.0` ; l'exécution de la CLI Xec requiert
également Node 22.18 ou supérieur. Placez vos exemples dans des fichiers `*.test.ts` ordinaires.

```typescript
import { describe, expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

describe('fixture names', () => {
  it('rejects shell syntax in a container name', () => {
    expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
  });
});
```

## Tests unitaires {#unit-testing}

### Tester la logique des commandes {#testing-command-logic}

Conservez l'analyse et les règles métier dans des fonctions applicatives. Testez leur résultat
observable ou leur erreur ; évitez de dupliquer l'implémentation dans l'assertion.

### Simulation des dépendances {#mocking-dependencies}

Injectez une dépendance applicative lorsqu'une isolation est nécessaire. Simulez le véritable contrat
appelable plutôt que d'inventer des méthodes sur `$` ou une fausse cible Xec.

```typescript
import { expect, it, vi } from 'vitest';

async function readiness(read: () => Promise<string>) {
  return (await read()).trim() === 'ready';
}

it('reports an unavailable service', async () => {
  const read = vi.fn(async () => 'starting');
  expect(await readiness(read)).toBe(false);
  expect(read).toHaveBeenCalledOnce();
});
```

## Tests d'intégration {#integration-testing}

### Tester avec une exécution réelle {#testing-with-real-execution}

`describeSSH` sélectionne la fixture nommée, la démarre si nécessaire et enregistre les hooks de
cycle de vie Vitest. L'exemple ci-dessous est un test d'intégration : il requiert Docker et utilise
la fixture `alpine-apk` de l'assistant.

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';
import { describeSSH, getSSHConfig } from '@xec-sh/testing';

describeSSH('SSH command', () => {
  it('preserves the remote command result', async () => {
    const target = $.ssh(getSSHConfig('alpine-apk'));
    const result = await target`printf fixture-ready`;
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('fixture-ready');
  });
}, { containers: ['alpine-apk'], skipIfNoDocker: true });
```

### Tester avec Docker {#testing-with-docker}

`dockerManager` gère les fixtures de conteneurs SSH nommées du paquet ; ce n'est pas un
constructeur générique `DockerTestContainer`. Pour les conteneurs applicatifs, invoquez l'API
Docker ordinaire de Xec et gardez la maîtrise des ressources exactes créées par votre test.

Une suite désactivée ou un Docker indisponible peut être ignoré par `describeSSH`. Inspectez le
nombre de tests ignorés par l'exécuteur : un test d'intégration ignoré ne prouve pas que le transport
fonctionne. `SKIP_SSH_DOCKER_TESTS=true` désactive explicitement ces fixtures.
Elles sont conservées par défaut pour être réutilisées ; `STOP_CONTAINERS_AFTER_TESTS=true` demande
le nettoyage des fixtures démarrées par ce gestionnaire.

## Utilitaires de test {#test-utilities}

### Assistants de configuration {#configuration-helpers}

Utilisez le type public `Configuration` pour les fixtures applicatives. Écrivez un fichier
`.xec/config.yaml` privé lorsque vous exercez la véritable CLI et définissez son répertoire de
travail sur ce projet privé. Ne dirigez jamais le nettoyage d'une fixture vers le projet actif d'un
développeur.

```typescript
import type { Configuration } from '@xec-sh/ops';

const fixture: Configuration = {
  version: '1.0',
  tasks: { inspect: { command: 'printf fixture-ready' } },
};
```

### Cibles simulées {#mock-targets}

Privilégiez l'adaptateur de simulation public de Core pour les tests de politique d'exécution, et de
véritables cibles isolées pour le comportement de transport. Un simulacre ne peut pas vérifier
la validation des clés d'hôte SSH, l'annulation à distance ou la préservation de fichiers réels.

### Capture de sortie {#output-capture}

Capturez stdout/stderr d'un processus enfant à la frontière de la CLI. Cet exemple résout la CLI
installée dans le projet de test et n'exécute qu'une expression locale :

```typescript
import { expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { dirname, join } from 'node:path';

it('exposes the default local target through the real CLI', async () => {
  const require = createRequire(import.meta.url);
  const cli = join(dirname(require.resolve('@xec-sh/cli/package.json')), 'bin/xec');
  const result = await promisify(execFile)(process.execPath, [
    cli, 'run', '-e', 'console.log($targetInfo.type)',
  ]);
  expect(result.stdout.trim()).toBe('local');
  expect(result.stderr).toBe('');
});
```

## Tests d'erreurs {#error-testing}

### Tester les conditions d'erreur {#testing-error-conditions}

Vérifiez à la fois le rejet et sa raison. Pour les échecs qui renvoient intentionnellement un
`ExecutionResult`, inspectez `exitCode`, `stderr` et `cause`. `.nothrow()` ne signifie pas que la
commande a réussi.

### Vérification du code de sortie {#exit-code-verification}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains a failed command status', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

## Tests des options {#flag-testing}

### Tester les options de commande {#testing-command-flags}

Exercez la commande publique avec des arguments acceptés, manquants et invalides. Vérifiez que
`--help` décrit les options enregistrées. Pour `--dry-run`, vérifiez que l'effet secondaire prévu
par l'application ne s'est pas produit ; afficher un plan seul ne prouve pas un essai à blanc.

## Tests de performance {#performance-testing}

### Tester les performances d'une commande {#testing-command-performance}

Mesurez des exécutions répétées avec `performance.now()` sur un banc d'essai isolé. Évitez les
seuils de temps absolu stricts dans une suite de tests unitaires exécutée en parallèle.

### Tests d'utilisation mémoire {#memory-usage-testing}

Suivez la mémoire sur une charge soutenue et attendez le nettoyage avant de comparer les ressources
retenues. Une seule différence de `process.memoryUsage()` ne prouve pas une fuite mémoire.

## Couverture de tests {#test-coverage}

### Exigences de couverture {#coverage-requirements}

Couvrez le succès, les entrées rejetées, l'échec de commande et l'annulation. Les tests de
transport requièrent également une sélection exacte de cible, la complétion des flux et le nettoyage
des ressources détenues.

### Rapports de couverture {#coverage-reports}

```bash
npm install --save-dev @vitest/coverage-v8
npx vitest run --coverage
```

### Configuration de la couverture {#coverage-configuration}

Utilisez une version du fournisseur de couverture compatible avec votre installation Vitest. Séparez
la couverture unitaire des preuves de comportement réel sous SSH, Docker ou Kubernetes.

## Bonnes pratiques {#best-practices}

### Organisation des tests {#test-organization}

Gardez les fixtures privées pour chaque exécution de test et assurez-vous que tous les propriétaires
de processus attendent leur terminaison. Testez le chemin public standard au moins une fois plutôt que
d'appeler uniquement du code interne.

### Données de test {#test-data}

Utilisez des identifiants synthétiques et de petites fixtures. Ne réutilisez jamais de bases de
données, secrets ou noms de conteneurs de production dans un test de nettoyage.

### Tests asynchrones {#async-testing}

Attendez chaque opération et chaque promesse de nettoyage. Attachez immédiatement la gestion des
rejets aux flux et processus longue durée, et non après la fin d'une opération sans rapport.

## Modèles de test courants {#common-testing-patterns}

### Tests paramétrés {#parameterized-tests}

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it.each(['fixture-one', 'fixture_two'])('accepts fixture %s', name => {
  expect(() => validateShellName(name, 'container')).not.toThrow();
});
```

### Tests par instantanés {#snapshot-testing}

Capturez des instantanés pour des plans stables visibles par l'utilisateur ou des textes d'aide.
Excluez les identifiants aléatoires, les horodatages et les secrets ; vérifiez directement les champs
importants de statut et de cible.

### Modèles d'espions et de simulacres {#spy-and-mock-patterns}

Restaurez les espions Vitest après chaque test. Utilisez des simulacres pour vérifier votre
frontière d'intégration, puis conservez un véritable test CLI ou de transport pour le comportement
sous-jacent.

## Dépannage {#troubleshooting}

### Problèmes courants {#common-issues}

- `describe` ou `it` indéfini : importez-les depuis `vitest` dans le fichier de test.
- Fixture manquante : inspectez la disponibilité de Docker et la raison de l'ignorance dans l'exécuteur.
- Suite bloquée : inspectez les flux, processus enfants et promesses de nettoyage non attendus.
- `@xec-sh/testing` importé hors d'un exécuteur : exécutez le fichier avec Vitest.

### Stratégies de débogage {#debug-strategies}

```bash
npx vitest run test/command.test.ts --reporter=verbose
```

## Sujets connexes {#related-topics}

- [Création de commandes](./creating-commands.md)
- [Structure des commandes](./command-structure.md)
- [Référence CLI](../cli-reference.md)
