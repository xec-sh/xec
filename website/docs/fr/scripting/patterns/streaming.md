---
title: "Modèles de streaming"
description: "Sortie en direct, contre-pression, annulation et traitement borné avec Xec"
slug: "/fr/docs/scripting/patterns/streaming"
locale: "fr"
canonicalId: "scripting/patterns/streaming"
canonicalSha256: "3ff4e95adc5648bd"
---

# Modèles de traitement de flux {#stream-processing-patterns}

Xec gère l'exécution et l'annulation des commandes. Sa sortie se connecte aux
flux Node et aux itérateurs asynchrones pour un traitement incrémental.

## Comportement réel de `.pipe()` {#how-pipe-actually-behaves}

`ProcessPromise.pipe()` attend qu'une commande soit terminée et transmet sa
sortie collectée. Configurez la commande avant de l'appeler.

```typescript
import { $ } from '@xec-sh/core';

await $`git status --short`.timeout('10s').pipe(process.stdout);
```

Pour une sortie en direct, configurez `.stdout()` et `.stderr()`, consommez
l'itérateur asynchrone de la commande ou accédez aux flux lisibles via
`await command.spawned`. Utilisez une échéance ou un `AbortSignal` pour les
commandes qui suivent un journal indéfiniment.

## Streaming de sortie de base {#basic-output-streaming}

### Streaming vers la console {#streaming-to-console}

```typescript
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(process.stdout)
  .stderr(process.stderr)
  .timeout('5m');
```

La commande est résolue après l'achèvement du processus et la livraison de la
sortie. Un code de sortie non nul la rejette. Les flux de sortie globaux restent
ouverts.

### Streaming vers des fichiers {#streaming-to-files}

```typescript
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await $`pnpm build`
  .stdout(createWriteStream('build.log', { flags: 'a' }))
  .stderr(process.stderr)
  .timeout('5m');
```

L'adaptateur local ferme la destination fichier fournie et attend son
achèvement. Attribuez aux commandes concurrentes des destinations distinctes ou
utilisez un propriétaire explicite unique pour sérialiser leurs écritures.

## Traitement des journaux en temps réel {#real-time-log-processing}

### Analyse et filtrage des journaux {#log-parsing-and-filtering}

```typescript
import { $ } from '@xec-sh/core';

const command = $`journalctl --user -u worker -o json -f`
  .signal(AbortSignal.timeout(60_000));
for await (const line of command) {
  const event: unknown = JSON.parse(line);
  if (typeof event === 'object' && event !== null && 'MESSAGE' in event) {
    console.log(event.MESSAGE);
  }
}
```

L'itérateur préserve les caractères UTF-8 et les limites de ligne complètes d'un
morceau à l'autre. Les erreurs d'analyse JSON sont propagées. Quitter la boucle
annule la commande et attend son achèvement.

### Agrégation de journaux multi-sources {#multi-source-log-aggregation}

```typescript
import { $ } from '@xec-sh/core';

const hosts = ['web1.example.com', 'web2.example.com'];
const signal = AbortSignal.timeout(30_000);
const readers = hosts.map(async host => {
  for await (const line of $.ssh(`deploy@${host}`)`journalctl --user -n 100`.signal(signal)) {
    console.log(JSON.stringify({ host, receivedAt: new Date().toISOString(), line }));
  }
});
const outcomes = await Promise.allSettled(readers);
const failures = outcomes.flatMap(result => result.status === 'rejected' ? [result.reason] : []);
if (failures.length) throw new AggregateError(failures, 'Log collection failed');
```

Chaque source conserve son propre ordre. Enregistrez les horodatages source aux
côtés des horodatages de réception lors de la reconstruction d'événements entre
machines.

## Transformation de flux {#stream-transformation}

### Pipeline de transformation de données {#data-transformation-pipeline}

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

