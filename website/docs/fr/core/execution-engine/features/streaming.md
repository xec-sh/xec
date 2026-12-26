---
title: "Streaming en continu"
description: "Diffuser en continu la sortie des commandes au fil de leur arrivée"
slug: "/fr/docs/core/execution-engine/features/streaming"
locale: "fr"
canonicalId: "core/execution-engine/features/streaming"
canonicalSha256: "3c12b7b63fc80b2c"
---

# Streaming en continu {#streaming}

Le moteur d'exécution Xec diffuse en continu la sortie des commandes au fil de leur arrivée plutôt que de la mettre en mémoire tampon jusqu'à la fin, et peut rediriger cette sortie vers une autre commande, une fonction de traitement ligne par ligne ou un flux Node.js.

## Vue d'ensemble {#overview}

La prise en charge du streaming (`packages/core/src/core/process-context.ts`,
`packages/core/src/core/pipe-implementation.ts`) offre :

- **Itération ligne par ligne en temps réel** avec `for await`
- **Opérations de pipe** vers une autre commande, une fonction par ligne, un `Transform` ou un `Writable`
- **Sortie combinée** (`stdall`) préservant l'ordre d'arrivée de stdout et stderr
- **Accès au processus actif** (`.spawned`/`.child`) pour construire un pipeline de flux personnalisé

## Streaming de base {#basic-streaming}

### Itération ligne par ligne {#line-by-line-iteration}

```typescript
import { $ } from '@xec-sh/core';

// Stream output in real time, as lines arrive — not buffered until the
// command finishes, which is what makes this useful for a follow like
// `tail -f`
for await (const line of $`tail -f /var/log/app.log`) {
  console.log('LOG:', line);
}
```

Cela itère uniquement sur stdout.

### Rappels par ligne {#line-callbacks}

```typescript
import { $ } from '@xec-sh/core';

await $`long-running-process`.pipe((line: string) => {
  process.stdout.write(`[OUT] ${line}\n`);
});
```

`.stdout((line) => ...)` et `.stderr((line) => ...)` ne font **pas** cela —
`.stdout()` et `.stderr()` acceptent un flux de destination, un mode de flux ou une fonction de rappel par bloc (chunk). `.pipe(fn)` regroupe stdout en lignes.

### Diffusion vers un fichier {#stream-to-file}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const output = createWriteStream('build.log', { flags: 'a' });
try {
  await $`pnpm build`.stdout(output).stderr(process.stderr);
} finally {
  output.end();
  await finished(output);
}
```

## Opérations de pipe {#pipe-operations}

### Chaînage de commandes (piping) {#command-piping}

```typescript
import { $ } from '@xec-sh/core';

const filtered = $`cat data.json`.pipe($`jq '.items[]'`);
const result = await filtered.pipe($`sort -n`);
console.log(result.stdout);
```

Une cible de pipeline peut être un `ProcessPromise` paresseux, une chaîne de commande, un objet de commande ou un littéral de gabarit étiqueté (tagged template). Configurez chaque commande avant d'exécuter le pipeline. Les résultats terminés contiennent la sortie et les métadonnées.

### Piping multi-environnements {#cross-environment-piping}

```typescript
import { $ } from '@xec-sh/core';

const remote = $.ssh({ host: 'web-1.example.com', username: 'deploy' });
await $`printf %s ${'configuration'}`.pipe(remote`cat > /srv/app/config.txt`);
```

La cible conserve son adaptateur et ses options. Utilisez l'API de transfert pour les fichiers volumineux ou binaires. Les pipelines de commandes peuvent mettre la sortie en mémoire tampon selon l'adaptateur et l'implémentation du pipeline.

## Flux de transformation {#transform-streams}

### Transformation des données {#data-transformation}

```typescript
import { Transform } from 'stream';

const uppercase = new Transform({
  transform(chunk, encoding, callback) {
    callback(null, chunk.toString().toUpperCase());
  }
});

// Wire the transform's own output first — .stdout() hands it the raw
// output, it does not also arrange where the transformed output goes
uppercase.pipe(process.stdout);
await $`echo "hello world"`.stdout(uppercase);  // Outputs: HELLO WORLD
```

`pipeUtils`, également exporté depuis `@xec-sh/core`, propose quelques transformations prêtes à l'emploi pour cela : `pipeUtils.toUpperCase()`, `pipeUtils.grep(pattern)`,
`pipeUtils.replace(search, replacement)` et `pipeUtils.tee(...destinations)`
(écrit chaque bloc vers chaque destination, puis le laisse passer).

```typescript
import { pipeUtils } from '@xec-sh/core';

const grep = pipeUtils.grep(/ERROR/);
grep.pipe(process.stdout);
await $`cat app.log`.stdout(grep);
```

### Traitement ligne par ligne {#line-processing}

Pour un traitement orienté ligne, `.pipe(fn)` (présenté ci-dessus) est plus simple qu'un `Transform` écrit à la main et gère déjà correctement la mise en tampon par ligne : le rappel `transform()` d'un `Transform` brut reçoit des blocs arbitraires, si bien que découper sur `\n` à l'intérieur peut scinder une même ligne sur deux appels. `.pipe(fn)` ne présente pas ce problème :

```typescript
await $`tail -f app.log`.pipe((line: string) => {
  if (line.includes('ERROR')) {
    console.log(`[${new Date().toISOString()}] ${line}`);
  }
});
```

## Gestion multi-flux {#multi-stream-management}

### Gestion séparée des flux {#separate-stream-handling}

```typescript
// Handle stdout and stderr with separate callbacks
await $`npm test`
  .pipe((line: string) => console.log(`✓ ${line}`));
  // .pipe() only attaches to stdout — see stdall below for a
  // stderr-inclusive view
