---
title: "Test dei comandi"
description: "Verifica i comandi dinamici con Vitest, le API pubbliche di Xec e la CLI reale"
slug: "/it/docs/commands/custom/command-testing"
locale: "it"
canonicalId: "commands/custom/command-testing"
canonicalSha256: "2109ad49e2d9b2d1"
source_files:
  - apps/xec/test/globals-parity.test.ts
  - packages/testing/src/index.ts
  - packages/testing/src/helpers/ssh-test-helpers.ts
---

# Test dei comandi {#command-testing}

Testa la logica applicativa con Vitest, quindi invoca la CLI installata per verificare
individuazione dei comandi, parsing degli argomenti, output e stato di uscita.
`@xec-sh/testing` fornisce fixture usa e getta per SSH e Kubernetes e il rilevamento
dei binari. Non esporta mock dei comandi, `createTestConfig`, `captureOutput` o
un test runner sostitutivo.

## Riferimento all'implementazione {#implementation-reference}

Le esportazioni pubbliche si trovano in `packages/testing/src/index.ts`. Il test
`apps/xec/test/globals-parity.test.ts` della CLI stessa mostra come testare il
punto di ingresso compilato. Le applicazioni dovrebbero testare il proprio contratto
pubblico `.xec/commands` senza importare classi interne dei comandi della CLI.

## Architettura di test {#testing-architecture}

### Struttura dei test {#test-structure}