const command = $`git log --format=%s -100`.timeout('10s');
await pipeline(
  Readable.from(command),
  async function* (lines) {
    for await (const line of lines) yield `[commit] ${String(line)}\n`;
  },
  createWriteStream('commits.log'),
);
```

Le pipeline de Node propage les erreurs de destination et ferme ses entrées.
L'itérateur de Xec maintient la durée de vie du processus associé attachée à ce
pipeline.

### Traitement de flux JSON {#json-stream-processing}

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { $ } from '@xec-sh/core';

await pipeline(
  Readable.from($`journalctl --user -o json -n 100`.timeout('10s')),
  async function* (lines) {
    for await (const line of lines) {
      const event: unknown = JSON.parse(String(line));
      yield JSON.stringify({ receivedAt: new Date().toISOString(), event }) + '\n';
    }
  },
  createWriteStream('events.ndjson'),
);
```

Validez chaque enregistrement décodé par rapport au schéma de l'application
avant d'utiliser ses champs. Signalez les entrées malformées avec leur source
et leur position.

## Suivi de progression {#progress-monitoring}

### Flux de progression {#progress-stream}

```typescript
import { $ } from '@xec-sh/core';
import { spinner } from '@xec-sh/kit';

const activity = spinner();
let bytes = 0;
activity.start('Building');
try {
  await $`pnpm build`.timeout('5m').stdout(chunk => {
    bytes += Buffer.byteLength(chunk);
    activity.message(`Building · ${bytes} output bytes`);
  });
  activity.stop('Build complete');
} catch (error) {
  activity.error('Build failed');
  throw error;
}
```

N'utilisez un pourcentage que lorsque le producteur fournit un total significatif.
Les compteurs d'octets en sortie décrivent l'activité observée.

## Traitement de flux parallèle {#parallel-stream-processing}

### Processeur multi-flux {#multi-stream-processor}

Pour des commandes indépendantes, `$.parallel.settled()` fournit une limite de
concurrence, l'annulation et un résultat pour chaque commande admise. Pour les
transformations d'un seul flux, attendez chaque groupe borné avant de consommer
le suivant. Préservez l'ordre explicitement lorsque l'ordre d'achèvement des
transformations peut différer de l'ordre d'entrée.

## Mise en tampon et traitement par lots {#buffering-and-batching}

### Processeur de flux par lots {#batch-stream-processor}

```typescript
import { appendFile } from 'node:fs/promises';
import { $ } from '@xec-sh/core';

let batch: string[] = [];
for await (const line of $`git log --format=%H -1000`.timeout('30s')) {
  batch.push(line);
  if (batch.length === 100) {
    await appendFile('commits.txt', batch.join('\n') + '\n');
    batch = [];
  }
}
if (batch.length) await appendFile('commits.txt', batch.join('\n') + '\n');
```

Le consommateur conserve au plus 100 lignes. Pour les producteurs illimités,
bornez également la longueur des lignes et la rétention de sortie. Le paramètre
`maxBuffer` du moteur d'exécution plafonne la sortie collectée d'une commande et
signale tout dépassement. Les destinations accessibles en écriture directe
conviennent aux flux d'octets qui dépassent ce budget de capture.

## Gestion des erreurs dans les flux {#error-handling-in-streams}

### Pipeline de flux résilient {#resilient-stream-pipeline}

Conservez à la fois le résultat du processus et toute erreur de transformation.
Retentez une lecture avec une nouvelle commande et une nouvelle destination. Ne
publiez un fichier achevé par un renommage atomique qu'après le succès du
producteur et celui de l'écrivain. Un fichier de sortie partiel doit conserver
son statut incomplet.

## Exemple complet de streaming {#complete-streaming-example}

Cet export fini valide chaque enregistrement de journal et ne publie sa sortie
qu'après la réussite complète du flux.

```typescript
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { $ } from '@xec-sh/core';

const directory = await mkdtemp(resolve('.log-export-'));
const temporary = join(directory, 'events.ndjson');
let lineNumber = 0;
try {
  await pipeline(
    Readable.from($`journalctl --user -o json -n 1000`.timeout('30s')),
    async function* (lines) {
      for await (const line of lines) {
        lineNumber++;
        const event: unknown = JSON.parse(String(line));
        if (typeof event !== 'object' || event === null || !('MESSAGE' in event)) {
          throw new Error(`Invalid journal event at line ${lineNumber}`);
        }
        yield JSON.stringify(event) + '\n';
      }
    },
    createWriteStream(temporary, { flags: 'wx', mode: 0o600 }),
  );
  await rename(temporary, resolve('events.ndjson'));
} finally {
  await rm(directory, { recursive: true, force: true });
}
```