```

Pour réagir différemment à stdout et stderr au fur et à mesure de leur arrivée, lisez-les directement depuis le descripteur du processus actif :

```typescript
const p = $`npm test`;
const handle = await p.spawned;
handle.stdout?.on('data', (chunk) => console.log(`✓ ${chunk}`));
handle.stderr?.on('data', (chunk) => console.error(`✗ ${chunk}`));
await p;
```

### Sortie combinée {#combined-output}

```typescript
// stdout and stderr merged in the order they actually arrived — the full
// picture of which step was running when something printed
const result = await $`build.sh`.nothrow();
console.log(result.stdall);
```

## Streaming des journaux {#log-streaming}

### Journaux en temps réel {#real-time-logs}

```typescript
// Stream Docker logs (the docker CLI, piped through a line processor)
await $`docker logs -f --tail 100 --timestamps my-container`
  .pipe((line: string) => {
    const [timestamp, ...message] = line.split(' ');
    console.log({ timestamp, message: message.join(' ') });
  });

// Stream Kubernetes logs — K8sPod.follow, reached through .pod()
const stream = await $.k8s({ namespace: 'production' }).pod('my-pod').follow(line => {
  process.stdout.write(`[K8S] ${line}`);
}, { container: 'app' });
try { await stream.completion; } finally { await stream.stop(); }
```

### Agrégation de journaux multi-sources {#multi-source-log-aggregation}

```typescript
// Aggregate logs from multiple SSH hosts
async function aggregateLogs(sources: string[]) {
  await Promise.all(sources.map(source =>
    $.ssh(source)`tail -f /var/log/app.log`
      .pipe((line: string) => {
        console.log(`[${source}] ${line}`);
      })
  ));
}

await aggregateLogs(['server1', 'server2', 'server3']);
```

## Construction d'un pipeline personnalisé {#building-a-custom-pipeline}

`.spawned` se résout vers le `ProcessHandle` actif une fois la commande démarrée, avec de véritables flux Node.js `stdout`/`stderr`/`stdin` — le moyen d'accéder aux propres API de flux de Node (`pause()`/`resume()`, `pipeline()`, `highWaterMark` personnalisé, etc.) pour tout ce que `.pipe()`/`.stdout()` ne couvrent pas directement :

```typescript
import { pipeline } from 'stream/promises';
import { createWriteStream } from 'fs';

const p = $`gunzip -c archive.tar.gz`;
const handle = await p.spawned;

await pipeline(
  handle.stdout!,
  createWriteStream('archive.tar')
);

await p;
```

```typescript
// Pause and resume a live stream
const p = $`tail -f /var/log/syslog`;
const handle = await p.spawned;

setTimeout(() => { handle.stdout?.pause(); console.log('paused'); }, 5000);
setTimeout(() => { handle.stdout?.resume(); console.log('resumed'); }, 10000);
```

## Gestion des erreurs dans les flux {#error-handling-in-streams}

```typescript
import { $ } from '@xec-sh/core';

try {
  await $`journalctl --since '5 minutes ago'`.stdout(process.stdout);
} catch (error) {
  throw new Error('Journal stream failed', { cause: error });
}
```

## Bonnes pratiques {#best-practices}

### À faire ✅ {#dos-}

```typescript
import { $ } from '@xec-sh/core';
import { createWriteStream } from 'node:fs';
import { finished } from 'node:stream/promises';

const destination = createWriteStream('output.txt');
try {
  await $`generate-data`.stdout(destination);
} finally {
  destination.end();
  await finished(destination);
}
```

### À éviter ❌ {#donts-}

Choisissez une destination avant d'attendre (`await`) l'exécution. Suivez l'achèvement et les erreurs de destination, libérez les flux détenus dans un bloc `finally` et gardez des limites de sortie adaptées au comportement de mise en tampon de l'adaptateur. Un `ExecutionResult` retourné représente une commande terminée.

## Détails d'implémentation {#implementation-details}

Le streaming est implémenté dans :
- `packages/core/src/core/process-context.ts` - itération par ligne (`for await`), `.spawned`/`.child`
- `packages/core/src/core/pipe-implementation.ts` - `.pipe()` et `pipeUtils`
- `packages/core/src/types/process-handle.ts` - le descripteur uniforme de processus actif

## Voir aussi {#see-also}

- [API d'exécution](/fr/docs/core/execution-engine/api/execution-api)
- [Opérations de pipe](/fr/docs/core/execution-engine/api/chaining)
- [Opérations sur les fichiers](/fr/docs/core/execution-engine/features/file-operations)
- [Optimisation des performances](/fr/docs/core/execution-engine/performance/optimization)