Configura il [registro del progetto](../../introduction/installation.md#project-installation)
e installa il pacchetto di supporto insieme al runner Vitest richiesto.

```bash
npm install --save-exact --save-dev @xec-sh/testing@0.13.10 vitest@^5.1.0
npx vitest run
```

Il runner richiede Node `^22.12.0 || ^24.0.0 || >=26.0.0`; l'esecuzione della CLI
di Xec richiede inoltre Node 22.18 o successivo. Inserisci gli esempi in normali
file `*.test.ts`.

```typescript
import { describe, expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

describe('fixture names', () => {
  it('rejects shell syntax in a container name', () => {
    expect(() => validateShellName('fixture; exit 0', 'container')).toThrow();
  });
});
```

## Test unitari {#unit-testing}

### Test della logica dei comandi {#testing-command-logic}

Mantieni il parsing e le regole di business nelle funzioni dell'applicazione. Verifica
il risultato osservabile o l'errore prodotto; evita di duplicare l'implementazione
all'interno dell'asserzione.

### Mocking delle dipendenze {#mocking-dependencies}

Inietta una dipendenza applicativa quando è necessario l'isolamento. Esegui il mock
del contratto chiamabile effettivo anziché inventare metodi su `$` o su un target
Xec fittizio.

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

## Test di integrazione {#integration-testing}

### Test con esecuzione reale {#testing-with-real-execution}

`describeSSH` seleziona la fixture specificata, la avvia quando necessario e
registra gli hook del ciclo di vita di Vitest. L'esempio seguente è un test di
integrazione: richiede Docker e utilizza la fixture `alpine-apk` fornita dall'helper.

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

### Test con Docker {#testing-with-docker}

`dockerManager` gestisce le fixture container SSH predefinite del pacchetto; non è
un costruttore generico `DockerTestContainer`. Per i container dell'applicazione,
invoca la normale API Docker di Xec e gestisci direttamente le risorse create dal
tuo test.

Una suite disabilitata o la non disponibilità di Docker possono portare allo skip
da parte di `describeSSH`. Controlla i conteggi degli skip del runner: un test di
integrazione saltato non dimostra che il trasporto funzioni.
`SKIP_SSH_DOCKER_TESTS=true` disabilita esplicitamente queste fixture. Per
impostazione predefinita vengono mantenute per il riutilizzo;
`STOP_CONTAINERS_AFTER_TESTS=true` richiede la pulizia delle fixture avviate da
questo manager.

## Utilità di test {#test-utilities}

### Helper di configurazione {#configuration-helpers}

Usa il tipo pubblico `Configuration` per le fixture applicative. Scrivi un file
`.xec/config.yaml` privato quando eserciti la CLI reale e imposta la sua directory
di lavoro su quel progetto privato. Non indirizzare la pulizia delle fixture verso
il progetto attivo di uno sviluppatore.

```typescript
import type { Configuration } from '@xec-sh/ops';

const fixture: Configuration = {
  version: '1.0',
  tasks: { inspect: { command: 'printf fixture-ready' } },
};
```

### Target mock {#mock-targets}

Preferisci l'adattatore mock pubblico di Core per i test sulle policy di esecuzione
e target reali isolati per il comportamento del trasporto. Un mock non può
dimostrare la verifica della chiave host SSH, la cancellazione remota o la
conservazione dei file reali.

### Cattura dell'output {#output-capture}

Cattura stdout e stderr di un processo figlio al confine della CLI. Questo esempio
risolve la CLI installata nel progetto di test ed esegue soltanto un'espressione
locale:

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

## Test degli errori {#error-testing}

### Test delle condizioni di errore {#testing-error-conditions}

Verifica tramite asserzioni sia il rifiuto della promise sia il relativo motivo.
Per i fallimenti che restituiscono intenzionalmente un `ExecutionResult`, ispeziona
`exitCode`, `stderr` e `cause`. `.nothrow()` non significa che il comando sia
riuscito.

### Verifica del codice di uscita {#exit-code-verification}

```typescript
import { expect, it } from 'vitest';
import { $ } from '@xec-sh/core';

it('retains a failed command status', async () => {
  const result = await $`${process.execPath} -e ${'process.exitCode = 7'}`.nothrow();
  expect(result.exitCode).toBe(7);
  expect(result.ok).toBe(false);
});
```

## Test dei flag {#flag-testing}

### Test dei flag dei comandi {#testing-command-flags}

Esercita il comando pubblico con argomenti validi, mancanti e non validi. Verifica
che `--help` descriva le opzioni registrate. Per `--dry-run`, verifica che
l'effetto collaterale previsto dall'applicazione non sia avvenuto; stampare solo un
piano non dimostra che l'esecuzione sia effettivamente a vuoto.

## Test delle prestazioni {#performance-testing}

### Test delle prestazioni dei comandi {#testing-command-performance}

Misura esecuzioni ripetute con `performance.now()` in un benchmark isolato. Evita
soglie rigide sul tempo trascorso all'interno di una suite di test unitari eseguita
in parallelo.

### Test sull'uso della memoria {#memory-usage-testing}

Monitora la memoria lungo un carico di lavoro prolungato e attendi il completamento
della pulizia prima di confrontare le risorse trattenute. Una singola differenza
di `process.memoryUsage()` non dimostra una perdita di memoria.

## Copertura dei test {#test-coverage}

### Requisiti di copertura {#coverage-requirements}

Copri successo, input rifiutato, fallimento del comando e cancellazione. I test
sui trasporti richiedono inoltre la selezione esatta del target, il completamento
degli stream e la pulizia delle risorse possedute.

### Report di copertura {#coverage-reports}

```bash
npm install --save-dev @vitest/coverage-v8
npx vitest run --coverage
```

### Configurazione della copertura {#coverage-configuration}

Usa una versione del provider di copertura compatibile con il Vitest installato.
Mantieni la copertura unitaria separata dalle evidenze relative al comportamento
reale di SSH, Docker o Kubernetes.

## Buone pratiche {#best-practices}

### Organizzazione dei test {#test-organization}

Mantieni le fixture private per ciascuna esecuzione di test e assicurati che tutti
i proprietari dei processi attendano la terminazione. Testa il percorso pubblico
standard almeno una volta invece di invocare solo codice interno.

### Dati di test {#test-data}

Usa credenziali sintetiche e fixture di piccole dimensioni. Non riutilizzare mai
database di produzione, segreti o nomi di container in un test di pulizia.

### Test asincroni {#async-testing}

Attendi ogni operazione e ogni promise di pulizia. Collega subito la gestione dei
rifiuti agli stream e ai processi di lunga durata, non dopo il completamento di
un'altra operazione non correlata.

## Pattern comuni di test {#common-testing-patterns}

### Test parametrizzati {#parameterized-tests}

```typescript
import { expect, it } from 'vitest';
import { validateShellName } from '@xec-sh/testing';

it.each(['fixture-one', 'fixture_two'])('accepts fixture %s', name => {
  expect(() => validateShellName(name, 'container')).not.toThrow();
});
```

### Snapshot testing {#snapshot-testing}

Acquisisci snapshot di piani stabili visibili all'utente o del testo della guida.
Escludi ID casuali, timestamp e segreti; verifica direttamente i campi importanti
di stato e di target.

### Pattern con spy e mock {#spy-and-mock-patterns}

Ripristina gli spy di Vitest dopo ogni test. Usa i mock per verificare il confine
di integrazione, poi mantieni un test reale con la CLI o con il trasporto per
verificare il comportamento sottostante.

## Risoluzione dei problemi {#troubleshooting}

### Problemi comuni {#common-issues}

- `describe` o `it` non definiti: importali da `vitest` nel file di test.
- Fixture mancante: controlla la disponibilità di Docker e il motivo dello skip
  riportato dal runner.
- Suite bloccata: controlla stream, processi figlio e promise di pulizia non attesi.
- `@xec-sh/testing` importato fuori da un runner: esegui il file con Vitest.

### Strategie di debug {#debug-strategies}

```bash
npx vitest run test/command.test.ts --reporter=verbose
```

## Argomenti correlati {#related-topics}

- [Creazione dei comandi](./creating-commands.md)
- [Struttura dei comandi](./command-structure.md)
- [Riferimento CLI](../cli-reference.md)
