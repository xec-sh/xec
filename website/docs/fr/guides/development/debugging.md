---
sidebar_position: 4
title: "Techniques de débogage"
description: "Techniques avancées de débogage pour les scripts et l'automatisation Xec"
slug: "/fr/docs/guides/development/debugging"
locale: "fr"
canonicalId: "guides/development/debugging"
canonicalSha256: "91942e624e2ebc0c"
---

# Techniques de débogage {#debugging-techniques}

## Problème {#problem}

Le débogage de scripts distribués sur plusieurs environnements (local, SSH, Docker, Kubernetes) est complexe. Les débogueurs traditionnels fonctionnent mal avec l'exécution à distance, et comprendre l'origine d'un dysfonctionnement exige une visibilité sur l'exécution des commandes, l'état de l'environnement et la propagation des erreurs.

## Prérequis {#prerequisites}

- CLI Xec installée avec les dépendances de développement
- Outils de débogage Node.js (`node --inspect`)
- Compréhension du modèle d'exécution Xec
- Chrome DevTools ou VS Code pour le débogage

## Solution {#solution}

### Étape 1 : Activer le mode débogage {#step-1-enable-debug-mode}

Activez les diagnostics détaillés de la CLI pour le script que vous examinez.

```bash
xec --verbose run scripts/check.ts
```

Pour obtenir une sortie au niveau de chaque commande à l'intérieur d'un script, définissez `$.verbose = true`. Pour déboguer le processus Node exécutant Xec, utilisez l'inspecteur de Node sur le point d'entrée de la CLI installée.

```bash
node --inspect-brk=127.0.0.1:9229 "$(command -v xec)" run scripts/check.ts
```

Attachez le débogueur au point de terminaison de l'inspecteur sur la boucle locale et placez des points d'arrêt dans le script. Utilisez un tunnel SSH pour accéder à un inspecteur distant.

### Étape 2 : Débogage au niveau des commandes {#step-2-command-level-debugging}

Déboguez des commandes individuelles avec une sortie détaillée :

```javascript
#!/usr/bin/env xec

import { $, quoteForShell, dialectFor } from '@xec-sh/core';

// Enable verbose mode for specific commands
$.verbose = true;

// The result already carries the command, timing and output — no separate
// trace call needed
const result = await $`ls -la`;
console.log('Command:', result.command);
console.log('Exit code:', result.exitCode);
console.log('Duration:', result.duration, 'ms');
console.log('Output:', result.stdout);

// stdout and stderr interleaved in the order they actually arrived
console.log('Interleaved:', result.stdall);

// The exact bytes written, for output that isn't text
const raw = result.buffer();

// Debug command construction
const cmd = 'git';
const args = ['status', '--short'];
const dialect = dialectFor(true);
console.log('Executing:', [cmd, ...args].map(part => quoteForShell(part, dialect)).join(' '));
await $.exec(cmd, { args, shell: false });

// Build a command pipeline
const pipeline = $`cat file.txt`
  .pipe('grep pattern')
  .pipe('wc -l');

const lineCount = await pipeline.text();
console.log('Line count:', lineCount);
```

### Étape 3 : Débogage à distance {#step-3-remote-debugging}

Déboguez des scripts s'exécutant sur des cibles distantes :

```javascript
#!/usr/bin/env xec

import { $ } from '@xec-sh/core';

// Debug SSH execution
$.verbose = true; // echo each command as it runs, on this host or any other

const ssh = $.ssh({
  host: 'server.example.com',
  username: 'deploy'
});

// Add debugging commands
await ssh`echo "Current directory: $(pwd)"`;
await ssh`node --version`;
await ssh`echo "User: $(whoami)"`;

// Debug with breakpoints
debugger;  // Breakpoint for Node inspector
const result = await ssh`./deploy.sh`;

// Preserve the original error and report its standard message.
try {
  await ssh`./might-fail.sh`;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  throw error;
}

// Debug Docker execution
const docker = $.docker({
  container: 'myapp'
});

// Inspect container state
await docker`ps aux`;
await docker`df -h`;
await docker`cat /proc/meminfo`;
```

### Étape 4 : Débogage interactif {#step-4-interactive-debugging}

Pour un projet disposant de `tsx` installé en dépendance de développement, VS Code peut lancer un script autonome qui importe les paquets publics Xec. Utilisez la commande d'inspecteur CLI ci-dessus pour les scripts qui nécessitent également les variables globales injectées par la CLI.

```json
// .vscode/launch.json
{
  "version": "0.2.0",
  "configurations": [
    {
      "type": "node",
      "request": "launch",
      "name": "Debug Xec Script",
      "program": "${workspaceFolder}/.xec/scripts/debug-me.js",
      "runtimeExecutable": "node",
      "runtimeArgs": ["--import", "tsx"],
      "console": "integratedTerminal",
      "skipFiles": ["<node_internals>/**"]
    }
  ]
}
```

Déboguer un script avec des points d'arrêt :

```javascript
#!/usr/bin/env xec
// .xec/scripts/debug-me.js

import { $ } from '@xec-sh/core';

/** @param {string} env */
async function deployStep(env) {
  debugger;  // VS Code will break here
  
  const config = await loadConfig(env);
  console.log('Configuration loaded for', env);
  
  debugger;  // Another breakpoint
  
  await $`npm run build`;
  await $`npm test`;
  
  return config;
}

/** @param {string} env */
async function loadConfig(env) {
  // Set conditional breakpoints
  if (env === 'production') {
    debugger;
  }
  
  return JSON.parse(
    await $.readFile(`.xec/config.${env}.json`)
  );
}

// Main execution
const env = process.argv[2] || 'development';
await deployStep(env);
```

