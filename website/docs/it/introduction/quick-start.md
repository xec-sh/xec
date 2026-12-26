---
sidebar_position: 2
sidebar_label: "Avvio rapido"
title: "Avvio rapido"
description: "Esegui uno script, definisci un task, ispeziona la configurazione e seleziona un target"
slug: "/it/docs/introduction/quick-start"
locale: "it"
canonicalId: "introduction/quick-start"
canonicalSha256: "1afbd2f5f3c82993"
---

# Avvio rapido {#quick-start}

Usa Node.js 22.18.0 o versione successiva. Per un singolo comando esistente, installa Xec e
passa direttamente all'[esempio di task](#project-configuration). Lo script seguente
mostra come leggere un argomento ed elaborare l'output di un comando.

## Installazione nel progetto {#installation}

Imposta il [registro del progetto](./installation.md#project-installation) per npm
o pnpm 12. Le installazioni pubbliche non richiedono alcun token. Esegui i comandi npm nella
directory che contiene `package.json`.

```bash
npm install --save-dev --save-exact @xec-sh/cli@0.13.10
npx xec --version
```

Esegui il commit delle impostazioni del registro del progetto, del manifest e del lockfile. Gli esempi
seguenti usano `npx xec` per eseguire la CLI locale. Con pnpm, usa `pnpm exec xec`.

## Eseguire uno script {#execute-a-script}

Crea `inspect.ts`:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const label = args[0] ?? 'local';
const version = await $`node --version`.text();
console.log({ label, version });
```

```bash
npx xec run inspect.ts workstation
```

Xec fornisce `$`, `args` e gli altri elementi globali documentati per gli script. Il riferimento ai tipi
aiuta l'editor a riconoscerli; non avvia Xec. Se invece esegui il codice all'interno di
un'applicazione esistente, importa `$` esplicitamente da `@xec-sh/core`.

Usa TypeScript quando un workflow richiede analisi dei dati, input tipizzati, diramazioni o
`try`/`finally`. Un file caricato da Xec viene eseguito con i privilegi del processo CLI;
non è isolato in una sandbox.

## Dare un nome alle operazioni ripetute {#project-configuration}

Crea `.xec/config.yaml`:

```yaml
version: "1.0"
name: first-xec-project

tasks:
  check-node:
    description: Report the local Node.js version
    command: node --version

  greet:
    description: Greet a named operator
    params:
      - name: name
        type: string
        default: engineer
    env:
      GREETING: "Hello, ${params.name}"
    command: node -e "console.log(process.env.GREETING)"

  check:
    description: Run the project checks in order
    steps:
      - name: Node version
        task: check-node
      - name: Greeting
        task: greet
```

```bash
npx xec inspect tasks
npx xec inspect tasks check --explain
npx xec run check
npx xec run greet -p name=Ada
```

`check-node`, `greet` e `check` appartengono a questo progetto. `xec run` è il comando integrato
che li esegue. Il saluto viaggia tramite una variabile d'ambiente anziché
diventare parte di un comando shell. Xec 0.13.10 passa inoltre le sostituzioni di comandi YAML supportate
attraverso l'escaping degli argomenti di Core. Mantieni affidabile la configurazione creata:
i suoi comandi letterali e script sono codice eseguibile.

## Selezionare un target {#working-with-different-environments}

Per un server SSH esistente, estendi la stessa configurazione con:

```yaml
targets:
  hosts:
    build:
      host: build.example.com
      user: deploy
      privateKey: ~/.ssh/deploy_key
      hostKeyChecking: strict
```

Verifica e registra la chiave host del server tramite la tua procedura di trust SSH prima di
usare la modalità strict. Poi esegui:

```bash
npx xec inspect targets
npx xec on hosts.build "node --version"
```

Per un container Docker o un pod Kubernetes esistenti, i corrispondenti comandi integrati
sono:

```bash
npx xec in containers.app "node --version"
npx xec in pods.api "node --version"
```

Questi ultimi due comandi richiedono definizioni di target corrispondenti e risorse in esecuzione.
Xec non crea un'applicazione né installa Node in un target semplicemente
perché il suo nome appare sulla riga di comando.

## Gestire gli esiti in modo esplicito {#error-handling}

In uno script Xec:

```typescript
/// <reference types="@xec-sh/cli/globals" />

const result = await $`node -e "process.exit(3)"`.nothrow();
if (!result.ok) {
  console.error(`The check exited with ${result.exitCode}`);
}
```

Normalmente i comandi rigettano in caso di uscita diversa da zero. `.nothrow()` ti consente di ispezionare
il risultato di un comando completato; gli errori di trasporto e il completamento remoto incerto
richiedono comunque una gestione dedicata. Non ripetere un comando che modifica lo stato semplicemente
perché il chiamante ne ha perso la risposta.

## Espandere l'interfaccia del progetto {#creating-custom-commands}

Scegli i [comandi dinamici](../commands/custom/creating-commands.md) quando gli operatori
hanno bisogno di opzioni strutturate, guida contestuale o conferma. Mantieni l'implementazione
in funzioni riutilizzabili e usa le [pipeline Ops](../ops/pipeline.md) quando i passaggi
richiedono un grafo esplicito delle dipendenze. Nessuna delle due soluzioni richiede un runner shell alternativo.

`--dry-run` è specifico del comando selezionato. Nella versione 0.13.10, le anteprime di script e task
non eseguono il programma. La configurazione che richiede valori eseguibili
viene rifiutata durante l'anteprima. Un'anteprima non può dimostrare la connettività, lo stato
di salute del servizio o l'esito finale; vedi il [contratto di `run`](../commands/built-in/run.md).

## Vedi anche {#see-also}

- [La tua prima automazione](../guides/automation/first-automation.md) esegue un test automatico del catalogo.
- [Progettare un workflow di progetto](../guides/automation/workflow-design.md) aggiunge un controllo Ops con un'opzione tipizzata.
- [Concetti fondamentali](./core-concepts.md): esecuzione, target e ownership.
- [Configurazione](../configuration/overview.md): file, profili e variabili.
- [Task](../configuration/tasks/overview.md): comportamento supportato e limiti dei task.
- [Riferimento di `run`](../commands/built-in/run.md): argomenti e modalità di esecuzione.