### Étape 5 : Journalisation et traçage {#step-5-logging-and-tracing}

Abonnez-vous aux événements structurés du moteur. Cela préserve l'API appelable et chaînable et utilise sa rédaction de diagnostic existante.

```typescript
import { $, dispose } from '@xec-sh/core';

$.on('command:start', event => {
  console.log(JSON.stringify({ type: 'start', command: event.command, adapter: event.adapter }));
});
$.on('command:complete', event => {
  console.log(JSON.stringify({ type: 'complete', exitCode: event.exitCode, duration: event.duration }));
});
$.on('command:error', event => {
  console.error(JSON.stringify({ type: 'error', error: event.error, duration: event.duration }));
});

try {
  await $`node --version`;
} finally {
  await dispose();
}
```

### Étape 6 : Analyse des erreurs {#step-6-error-analysis}

Conservez une erreur classifiée ainsi qu'un léger contexte d'opération. L'appelant de plus haut niveau peut transmettre cet enregistrement à son journaliseur existant et définir le code de sortie.

```typescript
import { $, CommandError, ExecutionError, dispose } from '@xec-sh/core';

try {
  await $`npm run build`;
} catch (error) {
  console.error(JSON.stringify({
    operation: 'build',
    target: 'local',
    kind: error instanceof ExecutionError ? error.kind : 'application-error',
    exitCode: error instanceof CommandError ? error.exitCode : undefined,
    message: error instanceof Error ? error.message : String(error),
  }));
  process.exitCode = 1;
} finally {
  await dispose();
}
```

## Bonnes pratiques {#best-practices}

1. **Utiliser une journalisation structurée**
   - Format JSON pour l'analyse automatique
   - Niveaux de journalisation cohérents
   - Informations contextuelles

2. **Déboguer progressivement**
   - Commencer par une sortie détaillée
   - Ajouter un débogage ciblé
   - Utiliser le débogueur interactif en dernier recours

3. **Préserver les informations de débogage**
   - Enregistrer les sorties des commandes
   - Capturer l'état de l'environnement
   - Journaliser les informations temporelles

4. **Tester les scripts de débogage**
   - Prévoir des cas de test dédiés au débogage
   - Vérifier la gestion des erreurs
   - Contrôler le format de sortie des journaux

5. **Documenter les options de débogage**
   - Lister toutes les options de débogage
   - Fournir des exemples
   - Expliquer le format de sortie

## Pièges courants {#common-pitfalls}

1. **Déboguer en production**
   - ❌ Laisser le mode débogage activé
   - ✅ Utiliser des paramètres de débogage propres à chaque environnement

2. **Données sensibles dans les journaux**
   - ❌ Journaliser des mots de passe ou des jetons
   - ✅ Assainir les informations sensibles

3. **Impact sur les performances**
   - ❌ Journalisation excessive dans les boucles
   - ✅ Utiliser une journalisation conditionnelle

4. **Sortie de débogage perdue**
   - ❌ Ne pas capturer stderr
   - ✅ Rediriger tous les flux de manière appropriée

## Dépannage {#troubleshooting}

### Problème : Le débogueur ne s'attache pas {#issue-debugger-not-attaching}
```bash
# Check if port is available
lsof -i :9229

# Use different port
node --inspect=127.0.0.1:9230 "$(command -v xec)" run script.js

# For remote debugging
ssh -L 9229:localhost:9229 user@server
```

### Problème : Traces de pile manquantes {#issue-missing-stack-traces}
```javascript
// Enable long stack traces
Error.stackTraceLimit = Infinity;

// Or use
process.env.NODE_OPTIONS = '--stack-trace-limit=1000';
```

### Problème : Erreurs asynchrones non interceptées {#issue-async-errors-not-caught}
Attendez le point d'entrée du script avec `await` afin que ses échecs atteignent un gestionnaire final unique.

```typescript
import { $, dispose } from '@xec-sh/core';

async function check(): Promise<void> {
  await $`npm test`;
}
try {
  await check();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await dispose();
}
```

### Problème : Commandes bloquées ou incontrôlées {#issue-hung-or-runaway-commands}

Définissez une échéance sur la commande et inspectez l'échec classifié. Une sortie non nulle et une expiration de délai sont des résultats distincts.

```typescript
import { $, ExecutionError } from '@xec-sh/core';

try {
  await $`npm test`.timeout('2m');
} catch (error) {
  if (error instanceof ExecutionError) console.error(error.kind, error.message);
  throw error;
}
```

### Problème : Échec de la connexion de débogage à distance {#issue-remote-debug-connection-failed}
```yaml
# Configure SSH for debugging
Host debug-server
  HostName server.example.com
  User deploy
  LocalForward 9229 localhost:9229
  ServerAliveInterval 60
```

## Guides associés {#related-guides}

- [Environnements de développement](./dev-environments.md) - Configuration du développement
- [Gestion des erreurs](../advanced/error-handling.md) - Gestion robuste des erreurs
- [Tests](../automation/testing.md) - Tester les scripts Xec
